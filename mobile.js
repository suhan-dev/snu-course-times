// Reuse the desktop controls and their listeners. Breakpoint changes must keep the
// current document, active semester, filters and search results intact.
const smallScreen = matchMedia("(max-width: 759px)");
const touchInput = matchMedia("(any-pointer: coarse)");
const byId = id => document.getElementById(id);
const parked = new Map();
let smallPanel = "week";
let detailKey = "";
let installEvent = null;
const { standaloneMode, loadPanel, savePanel } = window.SNUAppView;

function updateInstallation() {
  const inApp = smallScreen.matches && (standaloneMode.matches || navigator.standalone === true);
  document.documentElement.toggleAttribute("data-installed",inApp);
  byId("installSection").hidden = inApp || !smallScreen.matches;
  byId("installNow").hidden = inApp || !installEvent;
}
window.addEventListener("beforeinstallprompt",event=>{
  if(!smallScreen.matches)return;
  event.preventDefault();
  installEvent=event;
  updateInstallation();
});
window.addEventListener("appinstalled",()=>{
  installEvent=null;
  byId("installSection").hidden=true;
});
window.addEventListener("snu-install-prompt-used",event=>{
  if (installEvent!==event.detail) return;
  installEvent=null;
  updateInstallation();
});

function park(element,target) {
  if(!element || parked.has(element))return;
  const marker=document.createComment("control");
  element.before(marker);
  parked.set(element,marker);
  target.append(element);
}
function restore(element) {
  const marker=parked.get(element);
  if(!marker)return;
  marker.replaceWith(element);
  parked.delete(element);
}

function syncSmallHeader() {
  const label=(rawData.meta.label||activeTermId).replace(/^(\d{4}) /,"$1년 ");
  const count=els.selectedCount.textContent;
  const clashes=Number(els.conflictCount.textContent);
  byId("smallTitle").textContent=label;

  const subtitle=byId("smallSummary");
  subtitle.textContent=(smallPanel==="manage"?label+" · ":"")+count+"과목 · "+els.creditCount.textContent+"학점";
  if(clashes)subtitle.append(labelNode("span","warningText"," · "+clashes+"과목 겹침"));
}

function refreshFilterState() {
  const running = !!(byId("englishOnly").checked||els.professorSearch.value||els.department.value||els.startTime.value||els.endTime.value||els.timeStatus.value
    || document.querySelector('input[name=day]:checked,input[name=category]:not(:checked),input[name=grade]:not(:checked),input[name=major]:not(:checked)'));
  byId("listFilters").classList.toggle("filtered",running);
  const free=byId("fitsSchedule");
  if(!selectedKeys.length)free.checked=false;
  free.disabled=!selectedKeys.length;
  free.parentNode.classList.toggle("unavailable",free.disabled);
}

function displayPanel(panel) {
  if(panel!=="manage")libraryEditing=false;
  if(panel!=="list")resetCourseFlash();
  smallPanel=panel;
  savePanel(panel);
  document.documentElement.dataset.panel=panel;
  byId("meetingInfo").hidden=true;
  document.querySelectorAll("#smallTabs button").forEach(btn=>{
    if(btn.dataset.panel===panel)btn.setAttribute("aria-current","page");
    else btn.removeAttribute("aria-current");
  });
  syncSmallHeader();
  renderMobileLibrary();
  if(panel==="week"){
    renderSchedule();
  }
}

function layoutForSize() {
  const mobile=smallScreen.matches;
  if(mobile) {
    park(document.querySelector(".courseNameField"),byId("mobileSearch"));
    park(document.querySelector(".termPicker"),document.querySelector(".mobileSemester"));
    park(byId("mobileFilters"),byId("filterSheet"));
    park(els.shareSchedule,byId("shareActions"));
    park(els.saveImage,byId("shareActions"));
    park(document.querySelector(".documentBar"),byId("manageDocument"));
    park(document.querySelector(".assignmentLink"),document.querySelector(".mobileTop"));
    park(els.themeToggle,document.querySelector(".mobileTop"));
    park(document.querySelector(".detailPanel"),byId("mobileDetailBody"));
    displayPanel(smallPanel);
  } else {
    for(const dialog of [byId("filterSheet"),byId("mobileDetail")])if(dialog.open)dialog.close();
    for(const element of [...parked.keys()].reverse())restore(element);
    delete document.documentElement.dataset.panel;
    byId("fitsSchedule").checked=false;
    renderSchedule();
  }
  updateInstallation();
}

let flashedKey="";
let flashTimer;
function resetCourseFlash() {
  clearTimeout(flashTimer);
  flashedKey="";
  document.querySelectorAll(".courseCard.flashed,.selectedCard.flashed").forEach(row=>row.classList.remove("flashed"));
}
function flashCourse(key) {
  resetCourseFlash();
  flashedKey=key;
  for(const card of document.querySelectorAll(".courseCard,.selectedCard")) {
    if(card.dataset.course===key)card.classList.add("flashed");
  }
  flashTimer=setTimeout(resetCourseFlash,1000);
}

function showDetailSheet(row) {
  detailKey=row.key;
  const adding=!selectedKeys.includes(row.key);
  byId("mobileAdd").textContent=adding?"시간표에 추가":"시간표에서 삭제";
  byId("mobileAdd").classList.toggle("removeAction",!adding);
  if(!byId("mobileDetail").open)byId("mobileDetail").showModal();
  byId("mobileDetail").scrollTop=0;
}

