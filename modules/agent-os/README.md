# RPD Agent OS — bounded autonomous campaign cycle

This module adds a supervisory agent layer over the existing RPD extraction, qualification, creative, rendering and distribution modules.

## Agent roles
- Scout: retrieves candidate product pages through the existing extraction adapters.
- Verifier: evaluates extracted facts, confidence, supported marketplace and warnings. It never upgrades inferred or missing facts into verified facts.
- Strategist: scores evidence quality and selects a next action.
- Creative: reuses the existing RPD content and carousel generation pipeline.
- Quality Control: blocks weak or incomplete candidates.
- Publisher: remains blocked; public posting requires explicit operator approval.

## Run
Send POST /api/agents/cycle with an authenticated JSON body:
    {"candidateUrls":["https://www.example.com/product-a","https://www.example.com/product-b"]}
The endpoint accepts up to five unique HTTPS URLs per cycle and processes them sequentially to limit load.

## Autonomy boundaries
- The cycle researches, scores, prepares drafts and reports exceptions without intermediate prompts.
- It does not create affiliate links, spend money, log into accounts, place orders, or publish posts.
- Price, MRP, discount, seller, colour variants and affiliate destination still require source verification.
- A high score means ready for human review, not verified or approved.
- The cycle currently runs on demand. A persistent queue, scheduled runner, durable run history, notification channel and authorised source integrations are separate deployment tasks.
- The existing RPD server requires production authentication and Supabase configuration as documented in the root README.

This is a deterministic, auditable agent workflow. It is not an unrestricted autonomous general-purpose AI.
