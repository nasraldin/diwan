import { cx } from "./cx.js";

export type AvatarProvider = "Claude" | "Codex" | "Gemini" | "OpenCode" | "You" | "System";

/** Monograms from the library (letters, not vendor logos); the same in every language. */
const MONOGRAM: Record<AvatarProvider, string> = {
  Claude: "C",
  Codex: "Cx",
  Gemini: "G",
  OpenCode: "O",
  You: "N",
  System: "D",
};

export interface AvatarProps {
  provider: AvatarProvider;
  size?: "MD" | "SM";
  /** The You avatar shows the owner's initial instead of the sample “N”. */
  initial?: string;
  className?: string;
}

/** *Avatar*: provider identity for agents and people. Decorative; its chip carries the name. */
export function Avatar({
  provider,
  size = "MD",
  initial,
  className,
}: Readonly<AvatarProps>): React.JSX.Element {
  return (
    <span
      className={cx("dw-avatar", className)}
      data-provider={provider.toLowerCase()}
      data-size={size.toLowerCase()}
      aria-hidden="true"
    >
      <bdi dir="ltr">
        {provider === "You" && initial !== undefined ? initial : MONOGRAM[provider]}
      </bdi>
    </span>
  );
}
