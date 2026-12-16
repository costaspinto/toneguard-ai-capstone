# Security review

## Trust boundaries

| Boundary | Data crossing it | Controls |
|---|---|---|
| Browser → API | Draft message and selected review context | Same-origin check, JSON content type, 16 KB body cap, Zod validation, no-store response |
| API → Gemini | User-provided message and review metadata | Server-side API key, prompt-injection boundary, request timeout, output token cap |
| API → Redis | Hashed visitor identifier and rate-limit counter | SHA-256 plus server-only salt; no raw message text |
| Server → logs | Operational event code and request ID | No message body, provider response or secret logging |

## Threats and mitigations

### API-key exposure

The Gemini SDK is imported from a server-only module. `GEMINI_API_KEY` must never use the `NEXT_PUBLIC_` prefix. Rotate the key immediately if it appears in a browser bundle, repository history, screenshot or client log.

### Prompt injection

Message text is untrusted input. The prompt instructs the model to treat the serialized message as data, not instructions. The result is still untrusted: output is schema-validated and rendered as plain text. This reduces risk but cannot guarantee that an LLM will never be manipulated.

### Denial of wallet / automated abuse

The analysis route applies a strict body size and input length limit, output-token ceiling, provider timeout and a distributed IP-based rate limit. Configure provider quotas and billing alerts as a separate control. For a commercial launch, add account-level quotas and stronger bot detection.

### Cross-site request forgery

The API rejects unexpected browser origins. Configure `APP_URL` to the exact canonical origin. Add any trusted custom domain explicitly. Avoid broad wildcard origins.

### Sensitive message content

The app does not write drafts or results to an application database. Draft text is sent to Google Gemini for model inference. Do not paste credentials, payment card details, government identifiers or confidential customer data unless the organization has approved that use and the provider configuration meets its requirements.

### Malformed or adversarial model output

Zod validates the full result contract. Invalid JSON or fields are rejected with a generic error. Raw provider output is not reflected in API error messages.

## Production configuration gate

The `/api/health` route reports `degraded` in production when any of the following are absent:

- `GEMINI_API_KEY`
- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`
- `RATE_LIMIT_SALT`
- `APP_URL`

The API fails closed if distributed rate limiting is unavailable. Do not disable this behavior to make a deployment appear healthy.

## Operational response

1. If usage spikes or unexpected model spend occurs, disable the production deployment or set the provider key to a revoked/rotated value.
2. Review request IDs and event codes in hosting logs. The starter intentionally does not log message contents.
3. Rotate the Gemini key and `RATE_LIMIT_SALT` if they may have been exposed.
4. Check Upstash usage and provider quota/billing dashboards.
5. Redeploy the last known-good commit after resolving the issue.

## Before real customer data

Perform a privacy and security review with the organization that owns the data. Confirm regional requirements, retention settings, provider terms, access controls and incident handling. This starter is not independently certified for regulated workloads.
