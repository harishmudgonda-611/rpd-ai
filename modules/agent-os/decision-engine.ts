export type CandidateSignals = {
  title: string | null; price: number | null; mrp: number | null; imageCount: number;
  platform: string | null; extractionConfidence: number; qualificationScore: number; warningCount: number;
};
export type CandidateDecision = {
  score: number; status: 'reject' | 'needs_more_evidence' | 'ready_for_human_review';
  reasons: string[]; nextActions: string[]; autoPublishAllowed: false; requiredApprovals: string[];
};
const SUPPORTED_MARKETPLACE = /myntra|amazon|flipkart|ajio|meesho|nykaa/i;
/** Evidence-first supervisory policy. It can prepare work but can never authorise publication. */
export function evaluateCandidate(input: CandidateSignals): CandidateDecision {
  const reasons: string[] = [], nextActions: string[] = [];
  let score = 0;
  const hasTitle = Boolean(input.title?.trim());
  const hasPrice = Number.isFinite(input.price) && Number(input.price) > 0;
  const hasMrp = Number.isFinite(input.mrp) && Number(input.mrp) > 0;
  const hasImages = input.imageCount > 0;
  const supported = Boolean(input.platform && SUPPORTED_MARKETPLACE.test(input.platform));
  const confident = input.extractionConfidence >= 0.75;
  const qualified = input.qualificationScore >= 60;
  if (hasTitle) score += 10; else { reasons.push('Product title is missing.'); nextActions.push('Inspect the source listing and record the exact product title.'); }
  if (hasPrice) score += 15; else { reasons.push('Current selling price is missing or invalid.'); nextActions.push('Verify the current selling price on the retailer listing.'); }
  if (hasMrp) score += 10; else { reasons.push('MRP is missing or invalid; discount claims must not be used.'); nextActions.push('Verify MRP or omit all discount claims.'); }
  if (hasImages) score += 10; else { reasons.push('No usable product images were extracted.'); nextActions.push('Add genuine product images from the retailer listing.'); }
  if (supported) score += 10; else { reasons.push('Marketplace is not in the configured supported-source list.'); nextActions.push('Verify the source manually before using this product.'); }
  if (confident) score += 15; else { reasons.push('Extraction confidence is below the RPD threshold.'); nextActions.push('Check every extracted fact against the live listing.'); }
  if (qualified) score += 15; else { reasons.push('Product qualification score is below 60.'); nextActions.push('Review product value, offer evidence and image quality.'); }
  if (input.warningCount === 0) score += 15; else { reasons.push(input.warningCount + ' extraction or generation warning(s) require review.'); nextActions.push('Resolve or explicitly accept each warning before campaign approval.'); }
  const status: CandidateDecision['status'] = !hasTitle || !hasImages ? 'reject' : score >= 65 ? 'ready_for_human_review' : 'needs_more_evidence';
  if (status === 'ready_for_human_review') nextActions.push('Review product facts, affiliate destination and creative assets.');
  return {
    score, status, reasons, nextActions: [...new Set(nextActions)], autoPublishAllowed: false,
    requiredApprovals: [
      'Confirm current price, MRP, offer conditions and colour variants.',
      'Verify the affiliate link and destination retailer.',
      'Approve product-faithful creative assets and affiliate disclosure.',
      'Explicitly approve each public post before publication.',
    ],
  };
}
