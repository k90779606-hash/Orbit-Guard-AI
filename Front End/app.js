/* ==========================================================================
   OrbitGuard AI — Frontend Application Logic
   All data is fetched live from the Python Flask backend (/api/*).
   No static placeholder results are rendered for backend-backed features.
   ========================================================================== */

const API_BASE = (() => {
  if (window.location.protocol === "file:") return "http://localhost:5000";
  if (window.location.port && window.location.port !== "5000") return "http://localhost:5000";
  return "";
})();

const page = document.body.dataset.page || "home";
const chartInstances = {};

const NAV_ITEMS = [
  { id: "home", label: "Home", href: "/index.html", icon: "◎" },
  { id: "dashboard", label: "Dashboard", href: "/dashboard.html", icon: "▦" },
  { id: "visualization", label: "3D Earth", href: "/visualization.html", icon: "◉" },
  { id: "tracking", label: "Tracking", href: "/tracking.html", icon: "⌖" },
  { id: "collision", label: "Collision Risk", href: "/collision.html", icon: "⚠" },
  { id: "alerts", label: "Alerts", href: "/alerts.html", icon: "!" },
  { id: "analytics", label: "Analytics", href: "/analytics.html", icon: "▤" },
  { id: "about", label: "About", href: "/about.html", icon: "i" },
];

/* ==========================================================================
   Core Utilities
   ========================================================================== */

async function fetchJson(path, options = {}) {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  let response;
  try {
    response = await fetch(url, options);
  } catch (networkErr) {
    throw new Error(`Cannot reach OrbitGuard backend at ${API_BASE || window.location.origin}. Is Flask running?`);
  }

  let data = {};
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json().catch(() => ({}));
  }

  if (!response.ok) {
    throw new Error(data.error || data.message || `Request failed (HTTP ${response.status})`);
  }
  return data;
}

function escapeHtml(value) {
  const span = document.createElement("span");
  span.textContent = value == null ? "" : String(value);
  return span.innerHTML;
}

function formatDate(isoString) {
  if (!isoString) return "—";
  const parsed = new Date(isoString);
  return Number.isNaN(parsed.getTime()) ? String(isoString) : parsed.toLocaleString();
}

function formatUtc(isoString) {
  if (!isoString) return "—";
  const parsed = new Date(isoString);
  return Number.isNaN(parsed.getTime()) ? String(isoString) : parsed.toUTCString();
}

function setBanner(id, message, type = "info", onRetry = null) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!message) {
    el.className = "banner hidden";
    el.innerHTML = "";
    return;
  }
  el.className = `banner ${type}`;
  el.innerHTML = `<span>${escapeHtml(message)}</span>`;
  if (onRetry) {
    const btn = document.createElement("button");
    btn.className = "button small ghost";
    btn.type = "button";
    btn.textContent = "Retry";
    btn.addEventListener("click", onRetry);
    el.appendChild(btn);
  }
}

let toastTimer;
function toast(message, type = "info") {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = "toast";
  }, 3600);
}

function renderLoading(container, label = "Loading live data...") {
  if (!container) return;
  container.innerHTML = `<div class="loading-state"><span class="spinner" aria-hidden="true"></span><span>${escapeHtml(label)}</span></div>`;
}

function destroyChart(key) {
  if (chartInstances[key]) {
    chartInstances[key].destroy();
    delete chartInstances[key];
  }
}

function showChartEmpty(canvasId, message) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  destroyChart(canvasId);
  const parent = canvas.parentElement;
  if (!parent) return;
  canvas.style.display = "none";
  let placeholder = parent.querySelector(".chart-empty-msg");
  if (!placeholder) {
    placeholder = document.createElement("div");
    placeholder.className = "empty chart-empty-msg";
    parent.appendChild(placeholder);
  }
  placeholder.textContent = message;
}

function ensureChartCanvas(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return null;
  canvas.style.display = "block";
  const placeholder = canvas.parentElement?.querySelector(".chart-empty-msg");
  if (placeholder) placeholder.remove();
  destroyChart(canvasId);
  return canvas;
}

function setFieldError(inputEl, errorId, message) {
  const errorEl = document.getElementById(errorId);
  if (message) {
    inputEl?.classList.add("is-invalid");
    inputEl?.classList.remove("is-valid");
    if (errorEl) errorEl.textContent = message;
    return false;
  }
  inputEl?.classList.remove("is-invalid");
  if (inputEl && inputEl.value.trim()) inputEl.classList.add("is-valid");
  if (errorEl) errorEl.textContent = "";
  return true;
}

/* ==========================================================================
   Sidebar & Responsive Navigation
   ========================================================================== */

function getConfiguredPort() {
  if (API_BASE) {
    try {
      const parsed = new URL(API_BASE);
      if (parsed.port) return parsed.port;
    } catch {
      return "5000";
    }
  }
  return window.location.port || (window.location.protocol === "https:" ? "443" : "80");
}

function setupNavigation() {
  const sidebar = document.querySelector("[data-nav]") || document.querySelector(".sidebar");
  const initialPort = getConfiguredPort();
  if (sidebar && sidebar.hasAttribute("data-nav")) {
    sidebar.innerHTML = `
      <a class="brand" href="/index.html">
        <span class="brand-mark">O</span>
        <span><b>ORBITGUARD</b><small>AI</small></span>
      </a>
      <span class="sidebar-nav-label">Mission Control</span>
      <nav aria-label="Main navigation">
        ${NAV_ITEMS.map((item) => {
          const isActive = page === item.id;
          return `<a href="${item.href}" class="${isActive ? "active" : ""}" ${isActive ? 'aria-current="page"' : ""}>
            <span class="nav-icon" aria-hidden="true">${item.icon}</span>
            <span>${item.label}</span>
          </a>`;
        }).join("")}
      </nav>`;
  }

  // Mobile backdrop & menu toggle
  let backdrop = document.querySelector(".sidebar-backdrop");
  if (!backdrop && sidebar) {
    backdrop = document.createElement("div");
    backdrop.className = "sidebar-backdrop";
    document.body.appendChild(backdrop);
  }

  const toggle = document.getElementById("menuToggle");
  const closeSidebar = () => {
    sidebar?.classList.remove("open");
    backdrop?.classList.remove("open");
  };

  toggle?.addEventListener("click", () => {
    const isOpen = sidebar?.classList.toggle("open");
    backdrop?.classList.toggle("open", Boolean(isOpen));
  });
  backdrop?.addEventListener("click", closeSidebar);
  sidebar?.querySelectorAll("nav a").forEach((a) => a.addEventListener("click", closeSidebar));
}

async function checkHealth() {
  try {
    return await fetchJson("/api/health");
  } catch {
    return null;
  }
}

