import { supabase } from "@/lib/supabase";

export interface TopicVideo {
  video_id: string;
  topic_id: string;
  youtube_id: string;
  title: string;
  channel_name: string | null;
  duration_seconds: number | null;
  video_order: number;
  is_published: boolean;
}

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const VIDEO_SELECT_COLUMNS =
  "video_id, topic_id, youtube_id, title, channel_name, duration_seconds, video_order, is_published";

// In-memory cache & in-flight deduplication keyed by topic_id
const topicVideosCache = new Map<string, TopicVideo[]>();
const inFlightTopicRequests = new Map<string, Promise<TopicVideo[]>>();

/**
 * Validate that a YouTube video ID strictly matches the 11-character format
 */
export function isValidYouTubeId(youtubeId?: string | null): youtubeId is string {
  if (!youtubeId || typeof youtubeId !== "string") return false;
  return YOUTUBE_ID_REGEX.test(youtubeId.trim());
}

/**
 * Generate a YouTube thumbnail URL from a validated 11-character YouTube ID
 */
export function getYouTubeThumbnailUrl(youtubeId?: string | null): string | null {
  if (!isValidYouTubeId(youtubeId)) return null;
  return `https://img.youtube.com/vi/${youtubeId.trim()}/hqdefault.jpg`;
}

/**
 * Construct a privacy-enhanced YouTube embed URL exclusively from a validated 11-character YouTube ID
 */
export function getYouTubeEmbedUrl(
  youtubeId?: string | null,
  options?: { autoplay?: boolean }
): string | null {
  if (!isValidYouTubeId(youtubeId)) return null;
  const params = new URLSearchParams({ rel: "0" });
  if (options?.autoplay) {
    params.set("autoplay", "1");
  }
  return `https://www.youtube-nocookie.com/embed/${youtubeId.trim()}?${params.toString()}`;
}

/**
 * Format duration in seconds to M:SS (or H:MM:SS when >= 1 hour)
 */
export function formatVideoDuration(durationSeconds?: number | null): string | null {
  if (
    durationSeconds == null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 0
  ) {
    return null;
  }

  const totalSeconds = Math.floor(durationSeconds);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const paddedSeconds = String(seconds).padStart(2, "0");

  if (hours > 0) {
    const paddedMinutes = String(minutes).padStart(2, "0");
    return `${hours}:${paddedMinutes}:${paddedSeconds}`;
  }

  return `${minutes}:${paddedSeconds}`;
}

function sanitizeAndSortVideos(rows: TopicVideo[]): TopicVideo[] {
  return rows
    .filter((row) => row.is_published === true && isValidYouTubeId(row.youtube_id))
    .map((row) => ({
      ...row,
      youtube_id: row.youtube_id.trim(),
    }))
    .sort((a, b) => a.video_order - b.video_order);
}

/**
 * Clear cached topic videos (used for manual retry or testing)
 */
export function clearTopicVideosCache(topicId?: string): void {
  if (topicId) {
    topicVideosCache.delete(topicId);
  } else {
    topicVideosCache.clear();
  }
}

/**
 * Fetch published YouTube videos for a single topic, ordered by video_order ASC.
 * Uses in-memory caching and request deduplication to prevent redundant queries.
 */
export async function getPublishedVideosByTopic(
  topicId: string,
  options?: { forceRefresh?: boolean }
): Promise<TopicVideo[]> {
  const cleanTopicId = (topicId || "").trim();
  if (!cleanTopicId) return [];

  if (!options?.forceRefresh && topicVideosCache.has(cleanTopicId)) {
    return topicVideosCache.get(cleanTopicId) || [];
  }

  const existingRequest = inFlightTopicRequests.get(cleanTopicId);
  if (existingRequest && !options?.forceRefresh) {
    return existingRequest;
  }

  const request = (async () => {
    const { data, error } = await supabase
      .from("topic_videos")
      .select(VIDEO_SELECT_COLUMNS)
      .eq("topic_id", cleanTopicId)
      .eq("is_published", true)
      .order("video_order", { ascending: true });

    if (error) {
      console.error(`Error fetching videos for topic [${cleanTopicId}]:`, error);
      throw error;
    }

    const videos = sanitizeAndSortVideos((data || []) as TopicVideo[]);
    topicVideosCache.set(cleanTopicId, videos);
    return videos;
  })().finally(() => {
    inFlightTopicRequests.delete(cleanTopicId);
  });

  inFlightTopicRequests.set(cleanTopicId, request);
  return request;
}

/**
 * Fetch student-visible (published) videos for a topic.
 * Delegates to getPublishedVideosByTopic so unpublished videos are never exposed.
 */
