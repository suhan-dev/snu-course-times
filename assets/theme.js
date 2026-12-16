// Both pages have a single per-browser theme preference. The legacy key is read only.
(() => {
  const key="snuTheme";
  const root=document.documentElement;
  const read=()=>{
    try {
      return (localStorage.getItem(key) || localStorage.getItem(key+":2026-2"))==="light" ? "light":"dark";
    } catch { return root.dataset.theme==="light"?"light":"dark"; }
  };
  function apply(value){
    const theme=value==="light"?"light":"dark";
    root.dataset.theme=theme;
    const bar=document.querySelector('meta[name="theme-color"]');
    if(bar)bar.content=theme==="light"?"#fafafa":"#1c1d20";
    window.dispatchEvent(new CustomEvent("snu-theme",{detail:theme}));
  }
  function set(theme){
    apply(theme);
    try {localStorage.setItem(key,root.dataset.theme)}catch{}
  }
  const restore=()=>{const theme=read();if(root.dataset.theme!==theme)apply(theme);};
  window.addEventListener("pageshow",restore);
  window.addEventListener("storage",ev=>{if(!ev.key||ev.key===key)restore()});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)restore()});
  window.SNUTheme={read,set,toggle:()=>set(root.dataset.theme==="dark"?"light":"dark")};
  apply(read());
})();
