import { generateRPDFromUrl } from '../rpd-runtime/runtime.js';
import { evaluateCandidate } from './decision-engine.js';
import { reviewCampaignWithCloudAI, type CloudAIReview } from './cloud-ai.js';
export type AgentCycleItem = {
  sourceUrl: string; productTitle: string | null; decision: ReturnType<typeof evaluateCandidate>; priorityRank?: number;
  agentTrace: Array<{ agent: string; status: 'completed' | 'blocked'; summary: string }>;
  warnings: string[];
  cloudAiReview: CloudAIReview;
  campaignDraft: { hook: string; caption: string; carouselSlides: number; distributionDrafts: number } | null;
};
export type AgentCycleResult = {
  status: 'completed'; processed: number; items: AgentCycleItem[];
  policy: { autoPublishing: false; maxCandidatesPerCycle: 5; humanApprovalRequired: true };
};
/** Bounded batch: research -> qualify -> create -> decide -> quality gate. Stops before affiliate-link creation or public posting. */
export async function runAgentCycle(candidateUrls: string[]): Promise<AgentCycleResult> {
  if (!Array.isArray(candidateUrls) || candidateUrls.length === 0) throw new Error('At least one candidate URL is required.');
  if (candidateUrls.length > 5) throw new Error('A cycle is limited to five candidate URLs.');
  const uniqueUrls = [...new Set(candidateUrls.map((url) => String(url).trim()))];
  if (uniqueUrls.some((url) => {
    try { return new URL(url).protocol !== 'https:'; } catch { return true; }
  })) throw new Error('Every candidate must be a valid HTTPS URL.');
  const items: AgentCycleItem[] = [];
  for (const sourceUrl of uniqueUrls) {
    try {
      const result = await generateRPDFromUrl({ url: sourceUrl });
      const decision = evaluateCandidate({
        title: result.product.title.value, price: result.product.price.value, mrp: result.product.mrp.value,
        imageCount: result.assets.productImages.length, platform: result.extractionIntelligence.platform,
        extractionConfidence: result.product.extraction.confidence, qualificationScore: result.qualification.score,
        warningCount: result.warnings.length,
      });
      const cloudAiReview = await reviewCampaignWithCloudAI({
        title: result.product.title.value, price: result.product.price.value, mrp: result.product.mrp.value,
        platform: result.extractionIntelligence.platform, extractionConfidence: result.product.extraction.confidence,
        qualificationScore: result.qualification.score, warnings: result.warnings,
      });
      items.push({
        sourceUrl, productTitle: result.product.title.value, decision, cloudAiReview,
        agentTrace: [
          { agent: 'Scout', status: 'completed', summary: 'Fetched the candidate URL and extracted available product facts.' },
          { agent: 'Verifier', status: decision.status === 'reject' ? 'blocked' : 'completed', summary: 'Checked extraction confidence, required facts, source support and warnings. Unverified facts remain unverified.' },
          { agent: 'Strategist', status: 'completed', summary: 'Assigned evidence score ' + decision.score + '/100 and selected ' + decision.status + '.' },
          { agent: 'Creative', status: 'completed', summary: 'Prepared content and distribution drafts using the existing RPD generation pipeline.' },
          { agent: 'Quality Control', status: decision.status === 'ready_for_human_review' ? 'completed' : 'blocked', summary: decision.status === 'ready_for_human_review' ? 'Prepared for operator review; public release remains locked.' : 'Held or rejected because required evidence is incomplete.' },
          { agent: 'Cloud AI Advisor', status: cloudAiReview.status === 'completed' ? 'completed' : 'blocked', summary: cloudAiReview.status === 'completed' ? 'Optional cloud review completed; advisory only.' : cloudAiReview.reason ?? 'Cloud AI disabled; deterministic workflow continued.' },
          { agent: 'Publisher', status: 'blocked', summary: 'Publishing is disabled until explicit human approval and a verified affiliate link exist.' },
        ],
        warnings: result.warnings,
        campaignDraft: {
          hook: result.generation.content.hook, caption: result.generation.content.caption,
          carouselSlides: result.generation.carousel.slides.length, distributionDrafts: result.distribution.length,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown research error.';
      items.push({
        sourceUrl, productTitle: null,
        decision: { score: 0, status: 'needs_more_evidence', reasons: [message],
          nextActions: ['Retry the URL manually or use an approved product data source.'],
          autoPublishAllowed: false, requiredApprovals: ['Resolve the research error before proceeding.'] },
        agentTrace: [
          { agent: 'Scout', status: 'blocked', summary: 'Could not retrieve the candidate.' },
          { agent: 'Quality Control', status: 'blocked', summary: 'No downstream work was approved.' },
          { agent: 'Publisher', status: 'blocked', summary: 'Publishing is disabled.' },
        ],
        warnings: [message], cloudAiReview: { status: 'disabled', mode: 'zero_cost', provider: 'none', reason: 'Cloud review skipped because product extraction failed.' }, campaignDraft: null,
      });
    }
  }
  items.sort((a, b) => b.decision.score - a.decision.score);
  items.forEach((item, index) => { item.priorityRank = index + 1; });
  return { status: 'completed', processed: items.length, items,
    policy: { autoPublishing: false, maxCandidatesPerCycle: 5, humanApprovalRequired: true } };
}
