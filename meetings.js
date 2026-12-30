// Match a published classroom to this particular day and interval before falling back
// to a course-wide location. Never substitute the location of a different meeting.
function publicLabel(value) {
  const text=String(value||"").trim();
  const placeholder = /^(?:(?:강의실|교수|장소|담당교수)\s*)?(?:미공개|비공개|미배정|미지정|미정|미확정|공개\s*예정|추후.{0,10}|N\/?A|TBD|TBA|null|undefined|없음|[-–—.]+)$/i;
  return !text || placeholder.test(text) ? "" : text;
}

function roomNames(value) {
  const pieces=String(value||"").split(/,|\s+\/\s+/);
  return [...new Set(pieces.map(loc=>publicLabel(loc.replace(/\(\s*무선랜\s*제공\s*\)/g,"").trim())).filter(Boolean))];
}

function commonRoom(row) {
  const rooms=roomNames(row.lectureRoom);
  return rooms.length===1 ? rooms[0] : "";
}

function meetingRoom(row,block) {
  const assignments=String(row.scheduleRoom||"").split(/\s+\/\s+/).map(
    part=>part.trim().match(/^([월화수목금토])\(([^)]+)\)\s*(.*)$/)
  ).filter(Boolean);
  if(assignments.length) {
    const rooms=assignments.filter(([,day,ranges])=>day===block.day && ranges.split(";").some(range=>range.trim()===block.label))
      .flatMap(m=>roomNames(m[3]));
    return [...new Set(rooms)].join(", ");
  }
  return roomNames(row.lectureRoom).join(", ");
}

function calendarMeta(row,block) {
  return [publicLabel(row.professor),meetingRoom(row,block)];
}

function meetingSummary(row) {
  const grouped=new Map();
  for(const block of parseBlocks(row)) {
    const room=meetingRoom(row,block);
    const key=block.label+"|"+room;
    if(!grouped.has(key)) grouped.set(key,{days:[],time:block.label.replace("~","–"),room});
    const item=grouped.get(key);
    if(!item.days.includes(block.day))item.days.push(block.day);
  }
  return [...grouped.values()].map(({days,time,room})=>[days.join("·")+" "+time,room].filter(Boolean).join(" · "));
}

// Set only for the term whose listing is still filling in. Rows without a time have no status.
const timeStatusText={confirmed:"확정",preview:"미리 확인"};
const timeStatusNote={
  confirmed:"수강편람 목록에 공개된 시간입니다.",
  preview:"강좌 상세 조회에서 확인한 시간입니다. 수강편람 목록에는 아직 이 시간이 공개되지 않아 바뀔 수 있습니다."
};
function timeStatusLabel(row) {
  return row.schedule && timeStatusText[row.timeStatus] || "";
}

// Estimates are a display layer. Never replace a published schedule or reinterpret a stale export.
function estimateFor(row) {
  if (activeTermId !== "2027-1" || row.schedule || !row.timeSlots) return null;
  const record = window.SNU_ESTIMATED_2027?.[row.courseCode + "|" + row.section];
  if (!record || record[0] !== row.timeSlots || record[1] !== row.credits) return null;
  return { schedule: record[2], source: record[3] };
}

function readableTimes(row) {
  const schedule = row.schedule || estimateFor(row)?.schedule;
  if (!schedule) return row.timeSlots ? "교시 " + row.timeSlots : "시간 미공개";
  const groups = new Map();
  for (const block of parseBlocks(row)) {
    const key = block.label.replace("~","–");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(block.day);
  }
  return ([...groups].map(([time,days]) => days.join("·") + " " + time).join(" / ") || schedule);
}

