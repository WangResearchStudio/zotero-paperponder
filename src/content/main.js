(function () {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  const ctx = typeof globalThis !== "undefined" ? globalThis : this;
  const rootURI = ctx.rootURI || "";
  const pluginID = ctx.pluginID || "zotero-paper-assistant@local.invalid";
  const z = typeof Zotero !== "undefined" ? Zotero : null;
  if (!z) return;

  const scripts = [
    "core/messages.js", "core/i18n.js",
    "core/identity.js", "core/locations.js", "core/scopes.js", "core/merge.js",
    "core/prompts.generated.js", "core/prompts.js", "core/errors.js", "core/index.js", "core/compare.js",
    "core/request-builder.js", "core/result-validator.js", "core/persistence.js",
    "core/workflow.js",
    "api/client.js", "api/zotero-http.js", "ui/render.js", "ui/settings.js", "ui/buttons.js", "compat/zotero.js", "zotero/dock.js", "zotero/preference-pane.js", "ui/host.js"
  ];
  for (const relative of scripts) {
    const url = `${rootURI}content/${relative}`;
    Services.scriptloader.loadSubScriptWithOptions(url, { target: ctx, ignoreCache: true });
  }

  const ZPA = ctx.ZPA = ctx.ZPA || {};
  const repository = new ZPA.persistence.MemoryRepository();
  const compat = ZPA.zoteroCompat;
  const api = ZPA.apiClient;
  const nativeFetch = ZPA.zoteroHttp && typeof ZPA.zoteroHttp.createZoteroFetch === "function"
    ? ZPA.zoteroHttp.createZoteroFetch(Zotero)
    : null;
  const fetchImpl = nativeFetch || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  let dockManager = null;
  let selectionCleanup = null;
  let preferencePaneID = "";
  let sessionApiKey = "", sessionEndpoint = "";
  let prefsMigrationDone = false;
  const PREF_NAMES = ["provider", "baseUrl", "model", "authorizedOrigin", "apiKeySessionOnly"];
  const LEGACY_PREF_PREFIX = "extensions.zotero.zpaper.";

  // Zotero.Prefs automatically prepends ZOTERO_CONFIG.PREF_BRANCH
  // ("extensions.zotero."). Passing the full pref name here would therefore
  // create an accidental double prefix. Keep only the plugin-relative key.
  function prefRawGet(key) {
    try { return Zotero.Prefs.get(key); } catch (_error) { return undefined; }
  }

  function prefRawSet(key, value) {
    try { Zotero.Prefs.set(key, value); } catch (_error) { throw new Error(T("Zotero 偏好设置写入失败，请重新保存")); }
  }

  function prefHasUserValue(key) {
    try {
      if (Zotero.Prefs && typeof Zotero.Prefs.prefHasUserValue === "function") {
        return Boolean(Zotero.Prefs.prefHasUserValue(key));
      }
    } catch (_error) {}
    const value = prefRawGet(key);
    return value !== undefined && value !== null && value !== "";
  }

  function prefRawClear(key) {
    try {
      if (Zotero.Prefs && typeof Zotero.Prefs.clear === "function") Zotero.Prefs.clear(key);
    } catch (_error) {}
  }

  function migrateLegacyPrefs() {
    if (prefsMigrationDone) return;
    prefsMigrationDone = true;
    for (const name of PREF_NAMES) {
      const shortKey = `zpaper.${name}`;
      const legacyKey = `${LEGACY_PREF_PREFIX}${name}`;
      const hasShort = prefHasUserValue(shortKey);
      const hasLegacy = prefHasUserValue(legacyKey);
      if (!hasShort && hasLegacy) {
        const legacyValue = prefRawGet(legacyKey);
        if (legacyValue !== undefined && legacyValue !== null) prefRawSet(shortKey, legacyValue);
      }
      if (hasLegacy) prefRawClear(legacyKey);
    }
  }

  function prefGet(key, fallback) {
    migrateLegacyPrefs();
    const value = prefRawGet(key);
    return value === undefined || value === null ? fallback : value;
  }

  function prefSet(key, value) {
    migrateLegacyPrefs();
    prefRawSet(key, value);
  }

  // One credential per profile, never stored in the preference branch.
  // A synthetic origin keeps it separate from website and Zotero Sync logins.
  // Keep the original credential key so upgrades reuse stored API keys.
  const vault = { origin:"chrome://paper-lens", httpRealm:"Paper Lens API" };
  let changingKey = false;
  async function credentials() {
    const rows = await Services.logins.searchLoginsAsync({...vault});
    return rows.filter(row => row.origin === vault.origin && row.httpRealm === vault.httpRealm);
  }

  async function restoreKey() {
    const endpoint = prefGet("zpaper.baseUrl", "");
    if (!endpoint || prefGet("zpaper.apiKeySessionOnly", true)) return;
    try {
      if (api.normalizeBaseUrl(endpoint) !== endpoint ||
          api.originOf(endpoint) !== prefGet("zpaper.authorizedOrigin", "")) return;
      const rows = await credentials();
      if (rows.length === 1 && rows[0].username === endpoint &&
          endpoint === prefGet("zpaper.baseUrl", "")) setSessionApiKey(rows[0].password);
    } catch (_) { /* Keep the input empty when the profile is locked. */ }
  }

  async function storeKey(endpoint, key, remember) {
    if (changingKey) throw new Error(T("正在保存密钥，请稍后再试。"));
    changingKey = true;
    try {
      const rows = await credentials();
      if (remember && key) {
        const Login = new Components.Constructor("@mozilla.org/login-manager/loginInfo;1",
          Components.interfaces.nsILoginInfo, "init");
        const login = new Login(vault.origin, null, vault.httpRealm, endpoint, key, "", "");
        // Zotero 10 exposes synchronous modification and removal.
        if (!rows.length) await Services.logins.addLoginAsync(login);
        else if (typeof Services.logins.modifyLoginAsync === "function")
          await Services.logins.modifyLoginAsync(rows.shift(), login);
        else Services.logins.modifyLogin(rows.shift(), login);
      }
      for (const row of rows) {
        if (typeof Services.logins.removeLoginAsync === "function") await Services.logins.removeLoginAsync(row);
        else Services.logins.removeLogin(row);
      }
      const check = await credentials();
      if (remember && key ? (check.length !== 1 || check[0].username !== endpoint || check[0].password !== key)
                         : check.length) throw Error();
      prefSet("zpaper.apiKeySessionOnly", !(remember && key));
    } catch (_) {
      throw new Error(T("无法访问本机凭据库，请解锁后重试。"));
    } finally { changingKey = false; }
  }

  function apiConfig() {
    return {
      provider: String(prefGet("zpaper.provider", "openai-compatible") || "openai-compatible"),
      baseUrl: String(prefGet("zpaper.baseUrl", "") || ""),
      model: String(prefGet("zpaper.model", "") || ""),
      apiKey: getSessionApiKey(),
      rememberKey: prefGet("zpaper.rememberKey", true),
      authorizedOrigin: String(prefGet("zpaper.authorizedOrigin", "") || ""),
      apiKeySessionOnly: prefGet("zpaper.apiKeySessionOnly", true)
    };
  }

  function getSessionApiKey() {
    return sessionEndpoint && sessionEndpoint === prefGet("zpaper.baseUrl", "") ? sessionApiKey : "";
  }

  function setSessionApiKey(key) {
    sessionEndpoint = key ? prefGet("zpaper.baseUrl", "") : "";
    sessionApiKey = key === null || key === undefined ? "" : String(key);
    return sessionApiKey;
  }

  function saveApiConfig(config) {
    // Persistence only receives non-secret metadata. Credentials are handled separately by storeKey.
    const input = config && typeof config === "object" ? config : {};
    const nextBaseUrl = api.normalizeBaseUrl(input.baseUrl);
    api.guardMetadata(input, sessionApiKey);
    const nextOrigin = api.originOf ? api.originOf(nextBaseUrl) : "";
    const requestedOrigin = String(input.authorizedOrigin || "");
    // A changed endpoint cannot inherit confirmation for a different origin; a matching
    // confirmation entered for the new endpoint is still allowed.
    const authorizedOrigin = requestedOrigin && requestedOrigin === nextOrigin ? requestedOrigin : "";
    const provider = String(input.provider || "openai-compatible");
    const model = String(input.model || "");
    if (nextBaseUrl !== sessionEndpoint) setSessionApiKey("");
    prefSet("zpaper.provider", provider);
    prefSet("zpaper.baseUrl", nextBaseUrl);
    prefSet("zpaper.model", model);
    prefSet("zpaper.authorizedOrigin", authorizedOrigin);
    prefSet("zpaper.rememberKey", !input.apiKeySessionOnly);

    return {
      provider,
      baseUrl: nextBaseUrl,
      model,
      authorizedOrigin,
      apiKeySessionOnly: prefGet("zpaper.apiKeySessionOnly", true)
    };
  }

  const language = ZPA.i18n;
  language.init(prefGet("zpaper.language", "auto"), z.locale || Services.locale?.appLocaleAsBCP47, value=>prefSet("zpaper.language",value));
  const forms = new Set();
  let buttonRevision = 0;
  const createButtons = () => ZPA.buttons.createStore(ZPA.ui, ZPA.prompts,
    () => prefGet("zpaper.buttonsV1", ""),
    value => prefSet("zpaper.buttonsV1", value),
    () => dockManager?.refreshAll());

  let currentButtons = createButtons();
  const buttons = {
    list:()=>currentButtons.list(), defaults:()=>currentButtons.defaults(), version:()=>buttonRevision,
    save(items,revision) {
      currentButtons.save(items,revision===buttonRevision ? currentButtons.version() : -1);
      buttonRevision++;
    }
  };
  language.onchange = () => {
    currentButtons=createButtons();
    host.relocalize();
    for (const form of Array.from(forms)) form.refresh();
    dockManager?.refreshAll();
  };

  const preferenceBridge = ZPA.preferencePane && typeof ZPA.preferencePane.createPreferencesBridge === "function"
    ? ZPA.preferencePane.createPreferencesBridge({
      bindForm(panel, bridge, api, notice) {
        let binding, editor;
        const form = {
          refresh() {
            if (binding && (panel.ownerDocument.defaultView?.closed || !panel.isConnected)) { dispose(); return; }
            const draft = binding?.snapshot(), buttonsDraft = editor?.();
            binding?.dispose();
            panel.setAttribute("lang",language.code);
            binding = ZPA.settings.bindForm(panel, bridge, api, draft ? "" : notice, draft);
            editor = ZPA.buttons.mount(panel, buttons, buttonsDraft);
            const back=panel.closest(".zpa-settings")?.querySelector('[data-action="close-settings"] .zpa-caption');
            if (back) back.textContent=T("返回");
          }
        };
        function dispose() {
          forms.delete(form);
          binding?.dispose();
          binding=editor=null;
          panel.ownerDocument.defaultView?.removeEventListener("unload", dispose);
        }
        form.refresh();
        forms.add(form);
        panel.ownerDocument.defaultView?.addEventListener("unload",dispose,{once:true});
        return dispose;
      },
      getConfig: apiConfig,
      getSessionApiKey,
      setSessionApiKey, storeKey,
      saveApiConfig,
      api,
      createClient: api.createClient,
      fetchImpl
    })
    : null;
  if (preferenceBridge) {
    try { Zotero.ZPAPrefsBridge = preferenceBridge; } catch (_error) {}
  }

  const host = ZPA.host.createHost({
    render: ZPA.ui, buttons,
    compat,
    persistence: repository,
    core: { identity: ZPA.identity, locations: ZPA.locations, scopes: ZPA.scopes, merge: ZPA.merge, prompts: ZPA.prompts, errors: ZPA.errors, index: ZPA.index, compare: ZPA.compare, requestBuilder: ZPA.requestBuilder, resultValidator: ZPA.resultValidator, persistence: ZPA.persistence, workflow: ZPA.workflow },
    api,
    fetchImpl,
    getApiConfig: apiConfig,
    preferenceBridge,
    getSessionApiKey
  });

  function attach(window) {
    if (!dockManager || !window || window.closed) return;
    dockManager.attach(window);
  }

  async function startup() {
    await Zotero.initializationPromise;
    await restoreKey();
    dockManager = ZPA.dock.createDockManager(host);
    selectionCleanup = compat.registerSelectionListener(host.handleSelection);
    for (const window of Zotero.getMainWindows()) attach(window);
    try { Zotero.uiReadyPromise && await Zotero.uiReadyPromise; } catch (_error) {}
    for (const window of Zotero.getMainWindows()) attach(window);

    if (ZPA.preferencePane && typeof ZPA.preferencePane.registerPreferencePane === "function") {
      try {
        const result = await ZPA.preferencePane.registerPreferencePane({ zotero: Zotero, rootURI, pluginID });
        if (result && result.ok) {
          preferencePaneID = result.paneID || "";
        } else {
          const message = result && result.error ? String(result.error) : T("设置页注册失败");
          if (typeof Zotero.debug === "function") Zotero.debug(T("PaperPonder设置页注册失败：") + message);
        }
      } catch (error) {
        const message = error && error.message ? String(error.message) : T("未知错误");
        if (typeof Zotero.debug === "function") Zotero.debug(T("PaperPonder设置页注册异常：") + message);
      }
    }
  }

  function onMainWindowLoad({ window }) { attach(window); }
  function onMainWindowUnload({ window }) { if (dockManager) dockManager.detach(window); }
  function shutdown() {
    if (ZPA.preferencePane && typeof ZPA.preferencePane.unregisterPreferencePane === "function") {
      try { ZPA.preferencePane.unregisterPreferencePane({ zotero: Zotero, paneID: preferencePaneID }); } catch (_error) {}
    }
    preferencePaneID = "";
    if (selectionCleanup) { selectionCleanup(); selectionCleanup = null; }
    setSessionApiKey("");
    for (const form of Array.from(forms)) form.dispose();
    repository.clear();
    if (dockManager) { dockManager.dispose(); dockManager = null; }
    try {
      if (Zotero.ZPAPrefsBridge === preferenceBridge) delete Zotero.ZPAPrefsBridge;
    } catch (_error) {}
  }

  ZPA.runtime = { startup, onMainWindowLoad, onMainWindowUnload, shutdown, repository, host, getDockManager: () => dockManager, getPreferencePaneID: () => preferencePaneID, apiConfig, saveApiConfig, getSessionApiKey, setSessionApiKey };
})();
