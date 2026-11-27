import { z } from "zod";

import config from "./brand.json" with { type: "json" };

const brandSchema = z.strictObject({
  name: z.strictObject({ en: z.string().trim().min(1), ar: z.string().trim().min(1) }),
  appId: z.string().regex(/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*){2,}$/),
  slug: z.string().regex(/^[a-z][a-z0-9-]*$/),
  developmentRpId: z.string().regex(/^[a-z][a-z0-9-]*\.localhost$/),
  databaseName: z.string().regex(/^[a-z][a-z0-9_]*$/),
});

export const brand = brandSchema.parse(config);
