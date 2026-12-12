# RPD Agent OS — bounded autonomous campaign cycle

The strategic operating rules are defined in the repository root file RPD_AGENT_CONSTITUTION.md. No local LLM is used. This module adds a supervisory agent layer over the existing RPD extraction, qualification, creative, rendering and distribution modules.

## Agent roles
- Scout: retrieves candidate product pages through the existing extraction adapters.
- Verifier: evaluates extracted facts, confidence, supported marketplace and warnings. It never upgrades inferred or missing facts into verified facts.
- Strategist: scores evidence quality and selects a next action.
- Creative: reuses the existing RPD content and carousel generation pipeline.
- Quality Control: blocks weak or incomplete candidates.
- Publisher: remains blocked; public posting requires explicit operator approval.

## Cloud AI (zero-cost policy)
- Provider-agnostic adapter for public HTTPS endpoints implementing the OpenAI-compatible chat-completions contract.
- Disabled by default. Requires endpoint, model, API key and explicit `RPD_CLOUD_AI_FREE_TIER_CONFIRMED=true`.
- No vendor SDK, default provider, paid fallback or local inference.
- If the cloud endpoint is not configured or is unavailable, deterministic extraction, qualification and content preparation continue.
- Only product facts and extraction warnings are sent for an optional advisory review. Cloud output cannot approve publication.
- The adapter cannot independently verify a provider's billing plan; configure the endpoint only when usage is genuinely free and disable billing/paid overages at the provider account.

## API
- POST /api/agents/queue — enqueue one to five unique HTTPS product URLs.
- GET /api/agents/status — inspect queue counts, recent results and last run.
- GET /api/agents/ai-status — inspect cloud AI readiness without revealing secrets.
- POST /api/agents/run — process up to five pending candidates now.
- POST /api/agents/cycle — run a one-off batch directly.

All agent endpoints require the same admin authentication as other protected RPD APIs.

## Autonomous operation
The server processes queued work every 30 minutes while its process is running. A batch handles at most five candidates sequentially. When Supabase is configured, queue state and results are stored in the `rpd_agent_queue_state` table and survive instance restarts. Local development falls back to `data/rpd-agent-queue.json`. Apply the updated `data/schema.sql` before hosted deployment. Work marked running for more than 15 minutes is recoverable after a restart.

For unattended scheduled execution on a sleeping host, use the opt-in GitHub Actions workflow `.github/workflows/rpd-agent-scheduler.yml`. It runs every 30 minutes after the workflow is on the default branch and the repository variable `RPD_AGENT_SCHEDULER_ENABLED=true`, variable `RPD_BASE_URL`, and secret `RPD_ADMIN_TOKEN` are configured. It wakes the app by calling the protected run endpoint. The scheduler is disabled by default; manual dispatch is also available. Supabase preserves queued work across restarts.

## Autonomy boundaries
- The cycle researches, scores, prepares drafts and reports exceptions without intermediate prompts.
- It does not create affiliate links, spend money, log into accounts, place orders, or publish posts.
- Price, MRP, discount, seller, colour variants and affiliate destination still require source verification.
- A high score means ready for human review, not verified or approved.
- Product discovery currently starts from URLs added to the queue. Automated discovery from affiliate feeds or approved marketplace APIs is not yet connected.
- The existing RPD server requires production authentication and Supabase configuration as documented in the root README.

This is a deterministic, auditable agent workflow. It is not an unrestricted autonomous general-purpose AI.
