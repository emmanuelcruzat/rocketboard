const API = "https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=15";
let countdownTimer = null;
let cardCountdownTimer = null;

const FLAGS = {
  USA: "assets/flags/america.svg",
  CHN: "assets/flags/china.webp",
  KOR: "assets/flags/korea.webp",
  RUS: "assets/flags/russia.svg",
  NZL: "assets/flags/nz.webp",
};

function statusClass(abbrev) {
  if (!abbrev) return "tbd";
  const a = abbrev.toLowerCase();
  if (a === "go") return "go";
  if (a.includes("hold")) return "hold";
  if (a === "success") return "success";
  if (a === "failure") return "failure";
  return "tbd";
}

function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function startCountdown(iso) {
  const target = new Date(iso).getTime();
  function tick() {
    const diff = target - Date.now();
    if (diff <= 0) {
      document.getElementById("cd-days").textContent = "00";
      document.getElementById("cd-hours").textContent = "00";
      document.getElementById("cd-mins").textContent = "00";
      document.getElementById("cd-secs").textContent = "00";
      return;
    }
    const s = Math.floor(diff / 1000);
    const days = Math.floor(s / 86400);
    const hours = Math.floor((s % 86400) / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    document.getElementById("cd-days").textContent = String(days).padStart(
      2,
      "0",
    );
    document.getElementById("cd-hours").textContent = String(hours).padStart(
      2,
      "0",
    );
    document.getElementById("cd-mins").textContent = String(mins).padStart(
      2,
      "0",
    );
    document.getElementById("cd-secs").textContent = String(secs).padStart(
      2,
      "0",
    );
  }
  tick();
  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(tick, 1000);
}

function formatCountdown(diffMs) {
  if (diffMs <= 0) return "Launched";
  const s = Math.floor(diffMs / 1000);
  const days = Math.floor(s / 86400);
  const hours = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const hh = String(hours).padStart(2, "0");
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return days > 0 ? `${days}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

function tickCardCountdowns() {
  document.querySelectorAll(".card .countdown").forEach((el) => {
    const diff = new Date(el.dataset.net).getTime() - Date.now();
    el.textContent = formatCountdown(diff);
  });
}

function renderNext(launch) {
  const section = document.getElementById("next-launch");
  section.style.display = "block";
  document.getElementById("next-name").textContent =
    `${launch.rocket?.configuration?.full_name || launch.rocket?.configuration?.name || "Unknown Rocket"} — ${launch.mission?.name || launch.name}`;
  document.getElementById("next-sub").textContent =
    `${launch.pad?.location?.name || "Unknown site"} · ${formatDate(launch.net)}`;
  startCountdown(launch.net);
}

function renderCard(launch) {
  const img =
    launch.image?.thumbnail_url ||
    launch.image?.image_url ||
    launch.rocket?.configuration?.image_url ||
    "";
  const rocketName =
    launch.rocket?.configuration?.full_name ||
    launch.rocket?.configuration?.name ||
    launch.name;
  const missionName = launch.mission?.name || launch.name;
  const padName = launch.pad?.name
    ? `${launch.pad.name}, ${launch.pad?.location?.name || ""}`
    : launch.pad?.location?.name || "Location TBD";
  const statusAbbrev = launch.status?.abbrev || "TBD";
  const sClass = statusClass(statusAbbrev);
  const countryCode = launch.pad?.location?.country?.alpha_3_code;
  const flagSrc = FLAGS[countryCode];
  const countryName = launch.pad?.location?.country?.name || "";

  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = `
    <img src="${img}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
    <div class="info">
      <div class="rocket">${rocketName}</div>
      <div class="mission">${missionName}</div>
      <div class="pad">${flagSrc ? `<img class="flag" src="${flagSrc}" alt="${countryName}" title="${countryName}">` : ""}${padName}</div>
    </div>
    <div class="meta">
      <div class="date">${formatDate(launch.net)}</div>
      <div class="countdown" data-net="${launch.net}">${formatCountdown(new Date(launch.net).getTime() - Date.now())}</div>
      <span class="status ${sClass}">${statusAbbrev}</span>
    </div>
  `;
  return card;
}

async function loadLaunches() {
  const loading = document.getElementById("loading");
  const error = document.getElementById("error");
  const list = document.getElementById("launch-list");
  try {
    const res = await fetch(API);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const now = Date.now();
    // The API's "upcoming" list can lag and still include launches whose
    // net has already passed (status already flipped to Success/Failure).
    const launches = (data.results || []).filter(
      (l) => new Date(l.net).getTime() > now,
    );
    loading.style.display = "none";

    if (launches.length === 0) {
      error.textContent = "No upcoming launches found.";
      error.style.display = "block";
      return;
    }

    renderNext(launches[0]);
    launches.forEach((l) => list.appendChild(renderCard(l)));

    if (cardCountdownTimer) clearInterval(cardCountdownTimer);
    cardCountdownTimer = setInterval(tickCardCountdowns, 1000);
  } catch (err) {
    console.error(err);
    loading.style.display = "none";
    error.style.display = "block";
  }
}

loadLaunches();
