import { isIP } from 'node:net';
export type CloudAIStatus = 'disabled' | 'ready' | 'completed' | 'unavailable';
export type CloudAIReview = { status: CloudAIStatus; mode: 'zero_cost'; provider: 'openai_compatible_cloud' | 'none'; summary?: string; reason?: string };

export function getCloudAIConfigStatus(): { enabled: boolean; mode: 'zero_cost'; provider: 'openai_compatible_cloud' | 'none'; reason: string } {
  const url = process.env.RPD_CLOUD_AI_CHAT_COMPLETIONS_URL;
  const model = process.env.RPD_CLOUD_AI_MODEL;
  const key = process.env.RPD_CLOUD_AI_API_KEY;
  const freeConfirmed = process.env.RPD_CLOUD_AI_FREE_TIER_CONFIRMED === 'true';
  if (!url || !model || !key || !freeConfirmed) {
    return { enabled: false, mode: 'zero_cost', provider: 'none',
      reason: 'Cloud AI is disabled. Configure an HTTPS OpenAI-compatible endpoint, model, API key and explicitly confirm that the selected service is free.' };
  }
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname.startsWith('[') ? parsed.hostname.slice(1, -1) : parsed.hostname;
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !hostname || isIP(hostname) !== 0 || hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
      return { enabled: false, mode: 'zero_cost', provider: 'none', reason: 'Cloud AI endpoint must be a public HTTPS host.' };
    }
  } catch {
    return { enabled: false, mode: 'zero_cost', provider: 'none', reason: 'Cloud AI endpoint URL is invalid.' };
  }
  return { enabled: true, mode: 'zero_cost', provider: 'openai_compatible_cloud', reason: 'Configured cloud endpoint; paid fallback is disabled.' };
}

/** Optional cloud reasoning adapter. Uses an OpenAI-compatible HTTPS contract without a vendor SDK.
 * It only runs after explicit free-tier confirmation and never selects or falls back to a paid provider.
 */
export async function reviewCampaignWithCloudAI(input: {
  title: string | null; price: number | null; mrp: number | null; platform: string | null;
  extractionConfidence: number; qualificationScore: number; warnings: string[];
}): Promise<CloudAIReview> {
  const config = getCloudAIConfigStatus();
  if (!config.enabled) return { status: 'disabled', mode: 'zero_cost', provider: 'none', reason: config.reason };
  const endpoint = String(process.env.RPD_CLOUD_AI_CHAT_COMPLETIONS_URL);
  const model = String(process.env.RPD_CLOUD_AI_MODEL);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: controller.signal,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + String(process.env.RPD_CLOUD_AI_API_KEY) },
      body: JSON.stringify({
        model, temperature: 0, max_tokens: 220,
        messages: [
          { role: 'system', content: 'You are an evidence auditor for an Indian affiliate product campaign. Use only supplied facts. Never invent facts, prices, discounts, stock, commissions or sales. Return concise review notes only; this is advisory and cannot approve publication.' },
          { role: 'user', content: JSON.stringify(input) },
        ],
      }),
    });
    if (!response.ok) return { status: 'unavailable', mode: 'zero_cost', provider: 'openai_compatible_cloud', reason: 'Cloud endpoint returned HTTP ' + response.status + '.' };
    const data = await response.json() as { choices?: Array<{ message?: { content?: unknown } }> };
    const summary = data.choices?.[0]?.message?.content;
    if (typeof summary !== 'string' || !summary.trim()) return { status: 'unavailable', mode: 'zero_cost', provider: 'openai_compatible_cloud', reason: 'Cloud endpoint returned no text review.' };
    return { status: 'completed', mode: 'zero_cost', provider: 'openai_compatible_cloud', summary: summary.trim().slice(0, 2000) };
  } catch {
    return { status: 'unavailable', mode: 'zero_cost', provider: 'openai_compatible_cloud', reason: 'Cloud endpoint could not be reached; deterministic RPD processing remains available.' };
  } finally {
    clearTimeout(timeout);
  }
}
