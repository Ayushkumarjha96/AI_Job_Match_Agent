/**
 * Client-side resume text extraction for the "Resume & Profile" page.
 *
 *   PDF  -> pdfjs-dist  (text of every page, joined into one string)
 *   DOCX -> backend     (Mammoth runs on Node; see extractDocxText below)
 *   TXT  -> File.text()
 *   MD   -> File.text()
 *
 * pdf.js is imported lazily, so it is only downloaded when a PDF is actually
 * uploaded (and the unit tests never have to load it at all).
 */
import { errorMessage } from "../api/client";
import { extractDocxText as extractDocxTextOnServer } from "../api/profiles";

/** Uploads larger than this are rejected before parsing. */
export const MAX_RESUME_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

/** Extensions the Resume & Profile page accepts. */
export const SUPPORTED_RESUME_EXTENSIONS = [".pdf", ".docx", ".txt", ".md"] as const;

/** `accept` attribute for the file input. */
export const RESUME_ACCEPT = SUPPORTED_RESUME_EXTENSIONS.join(",");

export type ResumeFileKind = "pdf" | "docx" | "text";

/** Extraction failure whose `message` is safe to render in the UI. */
export class ResumeExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResumeExtractionError";
  }
}

/** Lower-cased extension of a filename, including the dot ("" when absent). */
function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot).toLowerCase();
}

/** Which extractor handles this file, or null when the type is unsupported. */
export function resumeFileKind(file: File): ResumeFileKind | null {
  switch (extensionOf(file.name)) {
    case ".pdf":
      return "pdf";
    case ".docx":
      return "docx";
    case ".txt":
    case ".md":
      return "text";
    default:
      return null;
  }
}

/** Tidy the ragged whitespace pdf.js and mammoth produce. */
function normalizeText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Every page's text, joined with a blank line so line breaks stay readable. */
async function extractPdfText(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjs.getDocument({ data });
  const pdf = await loadingTask.promise;

  try {
    const pages: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      let pageText = "";
      for (const item of content.items) {
        if (!("str" in item)) continue; // skip marked-content markers
        pageText += item.str + (item.hasEOL ? "\n" : " ");
      }
      page.cleanup();
      pages.push(pageText);
    }
    return normalizeText(pages.join("\n\n"));
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * DOCX text comes from the backend: Mammoth's Node build needs `buffer`/`path`
 * and its browser build must not be pulled into the Vite bundle.
 */
async function extractDocxText(file: File): Promise<string> {
  try {
    const { data } = await extractDocxTextOnServer(file);
    return normalizeText(data.text);
  } catch (error) {
    throw new ResumeExtractionError(errorMessage(error));
  }
}

/**
 * Extract the plain text of a resume file.
 *
 * Throws a `ResumeExtractionError` with a user-facing message for too-large
 * files, unsupported types, empty PDFs/DOCX files and unreadable/corrupted
 * files.
 */
export async function extractResumeText(file: File): Promise<string> {
  if (file.size > MAX_RESUME_FILE_BYTES) {
    throw new ResumeExtractionError("That file is too large (max 10 MB).");
  }

  const kind = resumeFileKind(file);
  if (!kind) {
    throw new ResumeExtractionError(
      "Unsupported file type. Please upload a PDF, DOCX, TXT, or MD file.",
    );
  }

  try {
    const text =
      kind === "pdf"
        ? await extractPdfText(file)
        : kind === "docx"
          ? await extractDocxText(file)
          : normalizeText(await file.text());

    // A PDF/DOCX that yields nothing is usually a scan or an empty document.
    if (text.length === 0 && kind === "pdf") {
      throw new ResumeExtractionError(
        "Could not extract text from this PDF — it is scanned or image-only, so OCR is required.",
      );
    }
    if (text.length === 0 && kind === "docx") {
      throw new ResumeExtractionError("No text found in that DOCX file.");
    }

    return text;
  } catch (error) {
    if (error instanceof ResumeExtractionError) throw error;
    throw new ResumeExtractionError(
      "Could not read that file. It may be corrupted or password-protected.",
    );
  }
}
