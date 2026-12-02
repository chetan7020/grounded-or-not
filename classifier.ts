import {
  AutoTokenizer,
  AutoModelForSequenceClassification,
} from "@huggingface/transformers";

import type { Verdict } from "./types.ts";

async function loadClassifier() {
  const modelName =
    process.env.GROUNDING_MODEL_DIR || "Xenova/nli-deberta-v3-xsmall";
  const revision = "2a4f614a701367a02d51389039afc998faeda637";
  const [tokenize, classify] = await Promise.all([
    AutoTokenizer.from_pretrained(modelName, { revision }),
    AutoModelForSequenceClassification.from_pretrained(modelName, {
      revision,
      device: "cpu",
      dtype: "q8",
      session_options: { intraOpNumThreads: 2 },
    }),
  ]);
  return { tokenize, classify };
}
let classifier: ReturnType<typeof loadClassifier> | undefined;

export async function classifyClaim(
  passage: string,
  claim: string,
): Promise<Verdict> {
  classifier ??= loadClassifier().catch((error) => {
    classifier = undefined;
    throw error;
  });
  const { tokenize, classify } = await classifier;
  const inputs = tokenize(passage, { text_pair: claim, truncation: false });
  if (inputs.input_ids.size > 512) return "uncertain";
  const { logits } = await classify(inputs);
  const scores = Array.from(logits.data as Float32Array);
  const largest = Math.max(...scores);
  const probability =
    1 / scores.reduce((sum, score) => sum + Math.exp(score - largest), 0);
  if (probability < 0.8) return "uncertain";
  const label = ["contradiction", "entailment", "neutral"][
    scores.indexOf(largest)
  ];
  if (label === "entailment") return "supported";
  if (label === "contradiction") return "contradicted";
  return label === "neutral" ? "insufficient_evidence" : "uncertain";
}
