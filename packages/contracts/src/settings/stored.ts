import { z } from "zod";

import { Scope } from "../entities/policy.js";
import { ValidationMessage as M } from "../messages.js";
import { JsonValue } from "../primitives.js";
import { publish } from "../registry.js";
import { settingsCatalog } from "./catalog.js";
import { SettingKey } from "./define.js";

/**
 * A stored setting value at one scope. The key must be in the settings catalog, the value
 * must match that setting's type, and the scope must be one the setting allows.
 */
export const Setting = publish(
  z
    .object({
      key: SettingKey,
      scope: Scope,
      value: JsonValue.describe("Checked against the setting's own type"),
      locked: z.boolean(),
      version: z.int().positive(),
    })
    .superRefine((setting, ctx) => {
      const definition = settingsCatalog.get(setting.key);
      if (definition === undefined) {
        ctx.addIssue({ code: "custom", message: M.settingUnknown, path: ["key"] });
        return;
      }
      if (!definition.scopes.includes(setting.scope.level)) {
        ctx.addIssue({ code: "custom", message: M.settingScope, path: ["scope", "level"] });
      }
      if (!definition.type.safeParse(setting.value).success) {
        ctx.addIssue({ code: "custom", message: M.settingValue, path: ["value"] });
      }
    }),
  "Setting",
);
export type Setting = z.infer<typeof Setting>;
