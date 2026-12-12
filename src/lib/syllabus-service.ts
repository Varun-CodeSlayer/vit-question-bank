import { supabase } from "@/lib/supabase";
import {
  extractGoogleDriveFileId,
  getGoogleDriveEmbedUrl,
  getGoogleDriveViewUrl,
  getGoogleDriveDownloadUrl,
  sanitizePostgrestSearch,
} from "@/lib/paper-service";

export interface SyllabusItem {
  courseId: string;
  courseName: string;
  courseCode: string;
  syllabusUrl: string | null;
  driveFileId: string | null;
  embedUrl: string | null;
  viewUrl: string | null;
  downloadUrl: string | null;
  hasSyllabus: boolean;
}

export interface DbCourseRow {
  course_id: string;
  course_name: string;
  course_code: string;
  syllabus_url?: string | null;
}

/**
 * Maps a raw course row from Supabase to a structured SyllabusItem
 */
export function mapDbCourseToSyllabus(row: DbCourseRow): SyllabusItem {
  const rawUrl = row.syllabus_url?.trim() || null;
  const driveFileId = extractGoogleDriveFileId(rawUrl);
  const embedUrl = getGoogleDriveEmbedUrl(rawUrl);
  const viewUrl = getGoogleDriveViewUrl(rawUrl);
  const downloadUrl = getGoogleDriveDownloadUrl(rawUrl);
  const hasSyllabus = Boolean(rawUrl && (driveFileId || rawUrl.startsWith("http")));

  return {
    courseId: row.course_id,
    courseName: row.course_name,
    courseCode: row.course_code,
    syllabusUrl: rawUrl,
    driveFileId,
    embedUrl,
    viewUrl,
    downloadUrl,
    hasSyllabus,
  };
}

export interface FetchSyllabiParams {
  page?: number;
  pageSize?: number;
  search?: string;
}

export interface PaginatedSyllabiResult {
  items: SyllabusItem[];
  totalCount: number;
}

export interface SyllabusStats {
  totalCourses: number;
  availableCount: number;
  pendingCount: number;
}

/**
 * Fetch lightweight syllabus stats for hero counters
 */
export async function fetchSyllabusStats(): Promise<SyllabusStats> {
  const { data, error } = await supabase.from("courses").select("syllabus_url");

  if (error) {
    console.error("Error fetching syllabus stats:", error);
    throw error;
  }

  const rows = data ?? [];
  const totalCourses = rows.length;
  const availableCount = rows.filter((row) => {
    const rawUrl = row.syllabus_url?.trim() || null;
    if (!rawUrl) return false;
    return Boolean(extractGoogleDriveFileId(rawUrl) || rawUrl.startsWith("http"));
  }).length;

  return {
    totalCourses,
    availableCount,
    pendingCount: totalCourses - availableCount,
  };
}

/**
 * Fetch paginated course syllabi from Supabase using .range() with server-side search
 */
export async function fetchSyllabiPaginated(
  params: FetchSyllabiParams = {}
): Promise<PaginatedSyllabiResult> {
  const page = Math.max(0, params.page ?? 0);
  const pageSize = Math.max(1, params.pageSize ?? 10);
  const from = page * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("courses")
    .select("course_id, course_name, course_code, syllabus_url", { count: "exact" });

  const searchTerm = params.search ? sanitizePostgrestSearch(params.search) : "";
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    query = query.or(`course_code.ilike.${pattern},course_name.ilike.${pattern}`);
  }

  const { data, error, count } = await query
    .order("course_code", { ascending: true })
    .order("course_id", { ascending: true })
    .range(from, to);

  if (error) {
    console.error("Error fetching paginated courses for syllabus:", error);
    throw error;
  }

  return {
    items: ((data as DbCourseRow[]) ?? []).map(mapDbCourseToSyllabus),
    totalCount: count ?? 0,
  };
}

/**
 * Fetch all courses with syllabus information from Supabase, ordered alphabetically by course code.
 */
export async function fetchAllSyllabi(): Promise<SyllabusItem[]> {
  const { data, error } = await supabase
    .from("courses")
    .select("course_id, course_name, course_code, syllabus_url")
    .order("course_code", { ascending: true })
    .order("course_id", { ascending: true });

  if (error) {
    console.error("Error fetching courses for syllabus:", error);
    throw error;
  }

  if (!data) return [];
  return (data as DbCourseRow[]).map(mapDbCourseToSyllabus);
}

/**
 * Fetch a single course's syllabus information by courseCode (or fallback to courseId).
 */
export async function fetchSyllabusByCourseCode(
  courseCodeOrId: string
): Promise<SyllabusItem | null> {
  const cleanParam = (courseCodeOrId || "").trim();
  if (!cleanParam) return null;

  // 1. Try matching course_code case-insensitively
  const { data: byCode, error: codeErr } = await supabase
    .from("courses")
    .select("course_id, course_name, course_code, syllabus_url")
    .ilike("course_code", cleanParam)
    .maybeSingle();

  if (codeErr) {
    console.error(`Error fetching syllabus for course_code [${cleanParam}]:`, codeErr);
  }

  if (byCode) {
    return mapDbCourseToSyllabus(byCode as DbCourseRow);
  }

  // 2. Fallback: try matching course_id
  const { data: byId, error: idErr } = await supabase
    .from("courses")
    .select("course_id, course_name, course_code, syllabus_url")
    .eq("course_id", cleanParam)
    .maybeSingle();

  if (idErr) {
    console.error(`Error fetching syllabus for course_id [${cleanParam}]:`, idErr);
  }

  if (byId) {
    return mapDbCourseToSyllabus(byId as DbCourseRow);
  }

  return null;
}

