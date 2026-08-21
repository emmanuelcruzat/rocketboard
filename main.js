const API = "/api/launches";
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

function padKeyFor(launch) {
  return launch.pad?.id ?? `${launch.pad?.latitude},${launch.pad?.longitude}`;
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

  if (launch.pad?.latitude && launch.pad?.longitude) {
    const padKey = padKeyFor(launch);
    card.addEventListener("mouseenter", () => focusGlobeOnPad(padKey));
    card.addEventListener("mouseleave", () => unfocusGlobe());
  }

  return card;
}

let globeInstance = null;
let globePoints = [];
let globePointsByKey = new Map();
let resumeRotateTimeout = null;
let forcedTooltipPoint = null;
const POINT_ALTITUDE = 0.001;
const HOVER_RADIUS_PX = 45;
const RESUME_ROTATE_DELAY_MS = 3000;
const CAMERA_ALTITUDE = 1.8;

// Triggered by hovering a launch card in the side panel: swing the camera
// to that pad and let the tick loop show its tooltip once it's in view.
function focusGlobeOnPad(padKey) {
  const point = globePointsByKey.get(padKey);
  if (!point || !globeInstance) return;
  forcedTooltipPoint = point;
  pauseAutoRotate();
  globeInstance.pointOfView(
    { lat: point.lat, lng: point.lng, altitude: CAMERA_ALTITUDE },
    800,
  );
}

function unfocusGlobe() {
  forcedTooltipPoint = null;
  scheduleResumeAutoRotate();
}

// Shared by drag interaction and tooltip hovering: both should suspend
// auto-rotate immediately and only resume it after a quiet period.
function pauseAutoRotate() {
  if (!globeInstance) return;
  globeInstance.controls().autoRotate = false;
  clearTimeout(resumeRotateTimeout);
}

function scheduleResumeAutoRotate() {
  clearTimeout(resumeRotateTimeout);
  resumeRotateTimeout = setTimeout(() => {
    if (globeInstance) globeInstance.controls().autoRotate = true;
  }, RESUME_ROTATE_DELAY_MS);
}

// Mirrors three-globe's internal lat/lng -> 3D conversion so we can tell
// whether a point sits on the near (visible) or far side of the sphere.
function polar2Cartesian(lat, lng, altitude, globeRadius) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((90 - lng) * Math.PI) / 180;
  const r = globeRadius * (1 + altitude);
  return {
    x: r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.cos(phi),
    z: r * Math.sin(phi) * Math.sin(theta),
  };
}

function isPointVisible(lat, lng) {
  const camera = globeInstance.camera();
  const radius = globeInstance.getGlobeRadius();
  const p = polar2Cartesian(lat, lng, POINT_ALTITUDE, radius);
  const dot = p.x * camera.position.x + p.y * camera.position.y + p.z * camera.position.z;
  return dot > 0;
}

