import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage } from "./api/client";
import { listProfiles } from "./api/profiles";
import { getEmbeddingStats, getHealth, indexEmbeddings } from "./api/system";
import type { EmbeddingStats, Profile } from "./api/types";
import Header from "./components/Header";
import MatchesTab from "./components/MatchesTab";
import ProfileTab from "./components/ProfileTab";
import SearchTab from "./components/SearchTab";
import TabNav from "./components/TabNav";
import type { TabId } from "./components/TabNav";

/**
 * Dashboard shell: owns the API-connectivity pill, embedding stats, the saved
 * profile list and the active profile that the search/matches tabs score against.
 */
export default function App() {
  const [tab, setTab] = useState<TabId>("profile");
  const [online, setOnline] = useState(false);
  const [systemError, setSystemError] = useState<string | null>(null);
  const [stats, setStats] = useState<EmbeddingStats | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<number | null>(null);
  const [indexing, setIndexing] = useState(false);
  const [indexNote, setIndexNote] = useState<string | null>(null);

  const loadSystem = useCallback(async () => {
    try {
      const [health, embeddingStats] = await Promise.all([getHealth(), getEmbeddingStats()]);
      setOnline(health.status === "ok");
      setStats(embeddingStats.data);
      setSystemError(null);
    } catch (error) {
      setOnline(false);
      setSystemError(errorMessage(error));
    }
  }, []);

  const loadProfiles = useCallback(async () => {
    try {
      const response = await listProfiles({ limit: 100 });
      setProfiles(response.data);
    } catch (error) {
      setSystemError(errorMessage(error));
    }
  }, []);

  const refresh = useCallback(async () => {
    await Promise.all([loadSystem(), loadProfiles()]);
  }, [loadSystem, loadProfiles]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleIndexJobs = useCallback(async () => {
    setIndexing(true);
    setIndexNote(null);
    try {
      await indexEmbeddings({ target: "jobs" });
      await loadSystem();
      setIndexNote("Job embeddings refreshed.");
    } catch (error) {
      setIndexNote(`Indexing failed: ${errorMessage(error)}`);
    } finally {
      setIndexing(false);
    }
  }, [loadSystem]);

  const activeProfile = useMemo(
    () => profiles.find((profile) => profile.id === activeProfileId) ?? null,
    [profiles, activeProfileId],
  );

  const activeSkills =
    activeProfile && activeProfile.skills.length > 0 ? activeProfile.skills : undefined;

  return (
    <div className="flex min-h-full flex-col">
      <Header
        online={online}
        systemError={systemError}
        stats={stats}
        onRefresh={refresh}
        onIndexJobs={handleIndexJobs}
        indexing={indexing}
        indexNote={indexNote}
      />

      <TabNav active={tab} onChange={setTab} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {tab === "profile" && (
          <ProfileTab
            profiles={profiles}
            activeProfileId={activeProfileId}
            activeProfile={activeProfile}
            onSelectProfile={setActiveProfileId}
            onProfilesChanged={refresh}
            onViewMatches={() => setTab("matches")}
          />
        )}

        {tab === "search" && <SearchTab profileSkills={activeSkills} />}

        {tab === "matches" && (
          <MatchesTab activeProfile={activeProfile} onGoToProfile={() => setTab("profile")} />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-4 text-xs text-slate-400 sm:px-6 lg:px-8">
          AI Job Match Agent · React + Vite + TypeScript + Tailwind → Express REST API → SQLite +
          embeddings
        </div>
      </footer>
    </div>
  );
}
