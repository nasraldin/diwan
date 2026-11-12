import { Avatar, type AvatarProvider } from "./avatar.js";
import { cx } from "./cx.js";

export interface AgentChipProps {
  provider: AvatarProvider;
  agentName: string;
  role?: string | undefined;
  className?: string;
}

/** *Agent Chip*: avatar + agent name + role. */
export function AgentChip({
  provider,
  agentName,
  role,
  className,
}: Readonly<AgentChipProps>): React.JSX.Element {
  return (
    <span className={cx("dw-agent-chip", className)}>
      <Avatar provider={provider} size="SM" />
      <span className="dw-agent-chip__name">{agentName}</span>
      {role !== undefined && <span className="dw-agent-chip__role">{role}</span>}
    </span>
  );
}
