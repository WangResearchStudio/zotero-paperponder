(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.preferencePane = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  const PLUGIN_ID = "zotero-paper-assistant@local.invalid";
  const PANE_ID = "zpa-paper-assistant-prefs";

  function joinRoot(rootURI, relative) {
    const base = String(rootURI || "");
    if (!base) return relative;
    return (base.endsWith("/") ? base : base + "/") + relative;
  }

  function buildOptions(options) {
    const input = options && typeof options === "object" ? options : {};
    const rootURI = String(input.rootURI || "");
    const pluginID = String(input.pluginID || PLUGIN_ID);
    return {
      pluginID,
      id: PANE_ID,
      label: "PaperPonder",
      image: joinRoot(rootURI, "content/icons/icon20.svg"),
      src: joinRoot(rootURI, "content/preferences/preferences.xhtml"),
      scripts: [joinRoot(rootURI, "content/preferences/preferences.js")],
      stylesheets: [joinRoot(rootURI, "content/preferences/preferences.css")]
    };
  }

  async function registerPreferencePane(options) {
    const input = options && typeof options === "object" ? options : {};
    const zotero = input.zotero || (typeof Zotero !== "undefined" ? Zotero : null);
    const manager = zotero && zotero.PreferencePanes;
    if (!manager || typeof manager.register !== "function") {
      return { ok: false, paneID: "", error: T("当前 Zotero 版本不支持插件设置页") };
    }
    try {
      const paneID = await manager.register(buildOptions(input));
      if (!paneID) return { ok: false, paneID: "", error: T("设置页注册未返回 pane ID") };
      return { ok: true, paneID: String(paneID), error: "" };
    } catch (error) {
      return { ok: false, paneID: "", error: error && error.message ? String(error.message) : T("设置页注册失败") };
    }
  }

  function unregisterPreferencePane(options) {
    const input = options && typeof options === "object" ? options : {};
    const zotero = input.zotero || (typeof Zotero !== "undefined" ? Zotero : null);
    const manager = zotero && zotero.PreferencePanes;
    const paneID = String(input.paneID || "");
    if (!paneID || !manager || typeof manager.unregister !== "function") return false;
    try {
      manager.unregister(paneID);
      return true;
    } catch (_error) {
      return false;
    }
  }

  function createPreferencesBridge(deps) {
    const options = deps && typeof deps === "object" ? deps : {};
    const api = options.api || {};
    const createClient = typeof options.createClient === "function"
      ? options.createClient
      : (api && typeof api.createClient === "function" ? api.createClient : null);

    function rawConfig() {
      try {
        const value = typeof options.getConfig === "function" ? options.getConfig() : {};
        return value && typeof value === "object" ? value : {};
      } catch (_error) {
        return {};
      }
    }

    function sessionKey() {
      try {
        if (typeof options.getSessionApiKey === "function") {
          const value = options.getSessionApiKey();
          return value === null || value === undefined ? "" : String(value);
        }
      } catch (_error) {
        return "";
      }
      return "";
    }

    function effectiveSessionKey(raw) {
      const current = sessionKey();
      if (current) return current;
      return raw && raw.apiKey ? String(raw.apiKey) : "";
    }

    function safeConfig(raw) {
      const input = raw && typeof raw === "object" ? raw : {};
      const key = effectiveSessionKey(input);
      return {
        provider: String(input.provider || "openai-compatible"),
        baseUrl: String(input.baseUrl || ""),
        model: String(input.model || ""),
        authorizedOrigin: String(input.authorizedOrigin || ""),
        hasSessionApiKey: Boolean(key),
        rememberKey: input.rememberKey !== false,
        apiKeySessionOnly: input.apiKeySessionOnly !== false
      };
    }

    function getConfig() {
      return safeConfig(rawConfig());
    }

    function currentOrigin(baseUrl) {
      if (typeof api.originOf === "function") return api.originOf(baseUrl);
      try { return new URL(String(baseUrl || "")).origin; } catch (_error) { return ""; }
    }

    function resolveInput(input, needModel) {
      const saved = rawConfig();
      const candidate = Object.assign({}, saved, input || {});
      const baseUrl = api.normalizeBaseUrl(candidate.baseUrl);
      const origin = currentOrigin(baseUrl);
      const newKey = api.cleanKey(input && input.apiKey);
      let canReuse = false;
      try { canReuse = !!origin && saved.authorizedOrigin === origin && api.normalizeBaseUrl(saved.baseUrl) === baseUrl; } catch (_) {}
      api.guardMetadata(candidate, effectiveSessionKey(saved));
      api.guardMetadata(candidate, newKey);
      const apiKey = newKey || (canReuse ? effectiveSessionKey(saved) : "");
      if (!apiKey) throw new Error(canReuse || !sessionKey() ? T("请填写 API 密钥") : T("接口地址已更改，请重新输入密钥"));
      if (!origin || candidate.authorizedOrigin !== origin) throw new Error(T("请先确认当前 API 域名"));
      if (needModel && !String(candidate.model || "").trim()) throw new Error(T("请先选择或输入聊天模型"));
      const config = { provider: candidate.provider, baseUrl, model: candidate.model, apiKey,
        authorizedOrigin: origin, apiKeySessionOnly: true };
      return needModel ? api.validateConfig(config) : config;
    }

    async function saveConfig(input) {
      const validated = resolveInput(input, true);
      const key = validated.apiKey;
      const persisted = {
        provider: validated.provider,
        baseUrl: validated.baseUrl,
        model: validated.model,
        authorizedOrigin: validated.authorizedOrigin,
        apiKeySessionOnly: input.apiKeySessionOnly !== false
      };
      if (!persisted.apiKeySessionOnly || !rawConfig().apiKeySessionOnly) {
        await options.storeKey(validated.baseUrl, key, !persisted.apiKeySessionOnly);
      }
      if (typeof options.saveApiConfig === "function") {
        options.saveApiConfig(Object.assign({}, persisted));
      }
      if (typeof options.setSessionApiKey === "function") {
        options.setSessionApiKey(key);
      }
      return {
        provider: persisted.provider,
        baseUrl: persisted.baseUrl,
        origin: validated.origin,
        model: persisted.model,
        authorizedOrigin: persisted.authorizedOrigin,
        hasSessionApiKey: Boolean(key),
        apiKeySessionOnly: input.apiKeySessionOnly !== false
      };
    }

    function effectiveFetch() {
      if (typeof options.fetchImpl === "function") return options.fetchImpl;
      const zotero = options.zotero || (typeof Zotero !== "undefined" ? Zotero : null);
      if (zotero && zotero.HTTP && typeof zotero.HTTP.request === "function" && typeof options.zoteroFetch === "function") {
        return options.zoteroFetch;
      }
      return typeof fetch === "function" ? fetch.bind(globalThis) : null;
    }

    function redact(value, secrets) {
      const text = String(value === undefined || value === null ? "" : value);
      let safe;
      if (typeof api.redactText === "function") safe = api.redactText(text, secrets);
      else {
        safe = text;
        for (const secret of secrets || []) {
          if (secret) safe = safe.split(String(secret)).join("[REDACTED]");
        }
      }
      return safe.replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [REDACTED]");
    }

    async function testConnection(input) {
      const provided = input && typeof input === "object" ? input : {};
      const newKey = String(provided.apiKey || "").trim();
      const existingKey = effectiveSessionKey(rawConfig());

      const secrets = [newKey, existingKey].filter(Boolean);
      try {
        const validated = resolveInput(provided, true);
        if (!createClient) throw new Error(T("API 客户端不可用"));
        const fetchImpl = effectiveFetch();
        const client = createClient(fetchImpl, validated);
        if (!client || typeof client.testConnection !== "function") throw new Error(T("API 客户端不支持连接测试"));
        const reply = await client.testConnection();
        if (!reply?.text?.trim()) throw new Error(T("模型未返回文字，请换用聊天模型"));
        return { ok: true, message: T("连接测试成功（仅发送固定测试文本）。") };
      } catch (error) {
        const message = redact(error && error.message ? error.message : T("未知错误"), secrets);
        return { ok: false, message: T("连接测试失败：") + message };
      }
    }

    async function discoverModels(input) {
      const provided = input && typeof input === "object" ? input : {};
      const newKey = String(provided.apiKey || "").trim();
      const existingKey = effectiveSessionKey(rawConfig());

      const secrets = [newKey, existingKey].filter(Boolean);
      try {
        if (typeof api.discoverModels !== "function") throw new Error(T("API 客户端不支持模型发现"));
        const fetchImpl = effectiveFetch();
        const candidate = resolveInput(provided, false);
        const result = await api.discoverModels(fetchImpl, candidate, { timeoutMs: 20000 });
        return {
          ok: true,
          models: Array.isArray(result && result.models) ? result.models.slice() : [],
          endpoint: result && result.endpoint ? String(result.endpoint) : ""
        };
      } catch (error) {
        const message = redact(error && error.message ? error.message : T("未知错误"), secrets);
        return { ok: false, models: [], message: T("获取模型列表失败：") + message };
      }
    }

    async function clearSessionApiKey() {
      if (typeof options.setSessionApiKey === "function") options.setSessionApiKey("");
      await options.storeKey("", "", false);
      return getConfig();
    }

    const bridge = { getConfig, saveConfig, testConnection, discoverModels, clearSessionApiKey,
      bindForm(root, notice) { return options.bindForm(root, bridge, api, notice); }
    };
    return bridge;
  }

  return {
    PLUGIN_ID,
    PANE_ID,
    buildOptions,
    registerPreferencePane,
    unregisterPreferencePane,
    createPreferencesBridge
  };
});
