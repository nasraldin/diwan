import {
  CapsuleButton,
  EmptyState,
  InlineAlert,
  KeyValueRow,
  LibraryItem,
  ModalShell,
  SettingsGroup,
  Tabs,
  TextField,
  TimelineEvent,
} from "@diwan/ui";
import { useState } from "react";

import { desktop } from "../../bridge.js";
import { useT } from "../../i18n.js";
import { navigateWithinWorkflow } from "../../route.js";
import { PreviewHeading, PreviewRows } from "./lifecycle.js";

const tabs = ["all", "docs", "images", "exports", "favourites", "skills"] as const;
type LibraryTab = (typeof tabs)[number];

const items = [
  { name: "refund-rules.md", kind: "docs", origin: "AJR-147", size: "4.2 KB" },
  { name: "checkout-flow.png", kind: "images", origin: "AJR-144", size: "128 KB" },
  { name: "AJR-147-run.html", kind: "exports", origin: "AJR-147", size: "38 KB" },
  { name: "release-checklist.md", kind: "docs", origin: "AJR-191", size: "6.1 KB" },
  { name: "booking-states.png", kind: "images", origin: "AJR-142", size: "89 KB" },
  { name: "cancellation-api.md", kind: "docs", origin: "AJR-142", size: "2.3 KB" },
  { name: "AJR-139-run.html", kind: "exports", origin: "AJR-139", size: "31 KB" },
  { name: "guest-checkout.md", kind: "docs", origin: "AJR-144", size: "3.8 KB" },
] as const;
type Artifact = (typeof items)[number];
const refund = [
  "taskFrames.criterion.item1",
  "taskFrames.criterion.item2",
  "taskFrames.criterion.item3",
  "taskFrames.criterion.item4",
  "taskFrames.criterion.item5",
] as const;
const events = [
  { kind: "Step", time: "12:02", title: "libraryFrames.started" },
  { kind: "Tool", time: "12:04", title: "workPreview.readFiles" },
  { kind: "Test", time: "12:09", title: "workPreview.failedLead" },
  { kind: "Tool", time: "12:14", title: "libraryFrames.edited" },
] as const;

