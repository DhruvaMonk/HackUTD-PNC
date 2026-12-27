/**
 * Bakes a projection snapshot the pipeline ships with, so a cold serverless
 * start answers the first request instantly instead of blocking on ~9 Nemotron
 * calls. Re-run it whenever the history source or the models change:
 *
 *   npx tsx scripts/build-snapshot.ts
 *
 * It forces a live run (ignoring any existing snapshot) and writes two files that pipeline.ts
 * imports as its initial cache: src/lib/finance/projection-snapshot.json, and the picks made
 * with the last six months hidden (for the track record) in blind-picks-snapshot.json. It needs NVIDIA_API_KEY, and saves nothing if any
 * call to the SI fails, so built-in rules never get saved as the SI's picks.
 */

import "./env"; // must come before anything reading process.env

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { getProjection } from "../src/lib/finance/pipeline";

(async () => {
  if (!process.env.NVIDIA_API_KEY) {
    console.error("NVIDIA_API_KEY is not set, so this would save the built-in rules as if they were the SI. Stopping.");
    process.exit(1);
  }
  const projection = await getProjection({ force: true });
  if (projection.agent.note) {
    console.error(`Not saving, because some calls to the SI failed: ${projection.agent.note}\nRun it again.`);
    process.exit(1);
  }

  if (projection.track?.source !== "nemotron") {
    console.error("Not saving, because the SI didn't answer for every track record pick. Run it again.");
    process.exit(1);
  }

  const out = resolve(process.cwd(), "src/lib/finance/projection-snapshot.json");
  writeFileSync(out, JSON.stringify(projection, null, 2) + "\n");

  console.log(`wrote ${out}`);

  {
    const blind = resolve(process.cwd(), "src/lib/finance/blind-picks-snapshot.json");
    const picks = Object.fromEntries(
      projection.track.rows.map((r) => [
        r.key,
        {
          spec: r.model === "seasonal" ? { kind: r.model, period: 12 } : { kind: r.model },
          source: "nemotron",
        },
      ]),
    );
    const note = `Methods picked for the student profile from the first 30 months only, by scripts/build-snapshot.ts on ${projection.generatedAt.slice(0, 10)}.`;
    writeFileSync(blind, JSON.stringify({ version: projection.version, note, picks }, null, 2) + "\n");
    console.log(`wrote ${blind}`);
    console.log(`track record: ${projection.track.gainPct.toFixed(1)}% closer than nothing changes`);
  }
  console.log(
    `version ${projection.version}  generatedAt ${projection.generatedAt}  agent.live=${projection.agent.live}`,
  );
  if (projection.agent.note) console.log(`note: ${projection.agent.note}`);

  console.log();
  console.log(
    "category        model".padEnd(51) + "source".padEnd(12) + "tier".padEnd(10) + "ms".padStart(7),
  );
  for (const c of projection.categories) {
    const call = c.model.call;
    console.log(
      c.label.padEnd(15) +
        (call?.model ?? "-").padEnd(36) +
        c.model.source.padEnd(12) +
        (call?.tier ?? "-").padEnd(10) +
        (call?.ms != null ? String(call.ms) : "-").padStart(7),
    );
  }
})();
