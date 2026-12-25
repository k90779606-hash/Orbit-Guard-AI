// Shared with the browser and Node tests. Distances are in kilometres.
// Thresholds match BackEnd/collision_prediction.py:
//   < 500 km        -> HIGH RISK   (#ff6478)
//   500 - 2,000 km  -> MEDIUM RISK (#ffd166)
//   > 2,000 km      -> LOW RISK    (#4ee6a5)
const OrbitRiskGauge = (() => {
  const HIGH_MAX_KM = 500;
  const MEDIUM_MAX_KM = 2000;

  const RISK_BANDS = Object.freeze([
    Object.freeze({ band: 0, risk: "HIGH RISK", level: "high", chipClass: "danger", color: "#ff6478" }),
    Object.freeze({ band: 1, risk: "MEDIUM RISK", level: "medium", chipClass: "warn", color: "#ffd166" }),
    Object.freeze({ band: 2, risk: "LOW RISK", level: "low", chipClass: "live", color: "#4ee6a5" }),
  ]);

  const NUMERIC_STRING_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function parseDistanceKm(value) {
    if (typeof value !== "number") {
      if (typeof value !== "string") return null;
      const trimmed = value.trim();
      if (!NUMERIC_STRING_RE.test(trimmed)) return null;
      value = trimmed;
    }
    const km = Number(value);
    if (!Number.isFinite(km) || km < 0) return null;
    // Normalize -0 to +0 so formatting never produces "-0 m"
    return km === 0 ? 0 : km;
  }

  function classifyRisk(value) {
    const km = parseDistanceKm(value);
    if (km === null) return null;
    if (km < HIGH_MAX_KM) return RISK_BANDS[0];
    if (km <= MEDIUM_MAX_KM) return RISK_BANDS[1];
    return RISK_BANDS[2];
  }

  function describe(value) {
    const km = parseDistanceKm(value);
    if (km === null) return null;

    const bandInfo = classifyRisk(km);
    const { band, risk, level, chipClass, color } = bandInfo;

    let progress;
    if (band === 0) {
      progress = clamp(km / HIGH_MAX_KM, 0, 1);
    } else if (band === 1) {
      progress = clamp((km - HIGH_MAX_KM) / (MEDIUM_MAX_KM - HIGH_MAX_KM), 0, 1);
    } else {
      // The low-risk band has no upper distance limit.
      const log = Math.log10(km / MEDIUM_MAX_KM);
      progress = clamp(log / (1 + log), 0, 1);
    }

    // Map progress into the selected third with space around its edges.
    // Padding the local range prevents marker clipping on band dividers.
    const inset = 0.12;
    const rawPercent = ((band + inset + (1 - 2 * inset) * progress) * 100) / 3;
    const percent = clamp(rawPercent, 0, 100);

    const number = km < 1 ? km * 1000 : km;
    const unit = km < 1 ? "m" : "km";
    const distance = `${number.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${unit}`;

    return { risk, level, chipClass, color, percent, distance, band, km };
  }

  return { describe, classifyRisk, parseDistanceKm, RISK_BANDS, HIGH_MAX_KM, MEDIUM_MAX_KM };
})();

if (typeof module !== "undefined" && module.exports) module.exports = OrbitRiskGauge;
