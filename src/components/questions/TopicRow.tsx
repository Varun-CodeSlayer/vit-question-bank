"use client";

import React from "react";
import { TopicVideo } from "@/lib/video-service";
import TopicVideoSection from "./videos/TopicVideoSection";

export interface TopicRowProps {
  id: string;
  title: string;
  totalQuestions: number;
  filteredQuestions: number;
  hasActiveFilters: boolean;
  onSelectTopic: (id: string) => void;
  displayIndex?: string;
  videos?: TopicVideo[];
  isVideosOpen?: boolean;
  isModuleOpen?: boolean;
  onToggleVideos?: (topicId: string) => void;
  selectedVideoId?: string | null;
  onSelectVideo?: (topicId: string, videoId: string) => void;
}

export default function TopicRow({
  id,
  title,
  totalQuestions,
  filteredQuestions,
  hasActiveFilters,
  onSelectTopic,
  displayIndex,
  videos = [],
  isVideosOpen = false,
  isModuleOpen = false,
  onToggleVideos,
  selectedVideoId,
  onSelectVideo,
}: TopicRowProps) {
  const isZero = hasActiveFilters && filteredQuestions === 0;
  const hasVideos = videos.length > 0;
  const showInlineVideos = isModuleOpen && isVideosOpen && hasVideos;

  const countText = hasActiveFilters
    ? filteredQuestions > 0
      ? `${filteredQuestions} of ${totalQuestions} questions`
      : "No matches"
    : `${totalQuestions} questions`;

  if (!hasVideos) {
    return (
      <button
        className={`trow ${isZero ? "zero" : ""}`}
        type="button"
        onClick={() => onSelectTopic(id)}
      >
        <span className="ix">{displayIndex || id}</span>
        <span className="tt">{title}</span>
        <span className="tc">{countText}</span>
        <span className="act">
          <span>Practise topic</span>
          <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </span>
      </button>
    );
  }

  return (
    <div className={`topic-item ${showInlineVideos ? "video-open" : ""}`}>
      <div className="topic-item-bar">
        <button
          className={`trow ${isZero ? "zero" : ""}`}
          type="button"
          onClick={() => onSelectTopic(id)}
        >
          <span className="ix">{displayIndex || id}</span>
          <span className="tt">{title}</span>
          <span className="tc">{countText}</span>
          <span className="act">
            <span>Practise topic</span>
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </span>
        </button>

        {onToggleVideos && (
          <button
            type="button"
            className={`tv-row-toggle ${showInlineVideos ? "open" : ""}`}
            onClick={() => onToggleVideos(id)}
            aria-expanded={showInlineVideos}
            aria-controls={`topic-videos-${id}`}
            title={
              showInlineVideos
                ? `Hide video resources for ${title}`
                : `Show ${videos.length} video ${videos.length === 1 ? "resource" : "resources"} for ${title}`
            }
          >
            <svg className="ic s" viewBox="0 0 24 24" aria-hidden="true">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
            <span>
              {videos.length} {videos.length === 1 ? "video" : "videos"}
            </span>
            <svg className="ic s tv-row-chev" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>
        )}
      </div>

      {showInlineVideos && (
        <div className="topic-inline-videos" id={`topic-videos-${id}`}>
          <TopicVideoSection
            topicId={id}
            videos={videos}
            selectedVideoId={selectedVideoId}
            onSelectVideo={onSelectVideo}
            collapsible={false}
            defaultOpen={true}
            variant="inline"
          />
        </div>
      )}
    </div>
  );
}
