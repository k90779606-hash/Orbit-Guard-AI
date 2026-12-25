const test = require("node:test");
const assert = require("node:assert/strict");
const gauge = require("./risk-gauge.js");

for (const [km, risk, level, chipClass, band, color, distance] of [
  [2500, "LOW RISK", "low", "live", 2, "#4ee6a5", "2,500 km"],
  [2000.0001, "LOW RISK", "low", "live", 2, "#4ee6a5", "2,000.0001 km"],
  [2000, "MEDIUM RISK", "medium", "warn", 1, "#ffd166", "2,000 km"],
  [1651.31, "MEDIUM RISK", "medium", "warn", 1, "#ffd166", "1,651.31 km"],
  [500, "MEDIUM RISK", "medium", "warn", 1, "#ffd166", "500 km"],
  [499.99, "HIGH RISK", "high", "danger", 0, "#ff6478", "499.99 km"],
  [15, "HIGH RISK", "high", "danger", 0, "#ff6478", "15 km"],
  [0.467, "HIGH RISK", "high", "danger", 0, "#ff6478", "467 m"],
  [0, "HIGH RISK", "high", "danger", 0, "#ff6478", "0 m"],
  [-0, "HIGH RISK", "high", "danger", 0, "#ff6478", "0 m"],
]) {
  test(`${Object.is(km, -0) ? "-0" : km} km is ${risk}`, () => {
    const result = gauge.describe(km);
    assert.equal(result.risk, risk);
    assert.equal(result.level, level);
    assert.equal(result.chipClass, chipClass);
    assert.equal(result.color, color);
    assert.equal(result.distance, distance);
    assert.equal(result.band, band);
    assert.ok(result.percent > (band * 100) / 3);
    assert.ok(result.percent < ((band + 1) * 100) / 3);
  });
}

test("classifyRisk matches describe for valid and invalid inputs", () => {
  for (const km of [0, 250, 499.999, 500, 1200, 1651.31, 2000, 2000.001, 1e6]) {
    const info = gauge.classifyRisk(km);
    const result = gauge.describe(km);
    assert.equal(result.risk, info.risk);
    assert.equal(result.color, info.color);
    assert.equal(result.band, info.band);
    assert.equal(result.level, info.level);
  }
  assert.equal(gauge.classifyRisk(null), null);
  assert.equal(gauge.classifyRisk(NaN), null);
  assert.equal(gauge.classifyRisk(-5), null);
});

test("invalid distances return null safely", () => {
  for (const value of [
    null, undefined, "", "  ", false, true, {}, [],
    "0xff", "1 km", "NaN", "Infinity", NaN, Infinity, -Infinity, -0.001, -1,
  ]) {
    assert.equal(gauge.describe(value), null);
  }
});

test("gauge marker stays strictly within 0-100 boundaries", () => {
  for (const km of [0, -0, 1e-12, 499.999, 500, 1651.31, 2000, 2000.001, 1e4, 1e9, 1e15]) {
    const result = gauge.describe(km);
    assert.ok(result.percent >= 0, `percent below 0 for ${km}: ${result.percent}`);
    assert.ok(result.percent <= 100, `percent above 100 for ${km}: ${result.percent}`);
  }
});

test("marker moves monotonically within and across each band", () => {
  for (const [a, b] of [[10, 400], [600, 1651.31], [1651.31, 1950], [2100, 10000]]) {
    assert.ok(gauge.describe(a).percent < gauge.describe(b).percent);
  }
});

test("marker color and position agree at risk boundaries", () => {
  for (const [km, band, color] of [
    [0, 0, "#ff6478"], [100, 0, "#ff6478"], [499.9999, 0, "#ff6478"],
    [500, 1, "#ffd166"], [1651.31, 1, "#ffd166"], [2000, 1, "#ffd166"],
    [2000.0001, 2, "#4ee6a5"], [5000, 2, "#4ee6a5"], [50000, 2, "#4ee6a5"],
  ]) {
    const result = gauge.describe(km);
    assert.equal(result.band, band);
    assert.equal(result.color, color);
    assert.ok(result.percent > (band * 100) / 3);
    assert.ok(result.percent < ((band + 1) * 100) / 3);
  }
});

test("positions increase near thresholds without clipping", () => {
  for (const [a, b] of [[499, 499.9], [499.9, 500], [500, 501], [1999, 2000], [2000.01, 2001]]) {
    assert.ok(gauge.describe(a).percent < gauge.describe(b).percent);
  }
});

test("numeric API strings use the same gauge as numbers", () => {
  assert.deepEqual(gauge.describe(" 4.67e-1 "), gauge.describe(0.467));
  assert.deepEqual(gauge.describe("1651.31"), gauge.describe(1651.31));
});

test("RISK_BANDS matches the three project-configured risk tiers", () => {
  assert.deepEqual(
    gauge.RISK_BANDS.map((b) => [b.risk, b.color]),
    [
      ["HIGH RISK", "#ff6478"],
      ["MEDIUM RISK", "#ffd166"],
      ["LOW RISK", "#4ee6a5"],
    ]
  );
});
