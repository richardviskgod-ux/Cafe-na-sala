# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite, TailwindCSS, shadcn/ui, Framer Motion
- **Authentication**: Replit-managed Clerk, branded Portuguese sign-in/sign-up pages, same-origin session cookies. Existing local users and ownership remain intact; Clerk identity IDs are distinct from local account IDs.
- Legacy identity aliases are linked to canonical local accounts at API startup using verified Clerk email data; request handlers use local mappings and never call Clerk's user API.
- Clerk's production proxy environment is platform-managed: `VITE_CLERK_PROXY_URL` is empty in development and supplied automatically for production builds. Pass it unconditionally to `ClerkProvider`; do not manually set proxy variables, add a production-only branch, or hardcode a frontend fallback. The server mounts the canonical `/api/__clerk` proxy before body parsers. This follows `.local/skills/clerk-auth/references/setup-and-customization.md`.

## Project: Coffee in the Room

A business management system for a coffee shop with:
- **Public welcome screen** with Clerk login and account creation; authenticated users land on the dashboard
- **Products tab**: CRUD, stock management, quick-sell
- **Clients tab**: CPF, phone, birthday, purchase/payment tracking, balance
- **Sales tab**: Record sales with payment method, history
- **Birthday alerts** on login

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   └── coffee-in-the-room/ # React + Vite frontend (preview at /)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts (single workspace package)
│   └── src/                # Individual .ts scripts, run via `pnpm --filter @workspace/scripts run <script>`
├── pnpm-workspace.yaml     # pnpm workspace (artifacts/*, lib/*, lib/integrations/*, scripts)
├── tsconfig.base.json      # Shared TS options (composite, bundler resolution, es2022)
├── tsconfig.json           # Root TS project references
└── package.json            # Root package with hoisted devDeps
```

## Database Schema

- `products` — id, name, price, stock
- `clients` — id, name, cpf, phone, birthday, code, totalPurchases, totalPaid, balance
- `sales` — id, clientName, productName, paymentMethod, date

## API Routes (all under /api)

- `GET/POST /products` — list and create products
- `DELETE /products/:id` — delete product
- `POST /products/:id/sell` — quick sell (decrement stock)
- `GET/POST /clients` — list and create clients
- `DELETE /clients/:id` — delete client
- `POST /clients/:id/purchase` — register purchase amount
- `POST /clients/:id/payment` — register payment amount
- `GET/POST /sales` — list and create sales

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references. This means:

- **Always typecheck from the root** — run `pnpm run typecheck` (which runs `tsc --build --emitDeclarationOnly`). This builds the full dependency graph so that cross-package imports resolve correctly. Running `tsc` inside a single package will fail if its dependencies haven't been built yet.
- **`emitDeclarationOnly`** — we only emit `.d.ts` files during typecheck; actual JS bundling is handled by esbuild/tsx/vite...etc, not `tsc`.
- **Project references** — when package A depends on package B, A's `tsconfig.json` must list B in its `references` array. `tsc --build` uses this to determine build order and skip up-to-date packages.

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages that define it
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references

## Packages

### `artifacts/api-server` (`@workspace/api-server`)

Express 5 API server. Routes live in `src/routes/` and use `@workspace/api-zod` for request and response validation and `@workspace/db` for persistence.

- Entry: `src/index.ts` — reads `PORT`, starts Express
- App setup: `src/app.ts` — mounts CORS, JSON/urlencoded parsing, routes at `/api`
- Routes: `src/routes/index.ts` mounts sub-routers
- Depends on: `@workspace/db`, `@workspace/api-zod`
- `pnpm --filter @workspace/api-server run dev` — run the dev server
- `pnpm --filter @workspace/api-server run build` — production esbuild bundle (`dist/index.cjs`)

### `lib/db` (`@workspace/db`)

Database layer using Drizzle ORM with PostgreSQL. Exports a Drizzle client instance and schema models.

- `src/index.ts` — creates a `Pool` + Drizzle instance, exports schema
- `src/schema/index.ts` — barrel re-export of all models
- `src/schema/products.ts` — products table
- `src/schema/clients.ts` — clients table
- `src/schema/sales.ts` — sales table
- `drizzle.config.ts` — Drizzle Kit config (requires `DATABASE_URL`, automatically provided by Replit)

Production migrations are handled by Replit when publishing. In development, we just use `pnpm --filter @workspace/db run push`, and we fallback to `pnpm --filter @workspace/db run push-force`.

### `lib/api-spec` (`@workspace/api-spec`)

Owns the OpenAPI 3.1 spec (`openapi.yaml`) and the Orval config (`orval.config.ts`). Running codegen produces output into two sibling packages.

Run codegen: `pnpm --filter @workspace/api-spec run codegen`
