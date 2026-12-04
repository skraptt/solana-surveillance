// Records REAL megafilter responses (the screener's query) into tests/fixtures/megafilter/.
// Each file keeps the capture time and the source URL, never the API key. Costs 1 credit per page.
//
// Usage: npm run record-megafilter -- [pages]

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { createCgClient } from "../src/lib/coingecko/core";
import { getMegafilter } from "../src/lib/coingecko/endpoints";

process.loadEnvFile?.(".env.local");
const pages = Number(process.argv[2] ?? 2);
const client = createCgClient({ apiKey: process.env.COINGECKO_API_KEY?.trim() || undefined });
const dir = join("tests", "fixtures", "megafilter");
mkdirSync(dir, { recursive: true });
for (let page = 1; page <= pages; page++) {
  const r = await getMegafilter(client, "h24_volume_usd_desc", page);
  if (!r.ok) {
    console.error(`page ${page}: FAILED (${r.kind}: ${r.message})`);
    process.exit(1);
  }
  writeFileSync(join(dir, `volume-page-${page}.json`), JSON.stringify({ capturedAt: r.fetchedAt, sourceUrls: [r.url], response: r.data }, null, 2) + "\n");
  console.log(`page ${page}: ${r.data.data.length} pools saved`);
}
