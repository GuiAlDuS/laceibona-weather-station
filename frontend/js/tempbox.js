// Distributions (temperature `t`, wind speed `ws`, ...) from an hourly column of the monthly `obs:` documents. Pure functions; no DOM.
const LOCAL_OFFSET_S = -6 * 3600;
const PARTIAL_BELOW = 0.9;
const MIN_DAYS = 30; // a year needs this many days in the comparison window to be drawn

// Linear-interpolated quantile of an ascending array.
export function quantile(sorted, p) {
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// Box = quartiles, whiskers = the full range (hourly temperatures have no wild outliers worth hiding).
export function boxStats(values) {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  return { n: s.length, min: s[0], q1: quantile(s, 0.25), median: quantile(s, 0.5), q3: quantile(s, 0.75), max: s.at(-1), mean: s.reduce((a, v) => a + v, 0) / s.length };
}

const nums = (a) => a.filter((v) => typeof v === "number");

// One box per month, oldest first. Months with no data are left out.
export function monthlyBoxes(docs, col = "t", scale = 1) {
  return [...docs]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((doc) => {
      const v = nums(doc.cols[col]).map((x) => x * scale);
      return { key: doc.month, partial: v.length < doc.cols[col].length * PARTIAL_BELOW, stats: boxStats(v) };
    })
    .filter((m) => m.stats);
}

// Groups dated hourly values by calendar year over the same window (1 Jan to the latest day with data),
// so a partial year is compared fairly. While the newest year has fewer than MIN_DAYS days (January),
// it is held back and the earlier years are compared over their own full window instead, so the chart
// does not go blank every New Year. Years with fewer than MIN_DAYS days in the window are dropped.
// Returns { through: "MM-DD", held: "YYYY" | null, years: [[year, { values, days }], ...] } oldest first.
export function sameWindowYears(hours) {
  if (hours.length === 0) return { through: null, held: null, years: [] };
  const latestDate = (hs) => hs.reduce((m, h) => (h.date > m ? h.date : m), "");
  const newest = latestDate(hours).slice(0, 4);
  const newestDays = new Set(hours.filter((h) => h.date.startsWith(newest)).map((h) => h.date)).size;
  const earlier = hours.filter((h) => h.date.slice(0, 4) < newest);
  const held = newestDays < MIN_DAYS && earlier.length > 0 ? newest : null;
  const kept = held ? earlier : hours;
  const through = latestDate(kept).slice(5); // "MM-DD"
  const byYear = new Map();
  for (const h of kept) {
    if (h.date.slice(5) > through) continue;
    const y = h.date.slice(0, 4);
    if (!byYear.has(y)) byYear.set(y, { values: [], days: new Set() });
    byYear.get(y).values.push(h.v);
    byYear.get(y).days.add(h.date);
  }
  const years = [...byYear].filter(([, v]) => v.days.size >= MIN_DAYS).sort(([a], [b]) => a.localeCompare(b));
  return { through, held, years };
}

// Local date of each numeric hourly value in column `col` of the obs: documents.
export function datedHours(docs, col) {
  const hours = [];
  for (const doc of docs) {
    doc.cols[col].forEach((v, i) => {
      if (typeof v !== "number") return;
      hours.push({ date: new Date((doc.start + i * 3600 + LOCAL_OFFSET_S) * 1000).toISOString().slice(0, 10), v });
    });
  }
  return hours;
}

// One box per calendar year over the same window (see sameWindowYears).
export function yearlyBoxes(docs) {
  const { through, held, years } = sameWindowYears(datedHours(docs, "t"));
  return years.map(([year, v]) => ({ year, days: v.days.size, through, held, stats: boxStats(v.values) }));
}