export function LibraryPreview(): React.JSX.Element {
  const { t } = useT();
  const [tab, setTab] = useState<LibraryTab>("all");
  const [query, setQuery] = useState("");
  const [empty, setEmpty] = useState(false);
  const [grid, setGrid] = useState(true);
  const [favourites, setFavourites] = useState<ReadonlySet<string>>(new Set(["refund-rules.md"]));
  const [removed, setRemoved] = useState<readonly string[]>([]);
  const [active, setActive] = useState<Artifact>();
  const [menu, setMenu] = useState<string>();
  const [remove, setRemove] = useState<Artifact>();
  const [notice, setNotice] = useState("");
  const [task, setTask] = useState("all");
  const visible = empty
    ? []
    : items.filter(
        ({ name, kind, origin }) =>
          !removed.includes(name) &&
          (tab === "all" || tab === kind || (tab === "favourites" && favourites.has(name))) &&
          (task === "all" || origin === task) &&
          name.toLowerCase().includes(query.trim().toLowerCase()),
      );

  function toggleFavourite(name: string): void {
    const next = new Set(favourites);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    setFavourites(next);
  }

  function download(sample: Artifact): void {
    if (sample.kind === "images") return;
    const body =
      sample.kind === "exports"
        ? events.map(({ time, title }) => `${time} ${t(title)}`).join("\n")
        : sample.name === "refund-rules.md"
          ? [t("management.library.refunds"), ...refund.map((key) => t(key))].join("\n")
          : t("management.library.releaseBody");
    const filename =
      sample.kind === "exports" ? sample.name.replace(/\.html$/, ".txt") : sample.name;
    void desktop.dialog.saveText(filename, body).catch(() => {
      setNotice(t("libraryFrames.saveError"));
    });
  }

  function actionMenu(sample: Artifact): React.JSX.Element | null {
    if (menu !== sample.name) return null;
    return (
      <div
        className="dw-review-card dw-review-list dw-library-preview-menu"
        aria-label={t("management.library.itemMenu")}
        role="group"
      >
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            setActive(sample);
            setMenu(undefined);
          }}
        >
          {t("common.open")}
        </CapsuleButton>
        <CapsuleButton
          variant="Plain"
          disabled={sample.kind === "images"}
          onClick={() => {
            download(sample);
            setMenu(undefined);
          }}
        >
          {t("libraryFrames.download")}
        </CapsuleButton>
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            toggleFavourite(sample.name);
            setMenu(undefined);
          }}
        >
          {t(
            favourites.has(sample.name)
              ? "management.library.unfavourite"
              : "management.library.favourite",
          )}
        </CapsuleButton>
        <CapsuleButton
          variant="Plain"
          onClick={() => {
            setRemove(sample);
            setMenu(undefined);
          }}
        >
          {t("libraryFrames.delete")}
        </CapsuleButton>
      </div>
    );
  }

  return (
    <div className="dw-review-section">
      <PreviewHeading title={t("nav.library")}>
        <TextField
          type="search"
          label={t("management.library.search")}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        <label className="dw-select-field">
          <span>{t("workPreview.tasks")}</span>
          <select
            value={task}
            onChange={(event) => {
              setTask(event.currentTarget.value);
            }}
          >
            <option value="all">{t("libraryFrames.allTasks")}</option>
            {[...new Set(items.map(({ origin }) => origin))].map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        <CapsuleButton
          variant="Glass"
          onClick={() => {
            setGrid(!grid);
            setMenu(undefined);
          }}
        >
          {t(grid ? "management.library.list" : "management.library.grid")}
        </CapsuleButton>
        <CapsuleButton
          variant="Plain"
          aria-pressed={empty}
          onClick={() => {
            setEmpty(!empty);
            setMenu(undefined);
          }}
        >
          {t("libraryFrames.emptyExample")}
        </CapsuleButton>
      </PreviewHeading>
      {notice !== "" && <InlineAlert tone="Error" title={notice} />}
      <Tabs
        items={tabs.map((id) => ({ id, label: t(`management.library.${id}`) }))}
        selected={tab}
        onSelect={(next) => {
          setTab(next);
          setMenu(undefined);
        }}
        idPrefix="library-preview"
        label={t("nav.library")}
      />
      <div
        role="tabpanel"
        id={`library-preview-panel-${tab}`}
        aria-labelledby={`library-preview-tab-${tab}`}
        className="dw-review-section"
      >
        {tab === "skills" ? (
          <PreviewRows
            title={t("library.tab.skills")}
            rows={[
              {
                title: t("library.builtInEnAr"),
                description: t("library.builtInEnArDesc"),
                end: (
                  <CapsuleButton
                    variant="Glass"
                    onClick={() => {
                      navigateWithinWorkflow("languages");
                    }}
                  >
                    {t("common.open")}
                  </CapsuleButton>
                ),
              },
            ]}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            icon="File Code"
            title={t(empty ? "libraryFrames.emptyTitle" : "management.library.noMatch")}
            body={t(empty ? "libraryFrames.emptyBody" : "management.library.noMatchBody")}
            action={
              !empty && (
                <CapsuleButton
                  variant="Glass"
                  onClick={() => {
                    setQuery("");
                    setTask("all");
                    setTab("all");
                  }}
                >
                  {t("libraryFrames.clear")}
                </CapsuleButton>
              )
            }
          />
        ) : grid ? (
          <div className="dw-preview-library-grid">
            {visible.map((sample) => (
              <div key={sample.name} className="dw-library-preview-anchor">
                <LibraryItem
                  name={sample.name}
                  details={`${sample.origin} · ${sample.size}`}
                  favourite={favourites.has(sample.name)}
                  onOpen={() => {
                    setActive(sample);
                    setMenu(undefined);
                  }}
                  onMore={() => {
                    setMenu(menu === sample.name ? undefined : sample.name);
                  }}
                  moreLabel={t("management.library.itemMenu")}
                />
                {actionMenu(sample)}
              </div>
            ))}
          </div>
        ) : (
          <PreviewRows
            title={t("library.artifactsSection")}
            rows={visible.map((sample) => ({
              id: sample.name,
              title: <bdi>{sample.name}</bdi>,
              description: (
                <bdi>
                  {sample.origin} · {sample.size}
                </bdi>
              ),
              end: (
                <div className="dw-review-actions dw-library-preview-anchor">
                  <CapsuleButton
                    variant="Plain"
                    onClick={() => {
                      setActive(sample);
                      setMenu(undefined);
                    }}
                  >
                    {t("common.open")}
                  </CapsuleButton>
                  <CapsuleButton
                    variant="Glass"
                    aria-expanded={menu === sample.name}
                    onClick={() => {
                      setMenu(menu === sample.name ? undefined : sample.name);
                    }}
                  >
                    {t("management.library.itemMenu")}
                  </CapsuleButton>
                  {actionMenu(sample)}
                </div>
              ),
            }))}
          />
        )}
      </div>
      {remove !== undefined && (
        <ModalShell
          open
          title={t(
            remove.name === "checkout-flow.png" ? "libraryFrames.refused" : "libraryFrames.delete",
          )}
          onOpenChange={(open) => {
            if (!open) setRemove(undefined);
          }}
          closeLabel={t("common.close")}
          {...(remove.name !== "checkout-flow.png"
            ? {
                primaryAction: {
                  label: t("libraryFrames.delete"),
                  tone: "danger",
                  onClick: () => {
                    setRemoved([...removed, remove.name]);
                    setRemove(undefined);
                  },
                },
                secondaryAction: {
                  label: t("common.cancel"),
                  onClick: () => {
                    setRemove(undefined);
                  },
                },
              }
            : {})}
        >
          {remove.name === "checkout-flow.png" ? (
            <InlineAlert
              tone="Warning"
              title={t("libraryFrames.required", { task: remove.origin })}
              body={<bdi>{remove.name}</bdi>}
            />
          ) : (
            <p>
              <bdi>{remove.name}</bdi>
            </p>
          )}
        </ModalShell>
      )}
      {active !== undefined && (
        <ModalShell
          open
          size="880"
          title={active.name}
          subtitle={`${active.origin} · ${active.size}`}
          closeLabel={t("common.close")}
          onOpenChange={(open) => {
            if (!open) setActive(undefined);
          }}
          primaryAction={{
            label: t("libraryFrames.download"),
            disabled: active.kind === "images",
            onClick: () => {
              download(active);
            },
          }}
          secondaryAction={{
            label: t(
              favourites.has(active.name)
                ? "management.library.unfavourite"
                : "management.library.favourite",
            ),
            onClick: () => {
              toggleFavourite(active.name);
            },
          }}
        >
          <ArtifactViewer artifact={active} />
        </ModalShell>
      )}
    </div>
  );
}

