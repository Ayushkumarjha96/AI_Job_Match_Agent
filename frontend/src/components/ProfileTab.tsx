import { useState } from "react";
import { createProfile, deleteProfile, extractProfile, updateProfile } from "../api/profiles";
import type { Profile, ProfileInput } from "../api/types";
import { useAsyncAction } from "../hooks/useAsyncAction";
import Button from "./ui/Button";
import Card from "./ui/Card";
import EmptyState from "./ui/EmptyState";
import ErrorBanner from "./ui/ErrorBanner";
import ProfileForm from "./ProfileForm";
import ProfileList from "./ProfileList";
import ProfileSummary from "./ProfileSummary";
import ResumeInput from "./ResumeInput";

interface ProfileTabProps {
  profiles: Profile[];
  activeProfileId: number | null;
  activeProfile: Profile | null;
  onSelectProfile: (id: number | null) => void;
  /** Re-load the profile list + embedding stats after a write. */
  onProfilesChanged: () => Promise<void>;
  onViewMatches: () => void;
}

/**
 * Resume import (LLM extraction), manual create/edit, saved-profile list and
 * the structured view of the currently selected profile.
 */
export default function ProfileTab({
  profiles,
  activeProfileId,
  activeProfile,
  onSelectProfile,
  onProfilesChanged,
  onViewMatches,
}: ProfileTabProps) {
  const [resumeText, setResumeText] = useState("");
  const [extractNote, setExtractNote] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const extract = useAsyncAction(extractProfile);
  const save = useAsyncAction((input: ProfileInput, id: number | null) =>
    id != null ? updateProfile(id, input) : createProfile(input),
  );
  const remove = useAsyncAction(deleteProfile);

  const editorProfile =
    editingId != null ? profiles.find((profile) => profile.id === editingId) ?? null : null;
  const editorOpen = creating || editingId != null;

  function openCreate() {
    setCreating(true);
    setEditingId(null);
    save.reset();
  }

  function openEdit() {
    if (activeProfileId == null) return;
    setCreating(false);
    setEditingId(activeProfileId);
    save.reset();
  }

  function closeEditor() {
    setCreating(false);
    setEditingId(null);
    save.reset();
  }

  async function handleExtract() {
    setExtractNote(null);
    const result = await extract.run({ resumeText });
    if (!result.ok) return;

    const { data: profile, meta } = result.data;
    await onProfilesChanged();
    onSelectProfile(profile.id);
    setResumeText("");
    setExtractNote(
      `Extracted “${profile.fullName}” with ${meta.model} in ${meta.attempts} attempt(s)${
        meta.embedded ? " and generated its embedding." : " (embedding pending)."
      }`,
    );
  }

  async function handleSave(input: ProfileInput) {
    const result = await save.run(input, editingId);
    if (!result.ok) return;

    const profile = result.data.data;
    await onProfilesChanged();
    onSelectProfile(profile.id);
    closeEditor();
  }

  async function handleDelete(id: number) {
    setDeletingId(id);
    const result = await remove.run(id);
    setDeletingId(null);
    if (!result.ok) return;

    if (activeProfileId === id) onSelectProfile(null);
    if (editingId === id) closeEditor();
    await onProfilesChanged();
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-slate-900">Import from resume</h2>
          <p className="mt-1 mb-4 text-xs text-slate-500">
            Paste or upload a resume. The LLM extracts a structured profile — skills, experience,
            education, location and preferences — validates it, and stores it.
          </p>
          <ResumeInput
            value={resumeText}
            onChange={setResumeText}
            onExtract={handleExtract}
            extracting={extract.loading}
          />
          {extract.error && (
            <div className="mt-3">
              <ErrorBanner error={extract.error} />
            </div>
          )}
          {extractNote && (
            <p className="mt-3 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800">
              {extractNote}
            </p>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Saved profiles ({profiles.length})
            </h2>
            <Button size="sm" variant="secondary" type="button" onClick={openCreate}>
              New profile
            </Button>
          </div>

          {profiles.length > 0 ? (
            <ProfileList
              profiles={profiles}
              activeId={activeProfileId}
              onSelect={(id) => onSelectProfile(id)}
              onDelete={handleDelete}
              deletingId={deletingId}
            />
          ) : (
            <EmptyState
              title="No profiles yet"
              description="Extract one from a resume above, or create one manually."
            />
          )}

          {remove.error && (
            <div className="mt-3">
              <ErrorBanner error={remove.error} />
            </div>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        {editorOpen ? (
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">
                {editorProfile ? `Edit ${editorProfile.fullName}` : "New profile"}
              </h2>
              <Button size="sm" variant="ghost" type="button" onClick={closeEditor}>
                Close
              </Button>
            </div>
            <ProfileForm
              initial={editorProfile}
              saving={save.loading}
              deleting={remove.loading && deletingId === editingId}
              error={save.error}
              onSave={handleSave}
              onDelete={editorProfile ? () => handleDelete(editorProfile.id) : undefined}
              onReset={closeEditor}
            />
          </Card>
        ) : activeProfile ? (
          <Card className="p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-slate-900">Profile details</h2>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" type="button" onClick={openEdit}>
                  Edit
                </Button>
                <Button size="sm" type="button" onClick={onViewMatches}>
                  View matches
                </Button>
              </div>
            </div>
            <ProfileSummary profile={activeProfile} />
          </Card>
        ) : (
          <Card className="p-5">
            <EmptyState
              title="No profile selected"
              description="Select a saved profile to inspect its extracted details, or import a resume to create one."
            />
          </Card>
        )}
      </div>
    </div>
  );
}
