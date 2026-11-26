import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { AssistantAvatar } from "./assistant-avatar.js";

export interface ChatBubbleProps {
  /** Figma `Sender`: Moca Studio (start side, with the avatar slot) or You (end side). */
  sender: "assistant" | "owner";
  /**
   * Figma `Show avatar`: only the first bubble of a run of Moca Studio messages shows it; the others
   * keep the empty 28 px slot. Ignored for You.
   */
  showAvatar?: boolean;
  /** Who is speaking, for screen readers only (e.g. “Moca Studio said”). Not shown. */
  senderLabel?: string;
  children: ReactNode;
  className?: string;
}

/**
 * *Chat Bubble* (library 70:1237). The message is isolated with `dir="auto"`, so a URL or a name
 * typed in another script reads in its own direction; the bubble and its tail follow the page.
 */
export function ChatBubble({
  sender,
  showAvatar = true,
  senderLabel,
  children,
  className,
}: Readonly<ChatBubbleProps>): React.JSX.Element {
  return (
    <div className={cx("dw-chat-bubble", className)} data-sender={sender.toLowerCase()}>
      {sender === "assistant" && (
        <span className="dw-chat-bubble__avatar">
          {showAvatar && <AssistantAvatar size="SM" />}
        </span>
      )}
      <div className="dw-chat-bubble__bubble">
        {senderLabel !== undefined && <span className="dw-visually-hidden">{senderLabel} </span>}
        <div className="dw-chat-bubble__text" dir="auto">
          {children}
        </div>
      </div>
    </div>
  );
}