// One interval per section. Every meeting keeps its full height, including exact ties.
// Only overlapping meetings share the available width inside a weekday.
function arrangeMeetings(items) {
  const byDay = new Map(dayLabels.map(d => [d, new Map()]));
  const conflicts = new Set(), meetings = [];
  items.forEach((row,index) => {
    const color = colorPalette[index % colorPalette.length];
    const periods = periodsByKey.get(row.key) || [];
    const intervals = parseBlocks(row);
    for (const block of [...intervals, ...periods.map(p => ({day:p.day, start:p.at, end:p.at+30, label:p.time, point:true}))]) {
      if (block.end<=startMinute || block.start>=endMinute || block.start>=block.end) continue;
      const day = byDay.get(block.day);
      if (!day) continue; // Saturday stays in search, course information and shared IDs.
      const key = [row.key,block.start,block.end,!!block.point].join("/");
      if (!day.has(key)) day.set(key,{...block,entries:[{row,color}],overlaps:[]});
    }
  });
  for (const daily of byDay.values()) {
    const sorted = [...daily.values()].sort((a,b)=>a.start-b.start || b.end-a.end);
    let active=[], connected=[], lastEnd=-1, lanes=0;
    function finish() {
      for (const group of connected) group.lanes=lanes;
      connected=[]; lanes=0;
    }
    for (const group of sorted) {
      if (group.start>=lastEnd) finish();
      lastEnd=Math.max(lastEnd,group.end);
      active=active.filter(m=>m.end>group.start);
      const used = new Set(active.map(m=>m.lane));
      let lane=0;
      while (used.has(lane)) lane++;
      group.lane=lane;
      lanes=Math.max(lanes,lane+1);
      for (const other of active) {
        group.overlaps.push(other);
        other.overlaps.push(group);
      }
      active.push(group);
      connected.push(group);
      meetings.push(group);
    }
    finish();
  }
  for (const group of meetings) {
    const overlapKeys = new Set([group,...group.overlaps].filter(m=>!m.point).flatMap(m=>m.entries.map(e=>e.row.key)));
    group.conflict=!group.point && overlapKeys.size>1;
    if (group.conflict) group.entries.forEach(e=>conflicts.add(e.row.key));
  }
  const placed = new Set(meetings.flatMap(m=>m.entries.map(item=>item.row.key)));
  const unplaced = items.filter(row=>!placed.has(row.key));
  return {meetings,conflicts,unplaced};
}

function describeMeeting(group,row) {
  const kind = group.point ? "교시" : "수업 시간";
  return [row.courseName + " " + row.section, publicLabel(row.professor), kind,
    group.day + " " + group.label.replace("~","–"), timeStatusLabel(row), meetingRoom(row,group), group.conflict ? "시간 겹침" : ""].filter(Boolean).join(" · ");
}

function openMeeting(group,anchor) {
  const info=document.querySelector("#meetingInfo");
  const heading=document.createElement("strong");
  const list=[group,...group.overlaps];
  heading.textContent=group.day+"요일  "+group.label.replace("~","–")+(group.conflict?"  ·  겹치는 수업":"");
  info.replaceChildren(heading);
  for (const meeting of list) {
    for (const {row,color} of meeting.entries) {
      const line=document.createElement("button");
      line.type="button";
      line.style.setProperty("--tone",color);
      const name=document.createElement("b");
      name.textContent=[row.courseName,publicLabel(row.professor)].filter(Boolean).join(" · ");
      const details=document.createElement("span");
      details.textContent=[row.courseCode+"-"+row.section, (meeting.point?"교시 ":"")+meeting.label.replace("~","–"),timeStatusLabel(row),meetingRoom(row,meeting)].filter(Boolean).join(" · ");
      line.append(name,details);
      line.addEventListener("click",()=>{info.hidden=true;anchor.focus({preventScroll:true});showScheduleCourse(row);if (smallScreen.matches) showDetailSheet(row);});
      info.append(line);
    }
  }
  info.hidden=false;
  const rect=anchor.getBoundingClientRect(), margin=12;
  const x=Math.min(innerWidth-info.offsetWidth-margin,Math.max(margin,rect.left+(rect.width-info.offsetWidth)/2));
  const y=rect.bottom+6+info.offsetHeight<innerHeight-margin ? rect.bottom+6 : Math.max(margin,rect.top-info.offsetHeight-6);
  info.style.left=x+"px";info.style.top=y+"px";
  info.anchor=anchor;
  if (anchor.matches(":focus-visible")) info.querySelector("button")?.focus({preventScroll:true});
}

const expandedByTerm=new Map();

function initMeetings() {
  const toggle=byId("outsideToggle");
  toggle.addEventListener("click",()=>{
    const expanded=toggle.getAttribute("aria-expanded")!=="true";
    expandedByTerm.set(activeTermId,expanded);
    toggle.setAttribute("aria-expanded",String(expanded));
    if(!expanded) toggle.closest(".calendarPanel").scrollTop=0;
  });
  const info=document.querySelector("#meetingInfo");
  const close=()=>{info.hidden=true;};
  document.addEventListener("pointerdown",event=>{
    if (!info.contains(event.target) && !event.target.closest(".courseBlock")) close();
  });
  document.addEventListener("keydown",event=>{
    if (event.key==="Escape" && !info.hidden) { close();info.anchor?.focus({preventScroll:true}); }
  });
  document.addEventListener("focusin",event=>{
    if (!info.contains(event.target) && !event.target.closest(".courseBlock")) close();
  });
  document.addEventListener("scroll",event=>{
    if (!info.hidden && (event.target===document || event.target.id==="timetable" || event.target.classList?.contains("calendarPanel"))) close();
  },true);
  const highlight=key=>{
    document.querySelectorAll(".courseBlock, .selectedCard").forEach(el=>el.classList.toggle("related",!!key && el.dataset.course===key));
  };
  for(const el of [els.dayColumns,els.selectedCourses]) {
    el.addEventListener("pointerover",e=>{if(e.pointerType==="mouse")highlight(e.target.closest("[data-course]")?.dataset.course);});
    el.addEventListener("pointerleave",()=>highlight(""));
    el.addEventListener("focusin",e=>highlight(e.target.closest("[data-course]")?.dataset.course));
    el.addEventListener("focusout",()=>highlight(""));
  }
}

