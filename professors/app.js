"use strict";

(() => {
  // iOS Safari can ignore the viewport zoom limit for touch gestures.
  if (matchMedia("(pointer:coarse)").matches) {
    document.addEventListener("gesturestart", (event) => event.preventDefault(), { passive: false });
  }

  const data = window.SNU_PROFESSOR_ASSIGNMENTS;
  const timeInfo = window.SNU_TIME_INFO;
  const search = window.SNU_PROFESSOR_SEARCH;
  const $ = (id) => document.getElementById(id);
  const icons = () => window.lucide?.createIcons();
  icons();
  if (!data?.rows || data.meta?.termId !== "2027-1" || !timeInfo?.describe || !timeInfo?.summarize || !timeInfo?.summarizeStatus
    || !search?.normalize || !search?.sequenceMatch) {
    $("dataError").hidden = false;
    return;
  }
  const rows = data.rows;
  const englishOnly = $("englishOnly");
  const refreshSuggestions = search.suggest($("courseSearch"),rows,englishOnly);
  const pageSize = 60;
  const courseTable = $("courseTable");
  const tableScroll = $("tableScroll");
  const rowTapTolerance = 10;
  let rowPress = null;
  const collator = new Intl.Collator("ko", { numeric: true });
  const groupInputs = Array.from($("courseGroupFilter").querySelectorAll('input[type="checkbox"]'));
  const state = { college: "", department: "", departmentQuery: "", status: "all", page: 1 };
  let filteredRows = [];
  const departments = [...new Set([...data.meta.departments, ...rows.map((row) => row.department).filter(Boolean)])];
  const { normalize, sequenceMatch } = search;
  const departmentSearchable = new Map(departments.map((department) => [department, normalize(department)]));
  const assigned = (row) => Boolean(row.professor?.trim());
  const departmentStats = new Map(departments.map((department) => [department, { total: 0, assigned: 0 }]));
  rows.forEach((row) => {
    const stats = departmentStats.get(row.department);
    if (stats) { stats.total++; if (assigned(row)) stats.assigned++; }
  });
  departments.sort((a, b) => Number(departmentStats.get(b).total > 0) - Number(departmentStats.get(a).total > 0) || collator.compare(a, b));
  const searchable = new Map(rows.map((row) => [row, {
    course: normalize(row.courseName), code: normalize(row.courseCode), professor: normalize(row.professor),
  }]));
  const textNode = (tag, text, className = "") => {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const number = (value) => value.toLocaleString("ko-KR");
  const updated = data.meta.fetchedAt?.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})/);
  const lastUpdated = $("lastUpdated");
  const shortTime = updated ? `${updated[2]}.${updated[3]} ${updated[4]}:${updated[5]} KST` : "확인 시간 미제공";
  const fullTime = updated ? `최근 확인 ${updated[1]}.${shortTime}` : shortTime;
  lastUpdated.querySelector(".updatedFull").textContent = fullTime;
  const compactTime = lastUpdated.querySelector(".updatedCompact");
  compactTime.textContent = shortTime;
  compactTime.title = fullTime;
  $("sourceLink").href = data.meta.sourceUrl;
  $("departmentCount").textContent = `${number(departments.length)}개`;
  $("allDepartmentTotal").textContent = number(rows.length);
  $("collegeSelect").add(new Option("전체 단과대", ""));
  data.meta.colleges.forEach((college) => $("collegeSelect").add(new Option(college, college)));
  if (rows.some((row) => !row.college)) $("collegeSelect").add(new Option("소속 미표시", "__blank__"));
  function scopedDepartments() {
    return departments.filter((department) => !state.college || data.meta.departmentChoices.some((item) => item.name === department && item.college === state.college));
  }
  function renderDepartmentSelect() {
    const query = normalize(state.departmentQuery);
    $("departmentSelect").replaceChildren(new Option("전체 학과", ""));
    scopedDepartments().filter((department) => department === state.department
      || sequenceMatch(departmentSearchable.get(department), query)).forEach((department) => {
      const stats = departmentStats.get(department);
      $("departmentSelect").add(new Option(`${department} (${stats.total ? number(stats.total) : "공개 없음"})`, department));
    });
    if ((!query || state.department === "__blank__") && rows.some((row) => !row.department && (!state.college || row.college === state.college))) $("departmentSelect").add(new Option("개설학과 미표시", "__blank__"));
    $("departmentSelect").value = state.department;
  }

  function renderDepartments() {
    const query = normalize(state.departmentQuery);
    const visible = scopedDepartments().filter((department) => sequenceMatch(departmentSearchable.get(department), query));
    $("departmentCount").textContent = `${number(scopedDepartments().length)}개`;
    $("allDepartmentTotal").textContent = number(rows.filter((row) => !state.college || row.college === state.college).length);
    const fragment = document.createDocumentFragment();
    visible.forEach((department) => {
      const stats = departmentStats.get(department);
      const button = textNode("button", "", `departmentButton${state.department === department ? " active" : ""}`);
      button.type = "button";
      button.setAttribute("aria-pressed", String(state.department === department));
      button.append(textNode("span", department), textNode("span", stats.total ? `${number(stats.assigned)} / ${number(stats.total)}` : "공개 없음"));
      button.addEventListener("click", () => selectDepartment(department));
      fragment.append(button);
    });
    if (!visible.length) fragment.append(textNode("p", "일치하는 학과가 없습니다."));
    if (!query && rows.some((row) => !row.department)) {
      const button = textNode("button", "개설학과 미표시", `departmentButton${state.department === "__blank__" ? " active" : ""}`);
      button.type = "button";
      button.addEventListener("click", () => selectDepartment("__blank__"));
      fragment.append(button);
    }
    $("departmentList").replaceChildren(fragment);
    $("allDepartments").classList.toggle("active", !state.department);
    $("allDepartments").setAttribute("aria-pressed", String(!state.department));
  }

  function selectDepartment(department) {
    state.department = department;
    state.page = 1;
    renderDepartmentSelect();
    renderDepartments();
    applyFilters();
  }

  function courseGroup(row) {
    if (row.courseLevel === "대학원") return "대학원";
    if (row.category === "교양") return "학부 교양";
    return row.majorStatus === "전공" ? "학부 전공" : "학부 기타";
  }

  function gradeNumber(row) { return Number.parseInt(row.grade, 10) || 99; }
  function compareRows(a, b) {
    const sort = $("sortSelect").value;
    const fields = { course: "courseName", professor: "professor", department: "department" };
    let primary = 0;
    if (sort === "grade") primary = gradeNumber(a) - gradeNumber(b);
    else if (sort === "professor") primary = Number(assigned(b)) - Number(assigned(a)) || collator.compare(a.professor, b.professor);
    else primary = collator.compare(a[fields[sort]], b[fields[sort]]);
    return primary || collator.compare(a.department, b.department) || collator.compare(a.courseName, b.courseName) || collator.compare(a.courseCode, b.courseCode) || collator.compare(a.section, b.section);
  }

  function applyFilters() {
    const query = normalize($("courseSearch").value);
    const professor = normalize($("professorSearch").value);
    const onlyEnglish = englishOnly.checked;
    const groups = new Set(groupInputs.filter((input) => input.checked).map((input) => input.value));
    const baseRows = rows.filter((row) => {
      if (onlyEnglish && !row.isEnglishLecture) return false;
      const search = searchable.get(row);
      return (!state.department || row.department === (state.department === "__blank__" ? "" : state.department))
        && (!state.college || row.college === (state.college === "__blank__" ? "" : state.college))
        && (!groups.size || groups.has(courseGroup(row)))
        && (!query || window.SNU_PROFESSOR_SEARCH.matchesCourse(row,query))
        && (!professor || search.professor.includes(professor));
    });
    const assignedCount = baseRows.filter(assigned).length;
    const pendingCount = baseRows.length - assignedCount;
    $("totalCount").textContent = number(baseRows.length);
    $("assignedCount").textContent = number(assignedCount);
    $("pendingCount").textContent = number(pendingCount);
    const times = timeInfo.summarize(baseRows);
    $("timedCount").textContent = number(times.known);
    const published = timeInfo.summarizeStatus(baseRows);
    $("timeCountDetail").textContent = `확정 ${number(published.confirmed)} / 미리 확인 ${number(published.preview)}`
      + (times.period ? ` / 교시 ${number(times.period)}` : "");
    $("timedCount").title = `수강편람 목록에 공개 ${number(published.confirmed)}개 · 강좌 상세 조회에서만 확인 ${number(published.preview)}개 · 요일·교시만 확인 ${number(times.period)}개`;
    $("allTabCount").textContent = number(baseRows.length);
    $("assignedTabCount").textContent = number(assignedCount);
    $("pendingTabCount").textContent = number(pendingCount);
    filteredRows = baseRows.filter((row) => state.status === "all" || (state.status === "assigned" ? assigned(row) : !assigned(row))).sort(compareRows);
    const actualDepartmentRows = state.department ? rows.filter((row) => row.department === (state.department === "__blank__" ? "" : state.department)) : rows;
    $("emptyState").hidden = filteredRows.length > 0;
    const unpublished = state.department && actualDepartmentRows.length === 0;
    $("emptyTitle").textContent = unpublished ? "아직 공개된 강좌가 없습니다." : "검색 조건에 맞는 강좌가 없습니다.";
    $("emptyDescription").textContent = unpublished ? "2027-1 공식 수강편람에서 현재 조회되지 않습니다. 교수 미정 강좌와는 다릅니다." : "학과, 수업 구분, 검색어 또는 배정 상태를 변경해 주세요.";
    document.querySelectorAll("[data-status]").forEach((button) => {
      const active = button.dataset.status === state.status;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    renderTable();
  }

  function renderTable() {
    const pages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    state.page = Math.min(state.page, pages);
    const offset = (state.page - 1) * pageSize;
    const fragment = document.createDocumentFragment();
    filteredRows.slice(offset, offset + pageSize).forEach((row) => {
      const tr = document.createElement("tr");
      const courseCell = document.createElement("td");
      const button = textNode("button", row.courseName, "courseButton");
      button.type = "button";
      button.title = `${row.courseName} 상세정보`;
      button.setAttribute("aria-haspopup", "dialog");
      tr.addEventListener("click", (event) => {
        const press = rowPress;
        rowPress = null;
        if (event.detail > 0 && press && (
          press.row !== tr || press.cancelled ||
          Math.abs(tableScroll.scrollTop - press.scrollTop) > 1 ||
          Math.abs(tableScroll.scrollLeft - press.scrollLeft) > 1
        )) return;
        button.focus({ preventScroll: true });
        openDetails(row);
      });
      courseCell.append(button);
      if (row.isEnglishLecture) courseCell.append(textNode("span", "영강", "englishBadge"));
      courseCell.append(textNode("span", `${row.courseCode} · ${row.section}`, "courseCode"));
      const group = textNode("td", courseGroup(row));
      group.append(textNode("span", row.grade, "gradeText"));
      const professor = document.createElement("td");
      professor.append(textNode("span", row.professor || "미정", assigned(row) ? "professorName" : "pendingLabel"));
      const time = timeInfo.describe(row);
      const timeCell = textNode("td", "", time.kind === "unpublished" ? "notPublished" : "");
      timeCell.dataset.timeStatus = time.kind;
      if (time.kind === "period") {
        timeCell.append(textNode("span", time.text, "periodTimes"));
        timeCell.title = `요일·교시 필터 확인: ${time.periods} · 정확한 시작·종료 시각 미공개`;
      } else timeCell.textContent = time.text;
      if (time.status) {
        timeCell.append(" ", textNode("span", time.statusText, `timeStatus ${time.status}`));
        timeCell.title = time.statusNote;
      }
      tr.append(courseCell, textNode("td", row.department || "미표시"), group, professor, textNode("td", row.credits || "-"), timeCell);
      fragment.append(tr);
    });
    courseTable.replaceChildren(fragment);
    $("resultCount").textContent = filteredRows.length ? `${number(filteredRows.length)}개 중 ${number(offset + 1)}-${number(Math.min(offset + pageSize, filteredRows.length))}` : "0개 강좌";
    $("pageNumber").textContent = `${state.page} / ${pages}`;
    $("previousPage").disabled = state.page <= 1;
    $("nextPage").disabled = state.page >= pages;
    $("exportButton").disabled = !filteredRows.length;
    tableScroll.scrollTop = 0;
  }

  // Keep native scrolling and keyboard clicks. A drag can still generate a
  // click when the pointer returns to the row where it started.
  document.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary) {
      if (event.pointerType === "touch" && rowPress) rowPress.cancelled = true;
      return;
    }
    const row = event.target.closest("#courseTable tr");
    rowPress = row && event.button === 0 ? {
      row, id: event.pointerId, x: event.clientX, y: event.clientY,
      scrollTop: tableScroll.scrollTop, scrollLeft: tableScroll.scrollLeft,
      cancelled: false, released: false,
    } : null;
  }, { passive: true });

  function trackRowPress(event) {
    if (!rowPress || rowPress.released || event.pointerId !== rowPress.id) return;
    const distance = Math.hypot(event.clientX - rowPress.x, event.clientY - rowPress.y);
    if (distance > rowTapTolerance || event.type === "pointercancel") rowPress.cancelled = true;
    if (event.type !== "pointermove") rowPress.released = true;
  }
  for (const type of ["pointermove", "pointerup", "pointercancel"]) {
    document.addEventListener(type, trackRowPress, { passive: true });
  }

  function openDetails(row) {
    $("dialogTitle").textContent = row.courseName;
    const group = courseGroup(row);
    const subtype = group === "학부 기타" ? row.majorStatus : "";
    const time = timeInfo.describe(row);
    const fields = [
      ["담당교수", row.professor || "미정"], ["과목번호 / 분반", `${row.courseCode} / ${row.section}`],
      ["수업 구분", [group, subtype, row.grade, `${row.credits || "-"}학점`].filter(Boolean).join(" · ")],
      ["개설학과", `${row.college || "소속 미표시"} / ${row.department || "학과 미표시"}`],
      ["강의시간", row.schedule || "미공개"],
      ...(time.status ? [["시간 공개", `${time.statusText} · ${time.statusNote}`]] : []),
      ...(row.timeSlots ? [["확인된 교시", row.timeSlots]] : []),
      ["강의실", row.lectureRoom || "미공개"],
      ...(row.isEnglishLecture ? [["강의 언어", "영어강의"]] : []),
    ];
    $("dialogDetails").replaceChildren(...fields.flatMap(([label, value]) => [textNode("dt", label), textNode("dd", value)]));
    const extra = [["수강 제한", row.registrationRestriction], ["수강반", row.registrationTargets], ["비고", row.registrationNote]].filter(([, value]) => value);
    $("extraDetails").hidden = !extra.length;
    $("extraDetails").open = false;
    $("dialogExtraDetails").replaceChildren(...extra.flatMap(([label, value]) => [textNode("dt", label), textNode("dd", value)]));
    $("courseDialog").showModal();
  }

  function exportCsv() {
    const fields = [["college", "단과대"], ["department", "학과"], ["courseLevel", "과정"], ["category", "교양/학사/대학원"], ["majorBinary", "전공 여부"], ["grade", "학년"], ["courseName", "과목명"], ["courseCode", "과목번호"], ["section", "분반"], ["professor", "담당교수"], ["credits", "학점"], ["schedule", "강의시간"], ["timeStatus", "시간 공개"], ["timeSlots", "확인된 요일·교시"], ["scheduleSource", "시간 출처"], ["lectureRoom", "강의실"]];
    const escape = (value) => {
      let text = String(value || "");
      if (/^[=+@-]/.test(text)) text = `'${text}`;
      return `"${text.replaceAll('"', '""')}"`;
    };
    const header = [...fields.map(([, label]) => escape(label)), escape("수업 구분")].join(",");
    const csv = [header, ...filteredRows.map((row) => [...fields.map(([key]) => escape(key === "timeStatus" ? timeInfo.describe(row).statusText : row[key])), escape(courseGroup(row))].join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `SNU-2027-1-${state.department && state.department !== "__blank__" ? state.department.replace(/[\\/:*?"<>|]/g, "_") : "전체학과"}-교수배정.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderTheme() {
    const dark = document.documentElement.dataset.theme === "dark";
    const label = dark ? "라이트모드" : "다크모드";
    $("themeButton").setAttribute("aria-label", label);
    $("themeButton").title = label;
    $("themeButton").replaceChildren();
    const icon = document.createElement("i");
    icon.dataset.lucide = dark ? "sun" : "moon";
    $("themeButton").append(icon);
    icons();
  }
  $("themeButton").addEventListener("click",()=>window.SNUTheme.toggle());
  window.addEventListener("snu-theme",renderTheme);
  $("departmentSearch").addEventListener("input", (event) => {
    state.departmentQuery = event.target.value;
    renderDepartmentSelect();
    renderDepartments();
  });
  $("allDepartments").addEventListener("click", () => selectDepartment(""));
  $("departmentSelect").addEventListener("change", (event) => selectDepartment(event.target.value));
  $("collegeSelect").addEventListener("change", (event) => {
    state.college = event.target.value;
    state.department = "";
    state.page = 1;
    renderDepartmentSelect();
    renderDepartments();
    applyFilters();
  });
  ["courseSearch", "professorSearch", "courseGroupFilter", "englishOnly", "sortSelect"].forEach((id) => $(id).addEventListener(id.includes("Search") ? "input" : "change", () => { state.page = 1; applyFilters(); }));
  document.querySelectorAll("[data-status]").forEach((button) => button.addEventListener("click", () => { state.status = button.dataset.status; state.page = 1; applyFilters(); }));
  $("resetFilters").addEventListener("click", () => {
    ["courseSearch", "professorSearch", "departmentSearch", "collegeSelect"].forEach((id) => { $(id).value = ""; });
    englishOnly.checked = false;
    refreshSuggestions?.();
    groupInputs.forEach((input) => { input.checked = false; });
    state.college = "";
    state.departmentQuery = "";
    $("sortSelect").value = "grade";
    state.status = "all";
    selectDepartment("");
  });
  $("previousPage").addEventListener("click", () => { if (state.page > 1) { state.page--; renderTable(); } });
  $("nextPage").addEventListener("click", () => { if (state.page * pageSize < filteredRows.length) { state.page++; renderTable(); } });
  $("exportButton").addEventListener("click", exportCsv);
  $("closeDialog").addEventListener("click", () => $("courseDialog").close());
  $("courseDialog").addEventListener("click", (event) => {
    if (event.target !== $("courseDialog")) return;
    const box = $("courseDialog").getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) $("courseDialog").close();
  });
  renderTheme();
  renderDepartmentSelect();
  renderDepartments();
  applyFilters();
})();
