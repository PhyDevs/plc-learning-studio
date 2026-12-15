import process from "node:process";
import { URL } from "node:url";
import console from "node:console";
// Compare Git objects without checking out or executing the candidate.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { runnerImport } from "vite";

const [repo, candidate] = process.argv.slice(2);
if (!repo || !candidate)
  throw new Error(
    "Usage: npm run --silent axopen:review -- CHECKOUT CANDIDATE",
  );
const json = (path) =>
  JSON.parse(readFileSync(new URL("../../" + path, import.meta.url), "utf8"));
const inventory = json("docs/axopen-components.json");
const readings = json("src/content/axopen/readings.json");
const base = inventory.upstream.commit;
if (
  base !== readings.commit ||
  base !== json("src/content/axopen/excerpts.json").commit
)
  throw new Error("Mixed source revisions. Review the pin before comparing.");
const git = (...args) =>
  execFileSync("git", ["-C", repo, ...args], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
const resolve = (ref) =>
  git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").trim();
if (resolve(base) !== base) throw new Error("Missing pinned commit");
const target = resolve(candidate);
const paths = git(
  "diff",
  "--no-ext-diff",
  "--no-renames",
  "--name-only",
  "-z",
  base,
  target,
  "--",
  "LICENSE",
  "src",
)
  .split("\0")
  .filter(Boolean);
const {
  module: { impact },
} = await runnerImport("./src/content/axopen/review.ts");
const report = impact(inventory, readings, target, paths);
console.log(JSON.stringify(report, null, 2));
