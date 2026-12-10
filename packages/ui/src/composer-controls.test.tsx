import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ContextBar } from "./composer-controls.js";

describe("ContextBar", () => {
  it.each([
    [-5, 0],
    [37.5, 37.5],
    [120, 100],
  ])("exposes %s as %s percent within the context window", (percent, value) => {
    const summary = "Context used";
    const markup = renderToStaticMarkup(<ContextBar summary={summary} percent={percent} />);
    expect(markup).toContain("<meter");
    expect(markup).toContain('min="0"');
    expect(markup).toContain('max="100"');
    expect(markup).toContain(`value="${String(value)}"`);
    const label = /aria-labelledby="([^"]+)"/u.exec(markup)?.[1];
    expect(label).toBeDefined();
    expect(markup).toContain(`id="${label ?? ""}">${summary}</p>`);
    expect(markup).not.toContain("aria-describedby");
  });

  it("associates the warning with the context reading", () => {
    const note = "Start a fresh conversation before the context fills.";
    const markup = renderToStaticMarkup(
      <ContextBar summary="Context used" percent={95} tone="warning" note={note} />,
    );
    const description = /aria-describedby="([^"]+)"/u.exec(markup)?.[1];
    expect(description).toBeDefined();
    expect(markup).toContain(`id="${description ?? ""}">${note}</p>`);
    expect(markup).toContain('data-tone="warning"');
  });
});
