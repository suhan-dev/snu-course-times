const termData = window.SNU_COURSE_TERMS || { "2026-2": window.SNU_COURSES };
const termOrder = (window.SNU_COURSE_TERM_ORDER || Object.keys(termData)).filter((termId) => termData[termId]);
const termParamName = "t";
const shareParamName = "s";
const defaultTermId = window.SNU_DEFAULT_TERM_ID || termOrder[0];
let activeTermId, rawData, rows;
const dayLabels = ["월", "화", "수", "목", "금"];
const startMinute = 8 * 60;
const endMinute = 22 * 60;
const fallbackPixelsPerMinute = 0.49;
let scheduleStorageKey, legacyScheduleStorageKey, savedSchedulesStorageKey;
// Course color, label, and surface in both appearances. No outline is needed to identify a course.
const courseTints = {
    "#3478f6": ["#deebfd","#163c7b","#314660","#eef6ff"],
    "#eb4c46": ["#fbe4e2","#75261e","#5b383b","#fff0ec"],
    "#63ca56": ["#e1f4e2","#235820","#2b493e","#e2fff1"],
    "#bb3ed9": ["#f4e2f9","#662679","#4d3a5d","#f9efff"],
    "#ffcc00": ["#fff8d5","#675100","#514529","#fff5d7"]
};
const colorPalette=Object.keys(courseTints);
const strictCompactQueries = new Set(["전자기"]);
const englishLectureQueries = new Set(["영강", "영어강의", "영어강좌", "englishlecture", "english"]);

let visibleRows = [];
let selectedKey = "";
let selectedKeys = [];
let activeSavedId = "";
let savedSchedules = { activeId: "", items: [] };
let resizeTimer;
let toastTimer;
let pendingSaveMode = "save-as";
let pendingRenameId = "";

const els = {
  visibleCount: document.querySelector("#visibleCount"),
  courseResults: document.querySelector("#courseResults"),
  courseSearch: document.querySelector("#courseSearchInput"),
  professorSearch: document.querySelector("#professorSearchInput"),
  department: document.querySelector("#departmentInput"),
  departmentList: document.querySelector("#departmentList"),
  startTime: document.querySelector("#startTime"),
  endTime: document.querySelector("#endTime"),
  timeStatus: document.querySelector("#timeStatusFilter"),
  saveImage: document.querySelector("#saveImageButton"),
  newSchedule: document.querySelector("#newScheduleButton"),
  shareSchedule: document.querySelector("#shareScheduleButton"),
  saveSchedule: document.querySelector("#saveScheduleButton"),
  saveAsSchedule: document.querySelector("#saveAsScheduleButton"),
  loadSchedule: document.querySelector("#loadScheduleButton"),
  themeToggle: document.querySelector("#themeToggleButton"),
  themeToggleText: document.querySelector("#themeToggleText"),
  timeAxis: document.querySelector("#timeAxis"),
  dayColumns: document.querySelector("#dayColumns"),
  selectedCount: document.querySelector("#selectedCount"),
  creditCount: document.querySelector("#creditCount"),
  conflictCount: document.querySelector("#conflictCount"),
  selectedNote: document.querySelector("#selectedNote"),
  conflictBanner: document.querySelector("#conflictBanner"),
  selectedCourses: document.querySelector("#selectedCourses"),
  detailTitle: document.querySelector("#detailTitle"),
  detailList: document.querySelector("#detailList"),
  termSelect: document.querySelector("#termSelect"),
  mobileTermSelect: document.querySelector("#mobileTermSelect"),
  documentName: document.querySelector("#documentName"),
  documentStatus: document.querySelector("#documentStatus"),
  toast: document.querySelector("#toast"),
  loadModal: document.querySelector("#loadScheduleModal"),
  savedScheduleList: document.querySelector("#savedScheduleList"),
  closeLoadModal: document.querySelector("#closeLoadModalButton"),
  saveNameModal: document.querySelector("#saveNameModal"),
  saveNameTitle: document.querySelector("#saveNameTitle"),
  scheduleNameInput: document.querySelector("#scheduleNameInput"),
  confirmSaveName: document.querySelector("#confirmSaveNameButton"),
  cancelSaveName: document.querySelector("#cancelSaveNameButton"),
};

const rowByKey = new Map();
const rowOrder = new Map();
const periodsByKey = new Map();
const rowKeyByStableId = new Map();
const rowKeyByShareHash = new Map();

// Change the active term as a unit, once the requested data is available.
function indexTerm(id) {
  activeTermId = id;
  window.SNU_ACTIVE_TERM_ID = id;
  rawData = termData[id];
  rows = rawData.rows;
  scheduleStorageKey = `snuScheduleState:${id}`;
  legacyScheduleStorageKey = id === "2026-2" ? "snuScheduleKeys" : `snuScheduleKeys:${id}`;
  savedSchedulesStorageKey = `snuSavedTimetables:${id}`;
  for (const map of [rowByKey,rowOrder,periodsByKey,rowKeyByStableId,rowKeyByShareHash]) map.clear();
  rows.forEach((row,index)=>{
    rowByKey.set(row.key,row);
    rowOrder.set(row.key,index);
    const periods = parsePublishedPeriods(row);
    if (periods.length) periodsByKey.set(row.key,periods);
    for (const stable of [stableCourseId(row),legacyStableCourseId(row)]) {
      if (stable && !rowKeyByStableId.has(stable)) rowKeyByStableId.set(stable,row.key);
    }
    const hash=courseShareHash(row);
    if(!rowKeyByShareHash.has(hash)) rowKeyByShareHash.set(hash,row.key);
  });
}
indexTerm(resolveInitialTermId());
const incomingURL = new URL(location.href);
const sharedList = readShareHashesFromLocation();
const requestedTerm = incomingURL.searchParams.get("t");
const checksum = incomingURL.searchParams.get("c");
const malformedShare = (incomingURL.searchParams.has("s") || incomingURL.searchParams.has("c")) && (
  ["s","c","t"].some(k=>incomingURL.searchParams.getAll(k).length>1) ||
  !sharedList.length || (!!requestedTerm && !termOrder.includes(requestedTerm)) ||
  (checksum !== null && (!requestedTerm || incomingURL.searchParams.get("s")!==sharedList.join(".") || checksum !== shareChecksum(activeTermId, sharedList))) ||
  !keysFromShareHashes(sharedList).length
);
const initialShareHashes = malformedShare ? [] : sharedList;
let viewingShare = Boolean(initialShareHashes.length);
function shareChecksum(term, hashes) {
  return hashString64([term,...hashes].join("|"));
}
function startEditing() {
  if (viewingShare) {
    viewingShare=false;
    removeShareParamsFromUrl();
  }
}

function restoreDraft(hashes=[]) {
  savedSchedules=loadSavedSchedules();
  activeSavedId=hashes.length ? "" : loadActiveSavedId();
  selectedKeys=hashes.length ? keysFromShareHashes(hashes) : loadSelectedKeys();
  selectedKey=selectedKeys[0] || "";
}
restoreDraft(initialShareHashes);

function refreshTermOptions() {
  els.departmentList.replaceChildren(...rawData.meta.departments.map(dept=>new Option(dept,dept)));
  const times=[...new Set(rows.map(firstTimeForFilter).filter(Boolean))].sort();
  for (const field of [els.startTime,els.endTime]) {
    field.replaceChildren(new Option("전체",""),...times.map(time=>new Option(time,time)));
  }
  els.timeStatus.value="";
  els.timeStatus.parentNode.hidden=!rows.some(row=>row.timeStatus);
  for (const field of [els.termSelect,els.mobileTermSelect]) field.value=activeTermId;
  document.title=`서울대 시간표 · ${rawData.meta.label || rawData.meta.term || activeTermId}`;
}

