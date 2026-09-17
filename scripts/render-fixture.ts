// Renders a saved job fixture (see fixtures/) straight through lib/render.tsx,
// with no network calls to article-extractor or Anthropic — for iterating on
// card layout/design without spending API tokens on every test run.
//
// Usage: npm run preview:fixture [fixtures/bauhaus-job.json] [.storage/_preview]

import fs from "node:fs";
import path from "node:path";
import { renderCard } from "../lib/render";
import type { Card, Job } from "../lib/types";

async function main() {
  const fixturePath = process.argv[2] ?? "fixtures/bauhaus-job.json";
  const outDir = process.argv[3] ?? ".storage/_preview";

  const job: Job = JSON.parse(fs.readFileSync(fixturePath, "utf8"));
  fs.mkdirSync(outDir, { recursive: true });

  const cards = job.cards.slice().sort((a: Card, b: Card) => a.index - b.index);

  for (const card of cards) {
    const png = await renderCard(card, job.sourceUrl, cards.length);
    const file = path.join(outDir, `card-${card.index + 1}-${card.template}.png`);
    fs.writeFileSync(file, png);
    console.log("wrote", file);
  }
}

main();