function placementLabel(row) {
  if (!row.schedule && !row.timeSlots) return "시간 미정";
  if (row.dayList?.length===1 && row.dayList[0]==="토") return "토요일";
  return "표 밖 수업";
}

function renderUnplaced(rows) {
  const section=byId("outsideGrid");
  const list=byId("outsideCourses");
  section.hidden=!rows.length;
  if (!rows.length) {list.replaceChildren();return;}
  const common=rows.every(row=>placementLabel(row)==="시간 미정");
  const heading=(common?"시간 미정":"기타 수업")+" "+rows.length;
  byId("outsideLabel").textContent=heading;
  const toggle=byId("outsideToggle");
  toggle.querySelector("span").textContent=heading+"과목";
  toggle.setAttribute("aria-expanded",String(expandedByTerm.get(activeTermId) ?? rows.length<=2));
  const nameCounts=new Map();
  for(const row of rows)nameCounts.set(row.courseName,(nameCounts.get(row.courseName)||0)+1);
  const frag=document.createDocumentFragment();
  for(const row of rows){
    const title=[common?"":placementLabel(row),row.courseName].filter(Boolean).join(" · ");
    const section=nameCounts.get(row.courseName)>1 && row.section ? row.section+"분반" : "";
    const details=[publicLabel(row.professor),commonRoom(row),section].filter(Boolean).join(" · ");
    const button=labelNode("button","outsideCourse",title);
    if(details)button.append(labelNode("span","outsideMeta"," · "+details));
    button.type="button";
    button.title=button.textContent+(section||!row.section?"":" · "+row.section+"분반");
    button.dataset.course=row.key;
    button.addEventListener("click",()=>{
      showScheduleCourse(row);
      if(smallScreen.matches)showDetailSheet(row);
    });
    frag.append(button);
  }
  list.replaceChildren(frag);
}

function renderSchedule() {
  document.querySelector("#meetingInfo").hidden=true;
  const items=selectedRows();
  const {meetings,conflicts,unplaced}=arrangeMeetings(items);
  previewColumns=null;
  renderUnplaced(unplaced);
  const caption=document.querySelector("#gridCaption");
  caption.textContent=rawData.meta.label.replace(/^(\d{4}) /,"$1년 ");
  caption.title=caption.textContent;
  els.conflictCount.parentNode.classList.toggle("hasConflict",conflicts.size>0);
  els.conflictBanner.textContent=conflicts.size+"개 과목의 시간이 겹칩니다.";
  buildTimeAxis();
  drawMeetings(meetings);
  renderSelectedList(items,conflicts);
}

