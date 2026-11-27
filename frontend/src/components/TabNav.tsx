export type TabId = "profile" | "search" | "matches";

const TABS: Array<{ id: TabId; label: string; hint: string }> = [
  { id: "profile", label: "Resume & Profile", hint: "extract · edit" },
  { id: "search", label: "Job Search", hint: "semantic + filters" },
  { id: "matches", label: "Matches", hint: "score by profile" },
];

export default function TabNav({
  active,
  onChange,
}: {
  active: TabId;
  onChange: (id: TabId) => void;
}) {
  return (
    <nav className="border-b border-slate-200 bg-white" aria-label="Sections">
      <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6 lg:px-8" role="tablist">
        {TABS.map((tab) => {
          const isActive = active === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.id)}
              className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-medium transition ${
                isActive
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              }`}
            >
              {tab.label}
              <span className="ml-2 hidden text-xs font-normal text-slate-400 sm:inline">
                {tab.hint}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
