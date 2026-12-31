(function () {
  const standaloneMode = matchMedia("(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)");
  const installed = () => standaloneMode.matches || navigator.standalone === true;
  const panelKey = "snu-course-times:panel";
  const pageKey = "snu-course-times:page";
  const panels = new Set(["week", "list", "manage"]);

  window.SNUAppView = {
    standaloneMode,
    loadPanel() {
      try {
        const panel = (installed() ? localStorage : sessionStorage).getItem(panelKey);
        if (panels.has(panel)) return panel;
      } catch {}
      return "week";
    },
    savePanel(panel) {
      try {
        (installed() ? localStorage : sessionStorage).setItem(panelKey, panel);
      } catch {}
    },
  };

  const page = document.documentElement.dataset.appPage || "timetable";
  if (page === "timetable" && installed()) {
    // The installed start URL can be bare or carry the existing manifest version.
    // Explicit term, share and return links must not resume the other page.
    const bareLaunch = !location.hash && (!location.search || location.search === "?v=20261216-2");
    const navigation = performance.getEntriesByType("navigation")[0]?.type;
    try {
      if (bareLaunch && (!navigation || navigation === "navigate") && localStorage.getItem(pageKey) === "professors") {
        location.replace("./professors/");
        return;
      }
    } catch {}
  }
  // The faculty page installs as its own app, and on Android both apps share this storage.
  // Its windows must not change which page the timetable app resumes.
  const facultyKey = "snu-course-times:faculty-app";
  let facultyApp = false;
  try {
    if (page === "professors" && new URLSearchParams(location.search).get("app") === "professors") {
      sessionStorage.setItem(facultyKey, "1");
    }
    facultyApp = sessionStorage.getItem(facultyKey) === "1";
  } catch {}
  function rememberPage() {
    if (!installed() || facultyApp) return;
    try { localStorage.setItem(pageKey, page); } catch {}
  }
  rememberPage();
  window.addEventListener("pageshow", rememberPage);
})();
