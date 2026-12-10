import type { IconName, SwatchColour } from "@diwan/ui";

export const steps = ["mode", "basics", "code", "starter", "context", "agents", "review"] as const;
export type ProjectStep = (typeof steps)[number];

export const modes = [
  { id: "new", icon: "Sparkle" },
  { id: "import", icon: "Download" },
  { id: "local", icon: "Folder" },
] as const satisfies readonly { id: string; icon: IconName }[];
export type ProjectMode = (typeof modes)[number]["id"];

export const hosts = ["github", "gitlab", "local"] as const;
export const visibility = ["private", "internal", "public"] as const;
export const colours = ["indigo", "green", "red", "teal", "blue", "gray"] as const;
export const icons = [
  { id: "rocket", icon: "Rocket" },
  { id: "folder", icon: "Folder" },
  { id: "board", icon: "Board" },
  { id: "globe", icon: "Globe" },
] as const satisfies readonly { id: string; icon: IconName }[];

export const templates = [
  ["node", "Node + TypeScript", "pnpm, Vitest, ESLint, CI"],
  ["next", "Next.js", "App Router, Tailwind"],
  ["dotnet", ".NET Web API", "C#, xUnit"],
  ["python", "Python FastAPI", "uv, pytest"],
  ["swift", "SwiftUI", "Xcode, XCTest"],
  ["terraform", "Terraform", "tflint"],
  ["helm", "Helm", "chart-testing"],
  ["docs", "Astro", "MDX"],
] as const;
export const starterModes = ["empty", "template", "describe"] as const;
export const commitOptions = [
  "readme",
  "ignore",
  "instructions",
  "pipeline",
  "protect",
  "labels",
] as const;
export const licences = ["none", "Apache-2.0", "MIT"] as const;
export const commands = ["install", "build", "test", "lint", "run"] as const;
export const roles = ["planner", "builder", "reviewer", "qa"] as const;
export const presets = ["inherit", "supervised", "balanced", "autopilot"] as const;

export interface ProjectDraft {
  mode: ProjectMode;
  name: string;
  key: string | null;
  description: string;
  colour: SwatchColour;
  icon: (typeof icons)[number]["id"];
  host: (typeof hosts)[number];
  owner: string;
  slug: string | null;
  branch: string;
  remote: string;
  visibility: (typeof visibility)[number];
  folder: string;
  publish: boolean;
  placement: "move" | "keep";
  starter: (typeof starterModes)[number];
  template: (typeof templates)[number][0];
  idea: string;
  commit: (typeof commitOptions)[number][];
  licence: (typeof licences)[number];
  summary: string;
  stack: string;
  commands: Record<(typeof commands)[number], string>;
  paths: string;
  rules: string;
  profiles: Partial<Record<(typeof roles)[number], string>>;
  preset: (typeof presets)[number];
  daily: string;
  monthly: string;
  parallel: string;
  machines: string[];
}

export const emptyDraft: ProjectDraft = {
  mode: "new",
  name: "",
  key: null,
  description: "",
  colour: "teal",
  icon: "rocket",
  host: "github",
  owner: "",
  slug: null,
  branch: "main",
  remote: "",
  visibility: "private",
  folder: "",
  publish: false,
  placement: "keep",
  starter: "template",
  template: "node",
  idea: "",
  commit: [...commitOptions],
  licence: "none",
  summary: "",
  stack: "",
  commands: { install: "", build: "", test: "", lint: "", run: "" },
  paths: "infra/**, **/migrations/**, .github/**, *.env*",
  rules: "",
  profiles: {},
  preset: "inherit",
  daily: "",
  monthly: "",
  parallel: "",
  machines: [],
};

export function draftKey(draft: ProjectDraft): string {
  return (
    draft.key ??
    draft.name
      .toUpperCase()
      .replace(/^[^A-Z]+/, "")
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 3)
  );
}

export function draftSlug(draft: ProjectDraft): string {
  return (
    draft.slug ??
    draft.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
  );
}

export function hasHostedRepository(draft: ProjectDraft): boolean {
  return (
    (draft.mode === "new" && draft.host !== "local") || (draft.mode === "local" && draft.publish)
  );
}

export type UpdateProjectDraft = <K extends keyof ProjectDraft>(
  key: K,
  value: ProjectDraft[K],
) => void;