export async function getVideosByTopic(
  topicId: string,
  options?: { forceRefresh?: boolean }
): Promise<TopicVideo[]> {
  return getPublishedVideosByTopic(topicId, options);
}

/**
 * Efficiently fetch published videos for multiple topics in a single bulk query.
 * Only queries uncached topics and caches every returned topic (including empty arrays).
 */
export async function getVideosByTopics(
  topicIds: string[],
  options?: { forceRefresh?: boolean }
): Promise<Record<string, TopicVideo[]>> {
  const uniqueIds = Array.from(
    new Set(topicIds.map((id) => (id || "").trim()).filter(Boolean))
  );

  const result: Record<string, TopicVideo[]> = {};
  if (uniqueIds.length === 0) return result;

  const uncachedIds: string[] = [];
  for (const id of uniqueIds) {
    if (!options?.forceRefresh && topicVideosCache.has(id)) {
      result[id] = topicVideosCache.get(id) || [];
    } else {
      uncachedIds.push(id);
    }
  }

  if (uncachedIds.length === 0) {
    return result;
  }

  const { data, error } = await supabase
    .from("topic_videos")
    .select(VIDEO_SELECT_COLUMNS)
    .in("topic_id", uncachedIds)
    .eq("is_published", true)
    .order("video_order", { ascending: true });

  if (error) {
    console.error("Error bulk-fetching topic videos from Supabase:", error);
    throw error;
  }

  const grouped: Record<string, TopicVideo[]> = {};
  for (const id of uncachedIds) {
    grouped[id] = [];
  }

  for (const row of (data || []) as TopicVideo[]) {
    if (!grouped[row.topic_id]) {
      grouped[row.topic_id] = [];
    }
    grouped[row.topic_id].push(row);
  }

  for (const id of uncachedIds) {
    const sanitized = sanitizeAndSortVideos(grouped[id]);
    topicVideosCache.set(id, sanitized);
    result[id] = sanitized;
  }

  return result;
}

export interface TopicVideoHierarchyTopic {
  topicId: string;
  topicTitle: string;
  topicOrder: number;
  videos: TopicVideo[];
}

export interface TopicVideoHierarchyModule {
  moduleId: string;
  moduleNumber: number;
  moduleTitle: string;
  topics: TopicVideoHierarchyTopic[];
}

export interface TopicVideoHierarchyCourse {
  courseId: string;
  courseCode: string;
  courseName: string;
  modules: TopicVideoHierarchyModule[];
  totalTopicsWithVideos: number;
  totalVideos: number;
}

interface JoinedCourseRef {
  course_id: string;
  course_code: string;
  course_name: string;
}

interface JoinedModuleRef {
  module_id: string;
  module_number: number | null;
  module_title: string;
  course_id: string;
  courses: JoinedCourseRef | JoinedCourseRef[] | null;
}

interface JoinedTopicRef {
  topic_id: string;
  topic_title: string;
  topic_order: number | null;
  modules: JoinedModuleRef | JoinedModuleRef[] | null;
}

interface DbJoinedTopicVideoRow extends TopicVideo {
  topics: JoinedTopicRef | JoinedTopicRef[] | null;
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] || null : val;
}

/**
 * Fetch all published topic videos grouped strictly by Course -> Module -> Topic.
 */
export async function fetchPublishedVideosHierarchy(): Promise<
  TopicVideoHierarchyCourse[]