async function refreshCelesTrak(group = "active") {
  const ingestBtn = document.getElementById("ingestBtn");
  const globalBtn = document.getElementById("refreshGlobal");
  if (ingestBtn) {
    ingestBtn.disabled = true;
    ingestBtn.innerHTML = `<span class="spinner sm"></span> Refreshing...`;
  }
  if (globalBtn) {
    globalBtn.disabled = true;
    globalBtn.classList.add("spinning");
  }
  try {
    const result = await fetchJson("/api/refresh-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ group }),
    });
    toast(`Live catalog refreshed: ${result.fetched} TLE records (${result.inserted} new).`, "success");
    return result;
  } catch (error) {
    toast(error.message, "error");
    setBanner("alertBanner", `CelesTrak refresh failed: ${error.message}`, "error");
    return null;
  } finally {
    if (ingestBtn) {
      ingestBtn.disabled = false;
      ingestBtn.textContent = "Refresh CelesTrak";
    }
    if (globalBtn) {
      globalBtn.disabled = false;
      globalBtn.classList.remove("spinning");
    }
  }
}

/* ==========================================================================
   Orbit Propagation Modal (GET /api/orbit/<norad_id>)
   ========================================================================== */

function ensureOrbitModal() {
  let modal = document.getElementById("orbitModal");
  if (modal) return modal;
  modal = document.createElement("div");
  modal.id = "orbitModal";
  modal.className = "modal-backdrop hidden";
  modal.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="orbitModalTitle">
      <div class="panel-head">
        <div>
          <span id="orbitModalMode">SGP4 PROPAGATION</span>
          <h2 id="orbitModalTitle">Orbital State Vector</h2>
        </div>
        <button type="button" class="button small ghost" id="closeOrbitModal">Close</button>
      </div>
      <div id="orbitModalBody"></div>
    </div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.classList.add("hidden");
  });
  modal.querySelector("#closeOrbitModal").addEventListener("click", () => {
    modal.classList.add("hidden");
  });
  return modal;
}

async function openOrbitPropagation(noradId) {
  const modal = ensureOrbitModal();
  const body = modal.querySelector("#orbitModalBody");
  const modeEl = modal.querySelector("#orbitModalMode");
  const titleEl = modal.querySelector("#orbitModalTitle");
  modal.classList.remove("hidden");
  titleEl.textContent = `NORAD ${noradId}`;
  modeEl.textContent = "SGP4 PROPAGATION";
  renderLoading(body, "Propagating live orbital state from backend...");
  try {
    const res = await fetchJson(`/api/orbit/${encodeURIComponent(noradId)}`);
    titleEl.textContent = `${res.data.name} (${res.data.norad_id})`;
    modeEl.textContent = res.mode === "LIVE_TLE" ? "LIVE_TLE · TEME FRAME" : res.mode;
    if (!res.propagation) {
      body.innerHTML = `<div class="banner warn"><span>${escapeHtml(res.message || "No valid TLE available for SGP4 propagation.")}</span></div>`;
      return;
    }
    const p = res.propagation;
    body.innerHTML = `
      <div class="detail-list">
        ${detailRow("Position X (km)", p.position_km[0].toFixed(3))}
        ${detailRow("Position Y (km)", p.position_km[1].toFixed(3))}
        ${detailRow("Position Z (km)", p.position_km[2].toFixed(3))}
        ${detailRow("Velocity X (km/s)", p.velocity_km_s[0].toFixed(6))}
        ${detailRow("Velocity Y (km/s)", p.velocity_km_s[1].toFixed(6))}
        ${detailRow("Velocity Z (km/s)", p.velocity_km_s[2].toFixed(6))}
        ${detailRow("Orbital Speed", `${p.speed_km_s.toFixed(6)} km/s`)}
        ${detailRow("Reference Frame", p.frame)}
        ${detailRow("Epoch Timestamp", formatUtc(p.timestamp))}
      </div>`;
  } catch (error) {
    body.innerHTML = `<div class="banner error"><span>${escapeHtml(error.message)}</span></div>`;
  }
}

function detailRow(label, value) {
  return `<div class="detail-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`;
}

/* ==========================================================================
   HOME PAGE
   ========================================================================== */

async function loadHomeStatus() {
  if (!document.getElementById("heroEarthCanvas")) return;
  initHeroEarth();
}

/* ==========================================================================
   DASHBOARD PAGE
   ========================================================================== */