function ArtifactViewer({ artifact }: Readonly<{ artifact: Artifact }>): React.JSX.Element {
  const { t } = useT();
  if (artifact.kind === "images") {
    return (
      <figure className="dw-library-checkout dw-review-card dw-review-section">
        <figcaption>{t("libraryFrames.imagePreview")}</figcaption>
        <h2>
          {t(
            artifact.name === "checkout-flow.png" ? "libraryFrames.checkout" : "workPreview.cancel",
          )}
        </h2>
        {artifact.name === "checkout-flow.png" ? (
          <SettingsGroup>
            <KeyValueRow label={t("libraryFrames.room")} value={<bdi>$540.00</bdi>} />
            <KeyValueRow label={t("libraryFrames.taxes")} value={<bdi>$64.80</bdi>} />
            <KeyValueRow label={t("libraryFrames.total")} value={<bdi>$604.80</bdi>} />
          </SettingsGroup>
        ) : (
          <p>{t("taskFrames.description")}</p>
        )}
      </figure>
    );
  }
  if (artifact.kind === "exports") {
    return (
      <article className="dw-review-section">
        <h2>
          {t(
            artifact.origin === "AJR-147"
              ? "lifecycle.discussion.subject"
              : "workPreview.pagination",
          )}
        </h2>
        <p>{t("libraryFrames.exportBody")}</p>
        <ul className="dw-preview-rows dw-review-card">
          {events.map(({ kind, time, title }, index) => (
            <TimelineEvent
              key={time}
              kind={kind}
              title={t(title)}
              time={time}
              showLine={index < events.length - 1}
            />
          ))}
        </ul>
      </article>
    );
  }
  return (
    <article className="dw-review-section">
      <h2>
        {t(
          artifact.name === "refund-rules.md"
            ? "management.library.refunds"
            : "management.library.release",
        )}
      </h2>
      {artifact.name === "refund-rules.md" ? (
        <>
          <p>{t("taskFrames.useCheckin")}</p>
          <ul>
            {refund.map((key) => (
              <li key={key}>{t(key)}</li>
            ))}
          </ul>
        </>
      ) : (
        <p>{t("management.library.releaseBody")}</p>
      )}
    </article>
  );
}
