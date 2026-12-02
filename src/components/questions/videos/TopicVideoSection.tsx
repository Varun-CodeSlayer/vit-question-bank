"use client";

import React, { useState } from "react";
import { TopicVideo } from "@/lib/video-service";
import YouTubePlayer from "./YouTubePlayer";
import TopicVideoCard from "./TopicVideoCard";
import VideoResourcesEmptyState from "./VideoResourcesEmptyState";

export interface TopicVideoSectionProps {
  topicId: string;
  videos: TopicVideo[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  selectedVideoId?: string | null;
  onSelectVideo?: (topicId: string, videoId: string) => void;
  collapsible?: boolean;
  defaultOpen?: boolean;
  variant?: "panel" | "inline";
}

export default function TopicVideoSection({
  topicId,
  videos,
  loading = false,
  error = null,
  onRetry,
  selectedVideoId,
  onSelectVideo,
  collapsible = true,
  defaultOpen = true,
  variant = "panel",
}: TopicVideoSectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  if (loading) {
    return (
      <section
        className={`tv-section tv-section--${variant} tv-skeleton-card`}
        aria-label="Loading Video Resources"
        aria-busy="true"
      >
        <div className="tv-header">
          <div className="tv-header-main">
            <span className="tv-icon-badge" aria-hidden="true">
              <svg className="ic s" viewBox="0 0 24 24">
                <polygon points="6 4 20 12 6 20 6 4" />
              </svg>
            </span>
            <div className="tv-header-copy">
              <div className="tv-skel-line" style={{ width: "140px", height: "16px" }} />
              <div className="tv-skel-line" style={{ width: "230px", height: "12px", marginTop: "6px" }} />
            </div>
          </div>
        </div>
        <div className="tv-skel-stage" />
      </section>
    );
  }

  if (error) {
    return (
      <section
        className={`tv-section tv-section--${variant}`}
        aria-label="Video Resources"
      >
        <VideoResourcesEmptyState error={error} onRetry={onRetry} />
      </section>
    );
  }

  if (!videos || videos.length === 0) {
    return null;
  }

  const resolvedSelectedId = selectedVideoId ?? localSelectedId;
  const activeVideo =
    videos.find((v) => v.video_id === resolvedSelectedId) || videos[0];
  const hasMultiple = videos.length > 1;

  const handleToggleSection = () => {
    if (!collapsible) return;
    setIsOpen((prev) => {
      if (prev) {
        // Collapsing unmounts the YouTube iframe and resets playback state
        setIsPlaying(false);
      }
      return !prev;
    });
  };

  const handleSelectVideo = (video: TopicVideo) => {
    setLocalSelectedId(video.video_id);
    onSelectVideo?.(topicId, video.video_id);
    setIsPlaying(true);
  };

  const handlePlayPreview = () => {
    if (!activeVideo) return;
    setLocalSelectedId(activeVideo.video_id);
    onSelectVideo?.(topicId, activeVideo.video_id);
    setIsPlaying(true);
  };

  return (
    <section
      className={`tv-section tv-section--${variant} ${isOpen ? "is-open" : ""}`}
      aria-label="Video Resources"
    >
      <div className="tv-header">
        <div className="tv-header-main">
          <span className="tv-icon-badge" aria-hidden="true">
            <svg className="ic s" viewBox="0 0 24 24">
              <polygon points="6 4 20 12 6 20 6 4" />
            </svg>
          </span>
          <div className="tv-header-copy">
            <div className="tv-title-row">
              <h3>Video Resources</h3>
              <span className="tv-count-pill">
                {videos.length} {videos.length === 1 ? "video" : "videos"}
              </span>
            </div>
            <p className="tv-subtitle">
              Curated videos to help you understand this topic
            </p>
          </div>
        </div>

        {collapsible && (
          <button
            type="button"
            className="tv-collapse-btn"
            onClick={handleToggleSection}
            aria-expanded={isOpen}
            aria-controls={`tv-body-${topicId}`}
          >
            <span>{isOpen ? "Hide videos" : "Show videos"}</span>
            <svg className="ic s" viewBox="0 0 24 24" aria-hidden="true">
              {isOpen ? (
                <path d="m18 15-6-6-6 6" />
              ) : (
                <path d="m6 9 6 6 6-6" />
              )}
            </svg>
          </button>
        )}
      </div>

      {isOpen && activeVideo && (
        <div
          id={`tv-body-${topicId}`}
          className={`tv-layout ${hasMultiple ? "multi" : "single"}`}
        >
          <YouTubePlayer
            key={activeVideo.video_id}
            video={activeVideo}
            isPlaying={isPlaying}
            onPlayClick={handlePlayPreview}
          />

          {hasMultiple && (
            <div className="tv-playlist-wrap">
              <div className="tv-playlist-head">
                <span>Playlist</span>
                <span>{videos.length} videos</span>
              </div>
              <div
                className="tv-playlist"
                role="list"
                aria-label="Topic video playlist"
              >
                {videos.map((video, idx) => (
                  <div key={video.video_id} role="listitem">
                    <TopicVideoCard
                      video={video}
                      index={idx}
                      isSelected={video.video_id === activeVideo.video_id}
                      isPlaying={
                        isPlaying && video.video_id === activeVideo.video_id
                      }
                      onSelect={handleSelectVideo}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