async function loadDashboard() {
  const kpisEl = document.getElementById("kpis");
  const statusEl = document.getElementById("statusPanel");
  const recentEl = document.getElementById("recentObjects");
  const modeChip = document.getElementById("dataMode");

  setBanner("alertBanner", "");
  if (kpisEl) {
    kpisEl.innerHTML = [1, 2, 3, 4]
      .map(() => `<article class="kpi"><div class="skeleton" style="width:60%"></div><div class="skeleton" style="width:40%;height:30px;margin-top:12px"></div></article>`)
      .join("");
  }
  if (recentEl) {
    recentEl.innerHTML = `<tr><td colspan="5"><div class="loading-state"><span class="spinner sm"></span><span>Loading catalog...</span></div></td></tr>`;
  }

  try {
    const [dashboard, objects, analytics, health] = await Promise.all([
      fetchJson("/api/dashboard"),
      fetchJson("/api/space-objects?limit=10"),
      fetchJson("/api/analytics"),
      fetchJson("/api/health"),
    ]);

    if (kpisEl) {
      kpisEl.innerHTML = [
        kpiCard("Total Objects", dashboard.total_tracked_objects, "Catalog records", ""),
        kpiCard("Active Satellites", dashboard.active_satellites, "SATELLITE entries", "cyan"),
        kpiCard("Space Debris", dashboard.space_debris_objects, "DEBRIS entries", "red"),
        kpiCard("High-Risk Alerts", dashboard.high_risk_alerts, "Separation < 500 km", "yellow"),
      ].join("");
    }

    const isLive = dashboard.data_status === "LIVE";
    if (modeChip) {
      modeChip.textContent = isLive ? "LIVE TLE" : "NO_DATA";
      modeChip.className = `mode-chip ${isLive ? "live" : "warn"}`;
    }

    if (statusEl) {
      statusEl.innerHTML = [
        statusRow("Data Status", dashboard.data_status),
        statusRow("Monitored Objects", dashboard.currently_monitored_objects),
        statusRow("Tracking Events", analytics.tracking_activity),
        statusRow("Potential Approaches", dashboard.potential_close_approaches),
        statusRow("Database Engine", `MySQL (${health.database_name || "orbitguard_db"})`),
        statusRow("MySQL Host", `${health.database_host || "localhost"}:${health.database_port || 3306}`),
        statusRow("Last Catalog Update", dashboard.last_successful_data_update ? formatDate(dashboard.last_successful_data_update) : "No update yet"),
      ].join("");
    }

    if (recentEl) {
      if (objects.data.length === 0) {
        recentEl.innerHTML = `<tr><td colspan="5" class="empty">No space objects in the database. Click <strong>Refresh CelesTrak</strong> to ingest live TLE data.</td></tr>`;
      } else {
        recentEl.innerHTML = objects.data.map((row) => `
          <tr>
            <td><strong>${escapeHtml(row.name)}</strong></td>
            <td><code>${escapeHtml(row.norad_id)}</code></td>
            <td><span class="mode-chip ${row.object_type === "DEBRIS" ? "danger" : ""}">${escapeHtml(row.object_type)}</span></td>
            <td>${row.inclination != null ? `${Number(row.inclination).toFixed(2)}°` : "—"}</td>
            <td>${formatDate(row.updated_at)}</td>
          </tr>`).join("");
      }
    }

    // Object distribution chart
    const distribution = analytics.object_distribution || [];
    if (!distribution.length) {
      showChartEmpty("distributionChart", "No live object distribution data yet. Refresh CelesTrak to populate.");
    } else if (window.Chart) {
      const canvas = ensureChartCanvas("distributionChart");
      chartInstances.distributionChart = new Chart(canvas, {
        type: "doughnut",
        data: {
          labels: distribution.map((x) => x.object_type || "UNKNOWN"),
          datasets: [{
            data: distribution.map((x) => x.count),
            backgroundColor: ["#53d7ff", "#ff6478", "#9b7cff", "#4ee6a5"],
            borderColor: "#0c1426",
            borderWidth: 2,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "62%",
          plugins: {
            legend: { position: "bottom", labels: { color: "#b6c5dc", boxWidth: 12, padding: 14 } },
          },
        },
      });
    }

    if (!isLive) {
      setBanner("alertBanner", "Database is currently empty (NO_DATA). Use Refresh CelesTrak to pull live TLE records.", "warn");
    }
  } catch (error) {
    setBanner("alertBanner", `Dashboard unavailable: ${error.message}`, "error", loadDashboard);
    if (kpisEl) kpisEl.innerHTML = "";
    if (statusEl) statusEl.innerHTML = `<div class="empty">Unable to load status.</div>`;
    if (recentEl) recentEl.innerHTML = `<tr><td colspan="5" class="empty">${escapeHtml(error.message)}</td></tr>`;
    showChartEmpty("distributionChart", "Chart unavailable — backend request failed.");
  }
}

function kpiCard(label, value, sub, color) {
  return `<article class="kpi">
    <span>${escapeHtml(label)}</span>
    <strong class="${color}">${Number(value || 0).toLocaleString()}</strong>
    <small>${escapeHtml(sub)}</small>
  </article>`;
}

function statusRow(label, value) {
  return `<div class="status-row"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`;
}

/* ==========================================================================
   TRACKING PAGE
   ========================================================================== */

async function loadTracking() {
  const form = document.getElementById("trackingSearchForm");
  const searchInput = document.getElementById("objectSearch");
  const clearBtn = document.getElementById("clearSearchBtn");
  const countEl = document.getElementById("trackingCount");

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const val = searchInput.value.trim();
    if (val.length > 60) {
      setFieldError(searchInput, "searchError", "Search query must be 60 characters or fewer.");
      return;
    }
    setFieldError(searchInput, "searchError", "");
    await searchObjects(val);
  });

  clearBtn?.addEventListener("click", async () => {
    searchInput.value = "";
    setFieldError(searchInput, "searchError", "");
    await searchObjects("");
  });

  searchInput?.addEventListener("input", () => {
    if (searchInput.value.trim().length <= 60) setFieldError(searchInput, "searchError", "");
  });

  await searchObjects("");

  async function searchObjects(query) {
    const container = document.getElementById("searchResults");
    setBanner("trackingBanner", "");
    renderLoading(container, "Searching backend catalog...");
    try {
      const qs = query ? `&search=${encodeURIComponent(query)}` : "";
      const result = await fetchJson(`/api/space-objects?limit=100${qs}`);
      if (countEl) countEl.textContent = `${result.count} object${result.count === 1 ? "" : "s"}`;

      if (!result.data.length) {
        container.innerHTML = `<div class="empty">${query ? `No objects matching "${escapeHtml(query)}".` : "Catalog is empty. Refresh CelesTrak from the Dashboard first."}</div>`;
        return;
      }

      container.innerHTML = result.data.map((row) => `
        <article class="object-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <span class="eyebrow">${escapeHtml(row.object_type)}</span>
            <span class="mode-chip ${row.tle_line1 ? "live" : "muted"}">${row.tle_line1 ? "TLE" : "NO TLE"}</span>
          </div>
          <h3>${escapeHtml(row.name)}</h3>
          <p>NORAD ID: <strong>${escapeHtml(row.norad_id)}</strong></p>
          <p>Inclination: ${row.inclination != null ? `${Number(row.inclination).toFixed(2)}°` : "Unavailable"}</p>
          <p>Period: ${row.orbital_period != null ? `${Number(row.orbital_period).toFixed(2)} min` : "Unavailable"}</p>
          <div class="object-card-actions">
            <button type="button" class="button small primary track-button" data-norad="${escapeHtml(row.norad_id)}">Track</button>
            <button type="button" class="button small ghost orbit-button" data-norad="${escapeHtml(row.norad_id)}">Propagate</button>
          </div>
        </article>`).join("");

      container.querySelectorAll(".track-button").forEach((btn) => {
        btn.addEventListener("click", () => handleTrackObject(btn.dataset.norad, btn));
      });
      container.querySelectorAll(".orbit-button").forEach((btn) => {
        btn.addEventListener("click", () => openOrbitPropagation(btn.dataset.norad));
      });
    } catch (error) {
      setBanner("trackingBanner", `Failed to load catalog: ${error.message}`, "error", () => searchObjects(query));
      container.innerHTML = `<div class="empty">Unable to fetch space objects.</div>`;
    }
  }
}

async function handleTrackObject(noradId, button) {
  const existingId = button.dataset.trackingId;
  button.disabled = true;
  try {
    if (existingId) {
      await fetchJson(`/api/track/${existingId}`, { method: "DELETE" });
      delete button.dataset.trackingId;
      button.textContent = "Track";
      button.classList.remove("danger");
      button.classList.add("primary");
      toast(`Stopped tracking NORAD ${noradId}`);
    } else {
      const result = await fetchJson("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ norad_id: noradId }),
      });
      button.dataset.trackingId = String(result.id);
      button.textContent = "Tracking...";
      sessionStorage.setItem("selectedObject", noradId);
      toast(`Now tracking ${result.object.name} — opening 3D Earth...`, "success");
      setTimeout(() => {
        window.location.href = `/visualization.html?norad=${encodeURIComponent(noradId)}`;
      }, 350);
    }
  } catch (error) {
    toast(error.message, "error");
  } finally {
    button.disabled = false;
  }
}

/* ==========================================================================
   COLLISION RISK PAGE
   ========================================================================== */