function setup() {
  try { sessionStorage.setItem("snuActiveTerm",activeTermId); } catch {}
  initMeetings();
  window.lucide?.createIcons({attrs:{"aria-hidden":"true","stroke-width":1.85}});
  renderTermChrome();
  renderThemeButtons();
  window.addEventListener("snu-theme",renderThemeButtons);
  requestDurableStorage();
  refreshTermOptions();
  persistScheduleState();

  buildTimeAxis();

  document.querySelectorAll(".searchPanel input, .searchPanel select").forEach((input) => {
    input.addEventListener("input", () => {
      els.courseResults.scrollTop=0;
      applyFilters();
    });
  });

  els.courseResults.addEventListener("scroll", queueWindowUpdate, {passive:true});
  if (window.ResizeObserver) new ResizeObserver(queueWindowUpdate).observe(els.courseResults);
  els.saveImage.addEventListener("click", downloadTimetableImage);
  els.newSchedule.addEventListener("click", createNewSchedule);
  els.shareSchedule.addEventListener("click", shareCurrentSchedule);
  els.saveSchedule.addEventListener("click", saveCurrentSchedule);
  els.saveAsSchedule.addEventListener("click", saveCurrentScheduleAs);
  els.loadSchedule.addEventListener("click", openLoadScheduleModal);
  byId("shareImport").addEventListener("submit",openSharedTimetable);
  els.closeLoadModal.addEventListener("click", closeLoadScheduleModal);
  els.loadModal.addEventListener("click", (event) => {
    if (event.target === els.loadModal) closeLoadScheduleModal();
  });
  els.confirmSaveName.addEventListener("click", confirmNamedSave);
  els.cancelSaveName.addEventListener("click", closeSaveNameModal);
  els.saveNameModal.addEventListener("click", (event) => {
    if (event.target === els.saveNameModal) closeSaveNameModal();
  });
  els.scheduleNameInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") confirmNamedSave();
    if (event.key === "Escape") closeSaveNameModal();
  });
  els.themeToggle.addEventListener("click", () => {
    window.SNUTheme.toggle();
  });
  els.termSelect.addEventListener("change", changeTerm);
  els.mobileTermSelect.addEventListener("change", changeTerm);
  window.addEventListener("pageshow",()=>{
    for(const field of [els.termSelect,els.mobileTermSelect]) field.value=activeTermId;
  });
  // Mutations are saved at the point of editing. An old background tab must not
  // overwrite a newer draft when its visibility changes.
  window.addEventListener("storage",event=>{
    if(event.key!==savedSchedulesStorageKey)return;
    savedSchedules=loadSavedSchedules();
    updateDocumentState();
    renderMobileLibrary();
    if(!els.loadModal.hidden && !smallScreen.matches)renderSavedScheduleList();
  });
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      buildTimeAxis();
      renderSchedule();
    }, 80);
  });

  initSmallScreen();
  applyFilters();
  renderSchedule();
  if (malformedShare) showToast("학기 또는 과목 정보가 올바르지 않아 공유 링크를 열 수 없습니다.");
  if (viewingShare) {
    const count=new Set(initialShareHashes).size-selectedKeys.length;
    showToast(count ? "공유 과목 중 "+count+"개는 현재 수강편람에 없습니다." : "공유 시간표를 열었습니다.");
  } else removeShareParamsFromUrl();
  window.requestAnimationFrame(() => {
    buildTimeAxis();
    renderSchedule();
  });
}

function resolveInitialTermId() {
  if (termData[window.SNU_ACTIVE_TERM_ID]?.rows) return window.SNU_ACTIVE_TERM_ID;
  try {
    const url = new URL(window.location.href);
    const requested = url.searchParams.get(termParamName);
    const hasLegacyShare = url.searchParams.has(shareParamName) && !requested;
    const resolved = termData[requested]
      ? requested
      : hasLegacyShare && termData["2026-2"]
        ? "2026-2"
        : sessionStorage.getItem("snuActiveTerm");
    const termId = termData[resolved] ? resolved : defaultTermId;
    sessionStorage.setItem("snuActiveTerm", termId);
    return termId;
  } catch {
    return defaultTermId;
  }
}

function renderTermChrome() {
  if (els.termSelect) {
    const groups = new Map();
    termOrder.forEach((termId) => {
      const meta = termData[termId].meta || {};
      const year = meta.year || termId.split("-")[0];
      if (!groups.has(year)) {
        const group = document.createElement("optgroup");
        group.label = `${year}년`;
        groups.set(year, group);
        els.termSelect.append(group);
      }
      groups.get(year).append(new Option(meta.label || meta.term || termId, termId, false, termId === activeTermId));
    });
  }
  els.mobileTermSelect.replaceChildren(...Array.from(els.termSelect.children,group=>group.cloneNode(true)));
}

const loadingTerms = new Map();
let termRequest = 0;

function loadTerm(id) {
  if (Array.isArray(termData[id]?.rows)) return Promise.resolve();
  if (loadingTerms.has(id)) return loadingTerms.get(id);
  const request=new Promise((resolve,reject)=>{
    const script=document.createElement("script");
    script.src="./data/terms/"+window.SNU_COURSE_TERM_FILES[id];
    const finish=(ok)=>{
      clearTimeout(timer);
      script.remove();
      if(ok)resolve();
      else reject(new Error("학기 자료를 불러오지 못했습니다."));
    };
    const timer=setTimeout(()=>finish(false),30000);
    script.onload=()=>finish(termData[id]?.meta?.termId===id && Array.isArray(termData[id]?.rows));
    script.onerror=()=>finish(false);
    document.head.append(script);
  }).finally(()=>loadingTerms.delete(id));
  loadingTerms.set(id,request);
  return request;
}

async function changeTerm(event) {
  const next=event.target.value;
  if(!termOrder.includes(next))return;
  const request=++termRequest;
  const fields=[els.termSelect,els.mobileTermSelect];
  const table=byId("timetable");
  for (const field of fields)field.value=next;
  if(next===activeTermId) {
    table.removeAttribute("aria-busy");
    return;
  }
  table.setAttribute("aria-busy","true");
  try {
    await loadTerm(next);
  } catch {
    if(request===termRequest) {
      for(const field of fields)field.value=activeTermId;
      table.removeAttribute("aria-busy");
      showToast("학기 자료를 불러오지 못했습니다. 다시 선택해 주세요.");
    }
    return;
  }
  if(request!==termRequest)return;
  persistScheduleState();
  viewingShare=false;
  indexTerm(next);
  restoreDraft();
  const url=new URL(location.href);
  for (const key of ["s","c"]) url.searchParams.delete(key);
  url.searchParams.set(termParamName,next);
  // No document navigation: cached HTML for an older ?t= URL cannot replace the running UI.
  try { history.replaceState(history.state,"",url); } catch {}
  try { sessionStorage.setItem("snuActiveTerm",next); } catch {}
  for (const field of [els.courseSearch,els.department,els.professorSearch])field.value="";
  for (const input of document.querySelectorAll(".filterGrid input, #fitsSchedule"))input.checked=input.defaultChecked;
  refreshTermOptions();
  resetCourseFlash();
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  closeLoadScheduleModal();
  closeSaveNameModal();
  clearTimeout(toastTimer);
  els.toast.hidden=true;
  els.courseResults.scrollTop=els.selectedCourses.scrollTop=table.scrollTop=table.parentElement.scrollTop=0;
  byId("meetingInfo").hidden=true;
  applyFilters();
  renderSchedule();
  syncSmallHeader();
  table.removeAttribute("aria-busy");
}

async function requestDurableStorage() {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist();
  } catch {
    // Storage persistence is a browser hint; saving still works without it.
  }
}

function renderThemeButtons() {
  const dark=document.documentElement.dataset.theme==="dark";
  const label=dark?"라이트모드":"다크모드";
  els.themeToggle.setAttribute("aria-pressed",String(dark));
  els.themeToggle.setAttribute("aria-label",label);
  els.themeToggleText.textContent=label;
}

function stableCourseId(row) {
  return [row.courseCode, row.section].map((part) => String(part || "")).join("|");
}

function legacyStableCourseId(row) {
  return [row.category, row.courseCode, row.section].map((part) => String(part || "")).join("|");
}