function setupProximityTooltip(container) {
  const tooltip = document.createElement("div");
  tooltip.className = "globe-hover-tooltip";
  tooltip.hidden = true;
  tooltip.innerHTML = `
    <div class="t-site"></div>
    <div class="t-launches"></div>
  `;

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "globe-connector");
  const line = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "line",
  );
  svg.appendChild(line);

  container.appendChild(svg);
  container.appendChild(tooltip);

  let mouseX = null;
  let mouseY = null;
  let rafId = null;
  let tooltipVisible = false;

  function hideTooltip() {
    if (tooltipVisible) {
      tooltipVisible = false;
      scheduleResumeAutoRotate();
    }
    tooltip.hidden = true;
    line.setAttribute("x1", "0");
    line.setAttribute("y1", "0");
    line.setAttribute("x2", "0");
    line.setAttribute("y2", "0");
  }

  function showTooltipFor(point, screen) {
    if (!tooltipVisible) {
      tooltipVisible = true;
      pauseAutoRotate();
    }

    tooltip.querySelector(".t-site").textContent = point.site
      ? `${point.pad}, ${point.site}`
      : point.pad;
    tooltip.querySelector(".t-launches").innerHTML = point.launches
      .map(
        (l) =>
          `<div class="t-launch"><span class="t-mission">${l.mission}</span><span class="t-date">${l.date}</span></div>`,
      )
      .join("");
    tooltip.hidden = false;

    const cw = container.clientWidth;
    const ch = container.clientHeight;
    const tw = tooltip.offsetWidth;
    const th = tooltip.offsetHeight;

    let left = screen.x + 16;
    let top = screen.y - th - 12;
    if (left + tw > cw) left = screen.x - tw - 16;
    if (top < 0) top = screen.y + 16;
    left = Math.max(4, Math.min(left, cw - tw - 4));
    top = Math.max(4, Math.min(top, ch - th - 4));

    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;

    const anchorX = left < screen.x ? left + tw : left;
    const anchorY = top + th / 2;
    line.setAttribute("x1", screen.x);
    line.setAttribute("y1", screen.y);
    line.setAttribute("x2", anchorX);
    line.setAttribute("y2", anchorY);
  }

  function tick() {
    rafId = requestAnimationFrame(tick);
    if (!globeInstance) return;

    if (forcedTooltipPoint) {
      const point = forcedTooltipPoint;
      if (!isPointVisible(point.lat, point.lng)) {
        hideTooltip();
        return;
      }
      const screen = globeInstance.getScreenCoords(
        point.lat,
        point.lng,
        POINT_ALTITUDE,
      );
      if (!screen) {
        hideTooltip();
        return;
      }
      showTooltipFor(point, screen);
      return;
    }

    if (mouseX === null || globePoints.length === 0) return;

    let nearest = null;
    let nearestDist = Infinity;
    let nearestScreen = null;

    for (const pt of globePoints) {
      if (!isPointVisible(pt.lat, pt.lng)) continue;
      const screen = globeInstance.getScreenCoords(
        pt.lat,
        pt.lng,
        POINT_ALTITUDE,
      );
      if (!screen) continue;
      const dx = screen.x - mouseX;
      const dy = screen.y - mouseY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = pt;
        nearestScreen = screen;
      }
    }

    if (!nearest || nearestDist > HOVER_RADIUS_PX) {
      hideTooltip();
      return;
    }

    showTooltipFor(nearest, nearestScreen);
  }

  container.addEventListener("mousemove", (e) => {
    const rect = container.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
  });
  container.addEventListener("mouseleave", () => {
    mouseX = null;
    hideTooltip();
  });

  rafId = requestAnimationFrame(tick);
}

function renderGlobe(launches) {
  const container = document.getElementById("globe-container");
  if (!container || typeof Globe !== "function") return;

  const groups = new Map();
  launches
    .filter((l) => l.pad?.latitude && l.pad?.longitude)
    .forEach((l) => {
      const key = padKeyFor(l);
      if (!groups.has(key)) {
        groups.set(key, {
          lat: parseFloat(l.pad.latitude),
          lng: parseFloat(l.pad.longitude),
          pad: l.pad?.name || "",
          site: l.pad?.location?.name || "",
          launches: [],
        });
      }
      groups.get(key).launches.push({
        mission: l.mission?.name || l.name,
        date: formatDate(l.net),
      });
    });
  globePoints = Array.from(groups.values());
  globePointsByKey = groups;

  if (!globeInstance) {
    globeInstance = Globe()(container)
      .globeImageUrl(
        "https://unpkg.com/three-globe/example/img/earth-dark.jpg",
      )
      .backgroundColor("rgba(0,0,0,0)")
      .pointAltitude(POINT_ALTITUDE)
      .pointRadius(0.3)
      .pointColor(() => "#ff6b3d")
      .ringAltitude(POINT_ALTITUDE)
      .ringColor(() => (t) => `rgba(255,107,61,${1 - t})`)
      .ringMaxRadius(2.4)
      .ringPropagationSpeed(2)
      .ringRepeatPeriod(1400)
      .width(container.clientWidth)
      .height(container.clientHeight);

    globeInstance.pointOfView({ altitude: CAMERA_ALTITUDE });

    const controls = globeInstance.controls();
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.6;
    controls.enableDamping = false;
    controls.enableZoom = false;

    controls.addEventListener("start", pauseAutoRotate);
    controls.addEventListener("end", scheduleResumeAutoRotate);

    window.addEventListener("resize", () => {
      globeInstance.width(container.clientWidth);
      globeInstance.height(container.clientHeight);
    });

    setupProximityTooltip(container);
  }

  globeInstance.pointsData(globePoints);
  globeInstance.ringsData(globePoints);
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
    renderGlobe(launches);

    if (cardCountdownTimer) clearInterval(cardCountdownTimer);
    cardCountdownTimer = setInterval(tickCardCountdowns, 1000);
  } catch (err) {
    console.error(err);
    loading.style.display = "none";
    error.style.display = "block";
  }
}

loadLaunches();
