import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ProfileForm from "./ProfileForm";

function renderForm(onSave = vi.fn()) {
  const { container } = render(
    <ProfileForm
      initial={null}
      saving={false}
      deleting={false}
      error={null}
      onSave={onSave}
      onReset={() => {}}
    />,
  );
  // The form is the component root; submitting it directly avoids relying on
  // jsdom's submit-button navigation behaviour.
  const form = container.querySelector("form") as HTMLFormElement;
  return { form, onSave };
}

describe("ProfileForm", () => {
  it("blocks submission and reports a validation error when the name is too short", () => {
    const { form, onSave } = renderForm();

    fireEvent.change(screen.getByPlaceholderText("Jane Doe"), { target: { value: "J" } });
    fireEvent.submit(form);

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/Full name must be at least 2 characters/)).toBeDefined();
  });

  it("rejects an invalid email before calling the API", () => {
    const { form, onSave } = renderForm();

    fireEvent.change(screen.getByPlaceholderText("Jane Doe"), { target: { value: "Jane Doe" } });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "not-an-email" },
    });
    fireEvent.submit(form);

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/Enter a valid email address/)).toBeDefined();
  });

  it("coerces a valid form into the API payload", () => {
    const { form, onSave } = renderForm();

    fireEvent.change(screen.getByPlaceholderText("Jane Doe"), { target: { value: "Jane Doe" } });
    fireEvent.change(screen.getByPlaceholderText("jane@example.com"), {
      target: { value: "jane@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("Node.js, TypeScript, PostgreSQL"), {
      target: { value: "Node.js, TypeScript" },
    });
    fireEvent.change(screen.getByPlaceholderText("7"), { target: { value: "7" } });
    fireEvent.submit(form);

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: "Jane Doe",
        email: "jane@example.com",
        skills: ["Node.js", "TypeScript"],
        yearsExperience: 7,
        remoteOk: true,
      }),
    );
  });

  it("rejects a salary range where the maximum is below the minimum", () => {
    const { form, onSave } = renderForm();

    fireEvent.change(screen.getByPlaceholderText("Jane Doe"), { target: { value: "Jane Doe" } });
    fireEvent.change(screen.getByPlaceholderText("90000"), { target: { value: "120000" } });
    fireEvent.change(screen.getByPlaceholderText("120000"), { target: { value: "90000" } });
    fireEvent.submit(form);

    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText(/Maximum salary must be greater than or equal/)).toBeDefined();
  });

  it("renders an API error passed in from the parent", () => {
    render(
      <ProfileForm
        initial={null}
        saving={false}
        deleting={false}
        error={new Error("A profile with email jane@example.com already exists")}
        onSave={vi.fn()}
        onReset={() => {}}
      />,
    );
    expect(screen.getByRole("alert")).toBeDefined();
    expect(screen.getByText(/already exists/)).toBeDefined();
  });
});