async function loadCollision() {
  const selectA = document.getElementById("objectA");
  const selectB = document.getElementById("objectB");
  const form = document.getElementById("collisionForm");
  const analyzeBtn = document.getElementById("analyzeBtn");

  setBanner("collisionBanner", "");
  try {
    const result = await fetchJson("/api/space-objects?limit=500");
    if (!result.data.length) {
      setBanner("collisionBanner", "No space objects available yet. Refresh CelesTrak from the Dashboard to analyze conjunctions.", "warn");
    } else {
      const options = result.data
        .map((row) => `<option value="${escapeHtml(row.norad_id)}">${escapeHtml(row.name)} (${escapeHtml(row.norad_id)})</option>`)
        .join("");
      selectA.insertAdjacentHTML("beforeend", options);
      selectB.insertAdjacentHTML("beforeend", options);
    }
  } catch (error) {
    setBanner("collisionBanner", `Failed to load object catalog: ${error.message}`, "error", loadCollision);
  }

  document.getElementById("refreshHistoryBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("refreshHistoryBtn");
    if (btn) btn.disabled = true;
    await loadCollisionHistory();
    toast("Collision analysis history refreshed.", "success");
    if (btn) btn.disabled = false;
  });

  document.getElementById("clearHistoryBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("clearHistoryBtn");
    if (btn) btn.disabled = true;
    try {
      await fetchJson("/api/collision-analysis", { method: "DELETE" });
      await loadCollisionHistory();
      toast("Collision analysis history cleared.", "success");
    } catch (error) {
      toast(`Failed to clear history: ${error.message}`, "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  await loadCollisionHistory();

  function validateSelection() {
    let ok = true;
    if (!selectA.value) {
      ok = setFieldError(selectA, "objectAError", "Please select Object A.");
    } else {
      setFieldError(selectA, "objectAError", "");
    }
    if (!selectB.value) {
      ok = setFieldError(selectB, "objectBError", "Please select Object B.") && ok;
    } else if (selectA.value && selectA.value === selectB.value) {
      ok = setFieldError(selectB, "objectBError", "Choose two different objects to compare.") && ok;
    } else {
      setFieldError(selectB, "objectBError", "");
    }
    return ok;
  }

  let refreshTimer;
  let analysisGeneration = 0;
  function selectionChanged() {
    clearTimeout(refreshTimer);
    analysisGeneration++;
    const target = document.getElementById("analysisResult");
    if (target) target.innerHTML = `<div class="empty">Run analysis for the selected objects.</div>`;
    validateSelection();
  }
  selectA?.addEventListener("change", selectionChanged);
  selectB?.addEventListener("change", selectionChanged);

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!validateSelection()) return;
    clearTimeout(refreshTimer);
    const generation = ++analysisGeneration;
    const objects = { object_a: selectA.value, object_b: selectB.value };
    await runAnalysis(objects, generation, false);
  });

  async function runAnalysis(objects, generation, preview) {
    const target = document.getElementById("analysisResult");
    if (!preview) {
      analyzeBtn.disabled = true;
      analyzeBtn.innerHTML = `<span class="spinner sm"></span> Propagating...`;
      renderLoading(target, "Running 24-hour SGP4 conjunction analysis on backend...");
    }

    try {
      const result = await fetchJson("/api/collision-analysis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...objects, preview }),
      });
      if (generation !== analysisGeneration) return;

      if (result.status === "SIMULATED" || !result.real_orbital_analysis) {
        target.innerHTML = `<div class="banner warn"><span>${escapeHtml(result.message || "SGP4 analysis unavailable: both objects need valid TLE data.")}</span></div>`;
        return;
      }

      const gauge = OrbitRiskGauge.describe(result.closest_approach_km);
      if (!gauge) {
        target.innerHTML = `<div class="banner warn">Closest separation is unavailable. Run analysis again when valid data is available.</div>`;
        return;
      }
      const { risk, color: riskHex, percent: pct, distance, band } = gauge;
      const chipClass = risk === "HIGH RISK" ? "danger" : risk === "MEDIUM RISK" ? "warn" : "live";

      target.innerHTML = `
        <div class="panel-head">
          <div>
            <span>${escapeHtml(result.status)} · ${escapeHtml(result.coordinate_frame)} FRAME</span>
            <h2>${escapeHtml(result.object_a.name)} ↔ ${escapeHtml(result.object_b.name)}</h2>
          </div>
          <b class="mode-chip ${chipClass}">${escapeHtml(risk)}</b>
        </div>
        <div class="risk-meter">
          <div class="risk-meter-head">
            <span>Estimated Closest Separation</span>
            <strong>${distance} · <span style="color:${riskHex}">${escapeHtml(risk)}</span></strong>
          </div>
          <div class="risk-track" role="img" aria-label="Risk gauge: ${distance} (${escapeHtml(risk)})" style="--marker-position:${pct.toFixed(2)}%;--marker-color:${riskHex}">
            ${["high", "medium", "low"].map((level, index) => `<div class="risk-band ${level} ${band === index ? "active" : ""}"></div>`).join("")}
            <div class="risk-marker"></div>
          </div>
          <div class="risk-scale">
            <span class="high ${band === 0 ? "active" : ""}">&lt; 500 km (HIGH)</span>
            <span class="medium ${band === 1 ? "active" : ""}">500–2,000 km (MEDIUM)</span>
            <span class="low ${band === 2 ? "active" : ""}">&gt; 2,000 km (LOW)</span>
          </div>
        </div>
        <div class="result-grid">
          ${resultCard("Closest Approach", distance)}
          ${resultCard("Closest Approach Time", formatUtc(result.closest_approach_time))}
          ${resultCard("Relative Velocity", `${Number(result.relative_velocity_km_s).toFixed(2)} km/s`)}
          ${resultCard("Analysis Mode", result.real_orbital_analysis ? "LIVE_TLE (SGP4)" : result.status)}
        </div>
        <p style="color:var(--muted);font-size:12px;margin:14px 0 0">${escapeHtml(result.confirmation || "")}</p>`;

      if (!preview) {
        toast(`Conjunction analysis complete: ${risk}`, risk.startsWith("HIGH") ? "error" : "success");
        await loadCollisionHistory();
      }
    } catch (error) {
      if (generation !== analysisGeneration) return;
      target.innerHTML = `<div class="banner error"><span>Analysis failed: ${escapeHtml(error.message)}</span></div>`;
      if (!preview) toast(error.message, "error");
    } finally {
      if (!preview) {
        analyzeBtn.disabled = false;
        analyzeBtn.textContent = "Analyze Collision Risk";
      }
      if (generation === analysisGeneration) {
        scheduleRefresh(objects, generation);
      }
    }
  }

  function scheduleRefresh(objects, generation) {
    refreshTimer = setTimeout(() => {
      if (generation !== analysisGeneration) return;
      if (document.hidden) scheduleRefresh(objects, generation);
      else runAnalysis(objects, generation, true);
    }, 60000);
  }
}