function initSmallScreen() {
  smallPanel=viewingShare?"week":loadPanel();
  // Safari also emits GestureEvents for viewport pinches.
  const preventWeekZoom = (event) => {
    if (smallScreen.matches && touchInput.matches && smallPanel === "week") event.preventDefault();
  };
  for (const type of ["gesturestart", "gesturechange"]) {
    document.addEventListener(type, preventWeekZoom, { passive: false });
  }

  const sheet=byId("filterSheet");
  const openFilters=()=>{
    sheet.showModal();
    sheet.scrollTop=0;
  };
  byId("listFilters").onclick=openFilters;
  byId("closeFilters").onclick=()=>sheet.close();
  byId("showResults").onclick=()=>{
    sheet.close();
    displayPanel("list");
    els.courseResults.scrollTop=0;
    queueWindowUpdate();
  };
  byId("resetFilters").onclick=()=>{
    for (const input of sheet.querySelectorAll('input[type=checkbox]'))input.checked=input.defaultChecked;
    sheet.querySelector('input[value=include]').checked=true;
    for(const field of [els.professorSearch,els.department,els.startTime,els.endTime,els.timeStatus])field.value="";
    byId("fitsSchedule").checked=false;
    els.courseResults.scrollTop=0;applyFilters();
  };
  els.courseSearch.onkeydown=ev=>{if(ev.key==="Enter")els.courseSearch.blur()};
  byId("closeDetail").onclick=()=>byId("mobileDetail").close();
  byId("mobileAdd").onclick=()=>{
    const row=rowByKey.get(detailKey);
    if(!row)return;
    byId("mobileDetail").close();
    if(selectedKeys.includes(row.key))removeCourse(row.key);
    else addCourse(row.key);
  };
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click",event=>{
      if(event.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(event.clientY<r.top||event.clientY>r.bottom||event.clientX<r.left||event.clientX>r.right)dialog.close();
    });
  }
  for (const tab of document.querySelectorAll("#smallTabs button")) {
    tab.onclick=()=>{if (smallPanel!==tab.dataset.panel)displayPanel(tab.dataset.panel)};
  }
  byId("installNow").onclick=async()=>{
    const prompt=installEvent;
    if(!prompt)return;
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } finally { installEvent=null;updateInstallation(); }
  };
  standaloneMode.addEventListener("change",updateInstallation);
  smallScreen.addEventListener("change",()=>{layoutForSize();applyFilters()});
  layoutForSize();
  byId("editLibrary").onclick=()=>{
    libraryEditing=!libraryEditing;
    renderMobileLibrary();
  };
}

let libraryEditing=false;
// Saved schedules stay scoped to the selected semester. Draw the thumbnail directly
// from the current section IDs so refreshed times never leave a stale preview.
function renderMobileLibrary() {
  if(!smallScreen.matches || smallPanel!=="manage")return;
  const list=byId("mobileLibrary");
  const frag=document.createDocumentFragment();
  const edit=byId("editLibrary");
  edit.hidden=savedSchedules.items.length===0;
  if(edit.hidden)libraryEditing=false;
  edit.textContent=libraryEditing?"완료":"편집";
  edit.setAttribute("aria-pressed",String(libraryEditing));
  const schedules=[...savedSchedules.items].sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
  if(!schedules.length) {
    frag.append(labelNode("p","libraryEmpty","시간표를 저장하면 이 학기의 목록에 표시됩니다."));
  }
  for (const schedule of schedules) {
    const keys=keysFromSavedSchedule(schedule);
    const stats=scheduleStatsForKeys(keys);
    const button=labelNode("button","libraryRow","");
    button.type="button";
    button.setAttribute("aria-label",schedule.name+" 열기 · "+stats.count+"과목 · "+stats.credits+"학점");
    if(schedule.id===activeSavedId)button.setAttribute("aria-current","true");
    const graphic=labelNode("span","weekThumb","");
    graphic.setAttribute("aria-hidden","true");
    keys.forEach((key,i)=>{
      for(const block of parseBlocks(rowByKey.get(key))){
        const d=dayLabels.indexOf(block.day);
        if(d<0 || block.end<=startMinute || block.start>=endMinute)continue;
        const chip=document.createElement("i");
        chip.style.left=(d*20)+"%";
        chip.style.top=((Math.max(block.start,startMinute)-startMinute)*100/(endMinute-startMinute))+"%";
        chip.style.height=((Math.min(block.end,endMinute)-Math.max(block.start,startMinute))*100/(endMinute-startMinute))+"%";
        chip.style.background=colorPalette[i%colorPalette.length];
        graphic.append(chip);
      }
    });
    const text=labelNode("span","libraryName","");
    text.append(labelNode("strong","",schedule.name),labelNode("span","",stats.count+"과목 · "+stats.credits+"학점"));
    button.append(graphic,text,labelNode("span","libraryMark",schedule.id===activeSavedId?"✓":""));
    button.onclick=()=>{
      if (schedule.id===activeSavedId)displayPanel("week");
      else loadSavedSchedule(schedule.id);
    };
    if (libraryEditing) {
      const row=labelNode("div","editingRow","");
      const rename=labelNode("button","editName","이름 변경");
      const del=labelNode("button","deleteFile","삭제");
      rename.setAttribute("aria-label",schedule.name+" 이름 변경");
      del.setAttribute("aria-label",schedule.name+" 삭제");
      rename.onclick=()=>openRenameScheduleModal(schedule.id);
      del.onclick=()=>deleteSavedSchedule(schedule.id);
      row.append(text,rename,del);
      frag.append(row);
    } else frag.append(button);
  }
  list.replaceChildren(frag);
}
