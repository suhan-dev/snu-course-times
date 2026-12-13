// "What changed" popup for the latest 2027-1 refresh that brought new course information.
// Data: window.SNU_UPDATES from data/updates.js (written by work/build_github_site_data.py).
// Shown once per update (localStorage), only while the update is recent; reopen from the
// "변경 내역" link placed next to #lastUpdated.
(function () {
  const SEEN_KEY = "snuUpdateSeen";
  const FRESH_DAYS = 7;
  const PREVIEW = 6;
  const data = window.SNU_UPDATES;
  const history = (data && data.history) || [];
  const latest = history[0];
  if (!latest) return;
  const onProfessorPage = /\/professors\/?(index\.html)?$/.test(location.pathname);
  const professorsHref = onProfessorPage ? "./" : "./professors/";
  const timetableHref = onProfessorPage ? "../?t=2027-1" : "./?t=2027-1";

  const css = `
.upBackdrop{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(15,23,32,.38);backdrop-filter:blur(2px)}
.upPanel{--up-surface:var(--surface,var(--panel,#fff));--up-accent:var(--accent,var(--mint-deep,#2d8f80));--up-soft:var(--tint,var(--soft,#f0f7fb));
 width:min(560px,100%);max-height:min(82vh,760px);display:flex;flex-direction:column;background:var(--up-surface);color:var(--ink,#213044);
 border:1px solid var(--line,#dce7ef);border-radius:14px;box-shadow:0 24px 60px rgba(0,0,0,.22);overflow:hidden;font:inherit}
.upHead{padding:20px 22px 14px;border-bottom:1px solid var(--line,#dce7ef)}
.upEyebrow{margin:0 0 4px;font-size:12px;font-weight:700;color:var(--up-accent);letter-spacing:.02em}
.upTitle{margin:0;font-size:19px;font-weight:800;line-height:1.3}
.upSub{margin:4px 0 0;font-size:13px;color:var(--muted,#6d7a8d)}
.upChips{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.upChip{display:inline-flex;gap:5px;align-items:baseline;padding:5px 10px;border-radius:999px;background:var(--up-soft);font-size:12.5px;font-weight:600}
.upChip b{font-size:14px;color:var(--up-accent)}
.upBody{overflow:auto;padding:6px 22px 10px;overscroll-behavior:contain}
.upSection{padding:12px 0;border-bottom:1px solid var(--line,#dce7ef)}
.upSection:last-child{border-bottom:0}
.upSection h3{margin:0 0 8px;font-size:14px;font-weight:800}
.upSection h3 span{color:var(--muted,#6d7a8d);font-weight:600;margin-left:4px}
.upList{list-style:none;margin:0;padding:0;display:grid;gap:7px}
.upItem{display:grid;gap:2px;font-size:13px;line-height:1.45}
.upName{font-weight:700}
.upName small{font-weight:500;color:var(--muted,#6d7a8d);margin-left:4px}
.upMeta{color:var(--muted,#6d7a8d);font-size:12px}
.upDiff{font-size:12.5px}
.upOld{color:var(--muted,#6d7a8d);text-decoration:line-through;text-decoration-thickness:1px}
.upArrow{color:var(--muted,#6d7a8d);margin:0 4px}
.upNew{font-weight:700;color:var(--up-accent)}
.upMore{margin-top:8px;padding:0;border:0;background:none;color:var(--up-accent);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.upPast{font-size:12.5px;color:var(--muted,#6d7a8d)}
.upPast summary{cursor:pointer;font-weight:700;color:var(--ink,#213044);font-size:13px}
.upPast ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:4px}
.upFoot{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:12px 22px 16px;border-top:1px solid var(--line,#dce7ef)}
.upFoot a{color:var(--up-accent);font-size:13px;font-weight:700;text-decoration:none}
.upFoot a:hover{text-decoration:underline}
.upOk{min-width:84px;height:36px;padding:0 16px;border:0;border-radius:999px;background:var(--up-accent);color:var(--up-surface);font:inherit;font-weight:800;cursor:pointer}
.upLink{margin-left:8px;padding:0;border:0;background:none;color:var(--up-accent,var(--accent,var(--mint-deep,#2d8f80)));font:inherit;font-size:inherit;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.upLink.isNew::after{content:"";display:inline-block;width:6px;height:6px;margin-left:4px;vertical-align:middle;border-radius:50%;background:var(--coral,#ff8e83)}
@media (max-width:560px){.upBackdrop{align-items:flex-end;padding:0}.upPanel{width:100%;max-height:88vh;border-radius:16px 16px 0 0}}
`;

  const esc = (value) => String(value ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const parseAt = (at) => {
    const m = String(at).match(/(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
    return m ? new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+09:00`) : null;
  };
  const formatAt = (at) => {
    const m = String(at).match(/\d{4}-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);
    return m ? `${Number(m[1])}월 ${Number(m[2])}일 ${m[3]}:${m[4]}` : at;
  };
  // "월 17:00, 월 17:30, 수 17:00" -> "월 17:00·17:30, 수 17:00"
  const compactTime = (value) => {
    if (!value) return "";
    const parts = value.split(/,\s*/);
    if (!parts.every((part) => /^[월화수목금토일] \d{1,2}:\d{2}$/.test(part))) return value;
    const days = new Map();
    parts.forEach((part) => {
      const [day, time] = part.split(" ");
      if (!days.has(day)) days.set(day, []);
      days.get(day).push(time);
    });
    return [...days].map(([day, times]) => `${day} ${times.join("·")}`).join(", ");
  };
  const show = (field, value) => {
    if (!value) return field === "professor" ? "미정" : field === "schedule" ? "미공개" : "없음";
    return field === "schedule" ? compactTime(value) : value;
  };
  const courseLine = (item) =>
    `<span class="upName">${esc(item.courseName)}<small>${esc(item.courseCode)}-${esc(item.section)}</small></span>`;
  const detailLine = (item) => {
    const bits = [item.department, item.professor || "교수 미정", compactTime(item.time) || "시간 미공개"];
    return `<span class="upMeta">${bits.filter(Boolean).map(esc).join(" · ")}</span>`;
  };

  function sectionsFor(update) {
    const labels = data.fieldLabels || {};
    const sections = [];
    if (update.added?.length) {
      sections.push({ title: "새로 열린 강좌", total: update.totals.added,
        items: update.added.map((item) => courseLine(item) + detailLine(item)) });
    }
    const byField = { professor: [], schedule: [], lectureRoom: [], credits: [], courseName: [] };
    (update.changed || []).forEach((item) => {
      Object.entries(item.changes).forEach(([field, [before, after]]) => {
        byField[field]?.push(
          courseLine(item) +
          `<span class="upMeta">${esc(item.department)}</span>` +
          `<span class="upDiff"><span class="upOld">${esc(show(field, before))}</span><span class="upArrow">→</span><span class="upNew">${esc(show(field, after))}</span></span>`,
        );
      });
    });
    const fieldTitles = { professor: "교수 배정", schedule: "시간 공개·변경", lectureRoom: "강의실", credits: "학점", courseName: "과목명" };
    Object.entries(byField).forEach(([field, items]) => {
      if (items.length) sections.push({ title: fieldTitles[field] || labels[field] || field, total: update.totals.fields[field], items });
    });
    if (update.removed?.length) {
      sections.push({ title: "목록에서 빠진 강좌", total: update.totals.removed,
        items: update.removed.map((item) => courseLine(item) + detailLine(item)) });
    }
    return sections;
  }

  function chipsFor(totals) {
    const chips = [
      ["새 강좌", totals.added],
      ["교수", totals.fields.professor],
      ["시간", totals.fields.schedule],
      ["강의실", totals.fields.lectureRoom],
      ["학점", totals.fields.credits],
      ["과목명", totals.fields.courseName],
      ["빠짐", totals.removed],
    ];
    return chips.filter(([, n]) => n).map(([label, n]) => ({ label, n }));
  }

  function sectionHtml(section, index) {
    const shown = section.items.slice(0, PREVIEW);
    const hidden = section.items.slice(PREVIEW);
    const cut = section.total - section.items.length;
    return `<section class="upSection">
      <h3>${esc(section.title)}<span>${section.total}개</span></h3>
      <ul class="upList">${shown.map((html) => `<li class="upItem">${html}</li>`).join("")}</ul>
      ${hidden.length ? `<ul class="upList" data-more="${index}" hidden style="margin-top:7px">${hidden.map((html) => `<li class="upItem">${html}</li>`).join("")}</ul>
      <button class="upMore" type="button" data-toggle="${index}">${hidden.length}개 더 보기</button>` : ""}
      ${cut > 0 ? `<p class="upMeta" style="margin:6px 0 0">외 ${cut}개는 ${onProfessorPage ? "아래 목록" : "교수 배정 페이지"}에서 확인하세요.</p>` : ""}
    </section>`;
  }

  function open() {
    if (document.querySelector(".upBackdrop")) return;
    const sections = sectionsFor(latest);
    const past = history.slice(1, 8);
    const backdrop = document.createElement("div");
    backdrop.className = "upBackdrop";
    backdrop.innerHTML = `<div class="upPanel" role="dialog" aria-modal="true" aria-labelledby="upTitle">
      <header class="upHead">
        <p class="upEyebrow">${esc(latest.termLabel)} 수강편람</p>
        <h2 id="upTitle" class="upTitle">새로 바뀐 내용</h2>
        <p class="upSub">${esc(formatAt(latest.at))} 갱신에서 달라진 점</p>
        <div class="upChips">${chipsFor(latest.totals).map((c) => `<span class="upChip">${esc(c.label)} <b>${c.n}</b></span>`).join("")}</div>
      </header>
      <div class="upBody">
        ${sections.map(sectionHtml).join("")}
        ${past.length ? `<section class="upSection"><details class="upPast"><summary>이전 갱신</summary><ul>${past.map((entry) =>
          `<li>${esc(formatAt(entry.at))} · ${chipsFor(entry.totals).map((c) => `${esc(c.label)} ${c.n}`).join(" · ")}</li>`).join("")}</ul></details></section>` : ""}
      </div>
      <footer class="upFoot">
        <a href="${onProfessorPage ? timetableHref : professorsHref}">${onProfessorPage ? "2027 1학기 시간표 보기" : "교수 배정 현황 보기"}</a>
        <button class="upOk" type="button">확인</button>
      </footer>
    </div>`;
    const close = () => {
      backdrop.remove();
      document.removeEventListener("keydown", onKey);
      try { localStorage.setItem(SEEN_KEY, latest.id); } catch {}
      document.querySelector(".upLink")?.classList.remove("isNew");
    };
    const onKey = (event) => { if (event.key === "Escape") close(); };
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) return close();
      const toggle = event.target.closest("[data-toggle]");
      if (toggle) {
        const list = backdrop.querySelector(`[data-more="${toggle.dataset.toggle}"]`);
        list.hidden = !list.hidden;
        toggle.textContent = list.hidden ? `${list.children.length}개 더 보기` : "접기";
      }
    });
    backdrop.querySelector(".upOk").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    document.body.append(backdrop);
    backdrop.querySelector(".upOk").focus({ preventScroll: true });
  }

  function init() {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    let seen = "";
    try { seen = localStorage.getItem(SEEN_KEY) || ""; } catch {}
    const at = parseAt(latest.at);
    const fresh = at && Date.now() - at.getTime() < FRESH_DAYS * 86400000;
    const anchor = document.querySelector("#lastUpdatedText, #lastUpdated");
    if (anchor) {
      const link = document.createElement("button");
      link.type = "button";
      link.className = "upLink" + (seen !== latest.id && fresh ? " isNew" : "");
      link.textContent = "변경 내역";
      link.addEventListener("click", open);
      anchor.insertAdjacentElement("afterend", link);
    }
    if (seen !== latest.id && fresh) open();
  }
  window.SNU_showUpdates = open;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
