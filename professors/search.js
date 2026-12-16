"use strict";
(() => {
  const cho="ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const normalize = value => String(value||"").normalize("NFKC").toLocaleLowerCase("ko-KR")
      .replace(/[ᄀ-ᄒ]/gu,c=>cho[c.charCodeAt(0)-0x1100])
      .replace(/[^\p{L}\p{M}\p{N}]+/gu,"");
  const initials = text=>text.replace(/[가-힣]/gu,c=>cho[Math.floor((c.charCodeAt(0)-0xac00)/588)]);
  function sequenceMatch(text,query){
    let cursor=0;
    for(const c of query){
      const i=text.indexOf(c,cursor);
      if(i===-1)return false;
      cursor=i+1;
    }
    return true;
  }
  function initialMatch(text,query){
    if(!/[ㄱ-ㅎᄀ-ᄒ]/u.test(query))return false;
    const chars=normalize(text),needle=normalize(query);
    return initials(chars).includes(needle);
  }
  const cached=new WeakMap();
  function index(row){
    if(!cached.has(row)){
      const name=normalize(row.courseName);
      cached.set(row,{name,initials:initials(name),code:normalize(row.courseCode+row.section)});
    }
    return cached.get(row);
  }
  function matchesCourse(row,query){
    const doc=index(row);
    return doc.code.includes(query)||doc.name.includes(query)||doc.initials.includes(query)||sequenceMatch(doc.name,query);
  }
  function suggest(field,rows,englishOnly) {
    if(field.hasAttribute("list"))return;
    const choices=document.createElement("datalist");
    choices.id=field.id+"Names";
    field.setAttribute("list",choices.id);
    field.after(choices);
    // A course may have both Korean and English sections. Filter before deduplicating.
    const unique=items=>[...new Map(items.map(row=>[row.courseCode+"|"+row.courseName,row])).values()];
    const courses=unique(rows);
    const englishCourses=unique(rows.filter(row=>row.isEnglishLecture));
    function refresh() {
      const query=normalize(field.value);
      choices.replaceChildren();
      if(!query)return;
      const hits=(englishOnly?.checked ? englishCourses : courses).filter(r=>matchesCourse(r,query));
      const rank=r=>{
        const {name,initials,code}=index(r);
        if (name===query)return 0;
        if(name.startsWith(query)||initials.startsWith(query)||code.startsWith(query))return 1;
        return name.includes(query)||initials.includes(query)?2:3;
      };
      hits.sort((a,b)=>rank(a)-rank(b)||a.courseName.length-b.courseName.length);
      const distinct=new Set();
      for(const row of hits){
        if(distinct.has(row.courseName))continue;
        const option=document.createElement("option");
        option.value=row.courseName;
        option.label=row.courseCode;
        choices.append(option);
        distinct.add(row.courseName);
        if(distinct.size>=6)break;
      }
    }
    field.addEventListener("input",refresh);
    englishOnly?.addEventListener("change",refresh);
    field.addEventListener("keydown",e=>{
      if (e.key==="Enter"&&!e.isComposing&&matchMedia("(max-width:759px)").matches)field.blur();
    });
    refresh();
    return refresh;
  }
  window.SNU_PROFESSOR_SEARCH=Object.freeze({normalize,sequenceMatch,initialMatch,matchesCourse,suggest});
})();