function shareCourseIdentity(row) {
  const code = compactNormalize(row.courseCode);
  const section = compactNormalize(row.section);
  // Keep share hashes tied to official course/section IDs, not row order, so data refreshes do not scramble links.
  if (code || section) return `course:${code}|section:${section}`;
  return [
    "fallback",
    compactNormalize(row.category),
    compactNormalize(row.courseName),
    compactNormalize(row.professor),
    compactNormalize(row.schedule),
  ].join("|");
}

function hashString64(value) {
  let hash = 0xcbf29ce484222325n;
  for (const character of String(value)) {
    hash ^= BigInt(character.codePointAt(0));
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(36).padStart(13, "0");
}

function courseShareHash(row) {
  return hashString64(shareCourseIdentity(row));
}

function uniqueValidKeys(keys) {
  const seen = new Set();
  return keys.filter((key) => {
    if (!rowByKey.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function keyFromStableId(id) {
  const value = String(id || "");
  const directKey = rowKeyByStableId.get(value);
  if (directKey) return directKey;
  const parts = value.split("|");
  if (parts.length >= 3) return rowKeyByStableId.get(parts.slice(-2).join("|")) || "";
  return "";
}

function keysFromStableIds(ids) {
  return uniqueValidKeys(ids.map(keyFromStableId).filter(Boolean));
}

function keysFromShareHashes(hashes) {
  return uniqueValidKeys(hashes.map((hash) => rowKeyByShareHash.get(hash)).filter(Boolean));
}

function uniqueShareHashesForKeys(keys) {
  return Array.from(new Set(uniqueValidKeys(keys).map((key) => courseShareHash(rowByKey.get(key)))));
}

function loadSavedSchedules() {
  try {
    const parsed = JSON.parse(localStorage.getItem(savedSchedulesStorageKey) || "null");
    const items = Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : [];
    return {
      activeId: typeof parsed?.activeId === "string" ? parsed.activeId : "",
      items: items
        .filter((item) => item && typeof item.id === "string")
        .map((item) => ({
          id: item.id,
          name: String(item.name || "내 시간표"),
          updatedAt: item.updatedAt || "",
          selectedShareHashes: parseShareHashList(Array.isArray(item.selectedShareHashes) ? item.selectedShareHashes.join(".") : item.selectedShareHashes),
          selectedStableIds: Array.isArray(item.selectedStableIds) ? item.selectedStableIds.filter(Boolean) : [],
          selectedKeys: Array.isArray(item.selectedKeys) ? item.selectedKeys.filter(Boolean) : [],
        })),
    };
  } catch {
    return { activeId: "", items: [] };
  }
}

function saveSavedSchedules() {
  try {
    savedSchedules.activeId = activeSavedId;
    localStorage.setItem(savedSchedulesStorageKey, JSON.stringify(savedSchedules));
    renderMobileLibrary();
    return true;
  } catch {
    savedSchedules=loadSavedSchedules();
    activeSavedId=loadActiveSavedId();
    updateDocumentState();
    renderMobileLibrary();
    showToast("저장하지 못했습니다. 브라우저의 저장 공간과 설정을 확인하세요.");
    return false;
  }
}

function loadActiveSavedId() {
  try {
    const parsed = JSON.parse(localStorage.getItem(scheduleStorageKey) || "null");
    const candidate = typeof parsed?.activeSavedId === "string" ? parsed.activeSavedId : savedSchedules.activeId;
    return savedSchedules.items.some((item) => item.id === candidate) ? candidate : "";
  } catch {
    return savedSchedules.items.some((item) => item.id === savedSchedules.activeId) ? savedSchedules.activeId : "";
  }
}

function keysFromSavedSchedule(schedule) {
  return uniqueValidKeys([
    ...keysFromStableIds(schedule?.selectedStableIds || []),
    ...uniqueValidKeys(schedule?.selectedKeys || []),
    ...keysFromShareHashes(schedule?.selectedShareHashes || []),
  ]);
}

function createScheduleRecord(name, keys = selectedKeys) {
  const validKeys = uniqueValidKeys(keys);
  return {
    id: `tt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: String(name || "내 시간표").trim() || "내 시간표",
    updatedAt: new Date().toISOString(),
    termId: activeTermId,
    selectedShareHashes: uniqueShareHashesForKeys(validKeys),
    selectedStableIds: validKeys.map((key) => stableCourseId(rowByKey.get(key))),
    selectedKeys: validKeys,
  };
}

function selectedSignature(keys = selectedKeys) {
  return uniqueShareHashesForKeys(keys).slice().sort().join(".");
}

function savedScheduleSignature(schedule) {
  return parseShareHashList((schedule?.selectedShareHashes || []).join(".")).slice().sort().join(".");
}

function currentSavedSchedule() {
  return savedSchedules.items.find((item) => item.id === activeSavedId) || null;
}

function isDocumentDirty() {
  const saved = currentSavedSchedule();
  if (!saved) return selectedKeys.length > 0;
  return selectedSignature() !== savedScheduleSignature(saved);
}

function scheduleStatsForKeys(keys) {
  const validKeys = uniqueValidKeys(keys);
  const credits = validKeys.reduce((sum, key) => sum + (Number.parseFloat(rowByKey.get(key)?.credits) || 0), 0);
  return {
    count: validKeys.length,
    credits: credits.toLocaleString("ko-KR", { maximumFractionDigits: 1 }),
  };
}

function defaultSaveName() {
  const saved = currentSavedSchedule();
  if (!saved) return nextScheduleName();
  let base = `${saved.name} 복사본`;
  const used = new Set(savedSchedules.items.map((item) => item.name));
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base} ${index}`)) index += 1;
  return `${base} ${index}`;
}

function updateDocumentState() {
  const saved = currentSavedSchedule();
  const dirty = isDocumentDirty();
  const name = saved?.name || (viewingShare ? "공유 시간표" : "제목 없음");
  if (els.documentName) {
    els.documentName.textContent = name;
    els.documentName.title = name;
  }
  if (els.documentStatus) {
    els.documentStatus.textContent = saved ? dirty ? "수정됨" : "저장됨" : "저장 안 됨";
    els.documentStatus.classList.toggle("saved", Boolean(saved && !dirty));
    els.documentStatus.classList.toggle("dirty", Boolean(!saved || dirty));
  }
}

function parseShareHashList(value) {
  return String(value || "")
    .split(/[.,~\s]+/)
    .map((token) => token.trim().toLowerCase())
    .filter((token) => /^[0-9a-z]+$/.test(token));
}

function readShareHashesFromLocation() {
  try {
    const url = new URL(window.location.href);
    return parseShareHashList(url.searchParams.get(shareParamName));
  } catch {
    return [];
  }
}

function removeShareParamsFromUrl() {
  if (!window.history?.replaceState) return;
  const url=new URL(location.href);
  for (const param of ["s","c"]) url.searchParams.delete(param);
  try { window.history.replaceState(null,document.title,url); } catch {}
}

function loadSelectedKeys() {
  try {
    const parsed = JSON.parse(localStorage.getItem(scheduleStorageKey) || "null");
    if (Array.isArray(parsed?.selectedKeys) && parsed.selectedKeys.length===0) return [];
    const storedKeys = keysFromSavedSchedule(parsed);
    if (storedKeys.length) return storedKeys;
    if (Array.isArray(parsed)) {
      const keys = uniqueValidKeys(parsed);
      if (keys.length) return keys;
    }
  } catch {
    return loadLegacySelectedKeys();
  }
  const activeSchedule = savedSchedules.items.find((item) => item.id === activeSavedId);
  if (activeSchedule) {
    const keys = keysFromSavedSchedule(activeSchedule);
    if (keys.length) return keys;
  }
  return loadLegacySelectedKeys();
}

function loadLegacySelectedKeys() {
  try {
    const parsed = JSON.parse(localStorage.getItem(legacyScheduleStorageKey) || "[]");
    return Array.isArray(parsed) ? uniqueValidKeys(parsed.filter((key) => typeof key === "string")) : [];
  } catch {
    return [];
  }
}

function persistScheduleState() {
  if (viewingShare) return;
  const validKeys = uniqueValidKeys(selectedKeys);
  const selectedRow = validKeys.includes(selectedKey) ? rowByKey.get(selectedKey) : null;
  selectedKeys = validKeys;
  const state = {
    version: 2,
    termId: activeTermId,
    term: rawData.meta?.term || rawData.meta?.label || activeTermId,
    updatedAt: new Date().toISOString(),
    selectedKeys: validKeys,
    selectedStableIds: validKeys.map((key) => stableCourseId(rowByKey.get(key))),
    selectedShareHashes: uniqueShareHashesForKeys(validKeys),
    selectedKey: selectedRow ? selectedKey : validKeys[0] || "",
    selectedStableId: selectedRow ? stableCourseId(selectedRow) : "",
    activeSavedId,
  };
  try {
    localStorage.setItem(scheduleStorageKey, JSON.stringify(state));
    localStorage.setItem(legacyScheduleStorageKey, JSON.stringify(validKeys));
  } catch {
    // Private/incognito storage can reject writes; the in-memory schedule still works.
  }
}

function checkedValues(name) {
  return new Set(Array.from(document.querySelectorAll(`input[name="${name}"]:checked`)).map((input) => input.value));
}

function normalize(value) {
  return (value || "").toLocaleLowerCase("ko-KR").trim();
}

function compactNormalize(value) {
  return normalize(value).replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]+/g, "");
}

function orderedCharacterMatch(value, query) {
  const compactValue = compactNormalize(value);
  const compactQuery = compactNormalize(query);
  if (!compactQuery) return { start: 0, span: 0 };

  let fromIndex = 0;
  let startIndex = -1;
  let endIndex = -1;
  for (const character of compactQuery) {
    const foundIndex = compactValue.indexOf(character, fromIndex);
    if (foundIndex === -1) return null;
    if (startIndex === -1) startIndex = foundIndex;
    endIndex = foundIndex;
    fromIndex = foundIndex + character.length;
  }
  return { start: startIndex, span: endIndex - startIndex + 1 };
}

function includesOrderedCharacters(value, query) {
  return Boolean(orderedCharacterMatch(value, query));
}

function includesLooseSpacing(value, query) {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return true;
  const normalizedValue = normalize(value);
  const compactQuery = compactNormalize(normalizedQuery);
  if (normalizedValue.includes(normalizedQuery)) return true;
  if (compactNormalize(value).includes(compactQuery)) return true;
  return false;
}

function professorSearchText(row) {
  return row.professor || "교수 미정 교수미지정 담당교수 미정";
}

function matchesCourseQuery(row, query) {
  return Number.isFinite(courseSearchScore(row, query));
}

function courseSearchScore(row, query) {
  const normalizedQuery = normalize(query);
  const compactQuery = compactNormalize(normalizedQuery);
  if (!compactQuery) return 0;

  const compactName = compactNormalize(row.courseName);
  const compactCode = compactNormalize(row.courseCode);
  if (englishLectureQueries.has(compactQuery)) return row.isEnglishLecture ? 1 : Number.POSITIVE_INFINITY;
  if (compactName === compactQuery) return 0;
  if (compactName.startsWith(compactQuery)) return 10 + compactName.length - compactQuery.length;

  const nameIndex = compactName.indexOf(compactQuery);
  if (nameIndex !== -1) return 30 + nameIndex + compactName.length / 100;
  if (strictCompactQueries.has(compactQuery) && !compactNormalize(row.professor).includes(compactQuery)) return Number.POSITIVE_INFINITY;

  if(window.SNU_PROFESSOR_SEARCH.initialMatch(row.courseName,query))return 90;
  const orderedMatch = orderedCharacterMatch(row.courseName, normalizedQuery);
  if (orderedMatch) return 100 + orderedMatch.start * 4 + orderedMatch.span + compactName.length / 100;

  const codeIndex = compactCode.indexOf(compactQuery);
  if (codeIndex !== -1) return 1000 + codeIndex + compactCode.length / 100;
  if (compactNormalize(row.professor).includes(compactQuery)) return 500;
  if (compactNormalize(row.courseCode+row.section).includes(compactQuery)) return 1100;
  return Number.POSITIVE_INFINITY;
}

function selectedValue(name) {
  return document.querySelector(`input[name="${name}"]:checked`)?.value || "";
}

function matchesDays(row, days, mode) {
  if (!days.size) return true;
  if (mode === "exact") {
    if (row.dayList.length !== days.size) return false;
    return row.dayList.every((day) => days.has(day));
  }
  return row.dayList.some((day) => days.has(day));
}

function matchesTime(row, start, end) {
  if (!start && !end) return true;
  const time = firstTimeForFilter(row);
  if (!time) return false;
  if (start && time < start) return false;
  if (end && time > end) return false;
  return true;
}

function matchesTimeStatus(row, status) {
  if (!status) return true;
  return status === "none" ? !row.schedule : row.timeStatus === status;
}

function firstTimeForFilter(row) {
  return row.earliestStart || periodsByKey.get(row.key)?.[0]?.time || (row.timeSlots || "").match(/\d\d:\d\d/g)?.sort()[0] || "";
}

function applyFilters() {
  const categories = checkedValues("category");
  const grades = checkedValues("grade");
  const majors = checkedValues("major");
  const days = checkedValues("day");
  const dayMode = selectedValue("dayMode") || "include";
  const courseQuery = els.courseSearch.value;
  const professorQuery = els.professorSearch.value;
  const department = normalize(els.department.value);
  const start = els.startTime.value;
  const end = els.endTime.value;
  const timeStatus = els.timeStatus.value;

  const englishOnly=byId("englishOnly").checked;
  const freeOnly=smallScreen.matches && byId("fitsSchedule").checked && selectedKeys.length>0;
  const taken=freeOnly ? selectedRows().flatMap(parseBlocks) : [];
  visibleRows = rows.filter((row) => {
    if(englishOnly && !row.isEnglishLecture)return false;
    if(freeOnly){
      if(selectedKeys.includes(row.key))return false;
      const times=parseBlocks(row);
      if(!times.length || times.some(b=>!dayLabels.includes(b.day) || taken.some(other=>other.day===b.day && other.start<b.end && b.start<other.end))) return false;
    }
    if (!categories.has(row.category)) return false;
    if (!grades.has(row.grade)) return false;
    if (!majors.has(row.majorBinary)) return false;
    if (department && !includesLooseSpacing(row.department, department)) return false;
    if (!matchesDays(row, days, dayMode)) return false;
    if (!matchesTime(row, start, end)) return false;
    if (!matchesTimeStatus(row, timeStatus)) return false;
    if (!matchesCourseQuery(row, courseQuery)) return false;
    if (!includesLooseSpacing(professorSearchText(row), professorQuery)) return false;
    return true;
  });

  if (normalize(courseQuery)) {
    visibleRows.sort((left, right) => {
      const scoreDelta = courseSearchScore(left, courseQuery) - courseSearchScore(right, courseQuery);
      return scoreDelta || (rowOrder.get(left.key) ?? 0) - (rowOrder.get(right.key) ?? 0);
    });
  }

  if (!visibleRows.some((row) => row.key === selectedKey)) {
    selectedKey = visibleRows[0]?.key || selectedKeys[0] || "";
  }

  renderResults();
  selectCourse(rowByKey.get(selectedKey));
}

function renderAll() {
  if (byId("fitsSchedule").checked)applyFilters();
  else renderResults();
  renderSchedule();
  renderDetail(rowByKey.get(selectedKey));
}

function labelNode(tag,cl,text) {
  const node=document.createElement(tag);
  node.className=cl;
  node.textContent=text;
  return node;
}

function listTime(row) {
  if(row.schedule || estimateFor(row)) return readableTimes(row);
  return row.timeSlots ? "교시 "+row.timeSlots : "";
}

function selectCourse(row) {
  if(!row){renderDetail();return;}
  selectedKey=row.key;
  for(const article of document.querySelectorAll(".courseCard,.selectedCard")) {
    article.querySelector(".rowInfo")?.setAttribute("aria-current",String(article.dataset.course===row.key));
  }
  renderDetail(row);
}

// The status sits outside the truncated text so a long time never hides it.
function timeLine(row,cl,text) {
  const line=labelNode("span","timeLine","");
  line.append(labelNode("span",cl,text));
  const status=timeStatusLabel(row);
  if(status)line.append(labelNode("span","timeStatus "+row.timeStatus,status));
  return line;
}

function rowInfo(row,selectedList) {
  const button=document.createElement("button");
  button.type="button";button.className="rowInfo";
  button.setAttribute("aria-current",String(row.key===selectedKey));
  const heading=labelNode("span","courseTitleLine","");
  heading.append(labelNode("strong","rowCourse",row.courseName));
  if (row.isEnglishLecture) heading.append(englishIndicator());
  const prof=publicLabel(row.professor);
  const schedule=listTime(row) || "시간 미정";
  const code=[row.courseCode,row.section].join("-");
  const instructor=[prof,commonRoom(row)].filter(Boolean).join(" · ");
  const meta=[instructor,row.department].filter(Boolean).join(" · ");
  button.title=[row.courseName,code,prof,row.department,...meetingSummary(row),timeStatusLabel(row)].filter(Boolean).join(" · ");
  button.setAttribute("aria-label",row.courseName+" "+row.section+" 강의 상세");
  if(selectedList) {
    if (instructor) heading.append(labelNode("span","chosenProf",instructor));
    button.append(heading);
    button.append(timeLine(row,"chosenTimes",schedule||code));
  } else {
    heading.append(labelNode("span","sectionId",row.section+"분반"));
    button.append(heading);
    const line=labelNode("span","courseMeta",[meta,row.credits?row.credits+"학점":""].filter(Boolean).join(" · "));
    button.append(line);
    button.append(timeLine(row,"courseTime",schedule));
  }
  button.addEventListener("click",()=>{
    selectCourse(row);
    flashCourse(row.key);
    if (smallScreen.matches) showDetailSheet(row);
  });
  return button;
}

let lastWindowStart=-1;
let lastWindowEnd=-1;
let pendingWindow=0;

function queueWindowUpdate(){
  if (pendingWindow) return;
  pendingWindow=requestAnimationFrame(()=>{
    pendingWindow=0;
    paintResults(false);
  });
}

function renderResults() {
  const count=visibleRows.length.toLocaleString("ko-KR");
  els.visibleCount.hidden=visibleRows.length===rows.length;
  els.visibleCount.textContent=count+"개";
  document.getElementById("showResults").textContent="검색 결과 "+count+"개 보기";
  refreshFilterState();
  paintResults(true);
}

function paintResults(force) {
  const list=els.courseResults;
  const height=parseFloat(getComputedStyle(list).getPropertyValue("--course-row-height")) || 80;
  const limit=visibleRows.length;
  const scroll=Math.min(list.scrollTop,Math.max(0,limit*height-list.clientHeight));
  const start=Math.max(0,Math.floor(scroll/height)-8);
  const end=Math.min(limit,Math.ceil((scroll+list.clientHeight)/height)+8);
  if(!force && lastWindowStart===start && lastWindowEnd===end)return;
  lastWindowStart=start;lastWindowEnd=end;
  clearCoursePreview();
  const shown=visibleRows.slice(start,end);
  const active=document.activeElement;
  const focused=active?.closest(".courseCard")?.dataset.course;
  const focusAction=active?.classList.contains("addButton");
  const spacer=n=>{
    const node=document.createElement("div");
    node.setAttribute("aria-hidden","true");
    node.style.height=(n*height)+"px";
    return node;
  };
  const frag=document.createDocumentFragment();
  if(start)frag.append(spacer(start));
  let index=start;
  for(const row of shown) {
    const card=document.createElement("article");
    card.setAttribute("role","listitem");
    card.setAttribute("aria-posinset",String(++index));
    card.setAttribute("aria-setsize",String(limit));
    card.className="courseCard"+(row.key===flashedKey?" flashed":"");
    card.dataset.course=row.key;
    card.addEventListener("mouseenter",()=>{ if(matchMedia("(hover:hover)").matches) previewCourse(row); });
    card.addEventListener("mouseleave",clearCoursePreview);
    card.addEventListener("focusin",()=>previewCourse(row));
    card.addEventListener("focusout",clearCoursePreview);
    const info=rowInfo(row,false);
    const added=selectedKeys.includes(row.key);
    const action=labelNode("button", "addButton"+(added?" isRemove":""),added?"삭제":"추가");
    action.type="button";
    action.setAttribute("aria-label",row.courseName+" "+row.section+"분반 "+action.textContent);
    action.addEventListener("click",()=>{
      flashCourse(row.key);
      if(added)removeCourse(row.key);
      else addCourse(row.key);
    });
    card.append(info,action);
    frag.append(card);
  }
  if (!shown.length) {
    const empty=labelNode("div","noCourses","");
    empty.append(labelNode("strong","","검색 결과가 없습니다"),labelNode("p","","과목명이나 검색 조건을 바꿔 보세요."));
    frag.append(empty);
  }
  if(end<limit)frag.append(spacer(limit-end));
  list.replaceChildren(frag);
  list.scrollTop=scroll;
  if(focused) {
    const row=[...list.querySelectorAll(".courseCard")].find(r=>r.dataset.course===focused);
    row?.querySelector(focusAction?".addButton":".rowInfo")?.focus({preventScroll:true});
  }
}

function addCourse(key) {
  if (!selectedKeys.includes(key)) {
    startEditing();
    selectedKeys.push(key);
    selectedKey = key;
    persistScheduleState();
    renderAll();
  }
}

function removeCourse(key) {
  startEditing();
  selectedKeys = selectedKeys.filter((item) => item !== key);
  if (selectedKey === key) selectedKey = selectedKeys[0] || visibleRows[0]?.key || "";
  persistScheduleState();
  renderAll();
}

function showToast(message) {
  if (!els.toast) return;
  window.clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.hidden = false;
  toastTimer = window.setTimeout(() => {
    els.toast.hidden = true;
  }, 2200);
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const input = document.createElement("textarea");
    input.value = value;
    input.setAttribute("readonly", "");
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.append(input);
    input.select();
    const copied = document.execCommand("copy");
    input.remove();
    return copied;
  }
}

function buildShareUrl() {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  const hashes = uniqueShareHashesForKeys(selectedKeys);
  url.searchParams.set(termParamName, activeTermId);
  url.searchParams.set(shareParamName, hashes.join("."));
  url.searchParams.set("c",shareChecksum(activeTermId,hashes));
  return url.toString();
}

async function shareCurrentSchedule() {
  if (!selectedKeys.length) {
    showToast("공유할 과목이 없습니다.");
    return;
  }
  if (smallScreen.matches && navigator.share && location.protocol==="https:") {
    try { await navigator.share({title:document.title,url:buildShareUrl()});return; }
    catch (err) {if(err.name==="AbortError")return;}
  }
  const copied = await copyText(buildShareUrl());
  const stats = scheduleStatsForKeys(selectedKeys);
  showToast(copied ? `${rawData.meta.label} · ${stats.credits}학점 시간표 링크를 복사했습니다.` : "URL 복사에 실패했습니다.");
}

function nextScheduleName() {
  const used = new Set(savedSchedules.items.map((item) => item.name));
  let index = savedSchedules.items.length + 1;
  let name = `내 시간표 ${index}`;
  while (used.has(name)) {
    index += 1;
    name = `내 시간표 ${index}`;
  }
  return name;
}

function saveCurrentSchedule() {
  const existingIndex = savedSchedules.items.findIndex((item) => item.id === activeSavedId);
  if (existingIndex === -1) {
    openSaveNameModal("save");
    return;
  }

  const previous = savedSchedules.items[existingIndex];
  savedSchedules.items[existingIndex] = {
    ...createScheduleRecord(previous.name),
    id: previous.id,
  };
  activeSavedId = previous.id;
  if(!saveSavedSchedules())return;
  persistScheduleState();
  renderSchedule();
  updateDocumentState();
  showToast("시간표를 저장했습니다.");
}

function saveCurrentScheduleAs() {
  openSaveNameModal("save-as");
}

function openSaveNameModal(mode) {
  pendingSaveMode = mode;
  pendingRenameId = "";
  const isFirstSave = mode === "save";
  els.saveNameTitle.textContent = isFirstSave ? "시간표 저장" : "다른 이름으로 저장";
  els.confirmSaveName.textContent = "저장";
  els.scheduleNameInput.value = isFirstSave ? nextScheduleName() : defaultSaveName();
  els.saveNameModal.hidden = false;
  window.requestAnimationFrame(() => {
    els.scheduleNameInput.focus();
    els.scheduleNameInput.select();
  });
}

function closeSaveNameModal() {
  els.saveNameModal.hidden = true;
}

function confirmNamedSave() {
  const name = els.scheduleNameInput.value.trim();
  if (!name) {
    showToast("시간표 이름을 입력해주세요.");
    return;
  }
  if (pendingSaveMode === "rename") {
    renameSavedSchedule(pendingRenameId, name);
    return;
  }
  startEditing();
  const record = createScheduleRecord(name);
  savedSchedules.items.unshift(record);
  activeSavedId = record.id;
  if(!saveSavedSchedules())return;
  persistScheduleState();
  closeSaveNameModal();
  renderSchedule();
  updateDocumentState();
  showToast(pendingSaveMode === "save" ? "시간표를 저장했습니다." : "다른 이름으로 저장했습니다.");
}

function confirmDiscardIfDirty() {
  if (viewingShare || !isDocumentDirty()) return true;
  return window.confirm("저장되지 않은 변경사항이 있습니다. 계속할까요?");
}

function createNewSchedule() {
  if (!confirmDiscardIfDirty()) return;
  startEditing();
  selectedKeys = [];
  selectedKey = visibleRows[0]?.key || "";
  activeSavedId = "";
  persistScheduleState();
  renderAll();
  if(smallScreen.matches)displayPanel("week");
  showToast("새 시간표를 만들었습니다.");
}

function formatSavedAt(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

// Accept share parameters, never navigate to a pasted host or pathname.
function openSharedTimetable(event) {
  event.preventDefault();
  const field=byId("pastedSchedule");
  const error=byId("linkError");
  const reject=message=>{ error.hidden=false; error.textContent=message; field.focus(); };
  let source;
  try { source=new URL(field.value.trim()); }
  catch { return reject("복사한 시간표 링크 전체를 붙여넣어 주세요."); }
  const thisPage=new URL(location.href);
  const path=new URL("./",thisPage);
  const local=source.origin===thisPage.origin && source.protocol===thisPage.protocol &&
    source.pathname.startsWith(path.pathname) &&
    ["","index.html"].includes(source.pathname.slice(path.pathname.length));
  const official=source.origin==="https://suhan-dev.github.io" && /^\/snu-course-times\/(index\.html)?$/.test(source.pathname);
  if (!local&&!official) return reject("서울대 시간표에서 복사한 링크를 입력해 주세요.");
  const params=source.searchParams;
  const hashes=parseShareHashList(params.get("s"));
  const term=params.get("t") || "2026-2";
  const check=params.get("c");
  if(!termOrder.includes(term)|| !hashes.length || ["t","s","c"].some(k=>params.getAll(k).length>1) ||
    hashes.some(h=>!/^[0-9a-z]{13}$/.test(h)) ||
    (check!==null&&(!params.get("t")||params.get("s")!==hashes.join(".")||check!==shareChecksum(term,hashes)))) {
    return reject("학기나 과목 정보가 올바르지 않습니다. 링크를 다시 복사해 주세요.");
  }
  if(term===activeTermId&&!keysFromShareHashes(hashes).length)return reject("이 학기에서 해당 강의를 찾을 수 없습니다.");
  thisPage.search="";thisPage.hash="";
  thisPage.searchParams.set("t",term);
  thisPage.searchParams.set("s",hashes.join("."));
  if(check!==null)thisPage.searchParams.set("c",check);
  error.hidden=true;
  if(thisPage.href===location.href) { closeLoadScheduleModal();if(smallScreen.matches)displayPanel("week");return; }
  location.assign(thisPage.href);
}

function openLoadScheduleModal() {
  byId("linkError").hidden=true;
  byId("pastedSchedule").value="";
  if(!smallScreen.matches)renderSavedScheduleList();
  els.loadModal.hidden = false;
  byId("pastedSchedule").focus({preventScroll:true});
}

function closeLoadScheduleModal() {
  els.loadModal.hidden = true;
}

function renderSavedScheduleList() {
  if (!savedSchedules.items.length) {
    const empty = document.createElement("p");
    empty.className = "savedEmpty";
    empty.textContent = "저장된 시간표가 없습니다.";
    els.savedScheduleList.replaceChildren(empty);
    return;
  }

  const frag = document.createDocumentFragment();
  savedSchedules.items.forEach((schedule) => {
    const item = document.createElement("article");
    item.className = `savedScheduleItem${schedule.id === activeSavedId ? " active" : ""}`;
    const info = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = schedule.name;
    const keys = keysFromSavedSchedule(schedule);
    const stats = scheduleStatsForKeys(keys);
    const meta = document.createElement("p");
    meta.textContent = `${stats.count}과목 · ${stats.credits}학점`;
    info.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "savedScheduleActions";
    const load = document.createElement("button");
    load.type = "button";
    load.className = "ghostButton smallButton";
    load.textContent = "불러오기";
    load.addEventListener("click", () => loadSavedSchedule(schedule.id));
    const rename = document.createElement("button");
    rename.type = "button";
    rename.className = "ghostButton smallButton";
    rename.textContent = "이름 변경";
    rename.addEventListener("click", () => openRenameScheduleModal(schedule.id));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "ghostButton smallButton dangerButton";
    remove.textContent = "삭제";
    remove.setAttribute("aria-label",schedule.name+" 삭제");
    remove.addEventListener("click", () => deleteSavedSchedule(schedule.id));
    actions.append(load, rename, remove);
    item.append(info, actions);
    frag.append(item);
  });
  els.savedScheduleList.replaceChildren(frag);
}

function openRenameScheduleModal(id) {
  const schedule = savedSchedules.items.find((item) => item.id === id);
  if (!schedule) return;
  pendingSaveMode = "rename";
  pendingRenameId = id;
  closeLoadScheduleModal();
  els.saveNameTitle.textContent = "시간표 이름 변경";
  els.confirmSaveName.textContent = "변경";
  els.scheduleNameInput.value = schedule.name;
  els.saveNameModal.hidden = false;
  window.requestAnimationFrame(() => {
    els.scheduleNameInput.focus();
    els.scheduleNameInput.select();
  });
}

function renameSavedSchedule(id, name) {
  const schedule = savedSchedules.items.find((item) => item.id === id);
  if (!schedule) return;
  schedule.name = name;
  schedule.updatedAt = new Date().toISOString();
  if(!saveSavedSchedules())return;
  closeSaveNameModal();
  pendingRenameId = "";
  if (activeSavedId === id) updateDocumentState();
  if(!smallScreen.matches)openLoadScheduleModal();
  showToast("시간표 이름을 변경했습니다.");
}

function loadSavedSchedule(id) {
  if (!confirmDiscardIfDirty()) return;
  const schedule = savedSchedules.items.find((item) => item.id === id);
  if (!schedule) return;
  startEditing();
  selectedKeys = keysFromSavedSchedule(schedule);
  selectedKey = selectedKeys[0] || visibleRows[0]?.key || "";
  activeSavedId = schedule.id;
  if(!saveSavedSchedules())return;
  persistScheduleState();
  closeLoadScheduleModal();
  renderAll();
  if(smallScreen.matches)displayPanel("week");
  showToast("저장된 시간표를 불러왔습니다.");
}

function deleteSavedSchedule(id) {
  const schedule = savedSchedules.items.find((item) => item.id === id);
  if (!schedule || !window.confirm(`'${schedule.name}' 시간표를 삭제할까요?`)) return;
  savedSchedules.items = savedSchedules.items.filter((item) => item.id !== id);
  if (activeSavedId === id) activeSavedId = "";
  if(!saveSavedSchedules())return;
  persistScheduleState();
  if(!smallScreen.matches)renderSavedScheduleList();
  renderSchedule();
  updateDocumentState();
}

function parseMinute(value) {
  const match = /(\d{2}):(\d{2})/.exec(value || "");
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatHour(minute) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:00`;
}

function currentPixelsPerMinute() {
  const timelineHeight = els.dayColumns?.getBoundingClientRect().height || els.timeAxis?.getBoundingClientRect().height || 0;
  const minutes = endMinute - startMinute;
  const pixelsPerMinute = timelineHeight > 0 ? timelineHeight / minutes : fallbackPixelsPerMinute;
  document.documentElement.style.setProperty("--minute-px", `${pixelsPerMinute}px`);
  return pixelsPerMinute;
}

function parseBlocks(row) {
  const blocks = [];
  const source = row.schedule || estimateFor(row)?.schedule || "";
  const pattern = /([월화수목금토])\(([^)]+)\)/g;
  let match;
  while ((match = pattern.exec(source))) {
    const day = match[1];
    const ranges = match[2].split(";").map((part) => part.trim());
    ranges.forEach((range) => {
      const rangeMatch = /(\d{2}:\d{2})~(\d{2}:\d{2})/.exec(range);
      if (!rangeMatch) return;
      const start = parseMinute(rangeMatch[1]);
      const end = parseMinute(rangeMatch[2]);
      if (start == null || end == null) return;
      blocks.push({ day, start, end, label: `${rangeMatch[1]}~${rangeMatch[2]}` });
    });
  }
  return blocks;
}

function parsePublishedPeriods(row) {
  if (row.schedule || estimateFor(row) || !row.timeSlots) return [];
  const periods = new Map();
  for (const token of row.timeSlots.split(",")) {
    const match = /^([월화수목금토])\s+([01]\d|2[0-3]):([0-5]\d)$/.exec(token.trim());
    if (!match) continue;
    const [, day, hour, minute] = match;
    const time = `${hour}:${minute}`;
    const at = parseMinute(time);
    if (at >= startMinute && at < endMinute) periods.set(`${day} ${time}`, { day, time, at });
  }
  return [...periods.values()].sort((left, right) => left.at - right.at);
}

function selectedRows() {
  return selectedKeys.map((key) => rowByKey.get(key)).filter(Boolean);
}

function buildTimeAxis() {
  const pixelsPerMinute = currentPixelsPerMinute();
  const frag = document.createDocumentFragment();
  for (let minute = startMinute; minute <= endMinute; minute += 60) {
    const label = document.createElement("div");
    label.className = "timeLabel";
    label.style.top = `${(minute - startMinute) * pixelsPerMinute}px`;
    label.textContent=smallScreen.matches?String(minute/60):formatHour(minute);
    label.setAttribute("aria-label",formatHour(minute));
    frag.append(label);
  }
  els.timeAxis.replaceChildren(frag);
}

function showScheduleCourse(row) {
  flashCourse(row.key);
  selectCourse(row);
}

function renderSelectedList(items, conflicts) {
  const credits=items.reduce((sum,row)=>sum+(Number.parseFloat(row.credits)||0),0);
  els.selectedCount.textContent=items.length.toLocaleString("ko-KR");
  els.creditCount.textContent=credits.toLocaleString("ko-KR",{maximumFractionDigits:1});
  els.conflictCount.textContent=String(conflicts.size);
  els.selectedNote.textContent=items.length ? items.length+"과목 · "+els.creditCount.textContent+"학점" : "";
  els.conflictBanner.hidden=!conflicts.size;
  updateDocumentState();
  syncSmallHeader();
  renderMobileLibrary();
  const list=document.createDocumentFragment();
  items.forEach((row,index)=>{
    const card=document.createElement("article");
    card.className="selectedCard"+(row.key===flashedKey?" flashed":"");
    card.dataset.course=row.key;
    const color=colorPalette[index%colorPalette.length];
    card.style.setProperty("--course-dot",color);
    const info=rowInfo(row,true);
    const remove=labelNode("button","removeButton","삭제");
    remove.type="button";
    remove.setAttribute("aria-label",row.courseName+" 삭제");
    remove.addEventListener("click",()=>removeCourse(row.key));
    card.append(info,remove);list.append(card);
  });
  const scroll=els.selectedCourses.scrollTop;
  els.selectedCourses.replaceChildren(list);
  els.selectedCourses.scrollTop=scroll;
}

function englishIndicator() {
  const span = document.createElement("span");
  span.className = "miniBadge englishBadge";
  span.title="영어 강의";
  span.setAttribute("aria-label","영어 강의");
  span.textContent = "영강";
  span.title = "영어강의";
  return span;
}

function filteredFlags(row) {
  return (row.flags || "")
    .split(",")
    .map((flag) => flag.trim())
    .filter((flag) => flag && flag !== "영어강의" && flag !== "외국어강의")
    .join(", ");
}

function renderDetail(row) {
  const code=document.querySelector("#detailCode");
  const panel=document.querySelector(".detailPanel");
  panel.scrollTop=0;
  els.detailTitle.replaceChildren();
  els.detailList.replaceChildren();
  code.textContent="";
  if (!row) {
    els.detailTitle.textContent="과목을 선택하세요";
    return;
  }
  code.textContent=row.courseCode+"-"+row.section;
  els.detailTitle.append(labelNode("span","detailName",row.courseName));
  if(row.isEnglishLecture)els.detailTitle.append(englishIndicator());
  if(row.credits)els.detailTitle.append(labelNode("span","detailCredit",row.credits+"학점"));
  const entries=[];
  function add(label,value) {
    if(!value)return;
    entries.push(labelNode("dt","",label),labelNode("dd","",value));
  }
  const instructor=[publicLabel(row.professor),row.department].filter(Boolean).join(" · ");
  add("담당",instructor);
  const meetings=meetingSummary(row);
  if (meetings.length) add("수업",meetings.join("\n"));
  else {
    if(row.timeSlots)add("교시",row.timeSlots);
    else add("수업","시간 미정");
    add("강의실",roomNames(row.lectureRoom).join(", "));
  }
  add("시간 공개",timeStatusLabel(row));
  const classification=[...new Set([row.category,row.grade,row.majorStatus].filter(x=>x&&x!=="미지정"))].join(" · ");
  add("구분",classification);
  add("신청 / 정원",row.enrollmentCapacity);
  const notes=[
    ["수강 제한",row.registrationRestriction],["수강반",row.registrationTargets],
    ["비고",row.isEnglishLecture ? (row.registrationNote||"").replace(/^\s*ⓔ\s*$/,"") : row.registrationNote],["특이사항",filteredFlags(row)]
  ].filter(([,text])=>text);
  for (const [label,text] of notes) add(label,text);
  const inference=estimateFor(row);
  const information=[];
  if (inference) {
    const source=inference.source.split(", ").map(s=>s==="교시·학점"?"교시와 학점":s.replace("-","년 ")+"학기 동일 과목").join(", ");
    information.push("정확한 수업 시간은 아직 공개되지 않았습니다. "+source+" 기준으로 종료 시각을 계산했습니다.");
    if(row.timeSlots) information.push("수강편람 교시 · "+row.timeSlots);
  } else {
    if(timeStatusLabel(row)) information.push(timeStatusNote[row.timeStatus]);
    if(row.scheduleSource) information.push(row.scheduleSource);
    if(row.roomSource && row.roomSource!==row.scheduleSource)information.push(row.roomSource);
  }
  if (information.length) {
    const details=document.createElement("details");
    details.append(labelNode("summary","","시간 정보"));
    for (const text of information) details.append(labelNode("p","",text));
    const value=document.createElement("dd");
    value.className="timeOrigin";value.append(details);
    entries.push(labelNode("dt","srOnly","시간 정보"),value);
  }
  els.detailList.replaceChildren(...entries);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function downloadTimetableImage() {
  const items = selectedRows();
  const scale = 2;
  const width = 2400;
  const {meetings,conflicts,unplaced}=arrangeMeetings(items);
  const height = 1600 + Math.ceil(unplaced.length/3)*42;
  const canvas = document.createElement("canvas");
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  const dark=document.documentElement.dataset.theme==="dark";
  ctx.fillStyle = dark?"#1c1d20":"#ffffff";
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = dark?"#f1f2f4":"#1c1c1e";
  ctx.font = "800 54px system-ui, -apple-system, sans-serif";
  ctx.fillText(`${rawData.meta?.label || rawData.meta?.term || activeTermId} 수강 계획`, 72, 92);
  ctx.fillStyle = dark?"#bfc1c8":"#656568";
  ctx.font = "700 24px system-ui, -apple-system, sans-serif";
  const overlapCount=conflicts.size;
  const summary=[`과목 ${items.length}개`,`${els.creditCount.textContent}학점`];
  if(overlapCount)summary.push(`${overlapCount}과목 시간 겹침`);
  ctx.fillText(summary.join(" · "),72,128);

  const tableX = 72;
  const tableY = 176;
  const tableW = width - 144;
  const tableH = 1600 - 236;
  const timeW = 104;
  const headerH = 64;
  const dayW = (tableW - timeW) / dayLabels.length;
  const minuteScale = (tableH - headerH) / (endMinute - startMinute);

  ctx.fillStyle = dark?"#1c1d20":"#ffffff";
  drawRoundedRect(ctx, tableX, tableY, tableW, tableH, 4);
  ctx.fill();
  ctx.strokeStyle = dark?"#3e4146":"#dbdbdd";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = dark?"#202124":"#fafafa";
  ctx.fillRect(tableX + 1, tableY + 1, tableW - 2, headerH);
  ctx.strokeStyle = dark?"#3e4146":"#dbdbdd";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tableX, tableY + headerH);
  ctx.lineTo(tableX + tableW, tableY + headerH);
  ctx.stroke();

  ctx.fillStyle = dark?"#f1f2f4":"#1c1c1e";
  ctx.font = "800 23px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("시간", tableX + timeW / 2, tableY + headerH / 2);
  dayLabels.forEach((day, index) => {
    ctx.fillText(day, tableX + timeW + dayW * index + dayW / 2, tableY + headerH / 2);
  });

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "right";
  ctx.font = "700 21px system-ui, -apple-system, sans-serif";
  for (let minute = startMinute; minute <= endMinute; minute += 60) {
    const y = tableY + headerH + (minute - startMinute) * minuteScale;
    ctx.strokeStyle = dark?"#36383e":"#e5e5e7";
    ctx.beginPath();
    ctx.moveTo(tableX + timeW, y);
    ctx.lineTo(tableX + tableW, y);
    ctx.stroke();
    ctx.fillStyle = dark?"#bfc1c8":"#656568";
    ctx.fillText(formatHour(minute), tableX + timeW - 18, Math.min(tableY + tableH - 12, y + 8));
  }

  ctx.strokeStyle = dark?"#303135":"#e8e8ea";
  for (let index = 0; index <= dayLabels.length; index += 1) {
    const x = tableX + timeW + dayW * index;
    ctx.beginPath();
    ctx.moveTo(x, tableY + headerH);
    ctx.lineTo(x, tableY + tableH);
    ctx.stroke();
  }


  for (const group of meetings) {
    const start=Math.max(startMinute,group.start);
    const x=tableX+timeW+dayW*(dayLabels.indexOf(group.day)+group.lane/group.lanes)+5;
    const w=dayW/group.lanes-10;
    const rowH=(Math.min(group.end,endMinute)-start)*minuteScale;
    const y=tableY+headerH+(start-startMinute)*minuteScale;
    const {row,color}=group.entries[0];
    {
      ctx.save();
      drawRoundedRect(ctx,x,y+2,w,Math.max(1,rowH-4),5);
      ctx.fillStyle=courseTints[color][dark?2:0];ctx.fill();
      if (group.point || row.timeStatus==="preview") {
        ctx.strokeStyle=color;ctx.lineWidth=2;
        ctx.setLineDash([5,3]);
        ctx.stroke();
      }
      ctx.clip();
      ctx.fillStyle=courseTints[color][dark?3:1];ctx.textAlign="center";ctx.textBaseline="middle";
      const title=(group.point?"교시 ":"")+row.courseName;
      const [prof,room]=calendarMeta(row,group);
      const who=[prof,room].filter(Boolean).join(" · ");
      const usable = Math.max(4,w-18);
      ctx.font="650 23px system-ui,sans-serif";
      const fitsName=ctx.measureText(title).width<=usable;
      const together=[title,who].filter(Boolean).join(" · ");
      const compact=rowH<58;
      if (prof && compact) {
        ctx.font="500 17px system-ui,sans-serif";
        const profWidth=ctx.measureText(prof).width;
        const titleWidth=usable-profWidth-8;
        if (titleWidth>=24 && rowH>=24) {
          ctx.textAlign="right";
          ctx.fillText(prof,x+w-9,y+rowH/2);
          ctx.textAlign="left";ctx.font="650 17px system-ui,sans-serif";
          ctx.fillText(title,x+9,y+rowH/2,titleWidth);
        } else ctx.fillText(prof,x+w/2,y+rowH/2,usable);
      } else if (prof) {
        const showRoom=Boolean(room)&&rowH>=76;
        if (!fitsName) ctx.font="650 19px system-ui,sans-serif";
        ctx.fillText(title,x+w/2,y+rowH/2-(showRoom||rowH>=100?25:13),usable);
        ctx.font="500 19px system-ui,sans-serif";
        ctx.fillText(prof,x+w/2,y+rowH/2+(showRoom||rowH>=100?2:13),usable);
        if (showRoom||rowH>=100) {
          ctx.font="500 17px system-ui,sans-serif";
          ctx.fillText(showRoom?room:group.label.replace("~","–"),x+w/2,y+rowH/2+26,usable);
        }
      } else if (!fitsName) {
        const lines=[];
        let line="";
        for (const ch of title) {
          if (line && ctx.measureText(line+ch).width>usable) { lines.push(line);line=""; }
          line+=ch;
        }
        if (line) lines.push(line);
        const limit=Math.max(1,Math.floor((rowH-6)/27));
        const shown=lines.slice(0,limit);
        if (shown.length<lines.length) shown[shown.length-1]+="…";
        shown.forEach((t,i)=>ctx.fillText(t,x+w/2,y+rowH/2+(i-(shown.length-1)/2)*27,usable));
      } else if (compact) {
        ctx.fillText(ctx.measureText(together).width<=usable?together:title,x+w/2,y+rowH/2,usable);
      } else {
        ctx.fillText(title,x+w/2,y+rowH/2-(rowH>=100?25:13),usable);
        ctx.font="500 19px system-ui,sans-serif";
        ctx.fillText(who,x+w/2,y+rowH/2+(rowH>=100?2:13),usable);
        if (rowH>=100){
          ctx.font="500 17px system-ui,sans-serif";
          ctx.fillText(group.label.replace("~","–"),x+w/2,y+rowH/2+26,usable);
        }
      }
      ctx.restore();
    }
  }

  ctx.textAlign="left";
  ctx.textBaseline="middle";
  ctx.fillStyle=dark?"#f1f2f4":"#1c1c1e";
  ctx.font="550 23px system-ui,sans-serif";
  unplaced.forEach((row,index)=>{
    const text=[placementLabel(row),row.courseName,publicLabel(row.professor)].filter(Boolean).join(" · ");
    ctx.fillText(text,tableX+index%3*(tableW/3),tableY+tableH+42+Math.floor(index/3)*42,tableW/3-25);
  });

  const link = document.createElement("a");
  const stamp = new Date().toISOString().slice(0, 10);
  link.download = `snu-${activeTermId}-timetable-${stamp}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

setup();
