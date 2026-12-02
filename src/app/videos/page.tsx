import React, { Suspense } from "react";
import VideosListingContent from "@/components/videos/VideosListingContent";

export const metadata = {
  title: "Topic-Wise Video Resources | PrepNinja",
  description:
    "Browse curated YouTube video resources organized strictly by course, module, and topic.",
};

function VideosListingFallback() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <p style={{ color: "var(--text2)", fontSize: "16px" }}>
        Loading video resources...
      </p>
    </div>
  );
}

export default function VideosPage() {
  return (
    <Suspense fallback={<VideosListingFallback />}>
      <VideosListingContent />
    </Suspense>
  );
}
