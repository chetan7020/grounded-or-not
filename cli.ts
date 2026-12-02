import { readFile } from "node:fs/promises";
import { checkGrounding } from "./checker.ts";

try {
  const [, , path, ...extra] = process.argv;
  if (!path || extra.length)
    throw new Error("Usage: npm run check -- input.json");
  const input = JSON.parse(await readFile(path, "utf8"));
  console.log(JSON.stringify(await checkGrounding(input), null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