function resultCard(label, value) {
  return `<div class="risk-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
}

async function loadCollisionHistory() {
  const tbody = document.getElementById("collisionHistory");
  if (!tbody) return;
  try {
    const res = await fetchJson("/api/collision-analysis");
    const rows = res.data || [];
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty">No previous analyses recorded in the database.</td></tr>`;
      return;
    }
    tbody.innerHTML = rows.map((row) => {
      const classified = typeof OrbitRiskGauge !== "undefined" ? OrbitRiskGauge.classifyRisk(row.closest_approach_km) : null;
      const riskLabel = classified ? classified.risk : (row.risk_class || row.status);
      const level = classified
        ? classified.level
        : (riskLabel || "").toUpperCase().startsWith("HIGH")
          ? "high"
          : (riskLabel || "").toUpperCase().startsWith("MEDIUM")
            ? "medium"
            : "low";
      return `<tr>
        <td><code>${escapeHtml(row.object_a)}</code> ↔ <code>${escapeHtml(row.object_b)}</code></td>
        <td>${row.closest_approach_km != null ? `${Number(row.closest_approach_km).toFixed(2)} km` : "—"}</td>
        <td>${row.relative_velocity_km_s != null ? `${Number(row.relative_velocity_km_s).toFixed(2)} km/s` : "—"}</td>
        <td><span class="risk-tag ${level}">${escapeHtml(riskLabel)}</span></td>
        <td>${escapeHtml(row.status)}</td>
        <td>${formatDate(row.created_at)}</td>
      </tr>`;
    }).join("");
  } catch (error) {
    tbody.innerHTML = `<tr><td colspan="6" class="empty">Unable to load analysis history: ${escapeHtml(error.message)}</td></tr>`;
  }
}

/* ==========================================================================
   ALERTS PAGE
   ========================================================================== */

async function loadAlerts(risk = "") {
  const list = document.getElementById("alertList");
  const countEl = document.getElementById("alertCount");
  setBanner("alertsBanner", "");
  renderLoading(list, "Loading alerts from backend...");
  try {
    const result = await fetchJson(`/api/alerts${risk ? `?risk=${encodeURIComponent(risk)}` : ""}`);
    const rows = result.data || [];
    if (countEl) countEl.textContent = `${rows.length} alert${rows.length === 1 ? "" : "s"}`;
    if (!rows.length) {
      list.innerHTML = `<div class="empty">${risk ? `No ${escapeHtml(risk.toUpperCase())} RISK alerts found.` : "No collision alerts generated yet. Run a collision analysis to detect close approaches."}</div>`;
      return;
    }
    list.innerHTML = rows.map((row) => {
      const level = (row.risk_class || "LOW RISK").split(" ")[0].toLowerCase();
      return `<article class="alert-card">
        <span class="risk-tag ${level}">${escapeHtml(row.risk_class)}</span>
        <div>
          <b>NORAD ${escapeHtml(row.object_a)} ↔ ${escapeHtml(row.object_b)}</b>
          <p>Estimated separation: ${row.separation_km == null ? "Unavailable" : `${Number(row.separation_km).toFixed(3)} km`}</p>
        </div>
        <time>${formatDate(row.created_at)}</time>
      </article>`;
    }).join("");
  } catch (error) {
    setBanner("alertsBanner", `Alerts unavailable: ${error.message}`, "error", () => loadAlerts(risk));
    list.innerHTML = `<div class="empty">Unable to load collision alerts.</div>`;
  }
}

/* ==========================================================================
   ANALYTICS PAGE
   ========================================================================== */

async function loadAnalytics() {
  setBanner("analyticsBanner", "");
  const summaryEl = document.getElementById("analyticsSummary");
  try {
    const [analytics, objects] = await Promise.all([
      fetchJson("/api/analytics"),
      fetchJson("/api/space-objects?limit=500"),
    ]);

    const rows = objects.data || [];
    const distro = analytics.object_distribution || [];
    const risks = analytics.risk_distribution || [];

    if (summaryEl) {
      summaryEl.innerHTML = [
        kpiCard("Catalog Sample", rows.length, "Loaded from /api/space-objects", "cyan"),
        kpiCard("Object Types", distro.length, "Distinct categories", ""),
        kpiCard("Risk Buckets", risks.length, "Active alert classes", "yellow"),
        kpiCard("Tracking Activity", analytics.tracking_activity, "Total track records", "green"),
      ].join("");
    }

    // Chart 1: Object Distribution (Bar)
    if (!distro.length) {
      showChartEmpty("analyticsDistribution", "No object distribution records in database.");
    } else if (window.Chart) {
      const c1 = ensureChartCanvas("analyticsDistribution");
      chartInstances.analyticsDistribution = new Chart(c1, {
        type: "bar",
        data: {
          labels: distro.map((x) => x.object_type || "UNKNOWN"),
          datasets: [{
            label: "Objects",
            data: distro.map((x) => x.count),
            backgroundColor: ["#53d7ff", "#ff6478", "#9b7cff", "#4ee6a5"],
            borderRadius: 6,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: "#9eb0cc" }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { color: "#9eb0cc", precision: 0 }, grid: { color: "rgba(120,162,220,0.12)" } },
          },
        },
      });
    }

    // Chart 2: Collision Risk Distribution (Pie)
    if (!risks.length) {
      showChartEmpty("analyticsRisk", "No collision alert records yet. Run collision analyses first.");
    } else if (window.Chart) {
      const c2 = ensureChartCanvas("analyticsRisk");
      const riskColors = risks.map((x) => {
        const key = String(x.risk_class || "").toUpperCase();
        if (key.startsWith("HIGH")) return "#ff6478";
        if (key.startsWith("MEDIUM")) return "#ffd166";
        return "#4ee6a5";
      });
      chartInstances.analyticsRisk = new Chart(c2, {
        type: "pie",
        data: {
          labels: risks.map((x) => x.risk_class || "UNKNOWN"),
          datasets: [{ data: risks.map((x) => x.count), backgroundColor: riskColors, borderColor: "#0c1426", borderWidth: 2 }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: "bottom", labels: { color: "#b6c5dc", boxWidth: 12 } } },
        },
      });
    }

    // Chart 3: Inclination Distribution (computed from real backend space_objects)
    const inclValues = rows.map((r) => Number(r.inclination)).filter((n) => Number.isFinite(n));
    if (!inclValues.length) {
      showChartEmpty("analyticsInclination", "No inclination data available yet.");
    } else if (window.Chart) {
      const bins = [
        { label: "0°–30°", min: 0, max: 30, count: 0 },
        { label: "30°–60°", min: 30, max: 60, count: 0 },
        { label: "60°–90°", min: 60, max: 90, count: 0 },
        { label: "90°–120°", min: 90, max: 120, count: 0 },
        { label: "120°–180°", min: 120, max: 181, count: 0 },
      ];
      inclValues.forEach((v) => {
        const bin = bins.find((b) => v >= b.min && v < b.max);
        if (bin) bin.count += 1;
      });
      const c3 = ensureChartCanvas("analyticsInclination");
      chartInstances.analyticsInclination = new Chart(c3, {
        type: "bar",
        data: {
          labels: bins.map((b) => b.label),
          datasets: [{
            label: "Objects",
            data: bins.map((b) => b.count),
            backgroundColor: "#6c8cff",
            borderRadius: 6,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: "#9eb0cc" }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { color: "#9eb0cc", precision: 0 }, grid: { color: "rgba(120,162,220,0.12)" } },
          },
        },
      });
    }

    const csvBtn = document.getElementById("csvBtn");
    if (csvBtn) {
      csvBtn.onclick = () => {
        if (!rows.length) {
          toast("No data available to export.", "error");
          return;
        }
        const header = ["name", "norad_id", "object_type", "inclination", "orbital_period", "updated_at"];
        const csv = [
          header.join(","),
          ...rows.map((row) => header.map((k) => `"${String(row[k] ?? "").replaceAll('"', '""')}"`).join(",")),
        ].join("\n");
        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = "orbitguard_objects.csv";
        link.click();
        URL.revokeObjectURL(url);
        toast(`Exported ${rows.length} objects to CSV.`, "success");
      };
    }

    const pdfBtn = document.getElementById("pdfBtn");
    if (pdfBtn) pdfBtn.onclick = () => window.print();
  } catch (error) {
    setBanner("analyticsBanner", `Analytics unavailable: ${error.message}`, "error", loadAnalytics);
    showChartEmpty("analyticsDistribution", "Backend unavailable.");
    showChartEmpty("analyticsRisk", "Backend unavailable.");
    showChartEmpty("analyticsInclination", "Backend unavailable.");
  }
}

