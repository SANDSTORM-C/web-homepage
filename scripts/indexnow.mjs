#!/usr/bin/env node
/* Tell IndexNow that the two public pages changed. The key is public by design. */

const HOST = "sandstorm-c.github.io";
const SITE_PATH = "/web-homepage/";
const ORIGIN = `https://${HOST}`;
const SITE_URL = `${ORIGIN}${SITE_PATH}`;
const KEY = "bd179d5874cd37318bd1c5ea966947d2";
const URLS = [SITE_URL, `${SITE_URL}notes.html`];
const KEY_LOCATION = `${SITE_URL}${KEY}.txt`;
const ENDPOINT = process.env.INDEXNOW_ENDPOINT || "https://api.indexnow.org/indexnow";
const DRY_RUN = process.argv.includes("--dry-run");
const payload = { host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: URLS };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDeployment(timeoutMs = 240000) {
  const deadline = Date.now() + timeoutMs;
  do {
    try {
      const response = await fetch(`${KEY_LOCATION}?deploy=${Date.now()}`, {
        headers: { "cache-control": "no-cache" },
        signal: AbortSignal.timeout(15000),
      });
      if (response.ok && (await response.text()).trim() === KEY) return;
    } catch {
      // Pages may still be building; try again.
    }
    await sleep(5000);
  } while (Date.now() < deadline);
  throw new Error(`IndexNow key file did not go live at ${KEY_LOCATION}`);
}

if (DRY_RUN) {
  console.log(JSON.stringify({ endpoint: ENDPOINT, payload }, null, 2));
} else {
  await waitForDeployment();
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000),
  });
  console.log(`IndexNow responded ${response.status} ${response.statusText}`);
  if (!response.ok) throw new Error((await response.text()).slice(0, 500));
}
