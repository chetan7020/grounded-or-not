import { extractClaims } from "./claims.ts";
import { classifyClaim } from "./classifier.ts";
import { validateInput } from "./input.ts";
import type { GroundingInput, ClaimResult, Verdict } from "./types.ts";
export type { GroundingInput, ClaimResult, Verdict } from "./types.ts";

function combineVerdicts(assessments: Map<string, Verdict>): Verdict {
  const verdicts = new Set(assessments.values());
  if (verdicts.has("uncertain")) return "uncertain";
  if (verdicts.has("supported") && verdicts.has("contradicted"))
    return "uncertain";
  if (verdicts.has("contradicted")) return "contradicted";
  if (verdicts.has("supported")) return "supported";
  return "insufficient_evidence";
}

export async function checkGrounding(
  input: GroundingInput,
): Promise<ClaimResult[]> {
  validateInput(input);
  const results: ClaimResult[] = [];
  for (const span of extractClaims(input.answer.text)) {
    const assessments = new Map<string, Verdict>();
    for (const chunk of input.chunks)
      assessments.set(chunk.id, await classifyClaim(chunk.text, span.claim));
    const verdict = combineVerdicts(assessments);
    const evidence = input.chunks
      .filter((chunk) =>
        ["supported", "contradicted"].includes(assessments.get(chunk.id)!),
      )
      .map((chunk) => ({ chunkId: chunk.id, quote: chunk.text }));
    const citations = input.answer.citations
      .filter(
        (citation) => citation.start < span.end && citation.end > span.start,
      )
      .map((citation) => ({
        ...citation,
        verdict: assessments.get(citation.chunkId)!,
      }));
    results.push({ ...span, verdict, evidence, citations });
  }
  return results;
}
