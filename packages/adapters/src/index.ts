/**
 * @diwan/adapters: the AgentAdapter seam every agent adapter implements (claude-code, codex,
 * opencode, gemini-cli, pty-generic), and the process lifecycle they share.
 */
export { BASE_ENV_ALLOWLIST, agentEnvironment } from "./adapter.js";
export type {
  AdapterEvent,
  AdapterInfo,
  AgentAdapter,
  OutputStream,
  RunContext,
} from "./adapter.js";
export {
  AgentProcess,
  OUTPUT_BUFFER_MAX_BYTES,
  ProcessGroupError,
  type AgentProcessOptions,
  type ExitStatus,
  type OutputLine,
} from "./process.js";
export {
  CLAUDE_CODE_ADAPTER_VERSION,
  ClaudeCodeAdapter,
  type ClaudeCodeAdapterOptions,
  type ClaudePermissionMode,
} from "./claude-code/adapter.js";
export {
  ClaudeCodeVersionError,
  SUPPORTED_CLAUDE_CODE,
  isSupportedClaudeCode,
  parseClaudeCodeVersion,
} from "./claude-code/version.js";
export {
  CodexAdapter,
  CodexNotInstalledError,
  type CodexAdapterOptions,
  type CodexSandbox,
} from "./codex/adapter.js";
export { SUPPORTED_CODEX_VERSION, UnsupportedCodexVersionError } from "./codex/version.js";