> {
  const { data, error } = await supabase
    .from("topic_videos")
    .select(
      `${VIDEO_SELECT_COLUMNS}, topics(topic_id, topic_title, topic_order, modules(module_id, module_number, module_title, course_id, courses(course_id, course_code, course_name)))`
    )
    .eq("is_published", true)
    .order("video_order", { ascending: true });

  if (error) {
    console.error("Error fetching topic videos hierarchy:", error);
    throw error;
  }

  const rows = (data || []) as unknown as DbJoinedTopicVideoRow[];
  const courseMap = new Map<
    string,
    {
      courseId: string;
      courseCode: string;
      courseName: string;
      modules: Map<
        string,
        {
          moduleId: string;
          moduleNumber: number;
          moduleTitle: string;
          topics: Map<string, TopicVideoHierarchyTopic>;
        }
      >;
    }
  >();

  for (const row of rows) {
    if (row.is_published !== true || !isValidYouTubeId(row.youtube_id)) {
      continue;
    }

    const topicRef = unwrapSingle(row.topics);
    const moduleRef = unwrapSingle(topicRef?.modules);
    const courseRef = unwrapSingle(moduleRef?.courses);
    if (!topicRef || !moduleRef || !courseRef) continue;

    let courseEntry = courseMap.get(courseRef.course_id);
    if (!courseEntry) {
      courseEntry = {
        courseId: courseRef.course_id,
        courseCode: courseRef.course_code,
        courseName: courseRef.course_name,
        modules: new Map(),
      };
      courseMap.set(courseRef.course_id, courseEntry);
    }

    let moduleEntry = courseEntry.modules.get(moduleRef.module_id);
    if (!moduleEntry) {
      moduleEntry = {
        moduleId: moduleRef.module_id,
        moduleNumber: moduleRef.module_number ?? 1,
        moduleTitle: moduleRef.module_title,
        topics: new Map(),
      };
      courseEntry.modules.set(moduleRef.module_id, moduleEntry);
    }

    let topicEntry = moduleEntry.topics.get(topicRef.topic_id);
    if (!topicEntry) {
      topicEntry = {
        topicId: topicRef.topic_id,
        topicTitle: topicRef.topic_title,
        topicOrder: topicRef.topic_order ?? 1,
        videos: [],
      };
      moduleEntry.topics.set(topicRef.topic_id, topicEntry);
    }

    const cleanVideo: TopicVideo = {
      video_id: row.video_id,
      topic_id: row.topic_id,
      youtube_id: row.youtube_id.trim(),
      title: row.title,
      channel_name: row.channel_name,
      duration_seconds: row.duration_seconds,
      video_order: row.video_order,
      is_published: row.is_published,
    };
    topicEntry.videos.push(cleanVideo);
  }

  const courses: TopicVideoHierarchyCourse[] = [];
  for (const c of courseMap.values()) {
    const modulesList: TopicVideoHierarchyModule[] = [];
    let totalTopicsWithVideos = 0;
    let totalVideos = 0;

    for (const m of c.modules.values()) {
      const topicsList = Array.from(m.topics.values())
        .map((t) => {
          const sortedVideos = [...t.videos].sort(
            (a, b) => a.video_order - b.video_order
          );
          topicVideosCache.set(t.topicId, sortedVideos);
          totalVideos += sortedVideos.length;
          return { ...t, videos: sortedVideos };
        })
        .sort((a, b) => a.topicOrder - b.topicOrder);

      totalTopicsWithVideos += topicsList.length;
      modulesList.push({
        moduleId: m.moduleId,
        moduleNumber: m.moduleNumber,
        moduleTitle: m.moduleTitle,
        topics: topicsList,
      });
    }

    modulesList.sort((a, b) => a.moduleNumber - b.moduleNumber);

    courses.push({
      courseId: c.courseId,
      courseCode: c.courseCode,
      courseName: c.courseName,
      modules: modulesList,
      totalTopicsWithVideos,
      totalVideos,
    });
  }

  courses.sort((a, b) => a.courseCode.localeCompare(b.courseCode));
  return courses;
}

export interface CourseVideoSummary {
  courseId: string;
  courseCode: string;
  courseName: string;
  totalModules: number;
  totalTopics: number;
  totalVideos: number;
}

interface JoinedSummaryRow {
  video_id: string;
  topic_id: string;
  youtube_id: string;
  is_published: boolean;
  topics: {
    topic_id: string;
    module_id: string;
    modules: {
      module_id: string;
      course_id: string;
      courses: JoinedCourseRef | JoinedCourseRef[] | null;
    } | {
      module_id: string;
      course_id: string;
      courses: JoinedCourseRef | JoinedCourseRef[] | null;
    }[] | null;
  } | {
    topic_id: string;
    module_id: string;
    modules: {
      module_id: string;
      course_id: string;
      courses: JoinedCourseRef | JoinedCourseRef[] | null;
    } | {
      module_id: string;
      course_id: string;
      courses: JoinedCourseRef | JoinedCourseRef[] | null;
    }[] | null;
  }[] | null;
}

/**
 * Fetch summary cards for all courses that have at least one published topic video.
 * Aggregates published video counts through topics -> modules -> courses in a single query.
 */
