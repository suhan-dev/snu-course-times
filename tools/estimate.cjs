// Run with Node from a checkout. Only official regular semesters train the lookup.
// A changed slot list or an official schedule always invalidates a stored estimate.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const term = id => JSON.parse(fs.readFileSync(path.join(root, "data/terms", id + ".js"), "utf8").split(/^[^=]+=\s*/)[1].trim().replace(/;$/, "")).rows;
const days = [..."월화수목금토"];
const fmt = n => [Math.floor(n/60), n%60].map(x=>String(x).padStart(2,"0")).join(":");
const minute = t => Number(t.slice(0,2))*60 + Number(t.slice(-2));
function group(points) {
  const result = [];
  for (const day of days) {
    let run;
    for (const p of points.filter(p=>p.day===day).sort((a,b)=>a.start-b.start)) {
      if (!run || p.start > run.end + 20) {
        run = {...p}; result.push(run);
      } else run.end = Math.max(run.end,p.end);
    }
  }
  return result;
}
function periods(row) {
  return group(Array.from(row.timeSlots.matchAll(/([월화수목금토]) (\d\d:\d\d)/g), ([,day,t])=>({day,start:minute(t),end:minute(t)+50})));
}
function official(row) {
  return group(Array.from(row.schedule.matchAll(/([월화수목금토])\((\d\d:\d\d)~(\d\d:\d\d)\)/g), ([,day,s,t])=>({day,start:minute(s),end:minute(t)})));
}
const key = r=>[r.courseCode,r.credits,r.dayList.length].join("|");
const history = new Map();
for (const id of ["2026-1","2026-2","2025-1","2025-2","2024-1","2024-2"]) {
  for (const row of term(id)) {
    if (!row.schedule || row.scheduleSource!=="공식 수강편람 공개 시간표") continue;
    const runs = official(row);
    if (!runs.length) continue;
    const k = key(row);
    if (!history.has(k)) history.set(k,[]);
    history.get(k).push({id, runs, prof:row.professor, section:row.section});
  }
}
function votesFor(row,run,runs) {
  const votes = new Map();
  for (const h of history.get(key(row))||[]) {
    if (h.runs.length!==runs.length) continue;
    // A lab may have a different length from the lecture in the very same section.
    const candidates = h.runs.filter(m=> {
      const diff = m.end-m.start-(run.end-run.start);
      return diff >= -15 && diff <= (run.end-run.start===80 ? 30 : 25);
    });
    const sameTime = candidates.filter(m=>m.start===run.start);
    const eligible = sameTime.length ? sameTime : candidates;
    const dayMatch = eligible.find(m=>m.day===run.day);
    if (!dayMatch && new Set(eligible.map(m=>m.end-m.start)).size!==1) continue;
    const pick = dayMatch||eligible[0];
    const length = pick.end-pick.start;
    let weight = (h.id.endsWith("-1") ? 2 : 1) * (Number(h.id.slice(0,4))-2023);
    if (row.professor && row.professor===h.prof) weight *= 2;
    if (sameTime.length) weight *= 2;
    if (h.section===row.section) weight *= 1.1;
    const vote = votes.get(length)||{length,weight:0,from:h.id};
    vote.weight += weight;
    votes.set(length,vote);
  }
  const sorted = [...votes.values()].sort((a,b)=>b.weight-a.weight);
  return sorted.length && sorted[0].weight>1.25*(sorted[1]?.weight||0) ? sorted[0] : null;
}
const data = {}, tally = {}, durations = {};
for (const row of term("2027-1")) {
  if (!row.timeSlots || row.schedule) continue;
  const runs = periods(row);
  if (!runs.length) continue;
  const sources = new Set(), labels = [];
  for (const run of runs) {
    const hit = votesFor(row,run,runs);
    let length = hit?.length;
    if (!hit) {
      const span = run.end-run.start;
      if (span >= 110) length = span;
      else if (span===50 && row.credits==="3" && runs.length===2 && row.dayList.length===2) length = 75;
      else if (span===50 && runs.length===Number(row.credits)) length = 50;
      else if (span===50 && runs.length>1 && runs.every(m=>m.end-m.start===50) && runs.some(m=>Math.abs(m.start-run.start)===90 && m.day===run.day)) length=75;
    }
    if (!length || run.start+length>22*60 || run.start<480) break;
    const end = run.start+length;
    if (runs.some(m=>m.day===run.day && m.start>run.start && m.start<end)) break;
    sources.add(hit?.from || "교시·학점");
    labels.push(run.day+"("+fmt(run.start)+"~"+fmt(end)+")");
  }
  if (labels.length !== runs.length) continue;
  const source = sources.has("교시·학점") ? "pattern" : "history";
  tally[source]=(tally[source]||0)+1;
  data[row.courseCode+"|"+row.section]=[row.timeSlots,row.credits,labels.join(" "),[...sources].join(", ")];
  for(const l of labels) {const len=minute(l.slice(8,13))-minute(l.slice(2,7));durations[len]=(durations[len]||0)+1;}
}
console.log(tally,durations);
fs.writeFileSync(path.join(root,"data/estimated-2027-1.js"),"window.SNU_ESTIMATED_2027 = "+JSON.stringify(data)+";\n");
