import { supabase } from "@/lib/supabase";

export interface PaperItem {
  paperId: string;
  originalFilename?: string | null;
  courseId: string;
  courseName: string;
  courseCode: string;
  academicTerm?: string | null;
  semester: string;
  academicYear: string;
  examType: string;
  slot?: string | null;
  maxMarks?: number | null;
  fileUrl?: string | null;
  driveFileId?: string | null;
  effectiveDriveId?: string | null;
  driveViewUrl?: string | null;
  embedUrl?: string | null;
  downloadUrl?: string | null;
}

export function parseAcademicTerm(term?: string | null): { sem: string; ay: string } {
  if (!term) return { sem: "Unknown", ay: "Unknown" };
  const parts = term.trim().split(/\s+/);
  if (parts.length >= 2) {
    return { sem: parts[0], ay: parts.slice(1).join(" ") };
  }
  return { sem: term, ay: "" };
}

/**
 * Extract Google Drive file ID from URL or raw file ID string
 */
export function extractGoogleDriveFileId(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Pattern 1: /file/d/FILE_ID
  const matchFileD = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchFileD && matchFileD[1]) return matchFileD[1];

  // Pattern 2: /d/FILE_ID
  const matchD = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (matchD && matchD[1]) return matchD[1];

  // Pattern 3: id=FILE_ID query parameter
  const matchIdParam = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchIdParam && matchIdParam[1]) return matchIdParam[1];

  // Pattern 4: open?id=FILE_ID
  const matchOpenId = trimmed.match(/\/open\?id=([a-zA-Z0-9_-]+)/);
  if (matchOpenId && matchOpenId[1]) return matchOpenId[1];

  // Pattern 5: Raw alphanumeric Google Drive ID (typically 20-55 chars)
  if (/^[a-zA-Z0-9_-]{20,55}$/.test(trimmed) && !trimmed.includes("/") && !trimmed.includes(".")) {
    return trimmed;
  }

  return null;
}

/**
 * Build Google Drive embed preview URL
 */
