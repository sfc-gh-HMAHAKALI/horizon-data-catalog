# Next.js Template for Snowflake Apps

Minimal Next.js app deployed as a Snowflake App. Queries Snowflake using the [Node.js SDK](https://docs.snowflake.com/en/developer-guide/node-js/nodejs-driver) and demonstrates server-side rendering, API routes, and caller's-rights token handling.

## Local Development

```bash
npm install
npm run dev
```

The app reads Snowflake credentials automatically from your default [Snowflake CLI](https://docs.snowflake.com/en/developer-guide/snowflake-cli/connecting/specify-credentials) connection in `~/.snowflake/config.toml`. No extra configuration needed if you already have `snow` CLI set up.

To use a specific named connection, set `SNOWFLAKE_CONNECTION_NAME`:

```bash
SNOWFLAKE_CONNECTION_NAME=myconn npm run dev
```

Alternatively, skip the config file entirely and provide env vars directly:

```bash
SNOWFLAKE_ACCOUNT=myaccount \
SNOWFLAKE_ACCOUNT_URL=https://myaccount.snowflakecomputing.com \
SNOWFLAKE_USER=myuser \
SNOWFLAKE_PASSWORD=mypassword \
SNOWFLAKE_WAREHOUSE=my_wh \
npm run dev
```

## Deploy

Edit `snowflake.yml` (set the database and app name), then:

```bash
snow app deploy
```

## Key Concepts

- **`querySnowflake(sql)`** returns `Record<string, any>[]`. Import it in any server component or route handler.
- **`export const dynamic = "force-dynamic"`** is required on pages/routes that query Snowflake — prevents build-time rendering when the DB is unreachable.
- **Client components** cannot call `querySnowflake()` directly. Create an API route and `fetch()` it instead (see `components/time-card.tsx` + `api/time/route.ts`).
- **Caller's rights** — The `/api/query` route reads the `sf-context-current-user-token` header provided by SPCS, combines it with the service token via `buildCallerRightsToken()`, and runs a query as the calling user. This lets you compare service context vs caller context side-by-side.
- **Secrets** — Read Snowflake `SECRET` values with `getSecret(name, type)` from `@/lib/snowflake` (see the "Secrets" section below). Never read `SNOWFLAKE_SECRET_*` env vars directly or query the `SECRET` object at runtime.
- **Branding** — Edit `lib/constants.ts` to change the app title and logo path (shared by the header and page metadata). Edit the CSS variables in `app/globals.css` to change the primary brand color. Button colors and focus rings update automatically.
- **Dark mode** — Built in via a custom theme provider in `components/theme-provider.tsx`. Respects the OS `prefers-color-scheme` setting by default. A Sun/Moon toggle in the header lets users override it. Light/dark CSS variable overrides live in `app/globals.css`.
- **API fetching** — `@tanstack/react-query` is pre-installed. Client components that fetch API routes should use `useQuery` (see `components/time-card.tsx`, `components/query-card.tsx`). The `QueryProvider` in `components/query-provider.tsx` wraps the root layout.
- **UI components** — shadcn/ui is pre-configured (`components.json`). `Button`, `Card`, `Alert`, `Badge`, `Separator`, and `Table` are already installed in `components/ui/`. Run `npx shadcn@latest add <component>` only for components not yet present.

## Secrets

Read Snowflake `SECRET` values at runtime with `getSecret(name, type)`. This works the same locally and in SPCS — **always use it instead of reading `SNOWFLAKE_SECRET_*` env vars directly or querying the `SECRET` object at runtime** (querying the object at runtime is insecure). In SPCS `getSecret` reads the secret from its mounted file under `/secrets/<name>/`; locally it falls back to a `SNOWFLAKE_SECRET_*` env var.

```typescript
// Server Component or API route handler only — never in a client component.
import { getSecret, SecretType } from "@/lib/snowflake"

const apiKey = getSecret("API_KEY", SecretType.GENERIC_STRING)            // => string
const { username, password } = getSecret("DB_CREDS", SecretType.PASSWORD) // => { username, password }
```

Supported types: `GENERIC_STRING` and `PASSWORD`.

| Type | Mounted file(s) in SPCS | Local env-var fallback |
|------|--------------------------|------------------------|
| `GENERIC_STRING` | `/secrets/<name>/secret_string` | `SNOWFLAKE_SECRET_<NAME>_SECRET_STRING` |
| `PASSWORD` | `/secrets/<name>/username`, `/secrets/<name>/password` | `SNOWFLAKE_SECRET_<NAME>_USERNAME`, `SNOWFLAKE_SECRET_<NAME>_PASSWORD` |

### Declare secrets in `app.yml`

Every secret read in code must be declared under `secrets:` in `app.yml` so the SPCS runtime mounts it. Map a logical `name` (used in `getSecret`) to an existing fully-qualified `SECRET` object. **`secrets:` (and `environment_variables:`) are top-level keys — siblings of `install:`/`run:`/`profile:`. Do not nest them under `run:`, or the runtime ignores them:**

```yaml
install:
  commands:
    - ["npm", "ci", "--include=dev"]

run:
  command: ["node", ".next/standalone/server.js"]

profile:
  label: "My App"
  description: "..."

secrets:                        # ← top-level, NOT under run:
  - name: SOME_API_KEY
    secret: DB.SCHEMA.API_KEY
  - name: SOME_USER_PASS
    secret: DB.SCHEMA.API_KEY_2

environment_variables:          # ← also top-level (non-secret config)
  - name: LOG_LEVEL
    value: "INFO"
```

### Local development

In SPCS the runtime mounts each secret as files under `/secrets/<name>/`. Locally there are no mounted files, so provide the fallback env vars yourself (e.g. in `.env.local`, which is git-ignored):

```bash
# GENERIC_STRING
SNOWFLAKE_SECRET_SOME_API_KEY_SECRET_STRING=sk-local-dev-key

# PASSWORD
SNOWFLAKE_SECRET_SOME_USER_PASS_USERNAME=local_user
SNOWFLAKE_SECRET_SOME_USER_PASS_PASSWORD=local_pass
```

The `SECRET` object itself is created in Snowflake (you can ask Cortex Code to help you create a new secret).
