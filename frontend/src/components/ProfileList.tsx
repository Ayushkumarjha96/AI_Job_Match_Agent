import { useState } from "react";
import type { Profile } from "../api/types";
import { initials } from "../lib/format";
import Button from "./ui/Button";

interface ProfileListProps {
  profiles: Profile[];
  activeId: number | null;
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
  deletingId: number | null;
}

/** Saved profiles: click to make active, with an inline two-step delete. */
export default function ProfileList({
  profiles,
  activeId,
  onSelect,
  onDelete,
  deletingId,
}: ProfileListProps) {
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  return (
    <ul className="divide-y divide-slate-100">
      {profiles.map((profile) => {
        const isActive = profile.id === activeId;
        const isPending = profile.id === pendingDeleteId;
        return (
          <li key={profile.id} className="flex items-center gap-3 py-2">
            <button
              type="button"
              onClick={() => onSelect(profile.id)}
              className={`flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition ${
                isActive ? "bg-indigo-50 ring-1 ring-indigo-200" : "hover:bg-slate-50"
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                {initials(profile.fullName) || "?"}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-slate-800">
                  {profile.fullName}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {profile.headline || profile.email || `${profile.skills.length} skills`}
                </span>
              </span>
            </button>

            {isPending ? (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="sm"
                  variant="danger"
                  type="button"
                  loading={deletingId === profile.id}
                  onClick={() => {
                    onDelete(profile.id);
                    setPendingDeleteId(null);
                  }}
                >
                  Delete
                </Button>
                <Button size="sm" variant="ghost" type="button" onClick={() => setPendingDeleteId(null)}>
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                type="button"
                aria-label={`Delete ${profile.fullName}`}
                onClick={() => setPendingDeleteId(profile.id)}
              >
                Delete
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
