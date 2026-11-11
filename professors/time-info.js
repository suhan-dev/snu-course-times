"use strict";

(() => {
  const clean = (value) => String(value || "").trim();

  function formatPeriods(value) {
    const source = clean(value);
    const groups = new Map();
    for (const token of source.split(",")) {
      const match = token.trim().match(/^([월화수목금토])\s+([0-2]\d:[0-5]\d)$/);
      if (!match) return source;
      if (!groups.has(match[1])) groups.set(match[1], new Set());
      groups.get(match[1]).add(match[2]);
    }
    return [...groups].map(([day, times]) => `${day} ${[...times].join("·")}`).join(" / ");
  }

  function describe(row) {
    const schedule = clean(row.schedule);
    const periods = clean(row.timeSlots);
    if (schedule) return { kind: "exact", text: schedule, periods };
    if (periods) return { kind: "period", text: formatPeriods(periods), periods };
    return { kind: "unpublished", text: "미공개", periods: "" };
  }

  function summarize(rows) {
    const counts = { exact: 0, period: 0, unpublished: 0, known: 0 };
    for (const row of rows) counts[describe(row).kind]++;
    counts.known = counts.exact + counts.period;
    return counts;
  }

  window.SNU_TIME_INFO = Object.freeze({ describe, summarize });
})();
