var chromeHandle;
var zpaRuntime;

function install(data, reason) {}

async function startup({ id, version, rootURI }, reason) {
  await Zotero.initializationPromise;
  const rawRootURI = String(rootURI || "");
  const baseURI = rawRootURI ? (rawRootURI.endsWith("/") ? rawRootURI : rawRootURI + "/") : "";
  const aomStartup = Components.classes["@mozilla.org/addons/addon-manager-startup;1"].getService(Components.interfaces.amIAddonManagerStartup);
  const manifestURI = Services.io.newURI(baseURI + "manifest.json");
  chromeHandle = aomStartup.registerChrome(manifestURI, [
    ["content", "zpaper", baseURI + "content/"]
  ]);
  const ctx = { rootURI: baseURI, pluginID: id, version, Zotero, Services, Components };
  // loadSubScript's target does not inherit all browser globals.
  const mainWindow = () => Zotero.getMainWindow?.() || Zotero.getMainWindows?.()[0];
  if (typeof URL === "function") ctx.URL = URL;
  else ctx.URL = function (value) { return new (mainWindow().URL)(value); };
  if (typeof AbortController === "function") ctx.AbortController = AbortController;
  else if (typeof mainWindow()?.AbortController === "function") ctx.AbortController = mainWindow().AbortController;
  if (typeof setTimeout === "function" && typeof clearTimeout === "function") {
    ctx.setTimeout = (fn, ms) => setTimeout(fn, ms);
    ctx.clearTimeout = (id) => clearTimeout(id);
  } else {
    ctx.setTimeout = (fn, ms) => {
      const win = mainWindow();
      if (!win) throw new Error("Zotero 主窗口未就绪，请稍后再试");
      return { win, id: win.setTimeout(fn, ms) };
    };
    ctx.clearTimeout = (timer) => { if (timer && !timer.win.closed) timer.win.clearTimeout(timer.id); };
  }
  ctx.globalThis = ctx;
  ctx._globalThis = ctx;
  Services.scriptloader.loadSubScriptWithOptions(baseURI + "content/main.js", { target: ctx, ignoreCache: true });
  zpaRuntime = ctx.ZPA.runtime;
  await zpaRuntime.startup();
}

function onMainWindowLoad({ window }) {
  if (zpaRuntime) zpaRuntime.onMainWindowLoad({ window });
}

function onLibraryViewLoad({ window }) {
  zpaRuntime?.onMainWindowLoad({ window });
}

function onLibraryViewUnload({ window, libraryView }) {
  zpaRuntime?.getDockManager()?.detachLibraryView(window, libraryView);
}

function onMainWindowUnload({ window }) {
  if (zpaRuntime) zpaRuntime.onMainWindowUnload({ window });
}

function shutdown({ id, version, rootURI }, reason) {
  if (reason === APP_SHUTDOWN) return;
  if (zpaRuntime) zpaRuntime.shutdown();
  zpaRuntime = null;
  if (chromeHandle) {
    chromeHandle.destruct();
    chromeHandle = null;
  }
}

function uninstall(data, reason) {}
