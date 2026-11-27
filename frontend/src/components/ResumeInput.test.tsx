import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ResumeInput from "./ResumeInput";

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
