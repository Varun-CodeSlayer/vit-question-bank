"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import PaperCard from "@/components/papers/PaperCard";
import {
  fetchPapersPaginated,
  fetchPaperFilterOptions,
  PaperFilterOptions,
  PaperItem,
} from "@/lib/paper-service";

const PAGE_SIZE = 10;

export default function PapersListingContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Data fetching & pagination state
  const [papers, setPapers] = useState<PaperItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [page, setPage] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  // Filter dropdown options & hero stats
  const [filterOptions, setFilterOptions] = useState<PaperFilterOptions>({
    totalPapers: 0,
    courses: [],
    semesters: [],
    examTypes: ["CAT-1", "CAT-2", "FAT"],
    academicYears: [],
  });
  const [filterOptionsLoading, setFilterOptionsLoading] = useState<boolean>(true);

  // Unavailable download modal state
  const [unavailableModalPaper, setUnavailableModalPaper] = useState<PaperItem | null>(null);

  // Derive filter values directly from URL searchParams
  const urlSearch = searchParams.get("q") || "";
  const courseFilter = searchParams.get("course") || "all";
  const examFilter = searchParams.get("exam") || "all";
  const semFilter = searchParams.get("sem") || "all";
  const ayFilter = searchParams.get("ay") || "all";

  // Local search query for responsive text input typing
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch);
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);

  // Sync state with URL if URL changes externally (e.g. back/forward button)
  if (prevUrlSearch !== urlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearchQuery(urlSearch);
    setDebouncedSearch(urlSearch);
  }

  // Debounce search query before querying Supabase
  useEffect(() => {
    const delay = searchQuery.trim() ? 250 : 0;
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, delay);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const requestSeqRef = useRef<number>(0);
  const loadingMoreRef = useRef<boolean>(false);

  // Load filter dropdown options & hero stats once on mount
  useEffect(() => {
    let ignore = false;
    async function loadFilterOptions() {
      setFilterOptionsLoading(true);
      try {
        const opts = await fetchPaperFilterOptions();
        if (!ignore) {
          setFilterOptions(opts);
        }
      } catch (err) {
        console.error("Failed to load paper filter options:", err);
      } finally {
        if (!ignore) {
          setFilterOptionsLoading(false);
        }
      }
    }
    loadFilterOptions();
    return () => {
      ignore = true;
    };
  }, [retryCount]);

  // Load first page (10 records) whenever filters or search change
  useEffect(() => {
    let ignore = false;
    const seq = ++requestSeqRef.current;
    loadingMoreRef.current = false;

    async function loadInitialPage() {
      setLoading(true);
      setLoadingMore(false);
      setError(null);
      setLoadMoreError(null);
      setPage(0);

      try {
        const result = await fetchPapersPaginated({
          page: 0,
          pageSize: PAGE_SIZE,
          search: debouncedSearch,
          course: courseFilter,
          exam: examFilter,
          semester: semFilter,
          academicYear: ayFilter,
        });
        if (ignore || seq !== requestSeqRef.current) return;
        setPapers(result.items);
        setTotalCount(result.totalCount);
        setPage(0);
      } catch (err: unknown) {
        if (ignore || seq !== requestSeqRef.current) return;
        console.error("Failed to load papers:", err);
        setError(err instanceof Error ? err.message : "Failed to load papers from database");
      } finally {
        if (!ignore && seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    }

    loadInitialPage();
    return () => {
      ignore = true;
    };
  }, [debouncedSearch, courseFilter, examFilter, semFilter, ayFilter, retryCount]);

  // Load next 10 records and append
  const handleLoadMore = useCallback(async () => {
    if (loadingMoreRef.current || loading || papers.length >= totalCount) return;

    loadingMoreRef.current = true;
    const activeSeq = requestSeqRef.current;
    const nextPage = page + 1;

    setLoadingMore(true);
    setLoadMoreError(null);

    try {
      const result = await fetchPapersPaginated({
        page: nextPage,
        pageSize: PAGE_SIZE,
        search: debouncedSearch,
        course: courseFilter,
        exam: examFilter,
        semester: semFilter,
        academicYear: ayFilter,
      });

      if (activeSeq !== requestSeqRef.current) return;

      setPapers((prev) => {
        const existingIds = new Set(prev.map((p) => p.paperId));
        const uniqueNew = result.items.filter((p) => !existingIds.has(p.paperId));
        return [...prev, ...uniqueNew];
      });
      setTotalCount(result.totalCount);
      setPage(nextPage);
    } catch (err: unknown) {
      if (activeSeq !== requestSeqRef.current) return;
      console.error("Failed to load more papers:", err);
      setLoadMoreError(
        err instanceof Error ? err.message : "Failed to load more papers. Please try again."
      );
    } finally {
      if (activeSeq === requestSeqRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [loading, papers.length, totalCount, page, debouncedSearch, courseFilter, examFilter, semFilter, ayFilter]);

  // Update URL search parameters when filters change
  const updateUrlParams = useCallback(
    (newParams: { q?: string; course?: string; exam?: string; sem?: string; ay?: string }) => {
      const current = new URLSearchParams(searchParams.toString());

      if (newParams.q !== undefined) {
        if (newParams.q.trim()) current.set("q", newParams.q.trim());
        else current.delete("q");
      }
      if (newParams.course !== undefined) {
        if (newParams.course && newParams.course !== "all") current.set("course", newParams.course);
        else current.delete("course");
      }
      if (newParams.exam !== undefined) {
        if (newParams.exam && newParams.exam !== "all") current.set("exam", newParams.exam);
        else current.delete("exam");
      }
      if (newParams.sem !== undefined) {
        if (newParams.sem && newParams.sem !== "all") current.set("sem", newParams.sem);
        else current.delete("sem");
      }
      if (newParams.ay !== undefined) {
        if (newParams.ay && newParams.ay !== "all") current.set("ay", newParams.ay);
        else current.delete("ay");
      }

      const queryString = current.toString();
      const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;
      router.replace(targetUrl, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  // Handle filter changes
  const handleCourseChange = (val: string) => {
    updateUrlParams({ course: val });
  };

  const handleExamChange = (val: string) => {
    updateUrlParams({ exam: val });
  };

  const handleSemChange = (val: string) => {
    updateUrlParams({ sem: val });
  };

  const handleAyChange = (val: string) => {
    updateUrlParams({ ay: val });
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (!val.trim()) {
      setDebouncedSearch("");
    }
    updateUrlParams({ q: val });
  };

  const handleClearAllFilters = () => {
    setSearchQuery("");
    setDebouncedSearch("");
    router.replace(pathname, { scroll: false });
    searchInputRef.current?.focus();
  };

  // Current query string to pass to individual view pages for state preservation
  const currentQueryString = searchParams.toString() ? `?${searchParams.toString()}` : "";
  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    courseFilter !== "all" ||
    examFilter !== "all" ||
    semFilter !== "all" ||
    ayFilter !== "all";
  const remainingCount = Math.max(0, totalCount - papers.length);

  return (
    <div className="practice-page papers-page">
      <div className="ambient" aria-hidden="true">
        <div className="ambient__blob ambient__blob--blue"></div>
        <div className="ambient__blob ambient__blob--violet"></div>
      </div>

      <div className="practice-layer">
        <Navbar />

        <main className="papers-main">
          {/* Hero Section */}
          <section className="hero-practice" aria-labelledby="papersHeroTitle">
            <div className="hero__message">
              <h1 className="hero__title" id="papersHeroTitle">
                Past <span className="grad">Exam Papers</span>.
              </h1>
              <p className="hero__lede">
                Browse and download real CAT 1, CAT 2, and FAT question papers organized by course, semester, and year.
              </p>
            </div>

            {/* Quick Summary Stats */}
            <div className="stats">
              <div className="stat">
                <span className="stat__value grad">{filterOptionsLoading ? "..." : filterOptions.totalPapers}</span>
                <span className="stat__label">{filterOptions.totalPapers === 1 ? "PAPER" : "PAPERS"}</span>
              </div>
              <span className="dot" aria-hidden="true"></span>
              <div className="stat">
                <span className="stat__value grad">{filterOptionsLoading ? "..." : filterOptions.courses.length}</span>
                <span className="stat__label">{filterOptions.courses.length === 1 ? "COURSE" : "COURSES"}</span>
              </div>
            </div>
          </section>

          {/* Search and Filters Section */}
          <section className="papers-controls-section" aria-label="Paper Search and Filters">
            <div className="papers-controls-card">
              {/* Search Bar */}
              <div className="search-practice">
                <div className="search__surface">
                  <svg className="i" aria-hidden="true" viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    ref={searchInputRef}
                    id="paperSearchInput"
                    className="search__input"
                    type="search"
                    placeholder="Search by course code (e.g. BACSE201), title, or slot..."
                    aria-label="Search question papers"
                    value={searchQuery}
                    onChange={(e) => handleSearchChange(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={() => handleSearchChange("")}
                      title="Clear search"
                    >
                      <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" fill="none" strokeWidth="2.5">
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
              </div>

              {/* 4 Interactive Dropdown Filters */}
              <div className="papers-filters-grid">
                {/* 1. Course Filter */}
                <div className="papers-filter-field">
                  <label htmlFor="courseFilterSelect" className="papers-filter-label">
                    Course
                  </label>
                  <div className="papers-select-wrapper">
                    <select
                      id="courseFilterSelect"
                      className="papers-select"
                      value={courseFilter}
                      onChange={(e) => handleCourseChange(e.target.value)}
                    >
                      <option value="all">All Courses</option>
                      {filterOptions.courses.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 2. Semester Filter */}
                <div className="papers-filter-field">
                  <label htmlFor="semFilterSelect" className="papers-filter-label">
                    Semester
                  </label>
                  <div className="papers-select-wrapper">
                    <select
                      id="semFilterSelect"
                      className="papers-select"
                      value={semFilter}
                      onChange={(e) => handleSemChange(e.target.value)}
                    >
                      <option value="all">All Semesters</option>
                      {filterOptions.semesters.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 3. Exam Type Filter */}
                <div className="papers-filter-field">
                  <label htmlFor="examFilterSelect" className="papers-filter-label">
                    Exam Type
                  </label>
                  <div className="papers-select-wrapper">
                    <select
                      id="examFilterSelect"
                      className="papers-select"
                      value={examFilter}
                      onChange={(e) => handleExamChange(e.target.value)}
                    >
                      <option value="all">All Exams</option>
                      <option value="CAT-1">CAT-1</option>
                      <option value="CAT-2">CAT-2</option>
                      <option value="FAT">FAT</option>
                    </select>
                  </div>
                </div>

                {/* 4. Academic Year Filter */}
                <div className="papers-filter-field">
                  <label htmlFor="ayFilterSelect" className="papers-filter-label">
                    Academic Year
                  </label>
                  <div className="papers-select-wrapper">
                    <select
                      id="ayFilterSelect"
                      className="papers-select"
                      value={ayFilter}
                      onChange={(e) => handleAyChange(e.target.value)}
                    >
                      <option value="all">All Years</option>
                      {filterOptions.academicYears.map((ay) => (
                        <option key={ay} value={ay}>
                          {ay}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Active Filter Pills Bar */}
              {hasActiveFilters && (
                <div className="papers-active-pills-bar">
                  <span className="papers-active-pills-label">Active filters:</span>
                  <div className="papers-pills-wrap">
                    {searchQuery.trim() && (
                      <button
                        type="button"
                        className="papers-pill"
                        onClick={() => handleSearchChange("")}
                        title="Remove search filter"
                      >
                        <span>Search: &ldquo;{searchQuery}&rdquo;</span>
                        <svg className="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" /></svg>
                      </button>
                    )}

                    {courseFilter !== "all" && (
                      <button
                        type="button"
                        className="papers-pill"
                        onClick={() => handleCourseChange("all")}
                        title="Remove course filter"
                      >
                        <span>Course: {courseFilter}</span>
                        <svg className="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" /></svg>
                      </button>
                    )}

                    {semFilter !== "all" && (
                      <button
                        type="button"
                        className="papers-pill"
                        onClick={() => handleSemChange("all")}
                        title="Remove semester filter"
                      >
                        <span>Semester: {semFilter}</span>
                        <svg className="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" /></svg>
                      </button>
                    )}

                    {examFilter !== "all" && (
                      <button
                        type="button"
                        className="papers-pill"
                        onClick={() => handleExamChange("all")}
                        title="Remove exam filter"
                      >
                        <span>Exam: {examFilter}</span>
                        <svg className="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" /></svg>
                      </button>
                    )}

                    {ayFilter !== "all" && (
                      <button
                        type="button"
                        className="papers-pill"
                        onClick={() => handleAyChange("all")}
                        title="Remove year filter"
                      >
                        <span>Year: {ayFilter}</span>
                        <svg className="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12" /></svg>
                      </button>
                    )}

                    <button
                      type="button"
                      className="papers-clear-all-link"
                      onClick={handleClearAllFilters}
                    >
                      Clear all
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Results Summary Counter */}
          <div className="papers-count-header">
            <h2>
              {loading ? (
                "Loading papers..."
              ) : (
                <>
                  Showing <strong>{papers.length}</strong> of <strong>{totalCount}</strong>{" "}
                  {totalCount === 1 ? "paper" : "papers"}
                  {hasActiveFilters &&
                    filterOptions.totalPapers > 0 &&
                    ` (filtered from ${filterOptions.totalPapers} total)`}
                </>
              )}
            </h2>
          </div>

          {/* Papers Grid List */}
          <section className="papers-results-section" aria-label="Question Papers List">
            {loading ? (
              <div className="papers-skeleton-grid">
                {[1, 2, 3, 4, 5, 6].map((k) => (
                  <div key={k} className="paper-card-skeleton">
                    <div className="skeleton-bar" style={{ width: "40%", height: "20px" }}></div>
                    <div className="skeleton-bar" style={{ width: "80%", height: "26px", margin: "16px 0 8px" }}></div>
                    <div className="skeleton-bar" style={{ width: "60%", height: "16px" }}></div>
                    <div className="skeleton-actions" style={{ display: "flex", gap: "10px", marginTop: "24px" }}>
                      <div className="skeleton-bar" style={{ flex: 1, height: "40px", borderRadius: "10px" }}></div>
                      <div className="skeleton-bar" style={{ flex: 1, height: "40px", borderRadius: "10px" }}></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="papers-empty-state error-state">
                <div className="empty-icon">
                  <svg className="i" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
                <h3>Unable to load question papers</h3>
                <p>{error}</p>
                <button type="button" className="btn accent" onClick={() => setRetryCount((c) => c + 1)}>
                  Retry loading
                </button>
              </div>
            ) : papers.length === 0 ? (
              <div className="papers-empty-state">
                <div className="empty-icon">
                  <svg className="i" viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </div>
                <h3>No question papers found</h3>
                <p>
                  No papers match your current search or filter combination.
                </p>
                {hasActiveFilters && (
                  <button type="button" className="btn accent" onClick={handleClearAllFilters}>
                    Clear all filters
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="papers-grid">
                  {papers.map((paper) => (
                    <PaperCard
                      key={paper.paperId}
                      paper={paper}
                      returnQueryString={currentQueryString}
                      onUnavailableDownload={(p) => setUnavailableModalPaper(p)}
                    />
                  ))}
                </div>

                {remainingCount > 0 && (
                  <div className="papers-load-more-wrap">
                    {loadMoreError && (
                      <p className="papers-load-more-error" role="alert">
                        {loadMoreError}
                      </p>
                    )}
                    <button
                      type="button"
                      className="paper-btn paper-btn--primary papers-load-more-btn"
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                    >
                      {loadingMore ? (
                        "Loading more..."
                      ) : (
                        <>
                          Show More ({remainingCount} Remaining)
                          <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
                            <path d="m6 9 6 6 6-6" />
                          </svg>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </main>

        {/* Modal for Unavailable Download Link */}
        {unavailableModalPaper && (
          <div
            className="papers-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modalTitle"
            onClick={() => setUnavailableModalPaper(null)}
          >
            <div className="papers-modal-content" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="papers-modal-close"
                onClick={() => setUnavailableModalPaper(null)}
                aria-label="Close dialog"
              >
                ✕
              </button>

              <div className="papers-modal-icon">
                <svg className="i" viewBox="0 0 24 24">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="12" y1="18" x2="12" y2="12" />
                  <line x1="9" y1="15" x2="15" y2="15" />
                </svg>
              </div>

              <h3 id="modalTitle">PDF Scan Pending</h3>
              <p>
                The paper for <strong>{unavailableModalPaper.courseCode} ({unavailableModalPaper.examType})</strong> is
                registered in the database, but the digitized PDF scan link has not been linked yet.
              </p>
              <p style={{ color: "var(--text2)", fontSize: "14px", marginTop: "8px" }}>
                You can still view questions from this paper in the Practice section, or contribute this paper to help other students!
              </p>

              <div className="papers-modal-actions">
                <a
                  href="https://docs.google.com/forms/d/e/1FAIpQLSeqNSz975pjRQkkBi3z899RsckA9tf-KsXVkZxZOg_p8kAm8A/viewform?usp=dialog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="paper-btn paper-btn--primary"
                >
                  Contribute this Paper ↗
                </a>
                <button
                  type="button"
                  className="paper-btn paper-btn--secondary"
                  onClick={() => setUnavailableModalPaper(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        <Footer showCreator={false} />
      </div>
    </div>
  );
}
