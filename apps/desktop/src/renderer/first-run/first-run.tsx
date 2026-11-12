import { useEffect, useRef } from "react";

import type { ConnectionState, ControlPlaneStatus, FlowLayout } from "../../main/api.js";
import { useT } from "../i18n.js";
import { FlowToolbar } from "./chrome.js";
import { ConversationLayout } from "./conversation-layout.js";
import type { FlowState } from "./flow.js";
import { localisedSuggestion } from "./forms.js";
import { StepsLayout } from "./steps-layout.js";
import { useFirstRun } from "./use-first-run.js";
import { Welcome } from "./welcome.js";

/** What both layouts get: the flow, its actions, and the app state they show. */
export interface LayoutProps {
  state: FlowState;
  actions: ReturnType<typeof useFirstRun>[1];
  toolbar: React.JSX.Element;
  controlPlane: ControlPlaneStatus | null;
  connection: ConnectionState;
  /** A2 server "Sign in instead": the server already has an owner. */
  onSignIn: () => void;
}

/**
 * First run S12 (A1 → B3b). One flow state, rendered as a Conversation (default) or Step by
 * step; switching layouts keeps every answer.
 */
export function FirstRun({
  initial,
  layout,
  onLayout,
  controlPlane,
  connection,
  onDone,
  onSignIn,
}: Readonly<{
  initial: FlowState;
  layout: FlowLayout;
  onLayout: (layout: FlowLayout) => void;
  controlPlane: ControlPlaneStatus | null;
  connection: ConnectionState;
  onDone: () => void;
  onSignIn: () => void;
}>): React.JSX.Element {
  let place: string | null = null;
  if (connection.kind === "this_mac") place = "this_mac";
  else if (connection.kind === "server") place = connection.url;
  const [state, actions] = useFirstRun(initial, { controlPlane, onWorkspace: onDone, place });
  const { locale } = useT();
  const { dispatch } = actions;

  // B1c after a restart has no codes: new ones replace those never confirmed, asked for once
  // (a failure offers Try again; a sign-in too old asks for the password, then retries).
  const codesAsked = useRef(false);
  const needCodes = state.step === "recovery" && state.recoveryCodes.length === 0;
  useEffect(() => {
    if (!needCodes || codesAsked.current) return;
    codesAsked.current = true;
    void actions.loadCodes();
  }, [needCodes, actions]);

  // A suggested workspace name follows the language until the owner writes their own, in
  // both layouts and on every step (B3b shows no name field).
  const name = state.workspace.name;
  useEffect(() => {
    if (state.busy) return;
    const next = localisedSuggestion(name, locale);
    if (next !== null) dispatch({ type: "workspace", change: { name: next } });
  }, [locale, name, state.busy, dispatch]);

  const toolbar = <FlowToolbar layout={layout} onLayout={onLayout} />;
  const props: LayoutProps = { state, actions, toolbar, controlPlane, connection, onSignIn };
  if (state.step === "welcome") return <Welcome {...props} layout={layout} />;
  return layout === "conversation" ? <ConversationLayout {...props} /> : <StepsLayout {...props} />;
}
