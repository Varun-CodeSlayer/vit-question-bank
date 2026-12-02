"use client";

import React from "react";

export interface VideoResourcesEmptyStateProps {
  error?: string | null;
  onRetry?: () => void;
}

export default function VideoResourcesEmptyState({
  error,
  onRetry,
}: VideoResourcesEmptyStateProps) {
  if (!error) {
    return null;
  }

  return (
    <div className="tv-error" role="alert">
      <div className="tv-error-copy">
        <svg className="ic s" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4" />
          <path d="M12 16h.01" />
        </svg>
        <span>Unable to load video resources for this topic.</span>
      </div>
      {onRetry && (
        <button type="button" className="btn tv-retry-btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
