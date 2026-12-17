export type {
  SessionState,
  SignInOutcome,
  Refusal,
  CreateOwnerInput,
  CreateOwnerOutcome,
  PasskeyOptionsOutcome,
  PasskeyOutcome,
  RecoveryCodesOutcome,
  ApiAnswer,
  PageOperation,
} from "@diwan/api-client/desktop";
export { PAGE_ROUTES, isPageOperation } from "@diwan/api-client/desktop";
/** Where this Mac's Diwan runs (first run A2). */
export type ConnectionState =
  { kind: "none" } | { kind: "this_mac" } | { kind: "server"; url: string; host: string };

/** Why a server cannot be used (`ServerConnectionErrorCode`); each has `firstRun.server.error.*` text. */
export type ServerCheckErrorCode =
  | "invalid_url"
  | "insecure_url"
  | "unreachable"
  | "tls_failed"
  | "not_app_server"
  | "not_ready"
  | "forbidden";

/** A2 "Check connection": what to do next on that server, or why it cannot be used. */
export type ServerCheckOutcome =
  | { ok: true; url: string; next: "create_owner" | "sign_in"; setupCodeRequired: boolean }
  | { ok: false; code: ServerCheckErrorCode };
