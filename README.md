# Vane-Guard Sovereign Documentation Portal

A high-performance, zero-trust edge documentation portal and search architecture built with **Astro**, **Starlight**, **React**, **TypeScript**, and **Cloudflare Workers Edge Runtime**.

---

## 🏗️ System Architecture

The architecture follows a hybrid static-edge hybrid design tailored for ultra-low latency, modularity, and high-availability edge rendering:

                      +----------------------------------+

                      |       Client / Edge Entry        |
                      +----------------------------------+
                                       |
                                       v
              +--------------------------------------------------+

              |          Cloudflare Worker Edge Layer            |
              |             (worker/index.worker.ts)             |
              |  - Request Interception & Routing                |
              |  - Structured JSON Logging & DSN Dispatch        |
              |  - /health Liveness & Readiness Probes           |
              +--------------------------------------------------+
                                       |
                   +-------------------+-------------------+

                   |                                       |
                   v                                       v
+--------------------------------------+   +-------------------------------------+

|       Astro & Starlight Engine       |   |         React Islands Engine        |
|  - Content Collections (MDX)         |   |  - Interactive Search & UI          |
|  - Static Asset Generation           |   |  - Client-Side Hydration            |
+--------------------------------------+   +-------------------------------------+


>*Note: Updated the Worker entry filename reference from worker/index.worker.test.ts to worker/index.worker.ts to accurately reflect production runtime rather than the test suite.*

### Key Directories & Components

| Directory / File | Core Purpose & Responsibilities |
| :--- | :--- |
| `src/content/` | MDX content collections, documentation assets, and catalog model schemas. |
| `src/util/logger.ts` | Edge-compatible structured JSON logger with `ERROR_TRACKING_DSN` support. |
| `src/plugins/rehype/` | Rehype markdown processing plugins (external link indicators, directional arrows). |
| `bin/fetch-catalog-models.ts` | Data ingestion utility with dual-pass Cloudflare Unified Catalog API fetching & offline fallback. |
| `worker/` | Cloudflare Worker entry point, edge routing, and offline-compatible integration test suite. |
| `.github/workflows/ci.yml` | Multi-job CI pipeline: ESLint, TypeScript check, Security Audit (`pnpm audit`), and 70% Vitest coverage gates. |

---

## 📋 Environment Variables & Configuration

Duplicate `.env.example` to `.env` for local development:

```bash
cp .env.example .env
```

### Variable Mappings (Local vs. CI / Edge Runtime)

| Variable Name | Scope | Description | Local / CI / Edge Runtime Behavior |
| :--- | :--- | :--- | :--- |
| `PUBLIC_ALGOLIA_APP_ID` | Client | Restricted Search App ID for Algolia UI. | Local: Optional; CI: Optional / unset; Edge: Bundled at build time. |
| `PUBLIC_ALGOLIA_API_KEY` | Client | Search-only API key. | Local: Optional; CI: Optional / unset; Edge: Bundled at build time. |
| `PUBLIC_ALGOLIA_INDEX` | Client | Primary Algolia search index name. | Local: `prod_devdocs`; CI: Optional / unset; Edge: Bundled at build time. |
| `PUBLIC_ALGOLIA_INDEX_STYLE_GUIDE` | Client | Style guide Algolia search index name. | Local: `prod_devdocs_styleguide`; CI: Optional / unset; Edge: Bundled at build time. |
| `ERROR_TRACKING_DSN` | Server / Edge | Sentry/OpenTelemetry exception ingestion endpoint. | Local: Optional; CI: `https://offline-dsn.local`; Edge: Runtime secret/binding. |
| `LOG_FORMAT` | Server / Edge | Log renderer format (`json` or `pretty`). | Local: `json` or `pretty`; CI: `json`; Edge: `json`. |
| `CLOUDFLARE_API_TOKEN` | Build / API | Cloudflare API Token for catalog sync & deployment. | Local: Needed for live sync; CI: `mock-cf-api-token` stub; Edge: Wrangler / CI deploy secret. |
| `CLOUDFLARE_ACCOUNT_ID` | Build / API | Target Cloudflare Account ID. | Local: Needed for live sync; CI: `mock-cf-account-id` stub; Edge: Wrangler / CI deploy secret. |
| `CF_API_BASE_URL` | Build / API | Custom API base URL for Cloudflare Gateway. | Local: `https://cloudflare.com`; CI: Default / mock base; Edge: `https://cloudflare.com`. |
| `CF_AIG_TOKEN` | Server / Edge | AI Gateway authentication token. | Local: Optional; CI: `mock-cf-aig-token` stub; Edge: Worker / AI Gateway secret. |
| `CF_ACCESS_CLIENT_ID` | Build / CI | Cloudflare Access Service Token Client ID. | Local: Optional; CI: Optional / unset; Edge: Tooling / CI secret. |
| `CF_ACCESS_CLIENT_SECRET` | Build / CI | Cloudflare Access Service Token Client Secret. | Local: Optional; CI: Optional / unset; Edge: Tooling / CI secret. |
| `GITHUB_TOKEN` | Build / CI | GitHub Personal Access Token for repo automation. | Local: Optional PAT; CI: Optional / CI token; Edge: Build / CI tooling only. |
| `GITHUB_OWNER` | Build / CI | Target GitHub repository owner/org. | Local: Optional; CI: Optional / CI env; Edge: Build / CI tooling only. |
| `GITHUB_REPO` | Build / CI | Target GitHub repository name. | Local: Optional; CI: Optional / CI env; Edge: Build / CI tooling only. |
| `JIRA_AUTH_TOKEN` | Tooling | Jira API authentication token. | Local: Optional; CI: Optional / unset; Edge: Unused in Worker runtime. |
| `JIRA_HOSTNAME` | Tooling | Target Jira instance hostname. | Local: Optional; CI: Optional / unset; Edge: Unused in Worker runtime. |
| `NODE_ENV` | Global | Runtime execution environment. | Local: `development`; CI: `test`; Edge: `production`. |
| `CI` | CI / Test | Automation flag; forces strict Vitest coverage. | Local: `false`; CI: `'true'`; Edge: Unset or `false`. |
| `BRANCH_SLUG` | Build / CI | Current Git branch slug identifier. | Local: Optional (`main`); CI: Optional / unset; Edge: Optional build metadata. |
| `NODE_DEBUG` | Global | Node.js internal debugging flags. | Local: Optional; CI: Optional / unset; Edge: Unused in Worker runtime. |
| `VERBOSE` | Global | Enables verbose CLI/build logging output. | Local: `false`; CI: Optional / unset; Edge: Unused in Worker runtime. |
| `RUN_LINK_CHECK` | CI / Test | Toggles automated broken link verification. | Local: `false`; CI: Optional / unset; Edge: CI link-check step only. |
| `REPORT_PATH` | CI / Test | Output directory for test coverage reports. | Local: `./reports/coverage`; CI: `./coverage` (Vitest); Edge: Unused in Worker runtime. |
| `CLIENT_ID` | Test / Dev | Development client identifier stub. | Local: `vane_guard_dev_client`; CI: Optional / test default; Edge: Unused in Worker runtime. |
| `USER_ID` | Test / Dev | Development user identifier stub. | Local: `vane_guard_dev_user`; CI: Optional / test default; Edge: Unused in Worker runtime. |


