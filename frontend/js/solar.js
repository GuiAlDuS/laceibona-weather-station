// Total solar irradiation (kWh/m²) by calendar year, from the raw hourly `obs:` documents rather than
// `daily:all`'s stats-derived `solar_avg` — this sidesteps the solar-bias caveat noted on the water
// balance chart (PROJECT.md §2), which is specific to the stats/station endpoint's sample averaging.
// Pure functions; no DOM.
import { sameWindowYears, datedHours } from "./tempbox.js";

// One entry per calendar year, over the same window as tempbox.js's yearlyBoxes (1 Jan to the latest
// day with data; a newest year under 30 days is held back until it has enough), so a partial year is
// compared fairly.
export function annualSolarTotals(docs) {
  const { through, held, years } = sameWindowYears(datedHours(docs, "solar"));
  // 1 h mean W/m² -> kWh/m²
  return years.map(([year, v]) => ({ year, days: v.days.size, through, held, total: v.values.reduce((a, w) => a + w / 1000, 0) }));
}