/* ==========================================================================
   3D EARTH VISUALIZATION (Shared Photorealistic Globe)
   ========================================================================== */

function createEarthBundle(radius = 1.8) {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");

  const earthGroup = new THREE.Group();

  const earthMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    specular: new THREE.Color(0x333333),
    shininess: 14,
    bumpScale: 0.04,
  });

  // Load real NASA/Blue Marble Earth textures from JSDelivr CDN
  const dayTex = loader.load(
    "https://cdn.jsdelivr.net/npm/three-globe@2.31.1/example/img/earth-blue-marble.jpg",
    undefined,
    undefined,
    () => {
      earthMat.color.setHex(0x1b5c85);
      earthMat.needsUpdate = true;
    }
  );
  dayTex.colorSpace = THREE.SRGBColorSpace;
  earthMat.map = dayTex;

  earthMat.bumpMap = loader.load(
    "https://cdn.jsdelivr.net/npm/three-globe@2.31.1/example/img/earth-topology.png"
  );
  earthMat.specularMap = loader.load(
    "https://cdn.jsdelivr.net/npm/three-globe@2.31.1/example/img/earth-water.png"
  );

  const earthMesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 64, 64),
    earthMat
  );
  earthMesh.rotation.z = THREE.MathUtils.degToRad(23.4); // Earth axial tilt
  earthGroup.add(earthMesh);

  // Subtle translucent cloud layer
  const cloudMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const cloudTex = loader.load(
    "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/textures/planets/earth_clouds_1024.png",
    () => {
      cloudMat.map = cloudTex;
      cloudMat.alphaMap = cloudTex;
      cloudMat.needsUpdate = true;
    },
    undefined,
    () => {
      cloudMesh.visible = false;
    }
  );
  const cloudMesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 1.018, 64, 64),
    cloudMat
  );
  cloudMesh.rotation.z = earthMesh.rotation.z;
  earthGroup.add(cloudMesh);

  return { earthGroup, earthMesh, cloudMesh };
}

function createStarfield(count = 900, spread = 45) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 14 + Math.random() * spread;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.09,
    transparent: true,
    opacity: 0.8,
  });
  return new THREE.Points(geo, mat);
}

function initHeroEarth() {
  if (!window.THREE) return;
  const canvas = document.getElementById("heroEarthCanvas");
  if (!canvas) return;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  camera.position.z = 5.4;

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.position.set(6, 2.5, 5);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffffff, 0.35);
  rim.position.set(-5, -2, -4);
  scene.add(rim);

  const { earthGroup, earthMesh, cloudMesh } = createEarthBundle(1.75);
  scene.add(earthGroup);

  // Subtle decorative orbital rings for the hero globe
  const orbitGroup = new THREE.Group();
  const ringSpecs = [
    { rx: 2.25, ry: 2.15, inc: 0.42, rotY: 0.4, color: 0x53d7ff },
    { rx: 2.45, ry: 2.3, inc: -0.68, rotY: 1.8, color: 0x6c8cff },
  ];
  const heroSatellites = [];
  ringSpecs.forEach((spec, idx) => {
    const curve = new THREE.EllipseCurve(0, 0, spec.rx, spec.ry, 0, Math.PI * 2, false, 0);
    const pts = curve.getPoints(96).map((p) => new THREE.Vector3(p.x, 0, p.y));
    const ring = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: spec.color, transparent: true, opacity: 0.42 })
    );
    ring.rotation.set(spec.inc, spec.rotY, 0);
    orbitGroup.add(ring);

    const sat = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 12, 12),
      new THREE.MeshBasicMaterial({ color: idx === 0 ? 0x53d7ff : 0xffd166 })
    );
    ring.add(sat);
    heroSatellites.push({ mesh: sat, rx: spec.rx, ry: spec.ry, speed: idx === 0 ? 0.45 : -0.32, angle: idx * 2.2 });
  });
  scene.add(orbitGroup);

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });
  window.addEventListener("pointerup", () => { dragging = false; });
  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    earthGroup.rotation.y += (e.clientX - lastX) * 0.006;
    earthGroup.rotation.x = Math.max(-0.8, Math.min(0.8, earthGroup.rotation.x + (e.clientY - lastY) * 0.004));
    lastX = e.clientX;
    lastY = e.clientY;
  });

  function resize() {
    const w = canvas.clientWidth || 360;
    const h = canvas.clientHeight || 360;
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  let prev = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - prev) / 1000, 0.05);
    prev = now;
    if (!dragging) earthMesh.rotation.y += dt * 0.14;
    cloudMesh.rotation.y += dt * 0.19;
    heroSatellites.forEach((s) => {
      s.angle += s.speed * dt;
      s.mesh.position.set(Math.cos(s.angle) * s.rx, 0, Math.sin(s.angle) * s.ry);
    });
    resize();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);
}

