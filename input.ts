import type { GroundingInput } from "./types.ts";

export function validateInput({ chunks, answer }: GroundingInput) {
  if (
    !Array.isArray(chunks) ||
    typeof answer?.text !== "string" ||
    !Array.isArray(answer.citations)
  )
    throw new Error(
      "Expected chunks, answer.text and answer.citations (use [] for uncited answers).",
    );
  const ids = new Set<string>();
  for (const chunk of chunks) {
    if (
      !chunk ||
      typeof chunk.id !== "string" ||
      !chunk.id.trim() ||
      typeof chunk.text !== "string" ||
      !chunk.text.trim() ||
      ids.has(chunk.id)
    )
      throw new Error("Each chunk needs a unique ID and nonempty text.");
    ids.add(chunk.id);
  }
  for (const citation of answer.citations) {
    if (
      !citation ||
      !ids.has(citation.chunkId) ||
      !Number.isInteger(citation.start) ||
      !Number.isInteger(citation.end) ||
      citation.start < 0 ||
      citation.start >= citation.end ||
      citation.end > answer.text.length
    )
      throw new Error("Invalid citation span or unknown chunk ID.");
  }
}