// Real and prospective schedules share lane allocation, typography and fitting.
function drawMeetings(meetings,previewKey=null) {
  const columns=new Map();
  dayLabels.forEach(day=>{
    const column=document.createElement("div");
    column.className="dayColumn";
    column.dataset.day=day;
    columns.set(day,column);
  });
  // The grid owns the tracks. Course count, color, title and duration never change them.
  const dayWidth=els.dayColumns.getBoundingClientRect().width/dayLabels.length;
  const ppm=currentPixelsPerMinute();
  for(const group of meetings) {
    const el=document.createElement("div");
    el.className="meeting"+(group.conflict?" conflict":"")+(group.point?" isPoint":"");
    const inset = group.lanes>1 ? 1 : 2;
    el.style.left="calc("+group.lane/group.lanes*100+"% + "+inset+"px)";
    el.style.width="calc("+100/group.lanes+"% - "+(inset*2)+"px)";
    const start=Math.max(startMinute,group.start);
    const h=(Math.min(group.end,endMinute)-start)*ppm;
    el.style.top=((start-startMinute)*ppm+1.5)+"px";
    el.style.height=Math.max(1,h-3)+"px";
    const rowHeight=h-3;
    const width=dayWidth/group.lanes-inset*2;
    const {row,color}=group.entries[0];
    if(row.key===previewKey) {
      el.classList.add("candidateSlot");
      el.inert=true;
      el.setAttribute("aria-hidden","true");
    }
    {
      const btn=document.createElement("button");
      btn.type="button"; btn.dataset.course=row.key;
      const [prof,place]=calendarMeta(row,group);
      const singleLine=rowHeight<34;
      btn.className="courseBlock"+(singleLine?" oneLine":"")+(rowHeight>=58 && width>=72?" roomy":"")+(width<72?" narrow":"")+(width<25?" slim":"")+(estimateFor(row)?" estimated":"")+(row.timeStatus==="preview"?" previewTime":"");
      const [fill,ink,night,light]=courseTints[color];
      for(const [property,value] of Object.entries({fill,ink,night,light})) btn.style.setProperty("--course-"+property,value);
      btn.setAttribute("aria-label",describeMeeting(group,row));
      btn.title=btn.getAttribute("aria-label");
      const strong=document.createElement("strong"), teacher=document.createElement("span"), room=document.createElement("span");
      strong.textContent=row.courseName;
      teacher.className="professorName";
      teacher.textContent=prof;
      teacher.hidden=!prof;
      room.className="courseRoom";
      room.textContent=place;
      room.hidden=!place || (singleLine && Boolean(prof));
      btn.dataset.room=place;
      btn.dataset.prof=prof;
      btn.append(strong,teacher,room);
      btn.addEventListener("click",()=>{
        const info=document.querySelector("#meetingInfo");
        const toggle=info.anchor===btn&&!info.hidden;
        showScheduleCourse(row);
        if(smallScreen.matches && !group.overlaps.length) showDetailSheet(row);
        else if(toggle || (!smallScreen.matches && !group.overlaps.length)) info.hidden=true;
        else openMeeting(group,btn);
      });
      el.append(btn);
    }
    columns.get(group.day).append(el);
  }
  els.dayColumns.replaceChildren(...columns.values());
  fitCourseLabels();
}

function fitCourseLabels() {
  const buttons=[...els.dayColumns.querySelectorAll(".courseBlock")];
  for(const button of buttons) {
    const name=button.querySelector("strong");
    const meta=button.querySelector(".professorName");
    const room=button.querySelector(".courseRoom");
    const {prof}=button.dataset;
    const height=button.clientHeight;
    const slim=button.classList.contains("slim");
    const oneLine=button.classList.contains("oneLine");
    const overflows=element=>element.scrollWidth>element.clientWidth+1;
    const fitsHeight=()=>button.scrollHeight<=height+1;
    if (prof) {
      if (overflows(name)) button.classList.add("fitTitleSmall");
      if (!fitsHeight() && !room.hidden) {
        button.classList.add("compactLabels");
        if (!fitsHeight()) {
          room.hidden=true;
          button.classList.remove("compactLabels");
        }
      }
      // Short mobile blocks can still fit two compact lines.
      if (oneLine && overflows(name)) {
        button.classList.remove("oneLine");
        button.classList.add("compactLabels");
        room.hidden=!room.textContent;
        if (!fitsHeight()) room.hidden=true;
        if (!fitsHeight()) {
          button.classList.remove("compactLabels");
          button.classList.add("oneLine");
        }
      }
      if (overflows(name)) button.classList.add("fitTitleSmall");
      if (overflows(meta)) button.classList.add("compactLabels");
      if (!fitsHeight() || (button.classList.contains("oneLine") && name.clientWidth<12) || slim || overflows(meta)) {
        button.classList.add("professorOnly","compactLabels");
        room.hidden=true;
        if (overflows(meta)) {
          button.classList.remove("oneLine");
          button.classList.add("wrapProfessor");
          if (meta.getBoundingClientRect().height>height) button.classList.remove("wrapProfessor");
        }
      }
      continue;
    }
    if (slim || overflows(name)) {
      button.classList.remove("oneLine");
      button.classList.add("wrapName");
      const lines=Math.max(1,Math.floor((height-4)/parseFloat(getComputedStyle(name).lineHeight)));
      button.style.setProperty("--title-lines",String(Math.min(4,lines)));
    }
    if (slim || overflows(room) || !fitsHeight()) room.hidden=true;
    if (room.hidden && button.classList.contains("wrapName")) button.classList.add("titleOnly");
  }
}

let previewColumns=null;

function clearCoursePreview() {
  if(!previewColumns)return;
  els.dayColumns.replaceChildren(...previewColumns);
  previewColumns=null;
}

function previewCourse(row) {
  clearCoursePreview();
  if(selectedKeys.includes(row.key) || smallScreen.matches)return;
  const {meetings}=arrangeMeetings([...selectedRows(),row]);
  if(!meetings.some(group=>group.entries[0].row.key===row.key))return;
  byId("meetingInfo").hidden=true;
  previewColumns=[...els.dayColumns.children];
  drawMeetings(meetings,row.key);
}
