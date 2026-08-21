const path = require("path");
const express = require("express");
const { getUpcomingLaunches, getMeta } = require("./db");
const { fetchAndCache } = require("./poller");

const PORT = process.env.PORT || 3000;
// The Launch Library free tier rate-limits anonymous callers hard;
// polling every 20 min keeps us well under it regardless of traffic.
const POLL_INTERVAL_MS = 20 * 60 * 1000;
const RETRY_INTERVAL_MS = 5 * 60 * 1000;

const app = express();
app.use(express.static(path.join(__dirname, "..")));

app.get("/api/launches", (req, res) => {
  res.json({ results: getUpcomingLaunches(), lastFetch: getMeta("last_fetch") });
});

async function pollLoop() {
  const ok = await fetchAndCache();
  setTimeout(pollLoop, ok ? POLL_INTERVAL_MS : RETRY_INTERVAL_MS);
}

app.listen(PORT, async () => {
  console.log(`RocketBoard server listening on port ${PORT}`);

  const lastFetch = getMeta("last_fetch");
  const isStale =
    !lastFetch ||
    Date.now() - new Date(lastFetch).getTime() > POLL_INTERVAL_MS;

  if (isStale) {
    await pollLoop();
  } else {
    setTimeout(pollLoop, POLL_INTERVAL_MS);
  }
});
