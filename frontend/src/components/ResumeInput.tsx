import type { ChangeEvent } from "react";
import { useRef, useState } from "react";
import Button from "./ui/Button";

const MIN_RESUME_LENGTH = 30;
const MAX_FILE_BYTES = 200_000;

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

  const tooShort = value.trim().length < MIN_RESUME_LENGTH;

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setFileError("That file is too large (max 200 KB).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onChange(String(reader.result ?? ""));
      setFileName(file.name);
      setFileError(null);
    };
    reader.onerror = () => setFileError("Could not read that file.");
    reader.readAsText(file);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-600">Resume text</span>
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.md,text/plain"
            className="hidden"
            onChange={handleFile}
          />
          <Button
            variant="secondary"
            size="sm"
            type="button"
            onClick={() => fileRef.current?.click()}
          >
            Upload file
          </Button>
        </div>
      </div>

      <textarea
        className="h-56 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed text-slate-800 shadow-sm placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
        placeholder="Paste your resume here, or upload a .txt / .md file…"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />

      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>
          {fileName ? `Loaded: ${fileName}` : `${value.trim().length} characters`}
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
