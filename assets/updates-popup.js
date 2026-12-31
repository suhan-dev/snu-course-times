// "What changed" popup for the latest successful 2027-1 check.
// Data: window.SNU_UPDATES from data/updates.js (written by work/build_github_site_data.py).
// Shown once per update (localStorage), only while the update is recent; reopen from the
// "변경 내역" link placed next to #lastUpdated.
(function () {
  const SEEN_KEY = "snuUpdateSeen";
  const FRESH_DAYS = 7;
  const PREVIEW = 6;
  const data = window.SNU_UPDATES;
  const history = data?.history;
  if (!Array.isArray(history)) return;
  const meta = window.SNU_PROFESSOR_ASSIGNMENTS?.meta || window.SNU_COURSE_TERM_META?.["2027-1"];
  const checkedAt = meta?.fetchedAt || history[0]?.at;
  if (!checkedAt) return;
  const latest = history[0]?.at === checkedAt ? history[0] : null;
  const onProfessorPage = /\/professors\/?(index\.html)?$/.test(location.pathname);
  const professorsHref = onProfessorPage ? "./" : "./professors/";
  const timetableHref = onProfessorPage ? "../?t=2027-1" : "./?t=2027-1";

  const css = `
.upPanel{--up-surface:var(--surface,#fff);--up-accent:var(--blue,#0065c7);--up-soft:var(--soft,#f1f1f3);
 --up-value:var(--up-accent);--up-confirm:var(--accent,#252528);--up-confirm-ink:var(--accent-ink,#fff);
 width:min(540px,calc(100% - 32px));max-height:min(82dvh,720px);padding:0;background:var(--up-surface);color:var(--ink,#1d1d1f);
 border:1px solid var(--border,#ceced2);border-radius:8px;box-shadow:0 16px 48px #0003;overflow:hidden;font:inherit;letter-spacing:0}
:root[data-theme=dark] .upPanel{--up-surface:var(--panel);--up-soft:var(--field);--up-value:var(--ink);
 --up-accent:color-mix(in srgb,var(--blue) 57%,var(--muted));--up-confirm:var(--soft);--up-confirm-ink:var(--ink)}
.upPanel[open]{display:flex;flex-direction:column}
.upPanel::backdrop{background:rgb(8 10 14/.44)}
:root[data-theme=dark] .upPanel::backdrop{background:rgb(0 0 0/.52)}
.upHead{flex:none;padding:16px 18px 12px;border-bottom:1px solid var(--line,#dedee1)}
.upEyebrow{margin:0 0 4px;font-size:11px;font-weight:550;color:var(--muted,#66676d)}
.upTitle{margin:0;font-size:19px;font-weight:650;line-height:1.3}
.upSub{margin:4px 0 0;font-size:13px;color:var(--muted,#6d7a8d)}
.upChips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.upChip{display:inline-flex;gap:5px;align-items:baseline;padding:4px 8px;border-radius:var(--radius,4px);background:var(--up-soft);font-size:12px;font-weight:550}
.upChip b{font-size:14px;color:var(--up-value)}
.upBody{min-height:0;overflow:auto;padding:0 18px 8px;overscroll-behavior:contain;overflow-wrap:anywhere}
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
.upNew{font-weight:700;color:var(--up-value)}
.upMore{margin-top:8px;padding:0;border:0;background:none;color:var(--up-accent);font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}
.upPast{font-size:12.5px;color:var(--muted,#6d7a8d)}
.upPast summary{cursor:pointer;font-weight:700;color:var(--ink,#213044);font-size:13px}
.upPast ul{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:4px}
.upFoot{flex:none;display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 18px;border-top:1px solid var(--line,#dedee1)}
.upFoot a{color:var(--up-accent);font-size:13px;font-weight:700;text-decoration:none}
.upFoot a:hover{text-decoration:underline}
.upOk{flex:none;min-width:64px;min-height:36px;padding:0 12px;border:0;border-radius:var(--radius,4px);background:var(--up-confirm);color:var(--up-confirm-ink);font:inherit;font-weight:650;cursor:pointer}
.upOk:hover{background:var(--up-confirm);opacity:.86}
.upLink{margin-left:8px;padding:0;border:0;background:none;color:var(--up-accent,var(--accent,var(--mint-deep,#2d8f80)));font:inherit;font-size:inherit;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.upLink.isNew::after{content:"";display:inline-block;width:5px;height:5px;margin-left:4px;vertical-align:middle;border-radius:50%;background:var(--signal,#be392f)}
:root[data-theme=dark] .upLink.isNew::after{background:color-mix(in srgb,var(--blue) 57%,var(--muted))}
@media (max-width:760px), (max-height:500px) and (max-width:1000px){
  .upPanel{inset:auto max(0px,env(safe-area-inset-right)) 0 max(0px,env(safe-area-inset-left));margin:0;width:auto;max-width:none;max-height:min(86dvh,calc(100dvh - max(20px,env(safe-area-inset-top))));border-radius:8px 8px 0 0}
  .upHead{padding:12px 16px 10px}
  .upBody{padding-inline:16px;touch-action:pan-y}
  .upFoot{padding:6px 16px calc(6px + env(safe-area-inset-bottom))}
  .upOk{min-height:44px}
}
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
    if (document.querySelector(".upPanel[open]")) return;
    const sections = latest ? sectionsFor(latest) : [];
    const past = latest ? history.slice(1, 8) : history.slice(0, 7);
    const dialog = document.createElement("dialog");
    dialog.className = "upPanel";
    dialog.setAttribute("aria-labelledby", "upTitle");
    dialog.innerHTML = `
      <header class="upHead">
        <p class="upEyebrow">${esc(latest?.termLabel || meta?.label || "2027 1학기")} 수강편람</p>
        <h2 id="upTitle" class="upTitle">${latest ? "새로 바뀐 내용" : "달라진 점 없음"}</h2>
        <p class="upSub">${esc(formatAt(checkedAt))} ${latest ? "갱신에서 달라진 점" : "KST 확인 기준"}</p>
        ${latest ? `<div class="upChips">${chipsFor(latest.totals).map((c) => `<span class="upChip">${esc(c.label)} <b>${c.n}</b></span>`).join("")}</div>` : ""}
      </header>
      <div class="upBody">
        ${sections.map(sectionHtml).join("")}
        ${past.length ? `<section class="upSection"><details class="upPast"><summary>이전 갱신</summary><ul>${past.map((entry) =>
          `<li>${esc(formatAt(entry.at))} · ${chipsFor(entry.totals).map((c) => `${esc(c.label)} ${c.n}`).join(" · ")}</li>`).join("")}</ul></details></section>` : ""}
      </div>
      <footer class="upFoot">
        <a href="${onProfessorPage ? timetableHref : professorsHref}">${onProfessorPage ? "2027 1학기 시간표 보기" : "교수 배정 현황 보기"}</a>
        <button class="upOk" type="button" autofocus>확인</button>
      </footer>`;
    const close = () => {
      if (latest) {
        try { localStorage.setItem(SEEN_KEY, latest.id); } catch {}
      }
      document.querySelector(".upLink")?.classList.remove("isNew");
      dialog.close();
      dialog.remove();
    };
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      close();
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        const { left, top, right, bottom } = dialog.getBoundingClientRect();
        const outside = event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
        if (outside) close();
        return;
      }
      const toggle = event.target.closest("[data-toggle]");
      if (toggle) {
        const list = dialog.querySelector(`[data-more="${toggle.dataset.toggle}"]`);
        list.hidden = !list.hidden;
        toggle.textContent = list.hidden ? `${list.children.length}개 더 보기` : "접기";
      }
    });
    dialog.querySelector(".upOk").addEventListener("click", close);
    document.body.append(dialog);
    dialog.showModal();
  }

  function init() {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    let seen = "";
    try { seen = localStorage.getItem(SEEN_KEY) || ""; } catch {}
    const at = latest && parseAt(latest.at);
    const unseen = at && Date.now() - at.getTime() < FRESH_DAYS * 86400000 && seen !== latest.id;
    const anchor = document.querySelector("#lastUpdatedText, #lastUpdated");
    if (anchor) {
      const link = document.createElement("button");
      link.type = "button";
      link.setAttribute("aria-haspopup", "dialog");
      link.className = "upLink" + (unseen ? " isNew" : "");
      link.textContent = "변경 내역";
      link.addEventListener("click", open);
      anchor.insertAdjacentElement("afterend", link);
    }
    // The faculty page may be showing its greeting or install guide first (assets/welcome.js).
    if (unseen) Promise.resolve(window.SNUWelcome?.done).then(open);
  }
  window.SNU_showUpdates = open;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
