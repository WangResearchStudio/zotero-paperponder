(function () {
  "use strict";
  const doc = typeof document !== "undefined" ? document : window.document;
  let observer;
  function attach() {
    const root = doc.getElementById("zpa-preferences-root");
    if (!root) return false;
    if (root.hasAttribute("data-zpa-bound")) return true;
    const panel = root.querySelector(".zpa-prefs-card");
    if (!panel) return false;
    const z = typeof Zotero !== "undefined" ? Zotero : doc.defaultView.Zotero;
    const bridge = z && z.ZPAPrefsBridge;
    if (!bridge?.bindForm) {
      panel.textContent = "PaperPonder未就绪，请重启 Zotero。";
      return true;
    }
    root.setAttribute("data-zpa-bound", "true");
    const dispose = bridge.bindForm(panel);
    root.addEventListener("unload", dispose, { once: true });
    return true;
  }
  if (!attach()) {
    observer = new doc.defaultView.MutationObserver(() => { if (attach()) observer.disconnect(); });
    observer.observe(doc.documentElement, { childList: true, subtree: true });
  }
})();
