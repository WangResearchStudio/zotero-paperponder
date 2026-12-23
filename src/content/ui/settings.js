(function (root) {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;
  const NS = "http://www.w3.org/1999/xhtml";
  function bindForm(panel, bridge, api, notice, previous) {
    const doc = panel.ownerDocument;
    const win = doc.defaultView;
    const saved = bridge.getConfig();
    let sequence = 0, timer = null, disposed = false, keyOrigin = "", models = [];
    let activeLookup = null, busy = false, manual = false;
    function add(parent, tag, attrs, text) {
      const el = doc.createElementNS(NS, tag);
      for (const [name, value] of Object.entries(attrs || {})) el.setAttribute(name, value);
      if (text) el.textContent = text;
      parent.appendChild(el);
      return el;
    }
    panel.replaceChildren();
    add(panel, "style", {}, `.zpa-config-surface{
 --cfg-bg:var(--bg,var(--in-content-box-background,white));
 --cfg-text:var(--t,var(--in-content-page-color,#26212d));
 --cfg-muted:var(--m,#70697b);
 --cfg-border:var(--b,#ded8e4);
 --cfg-accent:var(--accent,#710b80);
 --cfg-fill:var(--soft,#f6ebf8);
 --cfg-line:#c993d1;
 --cfg-tint:var(--card,#f6f3f8);
 min-width:0;max-width:100%;line-height:1.55;color:var(--cfg-text);
}
.zpa-config-surface *{box-sizing:border-box;min-width:0}
.zpa-config-surface .zpa-api-form,.zpa-config-surface .zpa-button-config{overflow-wrap:anywhere}
.zpa-config-surface .zpa-api-form{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
.zpa-config-surface .zpa-api-field,.zpa-config-surface .zpa-button-fields label{display:block;font-weight:600}
.zpa-config-surface .zpa-api-buttons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.zpa-config-surface .zpa-api-status{padding:6px 9px;border-inline-start:3px solid var(--cfg-line)}
.zpa-config-surface .zpa-api-status[data-kind="success"]{border-color:#329563}
.zpa-config-surface .zpa-api-status[data-kind="error"]{border-color:#d34343}
.zpa-config-surface .zpa-config-tabs,.zpa-config-surface .zpa-config-row,.zpa-config-surface .zpa-scope-choices{
 display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);align-items:center;gap:6px;margin:10px 0;
}
.zpa-config-surface .zpa-config-tabs{background:var(--cfg-tint);border-radius:9px;padding:3px;gap:3px;margin-bottom:14px}
.zpa-config-surface .zpa-choice-heading{grid-auto-columns:auto;grid-template-columns:1fr auto;margin:0 0 8px}
.zpa-config-surface .zpa-choices{
 display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;position:relative;
 overflow:auto;max-height:calc(4 * max(34px,2.45em) + 20px);scrollbar-width:thin;
}
.zpa-config-surface .zpa-empty{grid-column:1/-1;color:var(--cfg-muted);font-size:.95em}
.zpa-config-surface .zpa-config-row+.zpa-button-fields{border-top:1px solid var(--cfg-border);padding-top:1px;margin-top:12px}
.zpa-config-surface .zpa-range-field,.zpa-config-surface .zpa-button-fields label,.zpa-config-surface .zpa-removed{margin:10px 0 5px}
.zpa-config-surface .zpa-removed .zpa-choices{margin-top:6px}
.zpa-config-surface .zpa-help,.zpa-config-surface .zpa-config-info,.zpa-config-surface .zpa-config-status{color:var(--cfg-muted);font-size:.93em;line-height:1.55}
.zpa-config-surface .zpa-config-info{margin:5px 0 9px}
.zpa-config-surface .zpa-config-status[data-kind="error"]{color:#b53644}
.zpa-config-surface .zpa-config-status[data-kind="ok"]{color:var(--cfg-accent)}
/* The standalone Zotero pane applies fixed native button heights. Give both
   surfaces an explicit line box and equal vertical insets. */
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button,
.zpa-dock-host .zpa-dock .zpa-settings button{
 -moz-appearance:none!important;appearance:none!important;display:inline-flex!important;
 align-items:center!important;justify-content:center!important;box-sizing:border-box!important;vertical-align:middle!important;
 font-family:inherit!important;font-size:inherit!important;font-weight:400!important;line-height:1.35!important;
 height:auto!important;block-size:auto!important;min-height:34px!important;min-block-size:max(34px,2.45em)!important;
 max-height:none!important;max-block-size:none!important;min-width:0!important;max-width:100%!important;
 border:1px solid var(--cfg-border,var(--b,#ded8e4))!important;border-radius:7px!important;
 background:var(--cfg-bg,var(--bg,white))!important;color:var(--cfg-text,var(--t,#26212d))!important;
 padding:0 9px!important;margin:0!important;box-shadow:none!important;text-align:center!important;cursor:pointer;
}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button .zpa-caption,
.zpa-dock-host .zpa-dock .zpa-settings button .zpa-caption{
 display:block!important;line-height:1.35!important;min-width:0!important;
 margin:0!important;padding:0!important;white-space:normal;overflow-wrap:anywhere;pointer-events:none;
}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button:disabled,
.zpa-dock-host .zpa-dock .zpa-settings button:disabled{opacity:.47;cursor:default}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button:focus-visible,
.zpa-dock-host .zpa-dock .zpa-settings button:focus-visible{outline:2px solid var(--cfg-accent,#710b80);outline-offset:-3px}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button:not(:disabled):hover,
.zpa-dock-host .zpa-dock .zpa-settings button:not(:disabled):hover{border-color:var(--cfg-line)!important;color:var(--cfg-accent)!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface .zpa-config-tabs button,
.zpa-dock-host .zpa-dock .zpa-settings .zpa-config-tabs button{background:transparent!important;color:var(--cfg-muted)!important;border-color:transparent!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface .zpa-config-tabs button[aria-pressed="true"],
.zpa-dock-host .zpa-dock .zpa-settings .zpa-config-tabs button[aria-pressed="true"]{color:var(--cfg-accent)!important;background:var(--cfg-bg)!important;border-color:var(--cfg-border)!important;font-weight:600!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button.zpa-primary,
.zpa-dock-host .zpa-dock .zpa-settings button.zpa-primary{background:var(--p,#660874)!important;border-color:var(--p,#660874)!important;color:#fff!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button.zpa-primary:hover,
.zpa-dock-host .zpa-dock .zpa-settings button.zpa-primary:hover{background:#81188f!important;color:white!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button[data-btn="remove"],
.zpa-dock-host .zpa-dock .zpa-settings button[data-btn="remove"]{color:#ba4050!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface .zpa-choices button.zpa-choice,
.zpa-dock-host .zpa-dock .zpa-settings .zpa-choices button.zpa-choice{justify-content:flex-start!important;text-align:left!important;padding-inline:8px!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface .zpa-choice .zpa-number,
.zpa-dock-host .zpa-dock .zpa-settings .zpa-choice .zpa-number{display:block;color:var(--cfg-muted);flex:none;font-size:.82em;line-height:1.35;font-variant-numeric:tabular-nums;margin-inline-end:7px;pointer-events:none}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface .zpa-choice .zpa-caption,
.zpa-dock-host .zpa-dock .zpa-settings .zpa-choice .zpa-caption{white-space:nowrap!important;overflow:hidden;text-overflow:ellipsis}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button.zpa-choice[aria-pressed="true"],#zpa-preferences-root .zpa-prefs-card.zpa-config-surface .zpa-scope-choices button[aria-pressed="true"],
.zpa-dock-host .zpa-dock .zpa-settings button.zpa-choice[aria-pressed="true"],.zpa-dock-host .zpa-dock .zpa-settings .zpa-scope-choices button[aria-pressed="true"]{background:var(--cfg-fill)!important;color:var(--cfg-accent)!important;border-color:var(--cfg-line)!important;font-weight:600!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button.zpa-choice[aria-pressed="true"] .zpa-number,
.zpa-dock-host .zpa-dock .zpa-settings button.zpa-choice[aria-pressed="true"] .zpa-number{color:inherit}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface input,#zpa-preferences-root .zpa-prefs-card.zpa-config-surface select,#zpa-preferences-root .zpa-prefs-card.zpa-config-surface textarea,
.zpa-dock-host .zpa-dock .zpa-settings input,.zpa-dock-host .zpa-dock .zpa-settings select,.zpa-dock-host .zpa-dock .zpa-settings textarea{
 box-sizing:border-box!important;font:inherit!important;font-weight:400!important;
 width:100%!important;max-width:100%!important;min-width:0!important;
 border:1px solid var(--cfg-border)!important;border-radius:7px!important;
 background-color:var(--cfg-bg)!important;color:var(--cfg-text)!important;display:block!important;
 margin:5px 0 0!important;box-shadow:none!important;
}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface input,#zpa-preferences-root .zpa-prefs-card.zpa-config-surface select,
.zpa-dock-host .zpa-dock .zpa-settings input,.zpa-dock-host .zpa-dock .zpa-settings select{
 height:max(34px,2.55em)!important;min-height:34px!important;max-height:none!important;
 line-height:normal!important;padding:0 9px!important;vertical-align:middle!important;
}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface input,
.zpa-dock-host .zpa-dock .zpa-settings input{-moz-appearance:none!important;appearance:none!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface select,
.zpa-dock-host .zpa-dock .zpa-settings select{-moz-appearance:menulist!important;appearance:auto!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface textarea,
.zpa-dock-host .zpa-dock .zpa-settings textarea{height:clamp(136px,20vh,240px);min-height:110px!important;resize:vertical!important;line-height:1.65!important;padding:8px 10px!important;white-space:pre-wrap!important}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface [hidden],#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button[hidden],#zpa-preferences-root .zpa-prefs-card.zpa-config-surface .zpa-config-surface [hidden],
.zpa-dock-host .zpa-dock .zpa-settings [hidden],.zpa-dock-host .zpa-dock .zpa-settings button[hidden],.zpa-dock-host .zpa-dock .zpa-settings .zpa-config-surface [hidden]{display:none!important}
@media(prefers-color-scheme:dark){
 .zpa-config-surface{--cfg-bg:var(--bg,#29282d);--cfg-text:var(--t,#f8f5fb);--cfg-muted:var(--m,#c2b8cc);--cfg-border:var(--b,#504959);--cfg-tint:var(--card,#38343d);--cfg-accent:var(--accent,#eeb6fa);--cfg-fill:var(--soft,#4c3653);--cfg-line:#aa79b1}
#zpa-preferences-root .zpa-prefs-card.zpa-config-surface button[data-btn="remove"],
.zpa-dock-host .zpa-dock .zpa-settings button[data-btn="remove"]{color:#ffa1ad!important}
}
`);
    const lang = root.ZPA.i18n;
    const languageRow = add(panel, "label", {class:"zpa-api-field"}, lang.label);
    const language = add(languageRow, "select", {"data-setting":"language","aria-label":lang.label,style:"width:100%;margin-top:4px"});
    for (const [value, label] of lang.options) add(language,"option",{value},label);
    language.value=lang.choice;
    language.onchange=()=> {
      try { lang.select(language.value); }
      catch (_) { language.value=lang.choice; show(T("Zotero 偏好设置写入失败，请重新保存"), "error"); }
    };
    const form = add(panel, "div", { class: "zpa-api-form" });
    add(form, "div", { class: "zpa-help" }, T("使用 OpenAI 兼容接口。先填 HTTPS 基础地址（不含密钥或签名），再输入密钥，助手会向下方域名请求模型列表。"));
    function field(title, name, placeholder, type = "text") {
      const label = add(form, "label", { class: "zpa-api-field" }, title);
      return add(label, "input", { "data-setting": name, type, placeholder, autocomplete: "off", spellcheck: "false" });
    }
    const provider = field(T("供应商名称（可选）"), "provider", "openai-compatible");
    provider.value = saved.provider || "openai-compatible";
    const base = field(T("API 地址"), "baseUrl", "https://api.example.com/v1", "url");
    base.value = saved.baseUrl || "";
    const originText = add(form, "div", { class: "zpa-help" });
    const key = field(T("API 密钥"), "apiKey", T("请输入密钥"), "password");
    const label = add(form, "label", { class: "zpa-api-field" }, T("模型"));
    const select = add(label, "select", { "data-setting": "model", "aria-label": T("选择模型") });
    const custom = add(form, "input", { "data-setting": "customModel", "aria-label": T("自定义模型 ID"), placeholder: T("输入服务商提供的模型 ID"), autocomplete: "off" });
    const bar = add(form, "div", { class: "zpa-api-buttons" });
    function button(id, title) {
      const control = add(bar, "button", { type: "button", "data-api": id, class: id === "save" ? "zpa-primary" : "zpa-secondary" });
      add(control, "span", {class:"zpa-caption"}, title);
      return control;
    }
    const row = add(form, "label", {style:"display:flex;align-items:center;gap:6px"});
    const remember = add(row, "input", {type:"checkbox","data-setting":"remember",
      style:"appearance:auto!important;width:16px!important;height:16px!important;min-height:0!important;margin:0!important;padding:0!important"});
    remember.checked = saved.rememberKey !== false;
    add(row,"span",{},T("在本机记住密钥"));
    const reload = button("discover", T("刷新模型"));
    const test = button("test", T("测试连接"));
    const save = button("save", T("保存设置"));
    const clear = button("clear", T("清除密钥"));
    const status = add(form, "div", { class: "zpa-api-status", role: "status", "aria-live": "polite" });
    add(form, "div", { class: "zpa-help" }, T("勾选后保存在 Zotero 本机凭据库。地址与模型保存在本机。测试只发固定短句。点击全文功能会把可读正文和题录发给所选服务商，可能产生费用。"));
    function show(text, kind = "info") {
      status.textContent = text;
      status.setAttribute("data-kind", kind);
    }
    function origin() {
      try { return api.originOf(api.normalizeBaseUrl(base.value)); }
      catch (_) { return ""; }
    }
    function endpoint() {
      try { return api.normalizeBaseUrl(base.value); } catch (_) { return ""; }
    }
    function reusable() {
      const config = bridge.getConfig();
      return config.hasSessionApiKey && origin() && origin() === config.authorizedOrigin && endpoint() === config.baseUrl;
    }
    function updateOrigin() {
      originText.textContent = origin() ? T("密钥接收方  ") + origin() : T("请填写可信的 HTTPS 接口地址");
      key.placeholder = reusable() ? T("已设置，留空沿用") : T("请输入当前域名的密钥");
    }
    function choose(list, desired = "") {
      models = list;
      select.replaceChildren();
      function option(value, text) {
        add(select, "option", { value }, text);
      }
      if (desired && !list.includes(desired)) option(desired, desired + T("（当前值）"));
      for (const name of list) option(name, name);
      option("", list.length ? T("手动输入其他模型…") : T("手动输入模型…"));
      const reasonable = list.filter(name => !/embed|rerank|moderation|whisper|dall-e|tts|audio|image|transcri|realtime|video/i.test(name));
      const preferred = reasonable.find(name => /chat|instruct|gpt-4o-mini|gpt-4\.1-mini|qwen-plus|glm-4-flash/i.test(name));
      select.value = manual ? "" : desired || preferred || reasonable[0] || list[0] || "";
      custom.hidden = !!select.value;
    }
    function read() {
      return {
        provider: provider.value.trim() || "openai-compatible", baseUrl: base.value.trim(),
        apiKeySessionOnly: !remember.checked, authorizedOrigin: origin(), apiKey: key.value.trim(),
        model: select.value || custom.value.trim()
      };
    }
    function invalidate() {
      sequence++;
      if (timer !== null) win.clearTimeout(timer);
      timer = null;
      activeLookup = null;
    }
    function check() {
      if (!origin()) { show(T("请检查 HTTPS 地址。密钥须填在单独的密钥栏内。"), "error"); return false; }
      if (key.value.trim() && !keyOrigin) keyOrigin = endpoint();
      if (key.value.trim() ? keyOrigin !== endpoint() : !reusable()) {
        show(T("请为当前域名输入 API 密钥。"), "error");
        return false;
      }
      return true;
    }
    function lookup() {
      if (disposed) return Promise.resolve(false);
      if (activeLookup) return activeLookup;
      invalidate();
      if (!check()) return Promise.resolve(false);
      const id = sequence;
      show(T("正在获取模型列表…"));
      activeLookup = (async () => {
        try {
          const result = await bridge.discoverModels(read());
          if (disposed || id !== sequence) return false;
          if (!result.ok) { show(result.message, "error"); return false; }
          const wanted = select.value;
          choose(result.models, result.models.includes(wanted) ? wanted : "");
          show(models.length ? T("已获取 ") + models.length + T(" 个模型，请选择聊天模型。") : T("列表为空，可手动输入模型 ID。"), models.length ? "success" : "info");
          return models.length > 0;
        } catch (_) {
          if (!disposed && id === sequence) show(T("获取模型失败，请检查接口地址。"), "error");
          return false;
        } finally {
          if (id === sequence) activeLookup = null;
        }
      })();
      return activeLookup;
    }
    function schedule() {
      invalidate();
      if (!origin() || (!key.value.trim() && !reusable())) return;
      if (key.value.trim() && !keyOrigin) keyOrigin = endpoint();
      if (key.value.trim() && keyOrigin !== endpoint()) return;
      timer = win.setTimeout(() => { timer = null; void lookup(); }, 650);
    }
    base.addEventListener("input", (event) => {
      invalidate();
      if (keyOrigin && keyOrigin !== endpoint()) { key.value = ""; keyOrigin = ""; }
      manual = false;
      custom.value = "";
      choose([]);
      updateOrigin();
      show(T("确认接收域名后输入密钥，即可获取模型。"));
      if (reusable() || (keyOrigin && keyOrigin === endpoint()) || event.inputType === "insertFromPaste") schedule();
    });
    base.addEventListener("change", schedule);
    key.addEventListener("input", () => {
      if (key.value.trim() && !endpoint()) {
        invalidate();
        keyOrigin = "unbound";
        show(T("请先填好可信的 HTTPS 地址，再输入密钥。"), "error");
        return;
      }
      keyOrigin = key.value.trim() ? endpoint() : "";
      manual = false;
      custom.value = "";
      choose([], base.value.trim() === saved.baseUrl ? saved.model : "");
      show(keyOrigin ? T("即将获取模型列表…") : T("请输入地址和密钥。"));
      schedule();
    });
    select.addEventListener("change", () => {
      manual = !select.value;
      custom.hidden = !manual;
      if (manual) custom.focus();
      show(T("选定模型后可测试连接并保存。"));
    });
    custom.addEventListener("input", () => { manual = true; });
    reload.addEventListener("click", () => { manual = false; void lookup(); });
    clear.addEventListener("click", async () => {
      invalidate();
      try { await bridge.clearSessionApiKey(); }
      catch (_) { return show(T("本机凭据未能清除，请解锁后重试。"),"error"); }
      saved.hasSessionApiKey = false;
      saved.apiKeySessionOnly = true;
      key.value = keyOrigin = "";
      manual = false;
      choose([]);
      custom.value = "";
      updateOrigin();
      show(T("本机与会话密钥已清除。"));
    });
    async function run(testing) {
      if (disposed || busy || !check()) return;
      busy = true;
      const controls = [language, provider, base, key, select, custom, remember, reload, test, save, clear];
      for (const el of controls) el.disabled = true;
      try {
        if (!manual && (timer !== null || activeLookup || !read().model)) {
          if (!(await lookup()) && !read().model) return;
        }
        if (disposed) return;
        invalidate();
        if (!read().model) { show(T("请选择或输入模型 ID。"), "error"); return; }
        if (testing) {
          show(T("正在测试所选模型…"));
          const result = await bridge.testConnection(read());
          if (!disposed) show(result.message + (result.ok ? T(" 请保存设置。") : ""), result.ok ? "success" : "error");
        } else {
          const result = await bridge.saveConfig(read());
          Object.assign(saved, result);
          base.value = result.baseUrl;
          key.value = keyOrigin = "";
          updateOrigin();
          show(result.apiKeySessionOnly ? T("设置已保存，密钥仅本次有效。") : T("设置已保存，下次将自动读取本机密钥。"), "success");
        }
      } catch (e) {
        show(api.redactText(e.message || T("操作失败，请检查设置。"), [key.value.trim()]), "error");
      } finally {
        for (const el of controls) el.disabled = false;
        busy = false;
      }
    }
    test.addEventListener("click", () => void run(true));
    save.addEventListener("click", () => void run(false));
    updateOrigin();
    choose([], saved.model);
    show(notice || (reusable() ? T("已加载密钥，留空即可沿用。") : T("填写地址和密钥后会自动加载列表。")));
    if (previous) {
      provider.value = previous.provider;
      base.value = previous.base;
      key.value = previous.key;
      keyOrigin = previous.keyOrigin;
      remember.checked = previous.remember;
      manual = previous.manual;
      choose(previous.models, previous.model);
      custom.value = previous.custom;
      updateOrigin();
    }
    // Preserve edits in memory during a language switch, without triggering discovery.
    const snapshot = () => ({provider:provider.value,base:base.value,key:key.value,keyOrigin,
      remember:remember.checked,manual,models,model:select.value,custom:custom.value});
    // Opening settings must not contact a provider.
    return {snapshot, dispose() { disposed = true; invalidate(); key.value = ""; }};
  }
  root.ZPA.settings = { bindForm };
})(globalThis);
