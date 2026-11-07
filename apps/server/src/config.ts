import { z } from "zod";

export const LogLevel = z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]);
export type LogLevel = z.infer<typeof LogLevel>;

/** Default API port. Loopback only by default: owner auth arrives with DIW-106. */
export const DEFAULT_PORT = 4310;
export const DEFAULT_HOST = "127.0.0.1";

const Environment = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DIWAN_HOST: z.string().trim().min(1).default(DEFAULT_HOST),
  DIWAN_PORT: z.coerce.number().int().min(0).max(65_535).default(DEFAULT_PORT),
  DIWAN_LOG_LEVEL: LogLevel.default("info"),
  DIWAN_ALLOWED_ORIGINS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin !== ""),
    )
    .pipe(z.array(z.url({ protocol: /^(https?|app)$/ }))),
  DIWAN_ALLOWED_HOSTS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((host) => host.trim())
        .filter((host) => host !== ""),
    )
    .pipe(z.array(z.string().regex(/^[A-Za-z0-9.:[\]-]+$/))),
});

export interface ServerConfig {
  databaseUrl: string;
  host: string;
  port: number;
  logLevel: LogLevel;
  allowedOrigins: string[];
  allowedHosts: string[];
}

/** A required environment variable is missing or invalid. Names only: values may hold passwords. */
export class ConfigError extends Error {
  readonly variables: readonly string[];

  constructor(variables: readonly string[]) {
    super(`Invalid or missing environment variables: ${variables.join(", ")} (see .env.example)`);
    this.name = "ConfigError";
    this.variables = variables;
  }
}

/** Reads the server configuration from environment variables (`.env.example` lists them). */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): ServerConfig {
  // An empty value (`DIWAN_PORT=` copied from .env.example) means "not set": use the default.
  const set = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const parsed = Environment.safeParse(set);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new ConfigError(names.sort());
  }
  const {
    DATABASE_URL,
    DIWAN_HOST,
    DIWAN_PORT,
    DIWAN_LOG_LEVEL,
    DIWAN_ALLOWED_ORIGINS,
    DIWAN_ALLOWED_HOSTS,
  } = parsed.data;
  return {
    databaseUrl: DATABASE_URL,
    host: DIWAN_HOST,
    port: DIWAN_PORT,
    logLevel: DIWAN_LOG_LEVEL,
    allowedOrigins: DIWAN_ALLOWED_ORIGINS,
    allowedHosts: DIWAN_ALLOWED_HOSTS,
  };
}