async function initEarth() {
  const modeChip = document.getElementById("earthMode");
  const detailsEl = document.getElementById("objectDetails");
  if (!window.THREE) {
    if (modeChip) {
      modeChip.textContent = "THREE.JS UNAVAILABLE";
      modeChip.className = "mode-chip danger";
    }
    return;
  }

  const canvas = document.getElementById("earthCanvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000);
  camera.position.z = 6.2;

  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6);
  sun.position.set(8, 3, 6);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffffff, 0.35);
  rim.position.set(-6, -3, -5);
  scene.add(rim);

  // Starfield backdrop
  scene.add(createStarfield(1200, 48));

  // Real textured 3D Earth + clouds + atmosphere glow
  const { earthGroup, earthMesh, cloudMesh } = createEarthBundle(1.85);
  scene.add(earthGroup);

  const urlParams = new URLSearchParams(window.location.search);
  const targetNorad = (urlParams.get("norad") || sessionStorage.getItem("selectedObject") || "").trim();

  let objects = [];
  try {
    const [satResult, debrisResult] = await Promise.all([
      fetchJson("/api/space-objects?limit=100&type=SATELLITE"),
      fetchJson("/api/space-objects?limit=100&type=DEBRIS"),
    ]);
    objects = [...(satResult.data || []), ...(debrisResult.data || [])];

    // Ensure the tracked/selected satellite is loaded even if outside the fetched subset
    if (targetNorad && !objects.some((o) => String(o.norad_id) === targetNorad)) {
      try {
        const single = await fetchJson(`/api/space-objects/${encodeURIComponent(targetNorad)}`);
        if (single && single.norad_id) objects.unshift(single);
      } catch {
        // Ignore if not found
      }
    }

    if (modeChip) {
      const debrisCount = objects.filter((o) => String(o.object_type).toUpperCase() === "DEBRIS").length;
      modeChip.textContent = objects.length ? `LIVE (${objects.length} · ${debrisCount} DEBRIS)` : "NO_DATA";
      modeChip.className = `mode-chip ${objects.length ? "live" : "warn"}`;
    }
    if (!objects.length && detailsEl) {
      detailsEl.innerHTML = `<div class="banner warn"><span>No live objects in database. Refresh CelesTrak from the Dashboard.</span></div>`;
    }
  } catch (error) {
    if (modeChip) {
      modeChip.textContent = "NO_DATA";
      modeChip.className = "mode-chip warn";
    }
    setBanner("earthBanner", `Could not load orbital catalog: ${error.message}`, "error", initEarth);
  }

  const orbitGroup = new THREE.Group();
  scene.add(orbitGroup);

  const markers = [];
  let highlightedMarker = null;
  let highlightedHalo = null;

  objects.forEach((obj, i) => {
    const isTarget = Boolean(targetNorad && String(obj.norad_id) === targetNorad);
    const isDebris = String(obj.object_type || "").toUpperCase() === "DEBRIS";
    const radius = isTarget ? 2.52 : 2.22 + (i % 5) * 0.11;
    // Debris satellites are ALWAYS bright red; regular satellites are cyan; tracked satellite is gold (or bright red if debris)
    const color = isDebris ? 0xff2d46 : (isTarget ? 0xffd166 : 0x53d7ff);

    const curve = new THREE.EllipseCurve(0, 0, radius, radius * 0.92, 0, Math.PI * 2, false, 0);
    const points = curve.getPoints(128).map((p) => new THREE.Vector3(p.x, 0, p.y));
    const line = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity: isTarget ? 0.95 : (isDebris ? 0.52 : 0.22),
      })
    );
    const incRad = ((Number(obj.inclination) || ((i % 7) * 14)) * Math.PI) / 180;
    line.rotation.set(incRad * 0.5, isTarget ? 0.4 : i * 1.4, i * 0.08);
    orbitGroup.add(line);

    const angle = isTarget ? 0.55 : (i / Math.max(objects.length, 1)) * Math.PI * 2;
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(isTarget ? 0.09 : (isDebris ? 0.052 : 0.036), 16, 16),
      new THREE.MeshBasicMaterial({ color })
    );
    marker.position.set(
      Math.cos(angle) * radius,
      0,
      Math.sin(angle) * radius * 0.92
    );
    marker.userData = obj;
    line.add(marker);
    markers.push(marker);

    if (isTarget) {
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 16, 16),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35 })
      );
      marker.add(halo);
      highlightedMarker = marker;
      highlightedHalo = halo;
    }
  });

  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });
  window.addEventListener("pointerup", () => { dragging = false; });
  window.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    earthGroup.rotation.y += dx * 0.005;
    orbitGroup.rotation.y += dx * 0.005;
    earthGroup.rotation.x = Math.max(-1.1, Math.min(1.1, earthGroup.rotation.x + dy * 0.003));
    orbitGroup.rotation.x = Math.max(-1.1, Math.min(1.1, orbitGroup.rotation.x + dy * 0.003));
    lastX = e.clientX;
    lastY = e.clientY;
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    camera.position.z = Math.max(3.4, Math.min(11, camera.position.z + e.deltaY * 0.004));
  }, { passive: false });

  canvas.addEventListener("click", (e) => {
    if (!markers.length) return;
    const rect = canvas.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);
    const hit = raycaster.intersectObjects(markers, false)[0];
    if (hit && hit.object.userData?.norad_id) {
      selectObject(hit.object.userData);
    }
  });

  async function selectObject(row) {
    sessionStorage.setItem("selectedObject", row.norad_id);
    document.getElementById("selectedName").textContent = row.name;
    detailsEl.innerHTML = `
      <div style="margin-bottom:8px"><span class="mode-chip live">TRACKING IN 3D</span></div>
      ${detailRow("NORAD ID", row.norad_id)}
      ${detailRow("Object Type", row.object_type)}
      ${detailRow("Inclination", row.inclination != null ? `${Number(row.inclination).toFixed(2)}°` : "Unavailable")}
      ${detailRow("Orbital Period", row.orbital_period != null ? `${Number(row.orbital_period).toFixed(2)} min` : "Unavailable")}
      ${detailRow("TLE Status", row.tle_line1 ? "LIVE_TLE" : "NO_TLE")}
      <div id="selectedLiveOrbit" style="margin-top:8px"></div>
      <div style="margin-top:14px">
        <button type="button" class="button primary small" id="inspectOrbitBtn" style="width:100%">Run SGP4 Propagation</button>
      </div>`;
    document.getElementById("inspectOrbitBtn")?.addEventListener("click", () => {
      openOrbitPropagation(row.norad_id);
    });

    // Fetch live SGP4 propagation data automatically for the selected satellite
    const liveOrbitEl = document.getElementById("selectedLiveOrbit");
    if (liveOrbitEl && row.tle_line1) {
      try {
        const res = await fetchJson(`/api/orbit/${encodeURIComponent(row.norad_id)}`);
        if (res.propagation) {
          const p = res.propagation;
          liveOrbitEl.innerHTML = `
            ${detailRow("Speed", `${p.speed_km_s.toFixed(3)} km/s`)}
            ${detailRow("Frame", p.frame)}`;
        }
      } catch {
        // Silent fallback; user can still click Run SGP4 Propagation
      }
    }
  }

  // Automatically focus and select the tracked satellite if navigated from Tracking page
  if (highlightedMarker && highlightedMarker.userData) {
    camera.position.z = 5.4;
    selectObject(highlightedMarker.userData);
  }

  document.getElementById("earthReset")?.addEventListener("click", () => {
    camera.position.z = 6.2;
    earthGroup.rotation.set(0, 0, 0);
    orbitGroup.rotation.set(0, 0, 0);
  });
  document.getElementById("earthZoomIn")?.addEventListener("click", () => {
    camera.position.z = Math.max(3.4, camera.position.z - 0.6);
  });
  document.getElementById("earthZoomOut")?.addEventListener("click", () => {
    camera.position.z = Math.min(11, camera.position.z + 0.6);
  });

  function resize() {
    const w = canvas.clientWidth || 600;
    const h = canvas.clientHeight || 440;
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
  }

  let prev = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const dt = Math.min((now - prev) / 1000, 0.05);
    prev = now;
    if (!dragging) {
      earthMesh.rotation.y += dt * 0.08;
      orbitGroup.rotation.y += dt * 0.03;
    }
    cloudMesh.rotation.y += dt * 0.11;
    if (highlightedHalo) {
      const pulse = 1 + 0.45 * Math.sin(now * 0.005);
      highlightedHalo.scale.set(pulse, pulse, pulse);
    }
    resize();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);
}

