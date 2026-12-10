import { expect, it } from "vitest";

import { draftKey, draftSlug, emptyDraft } from "./new-project-draft.js";

it("derives project identifiers from the name and keeps explicit edits", () => {
  const draft = { ...emptyDraft, name: "2026 Release Notes!" };
  expect(draftKey(draft)).toBe("REL");
  expect(draftSlug(draft)).toBe("2026-release-notes");

  const edited = { ...draft, key: "DOC", slug: "release-documents" };
  expect(draftKey(edited)).toBe("DOC");
  expect(draftSlug(edited)).toBe("release-documents");
});
