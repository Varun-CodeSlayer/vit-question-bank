"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import TopicVideoSection from "@/components/questions/videos/TopicVideoSection";
import {
  TopicVideoHierarchyCourse,
  fetchCourseVideoResources,
} from "@/lib/video-service";

export interface CourseVideosContentProps {
  courseCode: string;
}

export default function CourseVideosContent({
  courseCode,
}: CourseVideosContentProps) {
  const cleanCode = decodeURIComponent(courseCode || "").toUpperCase();

  const [course, setCourse] = useState<TopicVideoHierarchyCourse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const [openModules, setOpenModules] = useState<Set<string>>(new Set());
  const [expandedTopics, setExpandedTopics] = useState<Set<string>>(new Set());
  const [selectedVideoByTopic, setSelectedVideoByTopic] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    let ignore = false;

    async function loadCourseVideos() {
      try {
        const data = await fetchCourseVideoResources(cleanCode);
        if (ignore) return;
        if (!data) {
          setCourse(null);
          setNotFound(true);
          setError(null);
        } else {
          setCourse(data);
          setNotFound(false);
          setError(null);
          setOpenModules(new Set(data.modules.map((m) => m.moduleId)));

          // Support #topic=<topicId> hash deep link if provided
          if (typeof window !== "undefined") {
            const hashMatch = window.location.hash.match(/^#topic=(.+)$/);
            if (hashMatch) {
              const targetTopicId = decodeURIComponent(hashMatch[1]);
              const hasTopic = data.modules.some((m) =>
                m.topics.some((t) => t.topicId === targetTopicId)
              );
              if (hasTopic) {
                setExpandedTopics(new Set([targetTopicId]));
              }
            }
          }
        }
      } catch (err: unknown) {
        if (ignore) return;
        console.error(`Failed to load videos for ${cleanCode}:`, err);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load course video resources from database."
        );
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadCourseVideos();
    return () => {
      ignore = true;
    };
  }, [cleanCode, retryCount]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setNotFound(false);
    setRetryCount((c) => c + 1);
  };

  const toggleModule = (moduleId: string, topicIds: string[]) => {
    const isCurrentlyOpen = openModules.has(moduleId);
    if (isCurrentlyOpen) {
      // Collapsing a module cleans up any open topic video players inside it
      setExpandedTopics((prev) => {
        const next = new Set(prev);
        topicIds.forEach((tid) => next.delete(tid));
        return next;
      });
    }

    setOpenModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) {
        next.delete(moduleId);
      } else {
        next.add(moduleId);
      }
      return next;
    });
  };

  const allModulesOpen =
    Boolean(course) &&
    course!.modules.length > 0 &&
    openModules.size === course!.modules.length;

  const toggleAllModules = () => {
    if (!course) return;
    if (allModulesOpen) {
      setOpenModules(new Set());
      setExpandedTopics(new Set());
    } else {
      setOpenModules(new Set(course.modules.map((m) => m.moduleId)));
    }
  };

  const toggleTopic = (topicId: string) => {
    setExpandedTopics((prev) => {
      const next = new Set(prev);
      if (next.has(topicId)) {
        next.delete(topicId);
      } else {
        next.add(topicId);
      }
      return next;
    });
  };

  const handleSelectVideo = (topicId: string, videoId: string) => {
    setSelectedVideoByTopic((prev) => ({
      ...prev,
      [topicId]: videoId,
    }));
  };

  return (
    <div className="practice-page course-bank">
      <div className="ambient" aria-hidden="true">
        <div className="ambient__blob ambient__blob--blue"></div>
        <div className="ambient__blob ambient__blob--violet"></div>
      </div>

      <div className="practice-layer">
        <Navbar />

        <main className="wrap" id="main-content">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <Link href="/videos">Videos</Link>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m9 18 6-6-6-6" />
            </svg>
            <span aria-current="page">{course?.courseCode || cleanCode}</span>
          </nav>

          {loading ? (
            <div className="videos-course-loading" style={{ marginTop: "28px", marginBottom: "80px" }}>
              <div className="tv-skel-line" style={{ width: "110px", height: "26px" }} />
              <div className="tv-skel-line" style={{ width: "55%", height: "42px", marginTop: "14px" }} />
              <div className="tv-skel-line" style={{ width: "35%", height: "18px", marginTop: "12px" }} />
              <div className="videos-course-card" style={{ marginTop: "28px" }}>
                <div className="tv-skel-line" style={{ width: "100%", height: "64px" }} />
                <div className="tv-skel-line" style={{ width: "100%", height: "64px", marginTop: "12px" }} />
                <div className="tv-skel-line" style={{ width: "100%", height: "64px", marginTop: "12px" }} />
              </div>
            </div>
          ) : notFound ? (
            <div className="empty" style={{ margin: "40px 0 80px" }}>
              <div className="oc">
                <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 8v4" />
                  <path d="M12 16h.01" />
                </svg>
              </div>
              <h3>Course not found</h3>
              <p>
                No course matching code <strong>{cleanCode}</strong> was found.
              </p>
              <div className="btns">
                <Link href="/videos" className="btn accent">
                  Back to Videos
                </Link>
                <Link href="/practice" className="btn">
                  Browse Practice Questions
                </Link>
              </div>
            </div>
          ) : error || !course ? (
            <div className="empty" style={{ margin: "40px 0 80px" }}>
              <div className="oc">
                <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path d="m15 9-6 6" />
                  <path d="m9 9 6 6" />
                </svg>
              </div>
              <h3>Unable to load course videos</h3>
              <p>{error || "An unexpected error occurred."}</p>
              <div className="btns">
                <button type="button" className="btn accent" onClick={handleRetry}>
                  Try again
                </button>
                <Link href="/videos" className="btn">
                  Back to Videos
                </Link>
              </div>
            </div>
          ) : (
            <>
              <section className="head" style={{ paddingBottom: "28px" }}>
                <div className="head-main">
                  <span className="tag code" style={{ alignSelf: "flex-start" }}>
                    {course.courseCode}
                  </span>
                  <h1>{course.courseName}</h1>
                  <div className="meta">
                    <span className="m">
                      <svg className="ic s" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                        <rect x="2" y="6" width="14" height="12" rx="2" />
                      </svg>
                      {course.totalVideos}{" "}
                      {course.totalVideos === 1 ? "published video" : "published videos"}
                    </span>
                    <span className="m">
                      {course.modules.length}{" "}
                      {course.modules.length === 1 ? "module" : "modules"} ·{" "}
                      {course.totalTopicsWithVideos}{" "}
                      {course.totalTopicsWithVideos === 1 ? "topic" : "topics"}
                    </span>
                  </div>
                </div>

                <div className="videos-course-actions">
                  <Link href="/videos" className="btn">
                    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M19 12H5" />
                      <path d="m12 19-7-7 7-7" />
                    </svg>
                    Back to Videos
                  </Link>
                  <Link
                    href={`/practice/${encodeURIComponent(course.courseCode)}`}
                    className="btn accent"
                  >
                    <span>Practice Questions</span>
                    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M5 12h14" />
                      <path d="m12 5 7 7-7 7" />
                    </svg>
                  </Link>
                </div>
              </section>

              {course.modules.length === 0 ? (
                <div className="empty" style={{ margin: "20px 0 80px" }}>
                  <div className="oc">
                    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                      <rect x="2" y="6" width="14" height="12" rx="2" />
                    </svg>
                  </div>
                  <h3>No published videos for {course.courseCode} yet</h3>
                  <p>
                    Topic-wise YouTube explanations for {course.courseName} have not been published yet.
                  </p>
                  <div className="btns">
                    <Link href="/videos" className="btn">
                      Back to Videos
                    </Link>
                    <Link
                      href={`/practice/${encodeURIComponent(course.courseCode)}`}
                      className="btn accent"
                    >
                      Open Course Practice
                    </Link>
                  </div>
                </div>
              ) : (
                <section style={{ marginBottom: "72px" }} aria-label="Course modules and topic videos">
                  <div className="sec-h" style={{ marginTop: "8px" }}>
                    <h2>Course Modules</h2>
                    {course.modules.length > 1 && (
                      <button
                        className="link"
                        type="button"
                        onClick={toggleAllModules}
                        style={{ background: "none", border: 0, cursor: "pointer" }}
                      >
                        {allModulesOpen ? "Collapse all" : "Expand all"}
                        <svg className="ic s" viewBox="0 0 24 24" aria-hidden="true">
                          {allModulesOpen ? (
                            <path d="m18 15-6-6-6 6" />
                          ) : (
                            <path d="m6 9 6 6 6-6" />
                          )}
                        </svg>
                      </button>
                    )}
                  </div>

                  <div className="videos-modules-stack">
                    {course.modules.map((mod) => {
                      const isModOpen = openModules.has(mod.moduleId);
                      const modTopicIds = mod.topics.map((t) => t.topicId);

                      return (
                        <section
                          key={mod.moduleId}
                          className={`videos-module-block ${isModOpen ? "is-open" : ""}`}
                          aria-label={`Module ${mod.moduleNumber}: ${mod.moduleTitle}`}
                        >
                          <button
                            type="button"
                            className="videos-module-head videos-module-toggle"
                            onClick={() => toggleModule(mod.moduleId, modTopicIds)}
                            aria-expanded={isModOpen}
                            aria-controls={`course-videos-mod-${mod.moduleId}`}
                          >
                            <span className="mnum">
                              {String(mod.moduleNumber).padStart(2, "0")}
                            </span>
                            <h3>{mod.moduleTitle}</h3>
                            <span className="videos-module-count">
                              {mod.topics.length}{" "}
                              {mod.topics.length === 1 ? "topic" : "topics"}
                            </span>
                            <span className="tgl" aria-hidden="true">
                              <svg className="ic" viewBox="0 0 24 24">
                                <path d="m6 9 6 6 6-6" />
                              </svg>
                            </span>
                          </button>

                          {isModOpen && (
                            <div
                              id={`course-videos-mod-${mod.moduleId}`}
                              className="videos-topics-list"
                              style={{ marginTop: "14px" }}
                            >
                              {mod.topics.map((topic) => {
                                if (topic.videos.length === 0) return null;
                                const isOpen = expandedTopics.has(topic.topicId);
                                const topicDisplayIdx = `${mod.moduleNumber}.${topic.topicOrder}`;

                                return (
                                  <div
                                    key={topic.topicId}
                                    className={`topic-item ${isOpen ? "video-open" : ""}`}
                                  >
                                    <div className="videos-topic-bar">
                                      <button
                                        type="button"
                                        className="videos-topic-trigger"
                                        onClick={() => toggleTopic(topic.topicId)}
                                        aria-expanded={isOpen}
                                        aria-controls={`videos-topic-panel-${topic.topicId}`}
                                      >
                                        <span className="ix">{topicDisplayIdx}</span>
                                        <span className="tt">{topic.topicTitle}</span>
                                        <span className="tv-count-pill">
                                          {topic.videos.length}{" "}
                                          {topic.videos.length === 1 ? "video" : "videos"}
                                        </span>
                                        <svg
                                          className={`ic s videos-topic-chev ${isOpen ? "open" : ""}`}
                                          viewBox="0 0 24 24"
                                          aria-hidden="true"
                                        >
                                          <path d="m6 9 6 6 6-6" />
                                        </svg>
                                      </button>
                                    </div>

                                    {isOpen && (
                                      <div
                                        id={`videos-topic-panel-${topic.topicId}`}
                                        className="topic-inline-videos"
                                      >
                                        <TopicVideoSection
                                          topicId={topic.topicId}
                                          videos={topic.videos}
                                          selectedVideoId={
                                            selectedVideoByTopic[topic.topicId] || null
                                          }
                                          onSelectVideo={handleSelectVideo}
                                          collapsible={false}
                                          defaultOpen={true}
                                          variant="inline"
                                        />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </section>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </main>

        <Footer showCreator={false} />
      </div>
    </div>
  );
}
