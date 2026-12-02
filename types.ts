export type Chunk = { id: string; text: string };
export type Citation = { start: number; end: number; chunkId: string };
export type GroundingInput = {
  chunks: Chunk[];
  answer: { text: string; citations: Citation[] };
};
export type Verdict =
  | "supported"
  | "contradicted"
  | "insufficient_evidence"
  | "uncertain";
export type ClaimResult = {
  claim: string;
  start: number;
  end: number;
  verdict: Verdict;
  evidence: { chunkId: string; quote: string }[];
  citations: (Citation & { verdict: Verdict })[];
};
