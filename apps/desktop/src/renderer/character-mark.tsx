import type { AssistantCharacter } from "../main/preferences-schema.js";

/**
 * Graphite Notch Character, size MD, from Diwan — Notch (Characters · 01).
 * The SVG is the artwork plus its glow, at the size Figma exports. Do not scale it.
 */
const FACE: Record<AssistantCharacter, string> = {
  robot: new URL("./characters/robot.svg", import.meta.url).href,
  smilingRobot: new URL("./characters/smiling-robot.svg", import.meta.url).href,
  monkey: new URL("./characters/monkey.svg", import.meta.url).href,
  donkey: new URL("./characters/donkey.svg", import.meta.url).href,
  omar: new URL("./characters/omar.svg", import.meta.url).href,
  mariam: new URL("./characters/mariam.svg", import.meta.url).href,
  talin: new URL("./characters/talin.svg", import.meta.url).href,
};

/** The current character's face. Robot is the default. */
export function CharacterMark({ id }: { readonly id: AssistantCharacter }): React.JSX.Element {
  return <img className="dw-character-mark" src={FACE[id]} alt="" draggable={false} />;
}
