"use client";

import React, { useState, useMemo, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import CourseOverview from "@/components/questions/CourseOverview";
import QuestionFilters from "@/components/questions/QuestionFilters";
import ModuleExplorer from "@/components/questions/ModuleExplorer";
import QuestionList from "@/components/questions/QuestionList";
import TopicVideoSection from "@/components/questions/videos/TopicVideoSection";
import {
  COURSE,
  MODULES,
  QUESTIONS,
  TOPICS,
  FACETS,
  CourseInfo,
  Module,
  Question,
  TopicMapEntry,
  isQuestionMatching,
} from "@/lib/question-data";
import {
  fetchCoursePracticeData,
  CoursePracticeData,
} from "@/lib/course-service";
import {
  TopicVideo,
  getPublishedVideosByTopic,
  getVideosByTopics,
  clearTopicVideosCache,
} from "@/lib/video-service";

export interface CoursePracticeContentProps {
  initialCourseCode?: string;
  initialData?: CoursePracticeData | null;
}

export default function CoursePracticeContent({
  initialCourseCode,
  initialData,
}: CoursePracticeContentProps) {
  const rawCode = initialCourseCode || COURSE.code;
  const courseCode = decodeURIComponent(rawCode).toUpperCase();

  // Data states
  const [course, setCourse] = useState<CourseInfo>(
    initialData?.course || {
      ...COURSE,
      code: courseCode,
    }
  );
  const [modules, setModules] = useState<Module[]>(
    initialData?.modules || MODULES
  );
  const [questions, setQuestions] = useState<Question[]>(
    initialData?.questions || QUESTIONS
  );
  const [topicsMap, setTopicsMap] = useState<Record<string, TopicMapEntry>>(
    initialData?.topicsMap || TOPICS
  );
  const [topicIndexMap, setTopicIndexMap] = useState<Record<string, string>>(
    initialData?.topicIndexMap || {}
  );
  const [isLive, setIsLive] = useState<boolean>(!!initialData);
  const [loading, setLoading] = useState<boolean>(!initialData);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [retryCount, setRetryCount] = useState(0);

  // Fetch course data from Supabase if not provided upfront
  useEffect(() => {
    if (initialData) return;
    let ignore = false;

    async function loadData() {
      try {
        const res = await fetchCoursePracticeData(courseCode);
        if (ignore) return;
        if (res) {
          setCourse(res.course);
          setModules(res.modules);
          setQuestions(res.questions);
          setTopicsMap(res.topicsMap);
          setTopicIndexMap(res.topicIndexMap);
          setIsLive(true);
          setNotFound(false);
          setError(null);
        } else {
          setNotFound(true);
        }
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Failed to load course practice data:", err);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load course questions from database"
        );
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => {
      ignore = true;
    };
  }, [courseCode, initialData, retryCount]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    setRetryCount((c) => c + 1);
  };

  // Interactive filters & topic mode states
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilters, setActiveFilters] = useState<Record<string, Set<string>>>(
    () => Object.fromEntries(FACETS.map((f) => [f.k, new Set()]))
  );

  // Sync hash with active topic
  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash;
      const match = hash.match(/^#topic=(.+)$/);
      if (match) {
        const decodedTopic = decodeURIComponent(match[1]);
        if (topicsMap[decodedTopic]) {
          setActiveTopicId(topicsMap[decodedTopic].id);
          return;
        }
      }
      setActiveTopicId(null);
    };

    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, [topicsMap]);

  const handleSelectTopic = useCallback((topicId: string) => {
    window.location.hash = `topic=${encodeURIComponent(topicId)}`;
    setActiveTopicId(topicId);
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, []);

  const handleBackToOverview = useCallback(() => {
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search
      );
    }
    setActiveTopicId(null);
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, []);

  const handleFilterChange = useCallback(
    (key: string, value: string, checked: boolean) => {
      setActiveFilters((prev) => {
        const nextSet = new Set(prev[key] || []);
        if (checked) {
          nextSet.add(value);
        } else {
          nextSet.delete(value);
        }
        return {
          ...prev,
          [key]: nextSet,
        };
      });
    },
    []
  );

  const handleClearFilters = useCallback(() => {
    setActiveFilters(
      Object.fromEntries(FACETS.map((f) => [f.k, new Set()]))
    );
  }, []);

  const handleResetSearch = useCallback(() => {
    setSearchQuery("");
  }, []);

  // Topic video resources state (keyed strictly by topic_id)
  const [videosByTopic, setVideosByTopic] = useState<Record<string, TopicVideo[]>>({});
  const [videoErrorsByTopic, setVideoErrorsByTopic] = useState<Record<string, string | null>>({});
  const [selectedVideoByTopic, setSelectedVideoByTopic] = useState<Record<string, string>>({});
  const fetchedOrLoadingVideoTopicsRef = useRef<Set<string>>(new Set());

  const handleLoadModuleVideos = useCallback(
    async (topicIds: string[]) => {
      if (!isLive || topicIds.length === 0) return;
      const toFetch = Array.from(
        new Set(topicIds.map((id) => id.trim()).filter(Boolean))
      ).filter((id) => !fetchedOrLoadingVideoTopicsRef.current.has(id));

      if (toFetch.length === 0) return;
      toFetch.forEach((id) => fetchedOrLoadingVideoTopicsRef.current.add(id));

      try {
        const grouped = await getVideosByTopics(toFetch);
        setVideosByTopic((prev) => ({ ...prev, ...grouped }));
        setVideoErrorsByTopic((prev) => {
          const next = { ...prev };
          toFetch.forEach((id) => {
            delete next[id];
          });
          return next;
        });
      } catch (err: unknown) {
        toFetch.forEach((id) => fetchedOrLoadingVideoTopicsRef.current.delete(id));
        const message =
          err instanceof Error ? err.message : "Failed to load topic videos";
        setVideoErrorsByTopic((prev) => {
          const next = { ...prev };
          toFetch.forEach((id) => {
            next[id] = message;
          });
          return next;
        });
      }
    },
    [isLive]
  );

  const handleSelectVideoForTopic = useCallback(
    (topicId: string, videoId: string) => {
      setSelectedVideoByTopic((prev) => ({
        ...prev,
        [topicId]: videoId,
      }));
    },
    []
  );

  const handleRetryTopicVideos = useCallback(async (topicId: string) => {
    clearTopicVideosCache(topicId);
    fetchedOrLoadingVideoTopicsRef.current.add(topicId);
    setVideoErrorsByTopic((prev) => {
      const next = { ...prev };
      delete next[topicId];
      return next;
    });

    try {
      const videos = await getPublishedVideosByTopic(topicId, {
        forceRefresh: true,
      });
      setVideosByTopic((prev) => ({
        ...prev,
        [topicId]: videos,
      }));
    } catch (err: unknown) {
      fetchedOrLoadingVideoTopicsRef.current.delete(topicId);
      setVideoErrorsByTopic((prev) => ({
        ...prev,
        [topicId]:
          err instanceof Error ? err.message : "Failed to load topic videos",
      }));
    }
  }, []);

  // Filtered questions based on search & filters
  const allFilteredQuestions = useMemo(() => {
    return questions.filter((q) =>
      isQuestionMatching(q, searchQuery, activeFilters, undefined, topicsMap)
    );
  }, [questions, searchQuery, activeFilters, topicsMap]);

  const activeTopic = activeTopicId ? topicsMap[activeTopicId] || null : null;
  const isTopicMode = !!activeTopic;

  // Lazily fetch published videos for the active topic if not yet cached
  useEffect(() => {
    if (!activeTopicId || !isLive) return;
    if (fetchedOrLoadingVideoTopicsRef.current.has(activeTopicId)) return;

    let ignore = false;
    const topicIdToLoad = activeTopicId;
    fetchedOrLoadingVideoTopicsRef.current.add(topicIdToLoad);

    async function loadTopicVideos() {
      try {
        const videos = await getPublishedVideosByTopic(topicIdToLoad);
        if (ignore) {
          fetchedOrLoadingVideoTopicsRef.current.delete(topicIdToLoad);
          return;
        }
        setVideosByTopic((prev) => ({
          ...prev,
          [topicIdToLoad]: videos,
        }));
      } catch (err: unknown) {
        fetchedOrLoadingVideoTopicsRef.current.delete(topicIdToLoad);
        if (ignore) return;
        setVideoErrorsByTopic((prev) => ({
          ...prev,
          [topicIdToLoad]:
            err instanceof Error ? err.message : "Failed to load topic videos",
        }));
      }
    }

    loadTopicVideos();
    return () => {
      ignore = true;
    };
  }, [activeTopicId, isLive]);

  const isActiveTopicVideosLoading = Boolean(
    activeTopic &&
      isLive &&
      !(activeTopic.id in videosByTopic) &&
      !(activeTopic.id in videoErrorsByTopic)
  );

  const topicFilteredQuestions = useMemo(() => {
    if (!activeTopicId) return [];
    return allFilteredQuestions.filter((q) => q.t === activeTopicId);
  }, [allFilteredQuestions, activeTopicId]);

  const hasActiveFilters = useMemo(() => {
    const hasFacet = Object.values(activeFilters).some(
      (s) => s && s.size > 0
    );
    return hasFacet || searchQuery.trim().length > 0;
  }, [activeFilters, searchQuery]);

  // Loading view
  if (loading) {
    return (
      <div className="course-bank">
        <Navbar />
        <main className="wrap" id="app">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <Link href="/practice">Practice Questions</Link>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <span aria-current="page">{courseCode}</span>
          </nav>

          <div
            className="empty"
            style={{ minHeight: "360px", display: "flex", flexDirection: "column", justifyContent: "center" }}
          >
            <div className="oc" style={{ animation: "pulse 1.5s infinite" }}>
              <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </div>
            <h3>Loading course question bank...</h3>
            <p>Fetching syllabus and past-year questions for {courseCode} from Supabase.</p>
          </div>
        </main>
        <Footer showCreator={false} />
      </div>
    );
  }

  // Not found in Supabase view
  if (notFound) {
    return (
      <div className="course-bank">
        <Navbar />
        <main className="wrap" id="app">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <Link href="/practice">Practice Questions</Link>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <span aria-current="page">{courseCode}</span>
          </nav>

          <div className="empty" style={{ margin: "40px 0 80px" }}>
            <div className="oc">
              <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4" />
                <path d="M12 16h.01" />
              </svg>
            </div>
            <h3>Course not found in database</h3>
            <p>
              Course code <strong>{courseCode}</strong> is not yet indexed in Supabase.
              Available course: <strong>BACSE201</strong> (Models of Computation).
            </p>
            <div className="btns">
              <Link href="/practice" className="btn accent">
                Browse available courses
              </Link>
              <Link href="/practice/BACSE201" className="btn">
                Open BACSE201 Question Bank
              </Link>
            </div>
          </div>
        </main>
        <Footer showCreator={false} />
      </div>
    );
  }

  // Database error view
  if (error) {
    return (
      <div className="course-bank">
        <Navbar />
        <main className="wrap" id="app">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <Link href="/practice">Practice Questions</Link>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <span aria-current="page">{courseCode}</span>
          </nav>

          <div className="empty" style={{ margin: "40px 0 80px" }}>
            <div className="oc">
              <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <path d="m15 9-6 6" />
                <path d="m9 9 6 6" />
              </svg>
            </div>
            <h3>Unable to load questions</h3>
            <p>{error}</p>
            <div className="btns">
              <button type="button" className="btn accent" onClick={handleRetry}>
                Try again
              </button>
              <Link href="/practice" className="btn">
                Return to courses
              </Link>
            </div>
          </div>
        </main>
        <Footer showCreator={false} />
      </div>
    );
  }

  return (
    <div className="course-bank">
      <Navbar />

      <main className="wrap" id="app">
        <CourseOverview
          course={course}
          questions={questions}
          modules={modules}
          viewMode={isTopicMode ? "topic" : "overview"}
          activeTopic={activeTopic}
          onBackToOverview={handleBackToOverview}
          isLive={isLive}
        />

        <QuestionFilters
          questions={questions}
          activeFilters={activeFilters}
          onFilterChange={handleFilterChange}
          onClearFilters={handleClearFilters}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          totalMatches={allFilteredQuestions.length}
          topicsMap={topicsMap}
        />

        <div className="cols no-side">
          <div className="main-col" id="mainCol">
            {isTopicMode && activeTopic ? (
              <>
                <TopicVideoSection
                  key={activeTopic.id}
                  topicId={activeTopic.id}
                  videos={videosByTopic[activeTopic.id] || []}
                  loading={isActiveTopicVideosLoading}
                  error={videoErrorsByTopic[activeTopic.id] || null}
                  onRetry={() => handleRetryTopicVideos(activeTopic.id)}
                  selectedVideoId={selectedVideoByTopic[activeTopic.id] || null}
                  onSelectVideo={handleSelectVideoForTopic}
                  collapsible={true}
                  defaultOpen={true}
                  variant="panel"
                />
                <QuestionList
                  questions={topicFilteredQuestions}
                  onClearFilters={handleClearFilters}
                  onResetSearch={handleResetSearch}
                  isLive={isLive}
                />
              </>
            ) : hasActiveFilters && allFilteredQuestions.length === 0 ? (
              <div className="empty">
                <div className="oc">
                  <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                </div>
                <h3>No questions match these filters</h3>
                <p>
                  Try removing a filter or searching for a different topic. Your
                  syllabus modules and topics are unchanged.
                </p>
                <div className="btns">
                  <button
                    className="btn accent"
                    type="button"
                    onClick={handleClearFilters}
                  >
                    Clear all filters
                  </button>
                  <button
                    className="btn"
                    type="button"
                    onClick={handleResetSearch}
                  >
                    Reset search
                  </button>
                </div>
              </div>
            ) : (
              <ModuleExplorer
                modules={modules}
                questions={questions}
                filteredQuestions={allFilteredQuestions}
                hasActiveFilters={hasActiveFilters}
                onSelectTopic={handleSelectTopic}
                topicIndexMap={topicIndexMap}
                isLive={isLive}
                videosByTopic={videosByTopic}
                selectedVideoByTopic={selectedVideoByTopic}
                onLoadModuleVideos={handleLoadModuleVideos}
                onSelectVideo={handleSelectVideoForTopic}
              />
            )}
          </div>
        </div>
      </main>

      <Footer showCreator={false} />
    </div>
  );
}