>*Note: For unit test execution, all Cloudflare API dependencies use deterministic local mocks—no live API tokens or network connectivity are required.*

—

🚀 # Quick Start & Onboarding
Prerequisites
```
`Node.js`: v20.x or higher

`pnpm: v8.x or higher`

Cloudflare Wrangler (Optional for edge worker deployments): `npm i -g wrangler`

1. Fresh Clone Setup

Bash
git clone [https://github.com/AnticipatedD/Vane-Guard-Sovereign-RAG.git](https://github.com/AnticipatedD/Vane-Guard-Sovereign-RAG.git)
cd Vane-Guard-Sovereign-RAG

# Install locked dependencies
`pnpm install --frozen-lockfile`

# Populate environment settings
`cp` `.env.example` `.env`

2. Local Catalog Ingestion
Fetch documentation catalog models or run using the local offline fallback:

Bash
# Option A: Import from local dashboard export file
`npx tsx bin/fetch-catalog-models.ts --file` `catalog-export.json`

# Option B: Run in soft/offline mode using cached catalog files
`npx tsx bin/fetch-catalog-models.ts --offline`
3. Local Development Server
Bash
`pnpm run dev`
The site will be available locally at [localhost](http://localhost:4321).
```
— 

🐳# Docker Compose Workflows
```
To run the full build and preview environment in an isolated container:

Bash
# Build and start the containerized server
`docker-compose up --build -d`

# View live application logs
`docker-compose logs -f`
```
—

# Stop container environment
docker-compose down 
```
🧪 Testing & Quality Assurance and 
The codebase maintains strict quality thresholds enforced via Vitest, ESLint, and GitHub Actions:
```
Bash
# Run unit and worker test suites in watching mode
`pnpm run test`

# Run full test suite with Vitest 70% coverage gate check
`pnpm run test:ci --coverage`

# Run ESLint and Astro/TypeScript checks
`pnpm run lint`
`pnpm run check`

# Run dependency security audit
`pnpm audit --audit-level=high`
Enforced Coverage Gates (vitest.config.ts)
Vitest strictly enforces a minimum 70% coverage threshold across: 

Statements: 70%

Branches: 70%

Functions: 70%

Lines: 70%

Per-file evaluation enabled to ensure uniform test density.

🚢 # Production Build & Deployment
Build Static Assets & Bundles
```Bash
pnpm run build
```
Deploy to Cloudflare Workers / Pages
```Bash
# Authenticate Wrangler CLI
wrangler login

# Deploy Edge Worker and Static Assets
wrangler deploy
```
—

📄 # [License](license.md)
Internal Sovereign Infrastructure — All Rights Reserved.

