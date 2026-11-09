import type { ConnectionState, ControlPlaneStatus, FlowLayout } from "../../main/api.js";
import { FlowToolbar } from "./chrome.js";
import { ConversationLayout } from "./conversation-layout.js";
import type { FlowState } from "./flow.js";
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
}: {
  initial: FlowState;
  layout: FlowLayout;
  onLayout: (layout: FlowLayout) => void;
  controlPlane: ControlPlaneStatus | null;
  connection: ConnectionState;
  onDone: () => void;
  onSignIn: () => void;
}): React.JSX.Element {
  const [state, actions] = useFirstRun(initial, { controlPlane, onWorkspace: onDone });
  const toolbar = <FlowToolbar layout={layout} onLayout={onLayout} />;
  const props: LayoutProps = { state, actions, toolbar, controlPlane, connection, onSignIn };
  if (state.step === "welcome") return <Welcome {...props} layout={layout} />;
  return layout === "conversation" ? <ConversationLayout {...props} /> : <StepsLayout {...props} />;
}