export function getGoogleDriveEmbedUrl(fileIdOrUrl?: string | null): string | null {
  const fileId = extractGoogleDriveFileId(fileIdOrUrl);
  if (!fileId) return null;
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

/**
 * Build Google Drive direct view URL
 */
export function getGoogleDriveViewUrl(fileIdOrUrl?: string | null): string | null {
  const fileId = extractGoogleDriveFileId(fileIdOrUrl);
  if (fileId) {
    return `https://drive.google.com/file/d/${fileId}/view`;
  }
  if (fileIdOrUrl && (fileIdOrUrl.trim().startsWith("http://") || fileIdOrUrl.trim().startsWith("https://"))) {
    return fileIdOrUrl.trim();
  }
  return null;
}

/**
 * Build Google Drive direct download URL or return external link
 */
export function getGoogleDriveDownloadUrl(fileIdOrUrl?: string | null): string | null {
  const fileId = extractGoogleDriveFileId(fileIdOrUrl);
  if (fileId) {
    return `https://drive.google.com/uc?export=download&id=${fileId}`;
  }
  if (fileIdOrUrl && (fileIdOrUrl.trim().startsWith("http://") || fileIdOrUrl.trim().startsWith("https://"))) {
    return fileIdOrUrl.trim();
  }
  return null;
}

export interface FetchPapersParams {
  page?: number;
  pageSize?: number;
  search?: string;
  course?: string;
  exam?: string;
  semester?: string;
  academicYear?: string;
}

export interface PaginatedPapersResult {
  items: PaperItem[];
  totalCount: number;
}

export interface PaperFilterOptions {
  totalPapers: number;
  courses: { code: string; name: string }[];
  semesters: string[];
  examTypes: string[];
  academicYears: string[];
}

export function sanitizePostgrestSearch(input: string): string {
  return input
    .trim()
    .replace(/[,()%*\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapDbRowToPaperItem(row: Record<string, any>): PaperItem {
  const { sem, ay } = parseAcademicTerm(row.academic_term);
  const driveSource = row.drive_file_id || row.file_url;
  const effectiveDriveId = extractGoogleDriveFileId(driveSource);
  const embedUrl = effectiveDriveId ? `https://drive.google.com/file/d/${effectiveDriveId}/preview` : null;
  const driveViewUrl = getGoogleDriveViewUrl(driveSource);
  const downloadUrl = getGoogleDriveDownloadUrl(driveSource);

  return {
    paperId: row.paper_id,
    originalFilename: row.original_filename,
    courseId: row.course_id,
    courseName: row.course_name || row.course_code,
    courseCode: row.course_code,
    academicTerm: row.academic_term,
    semester: sem,
    academicYear: ay,
    examType: row.exam_type || "Unknown",
    slot: row.slot,
    maxMarks: row.max_marks,
    fileUrl: row.file_url,
    driveFileId: row.drive_file_id,
    effectiveDriveId,
    driveViewUrl,
    embedUrl,
    downloadUrl,
  };
}

/**
 * Fetch lightweight metadata for paper filter dropdowns and hero stats
 */
export async function fetchPaperFilterOptions(): Promise<PaperFilterOptions> {
  const { data, error } = await supabase
    .from("papers")
    .select("course_code, course_name, academic_term");

  if (error) {
    console.error("Error fetching paper filter options from Supabase:", error);
    throw error;
  }

  const courseMap = new Map<string, string>();
  const semesters = new Set<string>();
  const examTypes = new Set<string>(["CAT-1", "CAT-2", "FAT"]);
  const academicYears = new Set<string>();

  (data ?? []).forEach((row) => {
    if (row.course_code) {
      courseMap.set(row.course_code, row.course_name || row.course_code);
    }
    const { sem, ay } = parseAcademicTerm(row.academic_term);
    if (sem && sem !== "Unknown") {
      semesters.add(sem);
    }
    if (ay && ay !== "Unknown") {
      academicYears.add(ay);
    }
  });

  return {
    totalPapers: data?.length ?? 0,
    courses: Array.from(courseMap.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    semesters: Array.from(semesters).sort(),
    examTypes: Array.from(examTypes).sort(),
    academicYears: Array.from(academicYears).sort().reverse(),
  };
}

/**
 * Fetch paginated papers from database using .range() with server-side filtering
 */
export async function fetchPapersPaginated(
  params: FetchPapersParams = {}
): Promise<PaginatedPapersResult> {
  const page = Math.max(0, params.page ?? 0);
  const pageSize = Math.max(1, params.pageSize ?? 10);
  const from = page * pageSize;
  const to = from + pageSize - 1;

  let query = supabase.from("papers").select("*", { count: "exact" });

  const searchTerm = params.search ? sanitizePostgrestSearch(params.search) : "";
  if (searchTerm) {
    const pattern = `%${searchTerm}%`;
    query = query.or(
      `course_code.ilike.${pattern},course_name.ilike.${pattern},paper_id.ilike.${pattern},slot.ilike.${pattern},academic_term.ilike.${pattern},original_filename.ilike.${pattern}`
    );
  }

  if (params.course && params.course !== "all") {
    query = query.ilike("course_code", params.course.trim());
  }

  if (params.exam && params.exam !== "all") {
    const fExam = params.exam.trim().toUpperCase();
    if (fExam === "OTHER") {
      query = query
        .not("exam_type", "ilike", "%CAT-1%")
        .not("exam_type", "ilike", "%CAT 1%")
        .not("exam_type", "ilike", "%CAT-2%")
        .not("exam_type", "ilike", "%CAT 2%")
        .not("exam_type", "ilike", "%FAT%")
        .not("exam_type", "ilike", "%QUIZ%");
    } else {
      query = query.ilike("exam_type", `%${params.exam.trim()}%`);
    }
  }

  if (params.semester && params.semester !== "all") {
    query = query.ilike("academic_term", `${params.semester.trim()}%`);
  }

  if (params.academicYear && params.academicYear !== "all") {
    query = query.ilike("academic_term", `%${params.academicYear.trim()}%`);
  }

  const { data, error, count } = await query
    .order("course_code", { ascending: true })
    .order("exam_type", { ascending: true })
    .order("paper_id", { ascending: true })
    .range(from, to);

  if (error) {
    console.error("Error fetching paginated papers from Supabase:", error);
    throw error;
  }

  return {
    items: (data ?? []).map(mapDbRowToPaperItem),
    totalCount: count ?? 0,
  };
}

/**
 * Fetch all papers from database
 */
export async function fetchPapers(): Promise<PaperItem[]> {
  const { data, error } = await supabase
    .from("papers")
    .select("*")
    .order("course_code", { ascending: true })
    .order("exam_type", { ascending: true })
    .order("paper_id", { ascending: true });

  if (error) {
    console.error("Error fetching papers from Supabase:", error);
    throw error;
  }

  if (!data) return [];

  return data.map(mapDbRowToPaperItem);
}

/**
 * Fetch a single paper by its paper_id
 */
export async function fetchPaperById(paperId: string): Promise<PaperItem | null> {
  const cleanId = (paperId || "").trim();
  if (!cleanId) return null;

  const { data, error } = await supabase
    .from("papers")
    .select("*")
    .eq("paper_id", cleanId)
    .maybeSingle();

  if (error) {
    console.error(`Error fetching paper [${cleanId}]:`, error);
    throw error;
  }

  if (!data) return null;

  return mapDbRowToPaperItem(data);
}
