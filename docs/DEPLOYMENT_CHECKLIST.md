# Production deployment checklist

## OpenRouter configuration

- [ ] `AI_PROVIDER=openrouter` is set in the hosting environment.
- [ ] `OPENROUTER_API_KEY` is stored as a server-side secret, never in source control or browser code.
- [ ] `OPENROUTER_MODEL=mistralai/mistral-5-nano` is configured.
- [ ] `OPENROUTER_FALLBACK_MODELS=openai/gpt-oss-120b` is configured.
- [ ] OpenRouter account credits and usage limits are reviewed.
- [ ] Provider privacy and data-retention settings are reviewed before processing workplace messages.
- [ ] The response model and provider metadata are reviewed in OpenRouter usage logs.
## Before deployment

- [ ] `npm ci` completes from a clean checkout after `package-lock.json` is committed.
- [ ] `npm run typecheck` passes.
- [ ] `npm run lint` passes.
- [ ] `npm test` passes.
- [ ] `npm run build` completes.
- [ ] Gemini API key is stored in the hosting secret manager, never in source control.
- [ ] Gemini model ID is available to the selected API project.
- [ ] Upstash Redis is provisioned and credentials are configured.
- [ ] `RATE_LIMIT_SALT` is a long random secret.
- [ ] `APP_URL` exactly matches the production origin.
- [ ] Provider quota and billing alerts are configured.

## After deployment

- [ ] `/api/health` returns HTTP `200` and `status: "ok"`.
- [ ] Valid message analysis returns a structured result.
- [ ] Missing/invalid fields return a readable `400` error.
- [ ] Unexpected origin receives `403`.
- [ ] Non-JSON body receives `415`.
- [ ] Oversized body receives `413`.
- [ ] Repeated requests receive `429` with `Retry-After`.
- [ ] Provider failures do not reveal secrets or raw provider output.
- [ ] Browser developer tools show no Gemini or Upstash secret.
- [ ] Browser console has no uncaught errors during the core flow.
- [ ] Keyboard-only review flow is usable.
- [ ] WAVE or axe accessibility audit has no WCAG 2.1 AA critical violations.
- [ ] Lighthouse mobile and desktop results are captured and reviewed.
- [ ] Screenshots, test output and deployment URL are attached to the capstone submission.

## Rollback plan

1. Keep the previously successful Vercel deployment available.
2. If the release causes errors or unexpected AI spend, use Vercel's deployment controls to promote the last known-good deployment or redeploy the prior commit.
3. If a credential may be compromised, revoke and rotate it before restoring traffic.
4. Verify `/api/health`, a sample review, and the error path after rollback.
5. Record the incident, request IDs, user impact and follow-up fix without copying private message content into incident notes.

## Monitoring

Use the hosting provider's request and function logs for status codes, latency and error rates. Review Upstash rate-limit usage and Google AI Studio quota/billing independently. Add Sentry or another error-monitoring service only after reviewing its data collection and redaction settings.

**Release owner:** ____________________  
**Deployment date:** ____________________  
**Production URL:** ____________________  
**Rollback deployment ID:** ____________________