/* ==========================================================================
   ABOUT / CONTACT PAGE
   ========================================================================== */

function setupContactForm() {
  const form = document.getElementById("contactForm");
  if (!form) return;

  const nameInput = form.querySelector("#contactName");
  const emailInput = form.querySelector("#contactEmail");
  const msgInput = form.querySelector("#contactMessage");
  const charCount = document.getElementById("msgCharCount");
  const submitBtn = form.querySelector("button[type='submit']");

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function validateName() {
    const v = nameInput.value.trim();
    if (v.length < 2) return setFieldError(nameInput, "nameError", "Name must be at least 2 characters.");
    return setFieldError(nameInput, "nameError", "");
  }

  function validateEmail() {
    const v = emailInput.value.trim();
    if (!emailRegex.test(v)) return setFieldError(emailInput, "emailError", "Enter a valid email address.");
    return setFieldError(emailInput, "emailError", "");
  }

  function validateMessage() {
    const v = msgInput.value.trim();
    if (charCount) charCount.textContent = `${v.length} / 1000`;
    if (v.length < 10) return setFieldError(msgInput, "messageError", "Message must be at least 10 characters.");
    if (v.length > 1000) return setFieldError(msgInput, "messageError", "Message cannot exceed 1000 characters.");
    return setFieldError(msgInput, "messageError", "");
  }

  nameInput?.addEventListener("input", validateName);
  emailInput?.addEventListener("input", validateEmail);
  msgInput?.addEventListener("input", validateMessage);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    setBanner("contactBanner", "");
    const ok = validateName() & validateEmail() & validateMessage();
    if (!ok) return;

    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner sm"></span> Sending...`;
    try {
      const res = await fetchJson("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nameInput.value.trim(),
          email: emailInput.value.trim(),
          message: msgInput.value.trim(),
        }),
      });
      form.reset();
      if (charCount) charCount.textContent = "0 / 1000";
      [nameInput, emailInput, msgInput].forEach((el) => el.classList.remove("is-valid", "is-invalid"));
      setBanner("contactBanner", res.message || "Message submitted successfully.", "success");
      toast("Message submitted successfully.", "success");
    } catch (error) {
      setBanner("contactBanner", `Submission failed: ${error.message}`, "error");
      toast(error.message, "error");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Submit Message";
    }
  });
}

/* ==========================================================================
   Bootstrap
   ========================================================================== */

setupNavigation();
checkHealth();

document.getElementById("refreshGlobal")?.addEventListener("click", async () => {
  const groupSelect = document.getElementById("celestrakGroup");
  const group = groupSelect ? groupSelect.value : "active";
  await refreshCelesTrak(group);
  if (page === "dashboard") await loadDashboard();
  else if (page === "tracking") await loadTracking();
  else if (page === "analytics") await loadAnalytics();
  else if (page === "alerts") await loadAlerts();
  else if (page === "home") await loadHomeStatus();
});

document.getElementById("ingestBtn")?.addEventListener("click", async () => {
  const groupSelect = document.getElementById("celestrakGroup");
  const group = groupSelect ? groupSelect.value : "active";
  await refreshCelesTrak(group);
  if (page === "dashboard") await loadDashboard();
});

if (page === "home") loadHomeStatus();
if (page === "dashboard") loadDashboard();
if (page === "tracking") loadTracking();
if (page === "collision") loadCollision();
if (page === "alerts") {
  let activeAlertRisk = "";
  loadAlerts(activeAlertRisk);
  document.querySelectorAll(".filter").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".filter").forEach((x) => x.classList.remove("active"));
      button.classList.add("active");
      activeAlertRisk = button.dataset.risk || "";
      loadAlerts(activeAlertRisk);
    });
  });
  document.getElementById("refreshAlertsBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("refreshAlertsBtn");
    if (btn) btn.disabled = true;
    await loadAlerts(activeAlertRisk);
    toast("Alerts refreshed.", "success");
    if (btn) btn.disabled = false;
  });
  document.getElementById("clearAlertsBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("clearAlertsBtn");
    if (btn) btn.disabled = true;
    try {
      await fetchJson("/api/alerts", { method: "DELETE" });
      await loadAlerts(activeAlertRisk);
      toast("Collision alerts history cleared.", "success");
    } catch (error) {
      toast(`Failed to clear alerts: ${error.message}`, "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}
if (page === "analytics") {
  loadAnalytics();
  document.getElementById("refreshAnalyticsAlertsBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("refreshAnalyticsAlertsBtn");
    if (btn) btn.disabled = true;
    await loadAnalytics();
    toast("Alerts breakdown refreshed.", "success");
    if (btn) btn.disabled = false;
  });
  document.getElementById("clearAnalyticsAlertsBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("clearAnalyticsAlertsBtn");
    if (btn) btn.disabled = true;
    try {
      await fetchJson("/api/alerts", { method: "DELETE" });
      await loadAnalytics();
      toast("Collision alerts history cleared.", "success");
    } catch (error) {
      toast(`Failed to clear alerts: ${error.message}`, "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  });
}
if (page === "visualization") initEarth();
if (page === "about") setupContactForm();
