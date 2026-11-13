import type { RunEvent } from "@diwan/contracts";
import type { ReactNode } from "react";

import { displayText } from "./agent-text.js";
import { formatTime, runErrorKey } from "./present.js";

export type Translate = (key: string, values?: Record<string, unknown>) => string;

/**
 * A run error in the page's language: the desktop's own text for a failure code it knows;
 * otherwise a general sentence, with the original English under Details, kept left to right as
 * its own block so its punctuation stays in place.
 */
export function RunErrorText({
  payload,
  t,
}: Readonly<{
  payload: Extract<RunEvent, { type: "error" }>["payload"];
  t: Translate;
}>): React.JSX.Element {
  const key = runErrorKey(payload.code);
  if (key !== null) return <span>{t(key)}</span>;
  return (
    <span className="dw-run-error">
      <span>{t("run.error.unknown")}</span>
      <details className="dw-run-error__details">
        <summary>{t("run.error.details")}</summary>
        <div className="dw-run-error__text" dir="ltr" lang="en">
          {displayText(payload.message)}
        </div>
      </details>
    </span>
  );
}

/** Agent text (titles, summaries) in either language: its own direction, isolated, and unable to reorder itself. */
export const free = (text: string): React.JSX.Element => <bdi>{displayText(text)}</bdi>;

/** One timeline row per run event, in plain language (U3); usage is not a step. */
export function timelineOf(
  events: readonly RunEvent[],
  t: Translate,
  intl: string,
): {
  key: number;
  kind: "Step" | "Tool" | "Test";
  title: ReactNode;
  detail?: ReactNode;
  time: string;
}[] {
  const rows = [];
  for (const event of events) {
    const time = formatTime(event.at, intl);
    const ltr = (text: string) => <bdi dir="ltr">{displayText(text)}</bdi>;
    const row = (kind: "Step" | "Tool" | "Test", title: ReactNode, detail?: ReactNode) => ({
      key: event.seq,
      kind,
      title,
      time,
      ...(detail === undefined ? {} : { detail }),
    });
    switch (event.type) {
      case "started":
        rows.push(
          row(
            "Step",
            t("run.event.started"),
            ltr(`${event.payload.adapter} ${event.payload.adapterVersion}`),
          ),
        );
        break;
      case "activity":
        rows.push(row("Step", free(event.payload.summary)));
        break;
      case "tool_call":
        rows.push(row("Tool", free(event.payload.summary), ltr(event.payload.tool)));
        break;
      case "command":
        rows.push(row("Tool", t("run.event.command"), ltr(event.payload.command)));
        break;
      case "file_changed":
        rows.push(
          row("Step", t(`run.event.file.${event.payload.change}`), ltr(event.payload.path)),
        );
        break;
      case "question":
        rows.push(row("Step", t("run.event.question"), free(event.payload.text)));
        break;
      case "rate_limited":
        rows.push(row("Step", t("run.event.rateLimited")));
        break;
      case "checkpoint":
        rows.push(row("Step", t("run.event.checkpoint"), ltr(event.payload.sha.slice(0, 7))));
        break;
      case "paused":
        rows.push(row("Step", t("run.event.paused")));
        break;
      case "finished":
        rows.push(row("Step", t(`run.event.finished.${event.payload.outcome}`)));
        break;
      case "error":
        rows.push(
          row("Step", t("run.event.error"), <RunErrorText payload={event.payload} t={t} />),
        );
        break;
      case "usage":
        break;
    }
  }
  return rows;
}
