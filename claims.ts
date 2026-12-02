export function* extractClaims(text: string) {
  for (const sentence of new Intl.Segmenter("en", {
    granularity: "sentence",
  }).segment(text)) {
    const clauses = sentence.segment.matchAll(/[^;\n]+/g);
    for (const clause of clauses) {
      const parts = clause[0].split(
        /,?\s+and\s+(?=(?:the |a |an |it |you |we |they |return shipping |shipping )[^,;]*?\b(?:is|are|can|must|will|may|pays?)\b)/i,
      );
      let offset = 0;
      for (const part of parts) {
        const localStart = clause[0].indexOf(part, offset);
        offset = localStart + part.length;
        const claim = part.trim();
        if (!claim) continue;
        const start =
          sentence.index + clause.index + localStart + part.indexOf(claim);
        yield { claim, start, end: start + claim.length };
      }
    }
  }
}
