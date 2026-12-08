import type { AssistantCharacter } from "../main/preferences-schema.js";

/** Characters the owner can give the assistant, Robot first. */
export const ASSISTANT_CHARACTERS = [
  "robot",
  "smilingRobot",
  "monkey",
  "donkey",
  "omar",
  "mariam",
  "talin",
] as const satisfies readonly AssistantCharacter[];

/** Catalog key for a character's name in the current language. */
export function characterNameKey(id: AssistantCharacter): string {
  return `character.${id}`;
}
