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

  // Published in the listing, or seen only in the course detail lookup.
  const statusText = { confirmed: "확정", preview: "미리 확인" };
  const statusNote = {
    confirmed: "수강편람 목록에 공개된 시간입니다.",
    preview: "강좌 상세 조회에서 확인한 시간입니다. 수강편람 목록에는 아직 이 시간이 공개되지 않아 바뀔 수 있습니다.",
  };

  function describe(row) {
    const schedule = clean(row.schedule);
    const periods = clean(row.timeSlots);
    if (schedule) {
      const status = Object.hasOwn(statusText, clean(row.timeStatus)) ? row.timeStatus : "";
      return { kind: "exact", text: schedule, periods, status, statusText: statusText[status] || "", statusNote: statusNote[status] || "" };
    }
    const none = { status: "", statusText: "", statusNote: "" };
    if (periods) return { kind: "period", text: formatPeriods(periods), periods, ...none };
    return { kind: "unpublished", text: "미공개", periods: "", ...none };
  }

  function summarize(rows) {
    const counts = { exact: 0, period: 0, unpublished: 0, known: 0 };
    for (const row of rows) counts[describe(row).kind]++;
    counts.known = counts.exact + counts.period;
    return counts;
  }

  function summarizeStatus(rows) {
    const counts = { confirmed: 0, preview: 0 };
    for (const row of rows) {
      const { status } = describe(row);
      if (status) counts[status]++;
    }
    return counts;
  }

  window.SNU_TIME_INFO = Object.freeze({ describe, summarize, summarizeStatus });
})();
