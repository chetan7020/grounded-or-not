import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { checkGrounding, type GroundingInput } from "./checker.ts";

test("public examples return individual verdicts and original evidence", async () => {
  for (const [name, expected] of Object.entries({
    supported: ["supported"],
    unsupported: ["insufficient_evidence"],
    mixed: ["supported", "insufficient_evidence"],
  })) {
    const input: GroundingInput = JSON.parse(
      await readFile(
        new URL("./examples/" + name + ".json", import.meta.url),
        "utf8",
      ),
    );
    const results = await checkGrounding(input);
    assert.deepEqual(
      results.map((result) => result.verdict),
      expected,
    );
    for (const result of results) {
      assert.equal(
        input.answer.text.slice(result.start, result.end),
        result.claim,
      );
      for (const evidence of result.evidence)
        assert.equal(
          input.chunks.find((chunk) => chunk.id === evidence.chunkId)?.text,
          evidence.quote,
        );
    }
  }
});

test("a supported claim can cite a contradictory source", async () => {
  const text = "The library is closed on Sundays.";
  const input = {
    chunks: [
      { id: "closed", text },
      { id: "open", text: "The library is open every Sunday." },
    ],
    answer: {
      text,
      citations: [{ start: 0, end: text.length, chunkId: "open" }],
    },
  };
  const [result] = await checkGrounding(input);
  assert.equal(result.verdict, "uncertain");
  assert.equal(result.citations[0].verdict, "contradicted");
  assert.deepEqual(
    result.evidence.map((item) => item.chunkId),
    ["closed", "open"],
  );
});

test("the citations field is mandatory and references must resolve", async () => {
  await assert.rejects(
    checkGrounding({
      chunks: [],
      answer: { text: "Hello" },
    } as unknown as GroundingInput),
    /citations/,
  );
  await assert.rejects(
    checkGrounding({
      chunks: [],
      answer: {
        text: "Hello",
        citations: [{ start: 0, end: 5, chunkId: "missing" }],
      },
    }),
    /citation/,
  );
});
