import React, { Suspense } from "react";
import { Metadata } from "next";
import CourseVideosContent from "@/components/videos/CourseVideosContent";
import { supabase } from "@/lib/supabase";

type PageProps = {
  params: Promise<{ courseCode: string }>;
};

export async function generateStaticParams() {
  const codes = new Set<string>(["BACSE201", "BACSE103", "BCSE384L"]);
  try {
    const { data } = await supabase.from("courses").select("course_code");
    data?.forEach((c) => {
      if (c.course_code) codes.add(c.course_code.trim());
    });
  } catch (err) {
    console.warn("Could not fetch course codes for video static params:", err);
  }
  return Array.from(codes).map((courseCode) => ({ courseCode }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolved = await params;
  const cleanCode = decodeURIComponent(resolved?.courseCode || "").toUpperCase();
  try {
    const { data } = await supabase
      .from("courses")
      .select("course_code, course_name")
      .ilike("course_code", cleanCode)
      .maybeSingle();

    if (!data) {
      return {
        title: `${cleanCode || "Course"} Video Resources | PrepNinja`,
        description: "Explore topic-wise YouTube video resources organized by module and topic.",
      };
    }

    return {
      title: `${data.course_code} Videos - ${data.course_name} | PrepNinja`,
      description: `Watch curated topic-wise YouTube explanations for ${data.course_name} (${data.course_code}).`,
    };
  } catch {
    return {
      title: `${cleanCode || "Course"} Video Resources | PrepNinja`,
      description: "Explore topic-wise YouTube video resources organized by module and topic.",
    };
  }
}

function CourseVideosFallback() {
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
        Loading course video resources...
      </p>
    </div>
  );
}

export default async function CourseVideosPage({ params }: PageProps) {
  const resolved = await params;
  return (
    <Suspense fallback={<CourseVideosFallback />}>
      <CourseVideosContent courseCode={resolved?.courseCode || ""} />
    </Suspense>
  );
}
