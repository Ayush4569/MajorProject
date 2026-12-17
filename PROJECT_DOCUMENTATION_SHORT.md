# API Change Impact Analyzer — Presentation & Viva Documentation

> **Purpose:** Concise technical and academic summary of the **API Change Impact Analyzer** for project presentation, viva defense, and rapid developer onboarding.

---

## 1. Introduction & Problem Statement

Modern web and distributed applications rely on HTTP/REST JSON contracts connecting frontend UIs, backend routes, and microservices. When developers rename, remove, or alter a response field, downstream UI components, hooks, or peer services can break silently at runtime.

- **Problem:** Traditional IDE "Find All References" and text `grep` fail across HTTP boundaries, suffer from name collisions on common fields (e.g., `status`, `email`), and miss indirect dataflow through destructuring, custom hooks, and React Context.
- **Objective:** Build an architecture-agnostic **static AST analysis engine** that automatically profiles a codebase, discovers APIs and response schemas, maps field-level consumers, and computes explainable impact reports before changes are deployed.
- **Scope & Key Limitations:**
  - Supports TypeScript/JavaScript (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`); non-JS/TS files (e.g., Python, Go, Java) are not AST-parsed and are explicitly reported under `analysisCoverage.unsupportedFiles`.
  - PostgreSQL/Drizzle ORM schemas (`backend/src/db/schema.ts`) are defined, but runtime persistence currently uses in-memory `Map` stores (`inMemStore`, `activeGraphs`).
  - Purely static analysis requires statically resolvable route/URL literals or template expressions.

---

## 2. Project Overview & Technology Stack

The platform enables developers to scan **local repositories** or **GitHub repositories** (via Personal Access Token), inspect discovered services and response field hierarchies, and simulate contract changes (`FIELD_RENAMED`, `FIELD_REMOVED`, `FIELD_TYPE_CHANGED`, `ENDPOINT_REMOVED`).

| Layer | Technologies & Versions | Responsibility |
| :--- | :--- | :--- |
| **Frontend** | Next.js `16.3.5`, React `19.2.8`, Tailwind CSS `^4`, `lucide-react` | Six-tab dashboard (`Dashboard`, `Scanner`, `Services`, `Graph`, `Analyzer`, `Report`) & GitHub modal |
| **Backend API** | Node.js, Express `^5.2.1`, `cors`, `zod`, `dotenv` | REST endpoints (`/api/projects`, `/api/github`, `/api/impact`) on port `8000` |
| **AST Engine** | TypeScript Compiler API (`typescript ^5.7.3`) | Workspace `ts.Program`, `TypeChecker`, AST traversal, graph & impact calculation |
| **Database** | PostgreSQL (`pg ^8.13.1`), Drizzle ORM `^0.38.3` | Relational schema defined; `inMemStore` fallback active at runtime |
| **External & Test** | GitHub REST API v3, Vitest `^3.0.4`, `tsx` | Remote repo zipball ingestion; automated unit and integration testing |

---

## 3. System Architecture & Design

### 3.1 High-Level System Architecture

```mermaid
flowchart LR
    UI["Next.js Frontend (Port 3000)"] -->|"REST /api/*"| API["Express 5 Backend (Port 8000)"]
    API --> GH["githubService.ts"] <-->|"PAT + Zipball"| GitHub[("GitHub API v3")]
    API --> Engine["Static AST Analyzer<br/>(Scanner → API/Schema → Deps → Graph → Impact)"]
    Engine <--> Store[("activeGraphs & inMemStore<br/>(PostgreSQL Schema Configured)")]
```

### 3.2 Database Design (Drizzle ORM Schema — `backend/src/db/schema.ts`)

| Entity | Key Attributes | Relationship |
| :--- | :--- | :--- |
| `projects` | `id`, `name`, `path`, `createdAt` | Parent of `services`, `dependencies`, `codeReferences`, `proposedChanges` |
| `services` | `id`, `projectId`, `name`, `rootPath`, `type` | Exposes multiple `apis` |
| `apis` | `id`, `serviceId`, `endpoint`, `method`, `resSchema`, `responseFields` | Targeted by `proposedChanges` |
| `dependencies` | `id`, `projectId`, `sourceServiceId`, `targetApiId`, `type` | Captures service/file `CALLS` and `EXPOSES` links |
| `codeReferences` | `id`, `projectId`, `filePath`, `lineNumber`, `codeSnippet`, `targetField` | Maps exact line-level `USES_FIELD` references |
| `proposedChanges` | `id`, `apiId`, `changeType`, `targetField`, `newField`, `newType` | Produces `impactResults` |
| `impactResults` | `id`, `proposedChangeId`, `severity`, `affectedServices`, `affectedFiles`, `evidence` | Stores calculated impact reports |

> *Note:* `db/index.ts` initializes `pg.Pool` with a `2000ms` timeout and falls back to `inMemStore`; route handlers currently read/write `inMemStore` and `activeGraphs` directly.

---

## 4. Implementation & Core Workflows

### 4.1 Core Analyzer Modules (`backend/src/analyzer/`)

- **`architectureDetector.ts` & `scanner.ts`:** Profiles repository topology (`FRONTEND_ONLY`, `BACKEND_ONLY`, `FULLSTACK`, `MONOLITH`, `MICROSERVICES`, `HYBRID`), detects frameworks/languages, assigns file layer roles, and records `analysisCoverage` warnings for unsupported languages.
- **`apiDetector.ts` & `schemaInference.ts`:** Creates a fast per-workspace `ts.Program` (skipping third-party `node_modules` while retaining `lib.es2022.d.ts`), resolves cross-file `app.use()` / `router.use()` mount prefixes, detects Express and Next.js App Router (`app/api/**/route.*`) handlers, and infers recursive `SchemaNode` trees (objects, `[]` arrays, primitives, unions, nullable/optional fields, `204` empty responses).
- **`dependencyExtractor.ts`:** Extracts `fetch`, `axios`, and `axios.create()` calls, destructured responses (`const { data } = ...`), optional chaining (`?.`), array `.map()` element bindings, exported hook bindings (`useQuery`), and Context setter forwarding (`login(data.user)`), recording only outermost property accesses to prevent duplicates.
- **`graphBuilder.ts`:** Runs a two-pass cross-file pipeline (linking Context setters to hook readers like `useAuth()`), resolves `@/` and `~/` aliases, matches consumer URLs to endpoints, and constructs `ArchitectureGraph` (`SERVICE`, `API`, `FILE`, `FIELD` nodes).
- **`impactAnalyzer.ts`:** Classifies field matches into **Direct** (exact/nested usages), **Indirect** (scoped incoming `IMPORTS` from confirmed consumers and cross-service `CALLS`), and **Uncertain** (`user.*` wildcard spreads), computing severity (`CRITICAL`–`LOW`) with line-numbered code evidence.

### 4.2 End-to-End Analysis Workflow

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant UI as Next.js UI
    participant API as Express Backend
    participant Graph as Graph & Impact Engine
    Dev->>UI: Scan Local/GitHub Repo
    UI->>API: POST /api/projects/scan (or /api/github/analyze)
    API->>Graph: Profile Topology → Extract APIs/Schemas → Two-Pass Consumer Graph
    Graph-->>UI: Services, Endpoints & Field Hierarchy Tree
    Dev->>UI: Select Field (e.g. user.email) & Propose Removal
    UI->>API: POST /api/impact/analyze
    API->>Graph: Classify Confirmed vs Uncertain Refs + Scoped BFS
    Graph-->>UI: Severity, Direct/Indirect/Uncertain Files & Code Evidence
```

---

## 5. Testing & Validation

Verified via `cd backend && npm test && npm run build` and `cd frontend && npx tsc --noEmit`:

| Verification Suite | Result | Verified Coverage |
| :--- | :--- | :--- |
| `analyzer.test.ts` | **5/5 passed** | `samples/payment-system` service discovery, `status` rename (`HIGH`), endpoint removal (`CRITICAL`) |
| `monolith.test.ts` | **2/2 passed** | Monolith detection & bidirectional tier propagation (`service` → `controller` → `route`) |
| `context_flow.test.ts` | **3/3 passed** | Nested dot-paths & endpoint-scoped isolation (`/api/user` vs `/api/products`) |
| `propose_api_change_flow.test.ts` | **1/1 passed** | Cross-file controller resolution, `buildFieldTree`, and `user.email` rename impact |
| `architecture_agnostic.test.ts` | **4/4 passed** | `FULLSTACK` + mounted routers + `useQuery` arrays + `204`, Next.js routes + Python coverage warning, `FRONTEND_ONLY`, and React Context (`useAuth`) field-level isolation |
| **TypeScript Builds** | **0 errors** | Backend `tsc` build and Frontend `tsc --noEmit` passed |

- **Total Automated Backend Tests:** **5 test files, 15/15 passing tests**.
- **Untested Areas:** HTTP route integration tests (`supertest`), frontend component/E2E tests (Playwright/RTL), and live PostgreSQL persistence.

---

## 6. Social, Ethical & Sustainability Considerations

- **Privacy & Credential Safety:** GitHub PATs remain in the user's browser `localStorage` and local backend proxy; tokens are not persisted to any database.
- **Transparency & Reliability:** Unsupported languages (`analysisCoverage.warnings`) and uncertain wildcard spreads (`uncertainFiles`) are explicitly surfaced rather than hidden or overstated as confirmed breaks.
- **Usability & Accessibility:** High-contrast dark UI, clear severity badges, and visual field trees lower the barrier to safe API refactoring.
- **Resource Sustainability:** Static AST analysis avoids executing target apps or databases, and skipping third-party `node_modules` in `ts.Program` minimizes CPU and memory usage.

---

## 7. Demonstration, Conclusion & Future Scope

### 7.1 Demonstration Scenario (`samples/payment-system` & Field Isolation)
1. **Scan:** Start backend (`npm run dev` on `:8000`) and frontend (`npm run dev` on `:3000`). The dashboard auto-scans `samples/payment-system` (4 services, 4 APIs).
2. **Propose Change:** In **Analyzer**, select `GET /payments/:id`, choose `FIELD_RENAMED`, select `status` → `state`, and run analysis.
3. **Observed Output:** `HIGH` severity; identifies `order-service/index.ts` and `analytics-service/index.ts` as direct consumers with exact line snippets. Similarly, on full-stack apps with `GET /api/auth` + `useAuth()`, removing `user.email` flags only `user.email` consumers while excluding `user.picture` consumers and isolating spread sites (`{ ...data.user }`) under **Uncertain**.

### 7.2 Conclusion, Challenges & Future Scope
- **Achievements:** Delivered an end-to-end, architecture-agnostic JS/TS AST analyzer with recursive schema inference, cross-file Context/Hook tracking, and field-granular impact reports.
- **Key Challenges Solved:** Eliminated `ts.Program` timeouts by skipping third-party `node_modules` while preserving `lib.es2022.d.ts`; prevented middleware BFS fan-out by scoping traversal to confirmed consumer files; separated wildcard spreads from confirmed field matches.
- **Future Scope:** Multi-language AST adapters (Python, Go, Java), full PostgreSQL persistence via Drizzle, interactive force-directed graph visualization (React Flow), GraphQL/tRPC support, and CI/CD PR impact checks.

---

## 8. References

1. Microsoft, *TypeScript Compiler API*, https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API
2. Vercel, *Next.js App Router Documentation*, https://nextjs.org/docs
3. OpenJS Foundation, *Express 5 API Reference*, https://expressjs.com/
4. Drizzle Team, *Drizzle ORM PostgreSQL Documentation*, https://orm.drizzle.team/docs/overview
5. Vitest Team, *Vitest Testing Framework*, https://vitest.dev/
6. GitHub, *REST API v3 Documentation*, https://docs.github.com/en/rest
7. Bohner, S. A., & Arnold, R. S. (1996). *Software Change Impact Analysis*. IEEE Computer Society Press.

