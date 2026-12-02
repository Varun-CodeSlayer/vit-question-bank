"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import {
  CourseVideoSummary,
  fetchCoursesWithVideoCounts,
} from "@/lib/video-service";

export default function VideosListingContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || searchParams.get("course") || "";
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [courses, setCourses] = useState<CourseVideoSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState(initialQuery);

  useEffect(() => {
    let ignore = false;

    async function loadCourses() {
      try {
        const data = await fetchCoursesWithVideoCounts();
        if (ignore) return;
        setCourses(data);
        setError(null);
      } catch (err: unknown) {
        if (ignore) return;
        console.error("Failed to fetch courses with videos:", err);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to load video resources from database."
        );
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadCourses();
    return () => {
      ignore = true;
    };
  }, [retryCount]);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    setRetryCount((c) => c + 1);
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    searchInputRef.current?.focus();
  };

  // Search exclusively by courseCode and courseName (partial, case-insensitive)
  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return courses;

    return courses.filter(
      (course) =>
        course.courseCode.toLowerCase().includes(q) ||
        course.courseName.toLowerCase().includes(q)
    );
  }, [courses, searchQuery]);

  const totalTopicsCount = useMemo(
    () => courses.reduce((acc, c) => acc + c.totalTopics, 0),
    [courses]
  );

  const totalVideosCount = useMemo(
    () => courses.reduce((acc, c) => acc + c.totalVideos, 0),
    [courses]
  );

  return (
    <div className="practice-page syllabus-page">
      <div className="ambient" aria-hidden="true">
        <div className="ambient__blob ambient__blob--blue"></div>
        <div className="ambient__blob ambient__blob--violet"></div>
      </div>

      <div className="practice-layer">
        <Navbar />

        <main className="papers-main syllabus-main" id="main-content">
          <section className="hero-practice" aria-labelledby="videosHeroTitle">
            <div className="hero__message">
              <h1 className="hero__title" id="videosHeroTitle">
                Topic-Wise <span className="grad">Video Resources</span>.
              </h1>
              <p className="hero__lede">
                Search for a course to explore curated YouTube explanations organized by module and topic.
              </p>
            </div>

            <div className="stats">
              <div className="stat">
                <span className="stat__value grad">{loading ? "..." : courses.length}</span>
                <span className="stat__label">{courses.length === 1 ? "COURSE" : "COURSES"}</span>
              </div>
              <span className="dot" aria-hidden="true"></span>
              <div className="stat">
                <span className="stat__value grad">{loading ? "..." : totalTopicsCount}</span>
                <span className="stat__label">{totalTopicsCount === 1 ? "TOPIC" : "TOPICS"}</span>
              </div>
              <span className="dot" aria-hidden="true"></span>
              <div className="stat">
                <span className="stat__value grad">{loading ? "..." : totalVideosCount}</span>
                <span className="stat__label">{totalVideosCount === 1 ? "VIDEO" : "VIDEOS"}</span>
              </div>
            </div>
          </section>

          {/* Unified Course Search Bar */}
          <section className="papers-controls-section" aria-label="Course Video Search">
            <div className="papers-controls-card">
              <div className="search-practice">
                <div className="search__surface">
                  <svg className="i" aria-hidden="true" viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                  </svg>
                  <input
                    ref={searchInputRef}
                    id="videosCourseSearchInput"
                    className="search__input"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search by course code or course name..."
                    aria-label="Search courses by code or name"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={handleClearSearch}
                      title="Clear search"
                      aria-label="Clear course search"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        stroke="currentColor"
                        fill="none"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {loading ? (
            <section className="papers-grid" aria-busy="true" aria-label="Loading courses">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="paper-card-skeleton">
                  <div className="skeleton-bar" style={{ width: "92px", height: "24px", borderRadius: "8px" }} />
                  <div className="skeleton-bar" style={{ width: "80%", height: "26px", marginTop: "16px", borderRadius: "8px" }} />
                  <div className="skeleton-bar" style={{ width: "55%", height: "16px", marginTop: "14px", borderRadius: "6px" }} />
                </div>
              ))}
            </section>
          ) : error ? (
            <div className="papers-empty-state">
              <div className="empty-icon">
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
              </div>
              <h3>Unable to load courses</h3>
              <p>{error}</p>
              <button
                type="button"
                className="paper-btn paper-btn--primary"
                onClick={handleRetry}
                style={{ marginTop: "16px" }}
              >
                Try again
              </button>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="papers-empty-state">
              <div className="empty-icon">
                <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                  <rect x="2" y="6" width="14" height="12" rx="2" />
                </svg>
              </div>
              <h3>
                {courses.length === 0
                  ? "No topic videos published yet"
                  : "No matching courses found"}
              </h3>
              <p>
                {courses.length === 0
                  ? "Courses with curated topic-wise YouTube explanations will appear here once videos are published."
                  : `No courses with published videos match "${searchQuery.trim()}".`}
              </p>
              {searchQuery ? (
                <button
                  type="button"
                  className="paper-btn paper-btn--primary"
                  onClick={handleClearSearch}
                  style={{ marginTop: "16px" }}
                >
                  Clear search
                </button>
              ) : (
                <Link
                  href="/practice"
                  className="paper-btn paper-btn--primary"
                  style={{ marginTop: "16px" }}
                >
                  Browse Practice Questions
                </Link>
              )}
            </div>
          ) : (
            <>
              <div className="videos-results-bar">
                <span>
                  Showing <strong>{filteredCourses.length}</strong>{" "}
                  {filteredCourses.length === 1 ? "course" : "courses"}
                  {searchQuery.trim() ? ` matching "${searchQuery.trim()}"` : ""}
                </span>
              </div>

              <section className="papers-grid" aria-label="Courses with published videos">
                {filteredCourses.map((course) => (
                  <Link
                    key={course.courseId}
                    href={`/videos/${encodeURIComponent(course.courseCode)}`}
                    className="paper-card syllabus-card video-course-card"
                  >
                    <div className="paper-card__header">
                      <div className="paper-card__tags">
                        <span className="paper-card__code">{course.courseCode}</span>
                      </div>
                    </div>

                    <div className="paper-card__body">
                      <h2 className="paper-card__title" title={course.courseName}>
                        {course.courseName}
                      </h2>

                      <div className="paper-card__meta">
                        <span className="paper-card__meta-item">
                          <svg
                            className="i"
                            viewBox="0 0 24 24"
                            width="15"
                            height="15"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5" />
                            <rect x="2" y="6" width="14" height="12" rx="2" />
                          </svg>
                          <span>
                            {course.totalVideos}{" "}
                            {course.totalVideos === 1 ? "total video" : "total videos"}
                          </span>
                        </span>
                      </div>
                    </div>

                    <div
                      className="video-course-card__footer"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                      }}
                    >
                      <span>Explore topic videos</span>
                      <svg
                        className="i"
                        viewBox="0 0 24 24"
                        width="16"
                        height="16"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M5 12h14" />
                        <path d="m12 5 7 7-7 7" />
                      </svg>
                    </div>
                  </Link>
                ))}
              </section>
            </>
          )}
        </main>

        <Footer showCreator={false} />
      </div>
    </div>
  );
}
