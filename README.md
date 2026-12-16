# ToneGuard AI

**Say it better, before you send it.** ToneGuard is a full-stack AI communication review tool. It evaluates a draft in context, identifies specific tone risks, and proposes several rewrites that preserve the writer's intent.

This project is designed as a production-minded FlyRank Frontend AI Engineering capstone starter. It includes a real AI integration, a typed API boundary, structured-output validation, rate limiting, security headers, error handling, tests, a health endpoint and deployment documentation.

## Product scope

A user can:

- Paste a draft message (up to 6,000 characters).
- Set the audience, channel, communication intent and desired tone.
- Add optional context so the review is situational rather than sentiment-only.
- Receive a tone label, editorial score, four communication scores, strengths, risk signals and improvement tips.
- Compare the recommended rewrite with warmer, more concise and more assertive alternatives.
- Copy a rewrite, move it back into the editor, or export a text review.
- Load realistic examples to try the product without composing a message from scratch.

ToneGuard is an editorial assistant, not an objective measure of a person's intent. Users should review AI suggestions before sending them.

## Technology

| Layer | Choice | Responsibility |
|---|---|---|
| UI | Next.js App Router, React, TypeScript | Responsive, accessible client experience |
| Styling | CSS Modules-style global design system | Responsive layout, states and motion preferences |
| API | Next.js Route Handler (Node.js runtime) | Same-origin backend endpoint |
| AI | Google Gen AI SDK (`@google/genai`) | Gemini structured JSON analysis |
| Validation | Zod | Validate inbound requests and model output |
| Rate limiting | Upstash Redis + `@upstash/ratelimit` | Distributed per-IP request budget |
| Tests | Vitest + Testing Library | Schema, UI component and interaction tests |
| Deployment | Vercel | Frontend and server-side API deployment |

The Gemini model is configurable through `GEMINI_MODEL`. The starter default is `gemini-3.8-flash`; verify the model available to your Google AI Studio project before production launch.

## Local setup

### Requirements

- Node.js 22 or newer
- npm 10 or newer
- A Google AI Studio API key
- An Upstash Redis database for production-like rate limiting (local development has a process-local fallback)

### Install and run

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

Set `GEMINI_API_KEY` in `.env.local` before attempting a live AI review. The key is read only by the server and is never sent to the browser. Do not use a `NEXT_PUBLIC_` prefix for secrets.

On Windows PowerShell, you can use the included launcher: run `./Start-ToneGuard.ps1` from the project directory. It checks Node.js, creates `.env.local` when missing, installs dependencies if needed, and starts the dev server.

On PowerShell, copy the environment template manually with:

```powershell
Copy-Item .env.example .env.local
```

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | Yes for AI | Google AI Studio API key; server-only |
| `GEMINI_MODEL` | No | Gemini model ID; defaults to `gemini-3.8-flash` |
| `UPSTASH_REDIS_REST_URL` | Production | Upstash Redis REST endpoint |
| `UPSTASH_REDIS_REST_TOKEN` | Production | Upstash Redis token; server-only |
| `RATE_LIMIT_SALT` | Production | Long random secret for hashing visitor identifiers |
| `APP_URL` | Production | Canonical origin, e.g. `https://your-domain.vercel.app` |
| `RATE_LIMIT_REQUESTS` | No | Requests allowed in the rate window; defaults to `8` |
| `RATE_LIMIT_WINDOW` | No | Rate window such as `1 m`; defaults to `1 m` |
| `AI_REQUEST_TIMEOUT_MS` | No | Provider request timeout; defaults to `25000` ms |

Generate a strong salt, for example:

```bash
openssl rand -hex 32
```

### Create a Gemini API key

