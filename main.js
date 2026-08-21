const API = "/api/launches";
let countdownTimer = null;
let cardCountdownTimer = null;
const IMMINENT_THRESHOLD_MS = 24 * 60 * 60 * 1000;
const CRITICAL_THRESHOLD_MS = 60 * 60 * 1000;

function isImminent(iso) {
  const diff = new Date(iso).getTime() - Date.now();
  return diff > 0 && diff < IMMINENT_THRESHOLD_MS;
}

function isCritical(iso) {
  const diff = new Date(iso).getTime() - Date.now();
  return diff > 0 && diff < CRITICAL_THRESHOLD_MS;
}

const FLAGS = {
  USA: "assets/flags/america.svg",
  CHN: "assets/flags/china.webp",
  KOR: "assets/flags/korea.webp",
  RUS: "assets/flags/russia.svg",
  NZL: "assets/flags/nz.webp",
  FRA: "assets/flags/france.webp",
  GUF: "assets/flags/france.webp",
  IND: "assets/flags/india.webp",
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
  return days > 0 ? `T-${days}d ${hh}:${mm}:${ss}` : `T-${hh}:${mm}:${ss}`;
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
  document.getElementById("next-rocket").textContent =
    launch.rocket?.configuration?.full_name ||
    launch.rocket?.configuration?.name ||
    "Unknown Rocket";
  document.getElementById("next-mission").textContent =
    launch.mission?.name || launch.name;
  const siteName = stripCountry(launch.pad?.location?.name || "Unknown site");
  document.getElementById("next-sub").textContent =
    `${siteName} · ${formatDate(launch.net)}`;

  const countryCode = launch.pad?.location?.country?.alpha_3_code;
  const flagSrc = FLAGS[countryCode];
  const countryName = normalizeCountryName(
    launch.pad?.location?.country?.name || "",
  );
  document.getElementById("next-country").innerHTML =
    `${flagSrc ? `<img class="flag" src="${flagSrc}" alt="${countryName}" title="${countryName}">` : ""}${countryName}`;

  const critical = isCritical(launch.net);
  const imminent = isImminent(launch.net);
  section.classList.toggle("imminent", imminent);
  section.classList.toggle("critical", critical);
  const badge = document.getElementById("next-badge");
  if (critical) {
    badge.textContent = "IMMINENT";
    badge.className = "urgency-badge critical";
    badge.hidden = false;
  } else if (imminent) {
    badge.textContent = "SOON";
    badge.className = "urgency-badge imminent";
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }

  startCountdown(launch.net);
}

// Cape Canaveral SFS and Kennedy Space Center are effectively the same
// launch complex (adjacent, same range) but report as separate locations
// in the API. Merge them into one globe point.
const SITE_KEY_OVERRIDES = {
  12: "ccsfs-ksc", // Cape Canaveral SFS, FL, USA
  27: "ccsfs-ksc", // Kennedy Space Center, FL, USA
};

function siteKeyFor(launch) {
  const locId = launch.pad?.location?.id;
  if (locId != null && SITE_KEY_OVERRIDES[locId]) {
    return SITE_KEY_OVERRIDES[locId];
  }
  return locId ?? `${launch.pad?.latitude},${launch.pad?.longitude}`;
}

// Fixed display order for merged sites whose sub-sections shouldn't just
// follow whichever launch happened to be pushed into the group first.
const SITE_DISPLAY_ORDER = ["Kennedy Space Center", "Cape Canaveral SFS"];

function siteDisplayRank(siteName) {
  const idx = SITE_DISPLAY_ORDER.findIndex((s) => siteName.includes(s));
  return idx === -1 ? SITE_DISPLAY_ORDER.length : idx;
}

// Location names end with a trailing country/region segment (e.g. "FL, USA"
// or "People's Republic of China") that's redundant once the flag+country
// line already shows it.
function stripCountry(locationName) {
  const parts = locationName.split(", ");
  if (parts.length <= 1) return locationName;
  parts.pop();
  return parts.join(", ");
}

// The API's country.name is sometimes the short-form name; use the formal
// name to match how it already appears at the end of location strings.
const COUNTRY_NAME_OVERRIDES = {
  China: "People's Republic of China",
  Russia: "Russian Federation",
};

