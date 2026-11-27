import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ResumeExtractionError, extractResumeText } from "../lib/resumeExtract";
import ResumeInput from "./ResumeInput";

// Keep the real error class and constants, but stub the heavy extractor so the
// upload wiring can be tested without ever loading pdf.js or mammoth.
vi.mock("../lib/resumeExtract", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/resumeExtract")>();
  return { ...actual, extractResumeText: vi.fn() };
});

const LONG_RESUME =
  "Jane Doe — Senior Backend Engineer with 7 years of experience building Node.js and PostgreSQL services.";

describe("ResumeInput", () => {
  it("disables extraction until the resume is long enough", () => {
    const onExtract = vi.fn();
    const { rerender } = render(
      <ResumeInput value="too short" onChange={() => {}} onExtract={onExtract} extracting={false} />,
    );

    const button = () =>
      screen.getByRole("button", { name: /extract & save profile/i }) as HTMLButtonElement;

    expect(button().disabled).toBe(true);
    expect(screen.getByText(/Minimum 30 characters/)).toBeDefined();

    rerender(
      <ResumeInput value={LONG_RESUME} onChange={() => {}} onExtract={onExtract} extracting={false} />,
    );

    expect(button().disabled).toBe(false);
    expect(screen.getByText(/Ready to extract/)).toBeDefined();

    fireEvent.click(button());
    expect(onExtract).toHaveBeenCalledTimes(1);
  });

  it("propagates edits through onChange", () => {
    const onChange = vi.fn();
    render(
      <ResumeInput value="" onChange={onChange} onExtract={() => {}} extracting={false} />,
    );

    fireEvent.change(screen.getByPlaceholderText(/paste your resume/i), {
      target: { value: "hello" },
    });
    expect(onChange).toHaveBeenCalledWith("hello");
  });

  it("shows a busy label while extracting", () => {
    render(
      <ResumeInput value={LONG_RESUME} onChange={() => {}} onExtract={() => {}} extracting />,
    );
    expect(screen.getByText("Extracting…")).toBeDefined();
  });
});

describe("ResumeInput file upload", () => {
  beforeEach(() => {
    vi.mocked(extractResumeText).mockReset();
  });

  function fileInput(container: HTMLElement): HTMLInputElement {
    const input = container.querySelector('input[type="file"]');
    if (!(input instanceof HTMLInputElement)) throw new Error("file input not found");
    return input;
  }

  /** Controlled harness, like ProfileTab's `resumeText` state in the real app. */
  function renderInput() {
    const onChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState("");
      return (
        <ResumeInput
          value={value}
          onChange={(next) => {
            onChange(next);
            setValue(next);
          }}
          onExtract={() => {}}
          extracting={false}
        />
      );
    }
    const { container } = render(<Harness />);
    return { container, onChange };
  }

  it("accepts PDF, DOCX, TXT and MD files", () => {
    const { container } = renderInput();
    expect(fileInput(container).accept).toBe(".pdf,.docx,.txt,.md");
  });

  it("fills the textarea with the extracted PDF text (no backend call)", async () => {
    vi.mocked(extractResumeText).mockResolvedValue(
      "Jane Doe — AI Engineer with 4 years of Node.js experience.",
    );
    const { container, onChange } = renderInput();

    const pdf = new File(["pdf-bytes"], "resume.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput(container), { target: { files: [pdf] } });

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        "Jane Doe — AI Engineer with 4 years of Node.js experience.",
      ),
    );
    expect(extractResumeText).toHaveBeenCalledWith(pdf);
    // The counter must reflect the extracted text, never a stale "0 characters".
    expect(screen.getByText(/Loaded: resume\.pdf • [1-9]\d* characters/)).toBeDefined();
  });

  it("fills the textarea with the extracted DOCX text", async () => {
    vi.mocked(extractResumeText).mockResolvedValue(
      "Jane Doe — DOCX resume text that is long enough to extract.",
    );
    const { container, onChange } = renderInput();

    const docx = new File(["docx-bytes"], "resume.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
    fireEvent.change(fileInput(container), { target: { files: [docx] } });

    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith(
        "Jane Doe — DOCX resume text that is long enough to extract.",
      ),
    );
    expect(extractResumeText).toHaveBeenCalledWith(docx);
    expect(screen.getByText(/Loaded: resume\.docx/)).toBeDefined();
  });

  it("shows a clear error and leaves the textarea untouched when extraction fails", async () => {
    vi.mocked(extractResumeText).mockRejectedValue(
      new ResumeExtractionError(
        "Could not extract text from this PDF. The PDF may be scanned/image-only.",
      ),
    );
    const { container, onChange } = renderInput();

    fireEvent.change(fileInput(container), {
      target: { files: [new File(["x"], "scan.pdf", { type: "application/pdf" })] },
    });

    await waitFor(() =>
      expect(screen.getByText(/Could not extract text from this PDF/)).toBeDefined(),
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("drops the file name once the parent clears the text, instead of showing '0 characters'", async () => {
    vi.mocked(extractResumeText).mockResolvedValue(LONG_RESUME);

    function ClearableHarness() {
      const [value, setValue] = useState("");
      return (
        <div>
          <button type="button" onClick={() => setValue("")}>
            simulate-extract-clear
          </button>
          <ResumeInput value={value} onChange={setValue} onExtract={() => {}} extracting={false} />
        </div>
      );
    }
    const { container } = render(<ClearableHarness />);

    fireEvent.change(fileInput(container), {
      target: { files: [new File(["x"], "resume.pdf", { type: "application/pdf" })] },
    });
    await waitFor(() => expect(screen.getByText(/Loaded: resume\.pdf • \d+ characters/)).toBeDefined());

    fireEvent.click(screen.getByText("simulate-extract-clear"));

    expect(screen.getByText("0 characters")).toBeDefined();
    expect(screen.queryByText(/Loaded:/)).toBeNull();
  });
});
