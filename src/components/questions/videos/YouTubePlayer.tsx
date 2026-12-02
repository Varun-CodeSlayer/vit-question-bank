/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState } from "react";
import {
  TopicVideo,
  formatVideoDuration,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
} from "@/lib/video-service";

export interface YouTubePlayerProps {
  video: TopicVideo;
  isPlaying: boolean;
  onPlayClick: () => void;
}

export default function YouTubePlayer({
  video,
  isPlaying,
  onPlayClick,
}: YouTubePlayerProps) {
  const [thumbError, setThumbError] = useState(false);

  const thumbnailUrl = getYouTubeThumbnailUrl(video.youtube_id);
  const embedUrl = getYouTubeEmbedUrl(video.youtube_id, { autoplay: true });
  const durationLabel = formatVideoDuration(video.duration_seconds);

  return (
    <div className="tv-player-wrap">
      <div className="tv-stage">
        {isPlaying && embedUrl ? (
          <iframe
            key={video.video_id}
            src={embedUrl}
            title={video.title}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            className="tv-preview-btn"
            onClick={onPlayClick}
            aria-label={`Play video: ${video.title}`}
          >
            {thumbnailUrl && !thumbError ? (
              <img
                src={thumbnailUrl}
                alt={video.title}
                loading="lazy"
                onError={() => setThumbError(true)}
              />
            ) : (
              <div className="tv-thumb-fallback" aria-hidden="true">
                <svg className="ic" viewBox="0 0 24 24">
                  <rect x="2" y="4" width="20" height="16" rx="3" />
                  <polygon points="10 9 16 12 10 15 10 9" fill="currentColor" stroke="none" />
                </svg>
              </div>
            )}
            <span className="tv-preview-scrim" aria-hidden="true" />
            <span className="tv-play-pill" aria-hidden="true">
              <span className="tv-play-circle">
                <svg viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="8 5 19 12 8 19 8 5" />
                </svg>
              </span>
              <span className="tv-play-label">Click to load video</span>
            </span>
            {durationLabel && (
              <span className="tv-duration-badge">{durationLabel}</span>
            )}
          </button>
        )}
      </div>

      <div className="tv-now-playing">
        <div className="tv-now-playing-text">
          <h4 className="tv-active-title">{video.title}</h4>
          <div className="tv-active-meta">
            {video.channel_name && (
              <span className="tv-channel">
                <svg className="ic s" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M20 21a8 8 0 0 0-16 0" />
                </svg>
                {video.channel_name}
              </span>
            )}
            {durationLabel && (
              <span className="tv-meta-duration">
                <svg className="ic s" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                {durationLabel}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
