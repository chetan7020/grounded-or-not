# Grounded or Not

Check a support answer against policy passages. Each claim gets a verdict, an exact evidence quote when available, and a separate verdict for each supplied citation.

With Node.js 24+, run the mixed example from a fresh checkout:

```sh
npm ci && npm run check -- examples/mixed.json
```

The first run downloads a pinned, quantized DeBERTa classifier from Hugging Face. Subsequent runs use the cache. Inference runs on your CPU. For a predownloaded copy, set `GROUNDING_MODEL_DIR` to the model directory.

Import `checkGrounding(input)` from `checker.ts`, or pass the same JSON to the CLI. Supply chunks with unique IDs and original text. A whole policy can be one chunk. Include `answer.text` and `answer.citations`; use `[]` for an uncited answer. Citation offsets follow JavaScript `slice(start, end)`.

Start in `checker.ts` to follow one request. `input.ts` validates it, `claims.ts` finds the statements, and `classifier.ts` scores each statement against each passage.

Run `npm test` for the three examples, conflicting evidence, and citation validation. Run `npm run typecheck` for TypeScript checks.

The checker splits English sentences and simple clauses, then scores each claim against every chunk. Conflicting evidence, scores below 0.8, and pairs over 512 tokens produce uncertainty. Complex clauses, exact numbers, and cross-chunk exceptions can fool it. With more time, I’d calibrate the threshold on hand-labelled policy examples.
