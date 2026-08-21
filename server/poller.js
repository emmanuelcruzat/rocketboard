const { upsertLaunches, setMeta } = require("./db");

const API = "https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=15";

async function fetchAndCache() {
  try {
    const res = await fetch(API);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const launches = data.results || [];
    if (launches.length) {
      upsertLaunches(launches);
      setMeta("last_fetch", new Date().toISOString());
      console.log(`[poller] cached ${launches.length} launches`);
    }
    return true;
  } catch (err) {
    console.error("[poller] fetch failed:", err.message);
    return false;
  }
}

module.exports = { fetchAndCache };
