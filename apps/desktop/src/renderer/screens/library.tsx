import { EmptyState, InlineAlert, LibraryItem, RegistryItem, SectionHeader, Tabs } from "@diwan/ui";
import { useEffect, useState } from "react";

import { api } from "../api.js";
import { useT } from "../i18n.js";
import { navigate } from "../route.js";
import { useShell } from "../shell/shell-context.js";

interface CollectedArtifact {
  readonly id: string;
  readonly runId: string;
  readonly path: string;
  readonly change: string;
  readonly taskKey: string;
}

function RunArtifacts({
  artifacts,
  loading,
}: Readonly<{ artifacts: readonly CollectedArtifact[]; loading: boolean }>): React.JSX.Element {
  const { t } = useT();
  if (loading) return <div className="dw-skeleton" />;
  if (artifacts.length === 0) {
    return (
      <EmptyState
        icon="File Code"
        title={t("library.empty.title")}
        body={t("library.empty.body")}
      />
    );
  }
  return (
    <div className="dw-library-grid">
      {artifacts.map((art) => (
        <LibraryItem
          key={art.id}
          name={art.path.split("/").pop() ?? art.path}
          details={`${art.taskKey} · ${art.change} · ${art.path}`}
          icon="File Code"
          onOpen={() => {
            navigate({ page: "run", runId: art.runId });
          }}
        />
      ))}
    </div>
  );
}

/** S18 · Library screen (real file_changed run artifacts + honest extension registry state). */
export function LibraryScreen(): React.JSX.Element {
  const { t } = useT();
  const { runs, recentRuns } = useShell();
  const [tab, setTab] = useState<"artifacts" | "skills">("artifacts");
  const [artifacts, setArtifacts] = useState<CollectedArtifact[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Recent runs include active runs. Fetch each run once before applying the display limit.
    const uniqueRuns = new Map([...(runs ?? []), ...recentRuns].map((run) => [run.id, run]));
    const combined = [...uniqueRuns.values()].slice(0, 8);
    if (combined.length === 0) {
      setArtifacts([]);
      return;
    }
    let active = true;
    setLoading(true);
    void Promise.all(
      combined.map(async (run) => {
        const page = await api.listRunEvents(run.id, -1).catch(() => null);
        if (!page) return [];
        const items: CollectedArtifact[] = [];
        for (const ev of page.events) {
          if (ev.type === "file_changed") {
            items.push({
              id: `${run.id}:${String(ev.seq)}`,
              runId: run.id,
              path: ev.payload.path,
              change: ev.payload.change,
              taskKey: run.taskKey,
            });
          }
        }
        return items;
      }),
    ).then((nested) => {
      if (active) {
        setArtifacts(nested.flat());
        setLoading(false);
      }
    });
    return () => {
      active = false;
    };
  }, [runs, recentRuns]);

  return (
    <div className="dw-library-page">
      <header className="dw-agents-page__head">
        <div className="dw-row-gap-12">
          <h1 className="dw-type-title-l">{t("nav.library")}</h1>
          <Tabs
            idPrefix="library-tab"
            label={t("nav.library")}
            selected={tab}
            onSelect={(next) => {
              setTab(next);
            }}
            items={[
              { id: "artifacts", label: t("library.tab.artifacts") },
              { id: "skills", label: t("library.tab.skills") },
            ]}
          />
        </div>
      </header>

      {tab === "artifacts" ? (
        <section className="dw-overview__section">
          <SectionHeader label={t("library.artifactsSection")} />
          <RunArtifacts artifacts={artifacts} loading={loading} />
        </section>
      ) : (
        <section className="dw-overview__section">
          <InlineAlert tone="Info" title={t("library.skillsUnavailable")} />
          <div className="dw-stack-10">
            <RegistryItem
              kind="pack"
              name={t("library.builtInEnAr")}
              description={t("library.builtInEnArDesc")}
              enabled
            />
          </div>
        </section>
      )}
    </div>
  );
}