1. Open [Google AI Studio](https://aistudio.google.com/).
2. Create or select a project and create an API key.
3. Add the key as `GEMINI_API_KEY` in `.env.local` or your hosting provider's secret manager.
4. Keep the key out of source control and client-side variables.

### Configure distributed rate limiting

1. Create a Redis database in [Upstash](https://console.upstash.com/).
2. Copy the REST URL and REST token into the server environment.
3. Set `RATE_LIMIT_SALT` to a long random secret.
4. Deploy and call `/api/health`; production readiness requires AI, Redis rate limiting and security configuration.

Local development falls back to a small in-memory rate limiter. This is intentionally not used in production because serverless instances do not share memory.

## Development commands

```bash
npm run dev       # Local development server
npm run typecheck # TypeScript validation
npm run lint      # ESLint
npm test          # Unit and UI tests
npm run test:coverage # Generate a coverage report in coverage/
npm run build     # Production build
npm start         # Run the production build locally
```

## Architecture and request flow

```text
Browser
  |
  | same-origin POST /api/analyze
  v
Next.js Route Handler
  |-- Validate Origin and Content-Type
  |-- Enforce request byte limit
  |-- Parse and validate request with Zod
  |-- Hash visitor identifier and apply rate limit
  v
AI service (server only)
  |-- Build prompt with explicit untrusted-input boundary
  |-- Call Gemini with JSON output mode and a timeout
  |-- Parse JSON and validate it with Zod
  v
Typed response to browser
  |-- Render score, tone risks, strengths and rewrite variants
  |-- Copy, apply rewrite or export review
```

### Main folders

```text
app/
  api/analyze/route.ts   # Secure analysis endpoint
  api/health/route.ts    # Readiness checks
  globals.css            # Responsive visual system
  layout.tsx             # Metadata and root document
  page.tsx               # App entry point
components/
  ToneGuardApp.tsx       # Main accessible review experience
  ScoreMeter.tsx         # Accessible score visualization
lib/
  ai.ts                  # Gemini client and validated output
  http.ts                # Safe API error and origin helpers
  prompt.ts              # Prompt construction and AI boundaries
  rate-limit.ts          # Upstash and local development limiter
  schemas.ts             # Zod API contracts
 tests/                   # Schema and component tests
 docs/                    # Security, deployment and operations notes
```

## API contract

### `POST /api/analyze`

Request body:

```json
{
  "message": "Could you please send the updated report today?",
  "audience": "colleague",
  "channel": "work_chat",
  "desiredTone": "professional",
  "intent": "request",
  "context": "The report is needed for a client meeting."
}
```

Allowed values are defined in `lib/schemas.ts`. The endpoint returns a structured `data` object. The server validates both the request and the AI response before returning success.

Errors use a stable shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Check the message details and try again.",
    "requestId": "request-uuid"
  }
}
```

Expected status codes include `400`, `403`, `413`, `415`, `429`, `502`, `503` and `504`.

### `GET /api/health`

Returns readiness state and whether required server-side integrations are configured. It does not return secret values.

## Security and privacy controls

- **Secret isolation:** Gemini and Redis credentials are read only in server modules. No API secrets are exposed as public environment variables.
- **Origin check:** Analysis requests must originate from the configured application origin in production.
- **Request limits:** The endpoint has a 16 KB body limit and field-level character limits.
- **Rate limiting:** Production requires Upstash Redis. The visitor identifier is SHA-256 hashed with a server-side salt before it is used as a Redis key.
- **Fail closed:** If production rate limiting is missing or unavailable, the analysis endpoint returns a service error instead of silently switching to per-instance memory.
- **Schema validation:** The incoming payload and generated AI JSON are validated with Zod. Invalid model output is rejected.
- **Prompt-injection resistance:** User text is passed as serialized task data and is explicitly treated as untrusted content by the prompt.
- **Safe rendering:** AI text is rendered as text, not injected as HTML.
- **No app database:** This version does not persist message content or review history. Message text is sent to Google's Gemini API for inference and is subject to Google's applicable API terms and data handling policies.
- **Minimal logs:** Logs contain request IDs and event codes, not user message bodies, provider payloads or secret values.
- **Browser hardening:** Security headers include CSP, frame protection, MIME sniffing protection, referrer policy and restricted browser permissions.
- **No analytics by default:** The starter does not add tracking scripts or user profiling.

Read [docs/SECURITY.md](docs/SECURITY.md) before a public launch. Rate limiting is an abuse-control layer, not a substitute for authentication, bot protection, spending alerts or a provider quota.

## Production deployment (Vercel)

1. Run `npm install` once and commit the generated `package-lock.json` for reproducible CI installs. Then push this project to a private or public GitHub repository.
2. Import the repository into [Vercel](https://vercel.com/).
3. Add all required environment variables in Vercel Project Settings. Use the production URL as `APP_URL`.
4. Add the Upstash REST URL/token and a generated `RATE_LIMIT_SALT`.
5. Deploy the production branch.
6. Open `/api/health` and confirm it returns HTTP `200` with `status: "ok"`.
7. Run one real AI review on the deployed URL, then test invalid input, an oversized input and rate limiting.
8. Run Lighthouse and an axe/WAVE accessibility audit against the deployed site. Fix all critical issues before sign-off.

See [docs/DEPLOYMENT_CHECKLIST.md](docs/DEPLOYMENT_CHECKLIST.md) for the release gate and rollback steps, and [docs/CAPSTONE_SUBMISSION.md](docs/CAPSTONE_SUBMISSION.md) for the project brief and evidence checklist.

## Known limitations and next improvements

- This is a single-user MVP: no authentication, organization workspaces, saved history or team administration.
- Rate limiting is IP-based. A public commercial release should add account-level quotas and billing controls.
- The app currently supports text input, not document uploads or email-provider integrations.
- AI tone scores are editorial estimates and can vary between runs. They should not be presented as scientific or psychological assessments.
- A provider timeout stops the request from waiting indefinitely; provider-side billing and processing behavior still follows Google's API implementation and terms.
- Production Lighthouse, accessibility and real-provider results must be measured after the app is deployed with valid credentials. They are not claimed as completed in this repository.

Suggested next release: add authentication, user-configurable retention, a persistent abuse-control dashboard, a provider abstraction (Gemini/Claude/OpenAI), and end-to-end tests for the complete analysis flow.

## Capstone mapping

| FlyRank requirement | Implementation evidence |
|---|---|
| Accessible, performant frontend | Labels, keyboard focus, reduced motion, semantic sections, responsive layout |
| Meaningful AI integration | Context-aware review with rewrite variants, not a generic chatbot |
| Structured output and fallbacks | JSON mode with an explicit response schema, Zod output validation and typed error states |
| Resilience and edge cases | Request validation, payload cap, rate limit, origin check, timeout and provider error mapping |
| Testing | Schema tests and component interaction/accessibility tests |
| Production readiness | Vercel instructions, environment validation, security headers, health endpoint, logs and rollback guide |
| Documentation | Architecture, setup, API, security, known limitations and checklist |
## Local environment setup

1. Copy `.env.example` to `.env.local`.
2. Replace the placeholders in `.env.local` with your own credentials and configuration values.
3. Keep `.env.local` private. Commit `.env.example` only; never commit `.env.local`.

PowerShell command:

```powershell
Copy-Item .env.example .env.local
```