function normalizeCountryName(name) {
  return COUNTRY_NAME_OVERRIDES[name] || name;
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
  const siteName = stripCountry(launch.pad?.location?.name || "");
  const padName = launch.pad?.name
    ? `${launch.pad.name}${siteName ? ", " + siteName : ""}`
    : siteName || "Location TBD";
  const statusAbbrev = launch.status?.abbrev || "TBD";
  const sClass = statusClass(statusAbbrev);
  const countryCode = launch.pad?.location?.country?.alpha_3_code;
  const flagSrc = FLAGS[countryCode];
  const countryName = normalizeCountryName(
    launch.pad?.location?.country?.name || "",
  );

  const card = document.createElement("div");
  card.className = "card";
  if (isImminent(launch.net)) card.classList.add("imminent");
  if (isCritical(launch.net)) card.classList.add("critical");
  card.innerHTML = `
    <img src="${img}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">
    <div class="info">
      <div class="rocket">${rocketName}</div>
      <div class="mission">${missionName}</div>
      <div class="pad">
        <div class="pad-country">${flagSrc ? `<img class="flag" src="${flagSrc}" alt="${countryName}" title="${countryName}">` : ""}${countryName}</div>
        <div class="pad-location">${padName}</div>
      </div>
    </div>
    <div class="meta">
      ${
        isCritical(launch.net)
          ? '<span class="urgency-badge critical">IMMINENT</span>'
          : isImminent(launch.net)
            ? '<span class="urgency-badge imminent">SOON</span>'
            : ""
      }
      <div class="date">${formatDate(launch.net)}</div>
      <div class="countdown" data-net="${launch.net}">${formatCountdown(new Date(launch.net).getTime() - Date.now())}</div>
      <span class="status ${sClass}">${statusAbbrev}</span>
    </div>
  `;

  if (launch.pad?.latitude && launch.pad?.longitude) {
    const siteKey = siteKeyFor(launch);
    card.addEventListener("mouseenter", () => focusGlobeOnSite(siteKey));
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
const URGENT_COLOR = "#ff3b3b";
const CRITICAL_COLOR = "#ffffff";

// Triggered by hovering a launch card in the side panel: swing the camera
// to that site and let the tick loop show its tooltip once it's in view.
function focusGlobeOnSite(siteKey) {
  const point = globePointsByKey.get(siteKey);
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
  const dot =
    p.x * camera.position.x + p.y * camera.position.y + p.z * camera.position.z;
  return dot > 0;
}

function setupProximityTooltip(container) {
  const tooltip = document.createElement("div");
  tooltip.className = "globe-hover-tooltip";
  tooltip.hidden = true;

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "globe-connector");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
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

    tooltip.classList.toggle("imminent", !!point.hasImminent);
    tooltip.classList.toggle("critical", !!point.hasCritical);
    line.classList.toggle("imminent", !!point.hasImminent);
    line.classList.toggle("critical", !!point.hasCritical);

    const bySite = new Map();
    for (const l of point.launches) {
      if (!bySite.has(l.site)) bySite.set(l.site, []);
      bySite.get(l.site).push(l);
    }

    const launchRows = (list) =>
      list
        .map((l) => {
          const badge = l.critical
            ? '<span class="urgency-badge critical">IMMINENT</span>'
            : l.imminent
              ? '<span class="urgency-badge imminent">SOON</span>'
              : "";
          const countdown = formatCountdown(
            new Date(l.net).getTime() - Date.now(),
          );
          return `<div class="t-launch${l.imminent ? " imminent" : ""}${l.critical ? " critical" : ""}">${badge}<span class="t-mission">${l.mission}</span><span class="t-pad">${l.pad}</span><span class="t-date">${l.date}</span><span class="t-countdown">${countdown}</span></div>`;
        })
        .join("");

    const siteHeader = (site, siteLaunches) => {
      const flagSrc = siteLaunches[0]?.flagSrc;
      const countryName = siteLaunches[0]?.countryName || "";
      const flag = flagSrc
        ? `<img class="flag" src="${flagSrc}" alt="${countryName}" title="${countryName}">`
        : "";
      return `<div class="t-site">${flag}${stripCountry(site)}</div>`;
    };

    tooltip.innerHTML =
      bySite.size <= 1
        ? `${siteHeader(point.launches[0]?.site || "", point.launches)}<div class="t-launches">${launchRows(point.launches)}</div>`
        : Array.from(bySite.entries())
            .sort(([a], [b]) => siteDisplayRank(a) - siteDisplayRank(b))
            .map(
              ([site, siteLaunches]) =>
                `<div class="t-subsite">${siteHeader(site, siteLaunches)}<div class="t-launches">${launchRows(siteLaunches)}</div></div>`,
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
      const key = siteKeyFor(l);
      if (!groups.has(key)) {
        groups.set(key, {
          latSum: 0,
          lngSum: 0,
          padCount: 0,
          launches: [],
          hasImminent: false,
          hasCritical: false,
        });
      }
      const group = groups.get(key);
      group.latSum += parseFloat(l.pad.latitude);
      group.lngSum += parseFloat(l.pad.longitude);
      group.padCount += 1;
      const imminent = isImminent(l.net);
      const critical = isCritical(l.net);
      if (imminent) group.hasImminent = true;
      if (critical) group.hasCritical = true;
      group.launches.push({
        mission: l.mission?.name || l.name,
        pad: l.pad?.name || "",
        site: l.pad?.location?.name || "",
        date: formatDate(l.net),
        net: l.net,
        flagSrc: FLAGS[l.pad?.location?.country?.alpha_3_code],
        countryName: normalizeCountryName(l.pad?.location?.country?.name || ""),
        imminent,
        critical,
      });
    });
  groups.forEach((group) => {
    group.lat = group.latSum / group.padCount;
    group.lng = group.lngSum / group.padCount;
  });
  globePoints = Array.from(groups.values());
  globePointsByKey = groups;

  if (!globeInstance) {
    globeInstance = Globe()(container)
      .globeImageUrl("https://unpkg.com/three-globe/example/img/earth-dark.jpg")
      .backgroundColor("rgba(0,0,0,0)")
      .pointAltitude(POINT_ALTITUDE)
      .pointRadius((d) => (d.hasCritical ? 0.55 : d.hasImminent ? 0.45 : 0.3))
      .pointColor((d) =>
        d.hasCritical
          ? CRITICAL_COLOR
          : d.hasImminent
            ? URGENT_COLOR
            : "#ff6b3d",
      )
      .ringAltitude(POINT_ALTITUDE)
      .ringColor((d) => (t) => {
        if (d.hasCritical) return `rgba(255,255,255,${1 - t})`;
        if (d.hasImminent) return `rgba(255,59,59,${1 - t})`;
        return `rgba(255,107,61,${1 - t})`;
      })
      .ringMaxRadius((d) => (d.hasCritical ? 4 : d.hasImminent ? 3.2 : 2.4))
      .ringPropagationSpeed((d) => (d.hasCritical ? 3 : 2))
      .ringRepeatPeriod((d) =>
        d.hasCritical ? 550 : d.hasImminent ? 900 : 1400,
      )
      .width(container.clientWidth)
      .height(container.clientHeight);

    globeInstance.pointOfView({
      lat: 40,
      lng: -60,
      altitude: CAMERA_ALTITUDE,
    });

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

let lastFetchTime = null;
let lastUpdatedTimer = null;

function renderLastUpdated() {
  const el = document.getElementById("last-updated");
  if (!lastFetchTime) {
    el.hidden = true;
    return;
  }
  const mins = Math.max(0, Math.round((Date.now() - lastFetchTime) / 60000));
  el.textContent =
    mins < 1
      ? "Last updated just now"
      : `Last updated ${mins} minute${mins === 1 ? "" : "s"} ago`;
  el.hidden = false;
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

    lastFetchTime = data.lastFetch ? new Date(data.lastFetch).getTime() : null;
    renderLastUpdated();
    if (!lastUpdatedTimer) {
      lastUpdatedTimer = setInterval(renderLastUpdated, 30000);
    }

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

function setupSubscribeForm() {
  const form = document.getElementById("subscribe-form");
  if (!form) return;
  const emailInput = document.getElementById("subscribe-email");
  const message = document.getElementById("subscribe-message");
  const submitBtn = form.querySelector("button");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    submitBtn.disabled = true;
    message.hidden = true;
    try {
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Something went wrong.");
      message.textContent = data.alreadySubscribed
        ? "You're already on the list."
        : "Subscribed! You're on the list.";
      message.className = "subscribe-message success";
      message.hidden = false;
      emailInput.value = "";
    } catch (err) {
      message.textContent = err.message || "Something went wrong.";
      message.className = "subscribe-message error";
      message.hidden = false;
    } finally {
      submitBtn.disabled = false;
    }
  });
}

setupSubscribeForm();
loadLaunches();
