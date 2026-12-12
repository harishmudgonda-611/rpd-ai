# RPD Money Engine

Affiliate-focused commerce engine built on the existing RPD AI foundation.

## Production flow

Product URL -> extraction -> product intelligence -> qualification -> creative -> tracked affiliate link -> public /go/<id> redirect -> click attribution -> confirmed conversion import -> revenue intelligence.

## Run locally

npm ci
npm test
npm run build
RPD_ADMIN_TOKEN="$(openssl rand -hex 32)" npm start

The app listens on port 8787. In production set RPD_ADMIN_TOKEN plus SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Protected APIs are intentionally unavailable when NODE_ENV=production without admin authentication, and production persistence fails fast if Supabase is not configured.

## RPD Agent OS

The operating rules are defined in RPD_AGENT_CONSTITUTION.md.

The bounded agent workflow reuses the existing extraction, qualification, creative and distribution engines. Cloud reasoning is provider-agnostic through an OpenAI-compatible HTTPS adapter; local LLMs are not supported or used.

- POST /api/agents/queue with a JSON body containing candidateUrls to enqueue up to five HTTPS product URLs.
- GET /api/agents/status to inspect pending, running and processed work.
- POST /api/agents/run to process the next batch immediately.
- GET /api/agents/ai-status to inspect cloud AI readiness without exposing credentials.
- Open the **AI Agents** tab in the mobile dashboard to queue URLs, run the next batch, refresh queue counts and inspect candidate decisions/cloud review status. The dashboard never asks for or stores the cloud API key.
- Optional cloud review is disabled by default. Enable it only with RPD_CLOUD_AI_CHAT_COMPLETIONS_URL, RPD_CLOUD_AI_MODEL, RPD_CLOUD_AI_API_KEY and RPD_CLOUD_AI_FREE_TIER_CONFIRMED=true. Use only an endpoint whose current usage is genuinely free; the adapter does not select paid providers or fall back to paid services.
- The cloud adapter uses a generic OpenAI-compatible chat-completions contract, not a vendor SDK. Deterministic processing remains available when cloud AI is not configured or unavailable.
- The server has an in-process 30-minute timer while continuously running. For sleeping hosts, `.github/workflows/rpd-agent-scheduler.yml` can invoke the protected run endpoint every 30 minutes using GitHub Actions; it is opt-in and disabled until `RPD_AGENT_SCHEDULER_ENABLED=true` is configured.
- Queue state uses the `rpd_agent_queue_state` Supabase table when Supabase is configured; local development falls back to `data/rpd-agent-queue.json`. Apply the updated `data/schema.sql` before deploying this change.
- Agent processing prepares and scores campaign drafts. It never creates affiliate links, spends money, logs into accounts or publishes posts. Human approval is required.

For hosted operation, configure HOST=0.0.0.0, RPD_ADMIN_TOKEN, SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. To enable the GitHub Actions scheduler after deployment, add repository variable `RPD_AGENT_SCHEDULER_ENABLED=true`, repository variable `RPD_BASE_URL` (the deployed origin without a trailing slash), and repository secret `RPD_ADMIN_TOKEN`. Scheduled runs execute from the default branch; merge this workflow before expecting cron runs. `workflow_dispatch` is available for manual testing. A free host that sleeps cannot guarantee scheduled execution. Cloud AI is optional and has no default provider or API key. Product discovery currently starts from queued URLs; authorised affiliate feeds/APIs are not connected yet.

## Docker

cp .env.example .env
Set a strong RPD_ADMIN_TOKEN in .env, then run: docker compose up --build -d

## Affiliate compliance

- Store only verified destination URLs supplied by the operator.
- Never invent prices, discounts, availability, ratings, commissions, or orders.
- Use marketplace/affiliate APIs or feeds where required; do not bypass access controls.
- Publish the appropriate affiliate disclosure.
- Use sponsored/nofollow attributes for affiliate outbound links where applicable.
- Import actual network conversions instead of generating synthetic revenue.

## Supabase

Run `data/schema.sql` in a Supabase SQL editor before production deployment. Products, affiliate links, projects, performance, clicks, orders, learning signals, and the agent queue use Supabase when configured. Local JSON is retained only as a development/self-hosted fallback; production requires Supabase.

## Deployment readiness

GitHub Actions verifies TypeScript compilation and tests. Real ZIP export is available from `/api/rpd/export/zip`. A hosting provider still needs to be connected to this repository and supplied with production environment variables.
