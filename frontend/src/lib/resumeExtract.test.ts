import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/client";
import { extractDocxText } from "../api/profiles";
import {
  MAX_RESUME_FILE_BYTES,
  ResumeExtractionError,
  extractResumeText,
  resumeFileKind,
} from "./resumeExtract";

// DOCX is parsed by the backend (Mammoth's Node build), so the only thing the
// client can be tested for is that it calls that endpoint and hands the text on.
vi.mock("../api/profiles", () => ({ extractDocxText: vi.fn() }));

// jsdom 25 has no Blob.prototype.text(); back it with jsdom's FileReader so the
// production `await file.text()` path is exercised instead of stubbed out.
if (typeof Blob.prototype.text !== "function") {
  Blob.prototype.text = function text(this: Blob) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(this);
    });
  };
}

const RESUME_TEXT =
  "Jane Doe\nSenior Backend Engineer\n7 years building Node.js and PostgreSQL services.";

function file(name: string, body = RESUME_TEXT): File {
  return new File([body], name, { type: "text/plain" });
}

describe("resumeFileKind", () => {
  it("maps every supported extension to its extractor", () => {
    expect(resumeFileKind(file("resume.pdf"))).toBe("pdf");
    expect(resumeFileKind(file("resume.DOCX"))).toBe("docx");
    expect(resumeFileKind(file("resume.txt"))).toBe("text");
    expect(resumeFileKind(file("resume.md"))).toBe("text");
  });

  it("rejects unsupported extensions", () => {
    expect(resumeFileKind(file("photo.png"))).toBeNull();
    expect(resumeFileKind(file("no-extension"))).toBeNull();
  });
});

describe("extractResumeText", () => {
  beforeEach(() => {
    vi.mocked(extractDocxText).mockReset();
  });

  it("reads a TXT file and tidies the whitespace", async () => {
    const text = await extractResumeText(file("resume.txt", `${RESUME_TEXT}\n\n\n   `));

    expect(text).toContain("Jane Doe");
    expect(text).toContain("Node.js and PostgreSQL");
    expect(text).not.toMatch(/\n{3,}/);
  });

  it("reads a Markdown file", async () => {
    const text = await extractResumeText(file("resume.md", `# ${RESUME_TEXT}`));

    expect(text.startsWith("# Jane Doe")).toBe(true);
  });

  it("rejects a file larger than the 10 MB limit", async () => {
    const oversized = file("resume.txt");
    Object.defineProperty(oversized, "size", { value: MAX_RESUME_FILE_BYTES + 1 });

    await expect(extractResumeText(oversized)).rejects.toBeInstanceOf(ResumeExtractionError);
    await expect(extractResumeText(oversized)).rejects.toThrow(/too large/i);
  });

  it("rejects an unsupported file type with a helpful message", async () => {
    await expect(extractResumeText(file("photo.png"))).rejects.toThrow(/Unsupported file type/i);
  });
});

describe("extractResumeText (DOCX -> backend)", () => {
  it("sends the DOCX to the server and normalises the returned text", async () => {
    const docx = file("resume.docx");
    vi.mocked(extractDocxText).mockResolvedValue({
      data: { text: `${RESUME_TEXT}\n\n\n   `, characters: 200 },
    });

    const text = await extractResumeText(docx);

    expect(extractDocxText).toHaveBeenCalledWith(docx);
    expect(text).toContain("Node.js and PostgreSQL");
    expect(text).not.toMatch(/\n{3,}/);
  });

  it("surfaces the backend's error message instead of a generic one", async () => {
    vi.mocked(extractDocxText).mockRejectedValue(new ApiError("No text found in that DOCX file.", 422));

    await expect(extractResumeText(file("resume.docx"))).rejects.toThrow(
      /No text found in that DOCX file/,
    );
  });
});
