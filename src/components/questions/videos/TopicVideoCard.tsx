/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState } from "react";
import {
  TopicVideo,
  formatVideoDuration,
  getYouTubeThumbnailUrl,
} from "@/lib/video-service";

export interface TopicVideoCardProps {
  video: TopicVideo;
  index: number;
  isSelected: boolean;
  isPlaying: boolean;
  onSelect: (video: TopicVideo) => void;
}

export default function TopicVideoCard({
  video,
  index,
  isSelected,
  isPlaying,
  onSelect,
}: TopicVideoCardProps) {
  const [thumbError, setThumbError] = useState(false);

  const thumbnailUrl = getYouTubeThumbnailUrl(video.youtube_id);
  const durationLabel = formatVideoDuration(video.duration_seconds);

  return (
    <button
      type="button"
      className={`tv-card ${isSelected ? "active" : ""}`}
      onClick={() => onSelect(video)}
      aria-pressed={isSelected}
      aria-label={`Select video ${index + 1}: ${video.title}`}
    >
      <div className="tv-card-thumb">
        {thumbnailUrl && !thumbError ? (
          <img
            src={thumbnailUrl}
            alt=""
            loading="lazy"
            onError={() => setThumbError(true)}
          />
        ) : (
          <div className="tv-card-thumb-fallback" aria-hidden="true">
            <svg className="ic s" viewBox="0 0 24 24">
              <rect x="2" y="4" width="20" height="16" rx="3" />
              <polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none" />
            </svg>
          </div>
        )}
        <span className="tv-card-play-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <polygon points="8 5 19 12 8 19 8 5" />
          </svg>
        </span>
        {durationLabel && (
          <span className="tv-card-duration">{durationLabel}</span>
        )}
      </div>

      <div className="tv-card-body">
        <div className="tv-card-top">
          <span className="tv-card-order">#{index + 1}</span>
          {isSelected && (
            <span className="tv-card-status">
              {isPlaying ? "Playing" : "Selected"}
            </span>
          )}
        </div>
        <span className="tv-card-title">{video.title}</span>
        {video.channel_name && (
          <span className="tv-card-channel">{video.channel_name}</span>
        )}
      </div>
    </button>
  );
}
