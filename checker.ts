import { AutoTokenizer, AutoModelForSequenceClassification } from '@huggingface/transformers';

type Chunk = { id: string; text: string };
type Citation = { start: number; end: number; chunkId: string };
export type GroundingInput = { chunks: Chunk[]; answer: { text: string; citations: Citation[] } };
export type Verdict = 'supported' | 'contradicted' | 'insufficient_evidence' | 'uncertain';
export type ClaimResult = {
  claim: string;
  start: number;
  end: number;
  verdict: Verdict;
  evidence: { chunkId: string; quote: string }[];
  citations: (Citation & { verdict: Verdict })[];
};

function validate({ chunks, answer }: GroundingInput) {
  if (!Array.isArray(chunks) || typeof answer?.text !== 'string' || !Array.isArray(answer.citations))
    throw new Error('Expected chunks, answer.text and answer.citations (use [] for uncited answers).');
  const ids = new Set<string>();
  for (const chunk of chunks) {
    if (!chunk || typeof chunk.id !== 'string' || !chunk.id.trim() || typeof chunk.text !== 'string' || !chunk.text.trim() || ids.has(chunk.id))
      throw new Error('Each chunk needs a unique ID and nonempty text.');
    ids.add(chunk.id);
  }
  for (const citation of answer.citations) {
    if (!citation || !ids.has(citation.chunkId) || !Number.isInteger(citation.start) || !Number.isInteger(citation.end) ||
        citation.start < 0 || citation.start >= citation.end || citation.end > answer.text.length)
      throw new Error('Invalid citation span or unknown chunk ID.');
  }
}

async function loadClassifier() {
  const modelName = process.env.GROUNDING_MODEL_DIR || 'Xenova/nli-deberta-v3-xsmall';
  const revision = '2a4f614a701367a02d51389039afc998faeda637';
  const [tokenize, classify] = await Promise.all([
    AutoTokenizer.from_pretrained(modelName, { revision }),
    AutoModelForSequenceClassification.from_pretrained(modelName, {
      revision, device: 'cpu', dtype: 'q8', session_options: { intraOpNumThreads: 2 }
    })
  ]);
  return { tokenize, classify };
}
let classifier: ReturnType<typeof loadClassifier> | undefined;

async function compare(passage: string, claim: string): Promise<Verdict> {
  classifier ??= loadClassifier().catch(error => { classifier = undefined; throw error; });
  const { tokenize, classify } = await classifier;
  const inputs = tokenize(passage, { text_pair: claim, truncation: false });
  if (inputs.input_ids.size > 512) return 'uncertain';
  const { logits } = await classify(inputs);
  const scores = Array.from(logits.data as Float32Array);
  const largest = Math.max(...scores);
  const probability = 1 / scores.reduce((sum, score) => sum + Math.exp(score - largest), 0);
  if (probability < 0.8) return 'uncertain';
  const label = ['contradiction', 'entailment', 'neutral'][scores.indexOf(largest)];
  if (label === 'entailment') return 'supported';
  if (label === 'contradiction') return 'contradicted';
  return label === 'neutral' ? 'insufficient_evidence' : 'uncertain';
}

function* claims(text: string) {
  for (const sentence of new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)) {
    const clauses = sentence.segment.matchAll(/[^;\n]+/g);
    for (const clause of clauses) {
      const parts = clause[0].split(/,?\s+and\s+(?=(?:the |a |an |it |you |we |they |return shipping |shipping )[^,;]*?\b(?:is|are|can|must|will|may|pays?)\b)/i);
      let offset = 0;
      for (const part of parts) {
        const localStart = clause[0].indexOf(part, offset);
        offset = localStart + part.length;
        const claim = part.trim();
        if (!claim) continue;
        const start = sentence.index + clause.index + localStart + part.indexOf(claim);
        yield { claim, start, end: start + claim.length };
      }
    }
  }
}

export async function checkGrounding(input: GroundingInput): Promise<ClaimResult[]> {
  validate(input);
  const results: ClaimResult[] = [];
  for (const span of claims(input.answer.text)) {
    const assessments = new Map<string, Verdict>();
    for (const chunk of input.chunks) assessments.set(chunk.id, await compare(chunk.text, span.claim));
    const decisions = new Set(assessments.values());
    const conflict = decisions.has('supported') && decisions.has('contradicted');
    let verdict: Verdict = 'insufficient_evidence';
    if (conflict || decisions.has('uncertain')) verdict = 'uncertain';
    else if (decisions.has('contradicted')) verdict = 'contradicted';
    else if (decisions.has('supported')) verdict = 'supported';
    const evidence = input.chunks.filter(chunk => ['supported', 'contradicted'].includes(assessments.get(chunk.id)!))
      .map(chunk => ({ chunkId: chunk.id, quote: chunk.text }));
    const citations = input.answer.citations.filter(citation => citation.start < span.end && citation.end > span.start)
      .map(citation => ({ ...citation, verdict: assessments.get(citation.chunkId)! }));
    results.push({ ...span, verdict, evidence, citations });
  }
  return results;
}
