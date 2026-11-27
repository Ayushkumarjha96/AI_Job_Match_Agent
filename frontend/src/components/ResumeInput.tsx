import type { ChangeEvent } from "react";
import { useRef, useState } from "react";
import { RESUME_ACCEPT, ResumeExtractionError, extractResumeText } from "../lib/resumeExtract";
import Button from "./ui/Button";

const MIN_RESUME_LENGTH = 30;

interface ResumeInputProps {
  value: string;
  onChange: (value: string) => void;
  onExtract: () => void;
  extracting: boolean;
}

/** Paste-or-upload resume input. Extraction is initiated by the parent. */
export default function ResumeInput({ value, onChange, onExtract, extracting }: ResumeInputProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

  const tooShort = value.trim().length < MIN_RESUME_LENGTH;
  // The parent clears the textarea after a successful extraction, so only pair
  // the file name with a count while that file's text is actually still loaded.
  const showLoadedFile = fileName !== null && value.trim().length > 0;

  /**
   * Read the picked file into the textarea. PDF (pdf.js) and TXT/MD
   * (File.text()) are parsed in the browser; DOCX is parsed by the backend
   * because Mammoth only runs on Node. Nothing is sent to the profile
   * extraction API until the user clicks "Extract & save profile".
   */
  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    input.value = ""; // let the same file be re-selected after an error
    if (!file) return;

    setReading(true);
    setFileError(null);
    try {
      const text = await extractResumeText(file);
      onChange(text);
      setFileName(file.name);
    } catch (error) {
      setFileName(null);
      setFileError(
        error instanceof ResumeExtractionError ? error.message : "Could not read that file.",
      );
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-600">Resume text</span>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept={RESUME_ACCEPT}
            className="hidden"
            onChange={handleFile}
          />
          <Button
            variant="secondary"
            size="sm"
            type="button"
            loading={reading}
            onClick={() => fileRef.current?.click()}
          >
            {reading ? "Reading…" : "Upload file"}
          </Button>
        </div>
      </div>

      <textarea
        className="h-56 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-slate-800 shadow-sm placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        placeholder="Paste your resume here, or upload a PDF, DOCX, TXT, or MD file."
        value={value}
        onChange={(event) => {
          setFileName(null); // edited text is no longer the uploaded file's text
          onChange(event.target.value);
        }}
      />

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          {showLoadedFile
            ? `Loaded: ${fileName} • ${value.trim().length} characters`
            : `${value.trim().length} characters`}
        </span>
        <span className={tooShort ? "text-amber-600" : "text-emerald-600"}>
          {tooShort ? `Minimum ${MIN_RESUME_LENGTH} characters` : "Ready to extract"}
        </span>
      </div>

      {fileError && <p className="text-xs text-rose-600">{fileError}</p>}

      <Button type="button" onClick={onExtract} loading={extracting} disabled={tooShort}>
        {extracting ? "Extracting…" : "Extract & save profile"}
      </Button>
    </div>
  );
}
