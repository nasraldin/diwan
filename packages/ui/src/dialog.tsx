import * as RadixDialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";

import { cx } from "./cx.js";
import { Icon } from "./icon.js";
import type { IconName } from "./icons.js";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon?: IconName;
  title: string;
  /** One or two sentences under the title. */
  body?: string | undefined;
  /** Form fields or other content between the text and the actions. */
  children?: ReactNode;
  /** The buttons, in reading order: Cancel, then the one Prominent action. */
  actions: ReactNode;
  className?: string;
}

/**
 * *Dialog* (Type=Confirm): a centred card over a scrim. Focus stays inside; Esc and Cancel
 * close it (Radix Dialog).
 */
export function Dialog({
  open,
  onOpenChange,
  icon,
  title,
  body,
  children,
  actions,
  className,
}: Readonly<DialogProps>): React.JSX.Element {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="dw-dialog__scrim" />
        <RadixDialog.Content
          className={cx("dw-dialog", className)}
          {...(body === undefined ? { "aria-describedby": undefined } : {})}
        >
          {icon !== undefined && (
            <span className="dw-dialog__tile" aria-hidden="true">
              <Icon name={icon} size={20} />
            </span>
          )}
          <RadixDialog.Title className="dw-dialog__title">{title}</RadixDialog.Title>
          {body !== undefined && (
            <RadixDialog.Description className="dw-dialog__body">{body}</RadixDialog.Description>
          )}
          {children}
          <div className="dw-dialog__actions">{actions}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