export async function fetchCoursesWithVideoCounts(): Promise<CourseVideoSummary[]> {
  const { data, error } = await supabase
    .from("topic_videos")
    .select(
      "video_id, topic_id, youtube_id, is_published, topics(topic_id, module_id, modules(module_id, course_id, courses(course_id, course_code, course_name)))"
    )
    .eq("is_published", true);

  if (error) {
    console.error("Error fetching course video counts:", error);
    throw error;
  }

  const rows = (data || []) as unknown as JoinedSummaryRow[];
  const courseAcc = new Map<
    string,
    {
      courseId: string;
      courseCode: string;
      courseName: string;
      moduleIds: Set<string>;
      topicIds: Set<string>;
      totalVideos: number;
    }
  >();

  for (const row of rows) {
    if (row.is_published !== true || !isValidYouTubeId(row.youtube_id)) {
      continue;
    }
    const topicRef = unwrapSingle(row.topics);
    const moduleRef = unwrapSingle(topicRef?.modules);
    const courseRef = unwrapSingle(moduleRef?.courses);
    if (!topicRef || !moduleRef || !courseRef) continue;

    let entry = courseAcc.get(courseRef.course_id);
    if (!entry) {
      entry = {
        courseId: courseRef.course_id,
        courseCode: courseRef.course_code,
        courseName: courseRef.course_name,
        moduleIds: new Set(),
        topicIds: new Set(),
        totalVideos: 0,
      };
      courseAcc.set(courseRef.course_id, entry);
    }

    entry.moduleIds.add(moduleRef.module_id);
    entry.topicIds.add(topicRef.topic_id);
    entry.totalVideos += 1;
  }

  return Array.from(courseAcc.values())
    .filter((entry) => entry.totalVideos > 0)
    .map((entry) => ({
      courseId: entry.courseId,
      courseCode: entry.courseCode,
      courseName: entry.courseName,
      totalModules: entry.moduleIds.size,
      totalTopics: entry.topicIds.size,
      totalVideos: entry.totalVideos,
    }))
    .sort((a, b) => a.courseCode.localeCompare(b.courseCode));
}

interface DbCourseModuleTopicRow {
  module_id: string;
  module_number: number | null;
  module_title: string;
  course_id: string;
  topics: Array<{
    topic_id: string;
    topic_title: string;
    topic_order: number | null;
  }> | null;
}

/**
 * Fetch modules, topics, and published videos belonging exclusively to the given courseCode.
 * Returns null if the course does not exist; returns modules: [] if the course has 0 published videos.
 */
export async function fetchCourseVideoResources(
  courseCode: string
): Promise<TopicVideoHierarchyCourse | null> {
  const cleanCode = decodeURIComponent(courseCode || "").trim();
  if (!cleanCode) return null;

  const { data: dbCourse, error: courseErr } = await supabase
    .from("courses")
    .select("course_id, course_code, course_name")
    .ilike("course_code", cleanCode)
    .maybeSingle();

  if (courseErr) {
    console.error(`Error fetching course [${cleanCode}] for videos:`, courseErr);
    throw courseErr;
  }

  if (!dbCourse) {
    return null;
  }

  const { data: moduleRows, error: modErr } = await supabase
    .from("modules")
    .select("module_id, module_number, module_title, course_id, topics(topic_id, topic_title, topic_order)")
    .eq("course_id", dbCourse.course_id)
    .order("module_number", { ascending: true });

  if (modErr) {
    console.error(`Error fetching modules for course [${cleanCode}]:`, modErr);
    throw modErr;
  }

  const typedModules = (moduleRows || []) as unknown as DbCourseModuleTopicRow[];
  const allTopicIds = typedModules.flatMap((m) =>
    (m.topics || []).map((t) => t.topic_id)
  );

  const videosByTopic =
    allTopicIds.length > 0 ? await getVideosByTopics(allTopicIds) : {};

  const modules: TopicVideoHierarchyModule[] = [];
  let totalTopicsWithVideos = 0;
  let totalVideos = 0;

  for (const mod of typedModules) {
    const sortedTopics = [...(mod.topics || [])].sort(
      (a, b) => (a.topic_order ?? 0) - (b.topic_order ?? 0)
    );

    const topicsWithVideos: TopicVideoHierarchyTopic[] = [];
    for (let idx = 0; idx < sortedTopics.length; idx++) {
      const t = sortedTopics[idx];
      const videos = videosByTopic[t.topic_id] || [];
      if (videos.length === 0) continue;

      totalTopicsWithVideos += 1;
      totalVideos += videos.length;
      topicsWithVideos.push({
        topicId: t.topic_id,
        topicTitle: t.topic_title,
        topicOrder: t.topic_order ?? idx + 1,
        videos,
      });
    }

    if (topicsWithVideos.length > 0) {
      modules.push({
        moduleId: mod.module_id,
        moduleNumber: mod.module_number ?? 1,
        moduleTitle: mod.module_title,
        topics: topicsWithVideos,
      });
    }
  }

  return {
    courseId: dbCourse.course_id,
    courseCode: dbCourse.course_code,
    courseName: dbCourse.course_name,
    modules,
    totalTopicsWithVideos,
    totalVideos,
  };
}
