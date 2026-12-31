// New Year greeting, then a home-screen install guide on phones and tablets.
// Loaded at the top of <body> so the greeting covers the page before it paints.
// Each is shown once per browser. ?install=1 opens the install guide directly.
// Other automatic popups wait for SNUWelcome.done (assets/updates-popup.js).
(function () {
  const GREETING_KEY = "snuGreeting:2027";
  const WELCOME_FROM = Date.parse("2027-01-01T00:00:00+09:00");
  const WELCOME_UNTIL = Date.parse("2027-01-04T00:00:00+09:00");
  const INSTALL_KEY = "snuInstallGuide";
  const BG = "#1c1e1f"; // the edge color of greeting-2027.webp
  const scriptUrl = document.currentScript.src;
  const asset = (name) => new URL(name, scriptUrl).href;

  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = !ios && /Android/.test(ua);
  const kakao = /KAKAOTALK/i.test(ua);
  const inApp = kakao
    || /NAVER\(inapp|DaumApps|Instagram|FBAN|FBAV|Line\/|everytime|Threads|Twitter|; wv\)/i.test(ua)
    || (ios && !/Safari\//.test(ua));
  const installed = window.SNUAppView?.standaloneMode.matches || navigator.standalone === true;

  let store = null;
  try {
    store = window.localStorage;
    store.setItem("snuWelcomeProbe", "1");
    store.removeItem("snuWelcomeProbe");
  } catch { store = null; }
  // Without storage "once" cannot be kept, so nothing opens by itself.
  const unseen = (key) => Boolean(store) && !store.getItem(key);
  const markSeen = (key) => { try { store?.setItem(key, "1"); } catch {} };

  const params = new URLSearchParams(location.search);
  const direct = params.has("install") && (ios || android) && !installed;
  if (params.has("install")) {
    params.delete("install");
    const query = params.toString();
    history.replaceState(history.state, "", location.pathname + (query ? `?${query}` : "") + location.hash);
  }
  // An app just added on iOS starts with empty storage; its owner has seen the greeting in Safari.
  if (direct || (installed && store?.length === 0)) markSeen(GREETING_KEY);

  const now = Date.now();
  const inWelcomeWindow = now >= WELCOME_FROM && now < WELCOME_UNTIL;
  const greet = inWelcomeWindow && unseen(GREETING_KEY);
  const guide = direct || (inWelcomeWindow && (ios || android) && !installed && unseen(INSTALL_KEY));

  let installPrompt = null;
  let guideDone = !guide;
  let refreshGuide = () => {};
  window.addEventListener("beforeinstallprompt", (event) => {
    if (guideDone) return;
    event.preventDefault();
    installPrompt = event;
    refreshGuide();
  });

  const css = `
.nyGreeting{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0;background:${BG};color:#f6f1e8;overflow:hidden;outline:0}
.nyGreeting[open]{display:grid;place-items:center}
.nyGreeting::backdrop{background:${BG}}
.nyStage{position:relative;width:min(100vw,calc((100vh - 48px)*.8),720px);width:min(100vw,calc((100dvh - 48px)*.8),720px)}
.nyStage img{display:block;width:100%;height:auto;aspect-ratio:4/5}
.nyGreeting .nyClose{position:absolute;top:12px;right:12px;display:grid;place-items:center;width:48px;height:48px;padding:0;border:0;border-radius:50%;background:#34363b;color:#f6f1e8;cursor:pointer}
.nyGreeting .nyClose:hover{background:#44464c}
.nyGreeting .nyClose:focus-visible{outline:2px solid #ff8a50;outline-offset:3px}
.nyClose svg{width:22px;height:22px}
@media (max-width:760px) and (orientation:portrait){
  .nyGreeting .nyClose{position:fixed;top:calc(12px + env(safe-area-inset-top,0px));right:calc(12px + env(safe-area-inset-right,0px))}
}
.inSheet{inset:auto 0 0;width:min(480px,100%);max-width:none;max-height:min(88dvh,calc(100dvh - 20px));margin:0 auto;padding:0;border:1px solid var(--border);border-bottom:0;border-radius:12px 12px 0 0;background:var(--panel);color:var(--ink);box-shadow:0 16px 48px #0003;overflow:hidden;outline:0}
.inSheet[open]{display:flex;flex-direction:column}
.inSheet::backdrop{background:rgb(8 10 14/.52)}
.inHead{flex:none;display:flex;align-items:center;gap:14px;padding:20px 20px 16px}
.inHead img{flex:none;width:52px;height:52px;border-radius:12px}
.inHead h2{margin:0;font-size:19px;font-weight:700;line-height:1.35}
.inHead p{margin:3px 0 0;font-size:13.5px;line-height:1.45;color:var(--muted)}
.inBody{min-height:0;overflow:auto;padding:0 20px;overscroll-behavior:contain}
.inSteps{list-style:none;margin:0;padding:0;border-top:1px solid var(--line)}
.inSteps li{display:flex;align-items:center;gap:14px;padding:13px 0;border-bottom:1px solid var(--line)}
.inSteps li:last-child{border-bottom:0}
.inSteps svg{box-sizing:content-box;width:20px;height:20px;padding:9px;border-radius:9px;background:var(--soft);color:var(--ink)}
.inSteps span{min-width:0;font-size:15px;line-height:1.45;word-break:keep-all}
.inSteps b{font-weight:700}
.inSteps small{display:block;margin-top:1px;font-size:12.5px;color:var(--muted)}
.inFoot{flex:none;display:flex;gap:8px;padding:12px 20px calc(14px + env(safe-area-inset-bottom,0px))}
.inSheet .inFoot button{flex:1;min-height:48px;padding:0 14px;border:0;border-radius:8px;background:var(--soft);color:var(--ink);font-size:15px;font-weight:650;cursor:pointer}
.inSheet .inFoot .inMain{background:var(--accent);color:var(--accent-ink)}
.inSheet button:focus-visible{outline:2px solid var(--blue);outline-offset:2px}
`;

  const icon = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const icons = {
    x: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
    share: icon('<path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5V19.5A1.5 1.5 0 0 0 6.5 21H17.5A1.5 1.5 0 0 0 19 19.5V11.5A1.5 1.5 0 0 0 17.5 10H16M12 15V3M8.5 6.5L12 3l3.5 3.5"/>'),
    add: icon('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>'),
    check: icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    dots: icon('<path d="M12 5.5h.01M12 12h.01M12 18.5h.01" stroke-width="3"/>'),
    lines: icon('<path d="M5 7h14M5 12h14M5 17h14"/>'),
    open: icon('<path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>'),
  };

  function guideSteps() {
    if (inApp && !kakao && ios) return [
      ["dots", "이 화면의 <b>메뉴</b>를 누르세요."],
      ["open", "<b>Safari로 열기</b>를 선택하세요.", "앱에 따라 외부 브라우저로 열기로 표시됩니다."],
    ];
    if (inApp) return [
      ["open", `아래 버튼으로 ${ios ? "<b>브라우저</b>를" : "<b>Chrome</b>을"} 여세요.`, "지금 화면에서는 설치할 수 없습니다."],
      ["add", "열린 화면의 안내에 따라 <b>홈 화면에 추가</b>하세요."],
    ];
    if (ios) return [
      ["share", "<b>공유</b> 버튼을 누르세요.", "보이지 않으면 ⋯ 버튼을 먼저 누르세요."],
      ["add", "<b>홈 화면에 추가</b>를 선택하세요.", "보이지 않으면 목록을 내리거나 더 보기를 누르세요."],
      ["check", "오른쪽 위의 <b>추가</b>를 누르세요."],
    ];
    if (/SamsungBrowser/.test(ua)) return [
      ["lines", "브라우저 <b>메뉴</b>를 누르세요."],
      ["add", "<b>현재 페이지 추가</b>를 선택하세요."],
      ["check", "<b>홈 화면</b>을 선택하고 <b>추가</b>를 누르세요."],
    ];
    return [
      ["dots", "브라우저 <b>메뉴</b>를 누르세요."],
      ["add", "<b>홈 화면에 추가</b>를 선택하세요.", "브라우저에 따라 앱 설치로 표시됩니다."],
      ["check", "<b>설치</b> 또는 <b>추가</b>를 누르세요."],
    ];
  }

  // Leave a messenger's built-in browser, which cannot install anything.
  function openOutside() {
    const target = new URL(location.href);
    target.searchParams.set("install", "1");
    if (!ios) target.hash = "";
    const url = target.href;
    location.href = ios
      ? `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
      : `intent://${url.replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;end`;
  }

  function showGreeting() {
    return new Promise((resolve) => {
      const dialog = document.createElement("dialog");
      dialog.className = "nyGreeting";
      dialog.tabIndex = -1;
      dialog.setAttribute("aria-label", "새해 인사");
      dialog.innerHTML = `<div class="nyStage">
        <img src="${asset("greeting-2027.webp")}" width="1080" height="1350" fetchpriority="high" alt="2027 새해 복 많이 받으세요. 시간표 위에 올라선 양 뒤로 새해 첫 해가 떠오르는 그림" />
        <button class="nyClose" type="button" aria-label="닫고 사이트로 들어가기">${icons.x}</button>
      </div>`;
      const finish = (seen) => {
        if (seen) markSeen(GREETING_KEY);
        dialog.remove();
        resolve();
      };
      dialog.querySelector("img").addEventListener("load", () => markSeen(GREETING_KEY), { once: true });
      dialog.querySelector("img").addEventListener("error", () => finish(false));
      dialog.querySelector(".nyClose").addEventListener("click", () => dialog.close());
      dialog.addEventListener("close", () => finish(true));
      document.body.append(dialog);
      dialog.showModal();
      dialog.focus(); // no focus ring until the keyboard is used
    });
  }

  function showGuide() {
    return new Promise((resolve) => {
      markSeen(INSTALL_KEY);
      const dialog = document.createElement("dialog");
      dialog.className = "inSheet";
      dialog.tabIndex = -1;
      dialog.setAttribute("aria-labelledby", "inTitle");
      dialog.innerHTML = `<header class="inHead">
          <img src="${asset("icons/icon-192.png?v=3")}" width="52" height="52" alt="" />
          <div><h2 id="inTitle">웹앱으로 설치할 수 있습니다</h2><p>홈 화면 아이콘으로 바로 열 수 있습니다.</p></div>
        </header>
        <div class="inBody"></div>
        <footer class="inFoot"></footer>`;
      const body = dialog.querySelector(".inBody");
      const foot = dialog.querySelector(".inFoot");
      const button = (label, main, action) => {
        const el = document.createElement("button");
        el.type = "button";
        el.textContent = label;
        if (main) el.className = "inMain";
        el.addEventListener("click", action);
        return el;
      };
      const close = () => dialog.close();
      refreshGuide = () => {
        if (installPrompt) {
          body.innerHTML = `<ol class="inSteps"><li>${icons.add}<span><b>설치</b>를 누르면 홈 화면에 아이콘이 추가됩니다.</span></li></ol>`;
          foot.replaceChildren(button("나중에", false, close), button("설치", true, async () => {
            const event = installPrompt;
            installPrompt = null;
            window.dispatchEvent(new CustomEvent("snu-install-prompt-used", { detail: event }));
            try { await event.prompt(); await event.userChoice; } catch {}
            close();
          }));
          return;
        }
        body.innerHTML = `<ol class="inSteps">${guideSteps().map(([name, text, note]) =>
          `<li>${icons[name]}<span>${text}${note ? `<small>${note}</small>` : ""}</span></li>`).join("")}</ol>`;
        if (inApp && (kakao || android)) {
          foot.replaceChildren(button("나중에", false, close), button(ios ? "브라우저로 열기" : "Chrome으로 열기", true, openOutside));
        } else {
          foot.replaceChildren(button("확인", true, close));
        }
      };
      refreshGuide();
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog && event.clientY < dialog.getBoundingClientRect().top) close();
      });
      dialog.addEventListener("close", () => {
        guideDone = true;
        refreshGuide = () => {};
        dialog.remove();
        resolve();
      });
      document.body.append(dialog);
      dialog.showModal();
      dialog.focus(); // no focus ring until the keyboard is used
    });
  }

  async function run() {
    if (!greet && !guide) return;
    const style = document.createElement("style");
    style.textContent = css;
    document.head.append(style);
    if (greet) await showGreeting();
    if (guide && (direct || unseen(INSTALL_KEY))) await showGuide();
    else guideDone = true;
  }
  window.SNUWelcome = { done: run() };
})();
