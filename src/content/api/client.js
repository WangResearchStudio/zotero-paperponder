(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../core/errors.js"));
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.apiClient = factory(root.ZPA.errors);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (errors) {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  // Zotero.HTTP uses only aborted + abort listeners. Some bootstrap sandboxes
  // expose neither the browser constructor nor a global window.
  function makeController() {
    if (typeof AbortController === "function") return new AbortController();
    const listeners = new Set();
    const signal = {
      aborted: false,
      addEventListener(type, fn) { if (type === "abort") listeners.add(fn); },
      removeEventListener(type, fn) { if (type === "abort") listeners.delete(fn); }
    };
    return {
      signal,
      abort() {
        if (signal.aborted) return;
        signal.aborted = true;
        for (const fn of listeners) { try { fn(); } catch (_) {} }
        listeners.clear();
      }
    };
  }

  function originOf(url) {
    try { return new URL(url).origin; } catch (_error) { return ""; }
  }

  function normalizeBaseUrl(value) {
    if (typeof value !== "string" || !value.trim()) throw new Error(T("API 地址不能为空"));
    let url;
    try { url = new URL(value.trim()); } catch (_error) { throw new Error(T("API 地址格式无效")); }
    if (url.protocol !== "https:") throw new Error(T("首版仅允许 HTTPS API 地址"));
    if (url.username || url.password) throw new Error(T("API 地址不得嵌入用户名或密码"));
    // Only a non-secret API version is supported in the query. Never save a signed URL.
    if (url.hash || Array.from(url.searchParams).some(([k,v]) =>
        !/^api-version$/i.test(k) || !/^(?:v?\d+(?:[.-]\d+)*(?:-preview)?|preview)$/i.test(v))) {
      throw new Error(T("请使用基础地址，不要附带令牌或参数（可保留 api-version）。"));
    }
    let path;
    try { path = decodeURIComponent(url.pathname); } catch (_) { throw new Error(T("API 路径编码无效")); }
    if (/(?:^|\/)(?:sk-[a-z0-9_-]{8,}|bearer\s+|(?:api[-_]?key|access[-_]?token|secret|token)[=/]|eyJ[\w-]+\.[\w-]+\.)/i.test(path))
      throw new Error(T("地址中疑似含有凭据，请只填写接口基础路径。"));
    url.pathname = url.pathname.replace(/\/+$/, "");
    return url.search ? url.toString() : url.toString().replace(/\/+$/, "");
  }

  function endpoint(value, suffix) {
    const url = new URL(normalizeBaseUrl(value));
    const path = url.pathname.replace(/\/+$/, "");
    const prefix = path ? path.replace(/\/(?:chat\/completions|models|chat|completions|responses)$/i, "") : "/v1";
    url.pathname = prefix + "/" + suffix;
    return url.toString();
  }

  function deriveChatUrl(value) { return endpoint(value, "chat/completions"); }
  function deriveModelsUrl(value) { return endpoint(value, "models"); }

  function cleanKey(value) {
    const key = String(value || "").trim().replace(/^Bearer\s+/i, "").trim();
    if (/\s/.test(key)) throw new Error(T("密钥中含有空格或换行，请重新粘贴"));
    return key;
  }

  function guardMetadata(input, apiKey) {
    const fields = [input.baseUrl, input.provider, input.model].map(x=>String(x || ""));
    let decoded;
    try { decoded = decodeURIComponent(fields[0]); } catch (_) { decoded = fields[0]; }
    if (fields.concat(decoded).some(x => (apiKey && (x === apiKey || (apiKey.length >= 6 && x.includes(apiKey))))
        || /(?:^|[^a-z0-9])(?:sk-[a-z0-9_-]{12,}|Bearer\s+\S+)/i.test(x))) {
      throw new Error(T("地址、供应商或模型栏疑似包含密钥，请清除后单独填入密钥栏。"));
    }
  }

  function validateConfig(config) {
    if (!config || typeof config !== "object") throw new Error(T("API 配置缺失"));
    const baseUrl = normalizeBaseUrl(config.baseUrl);
    const model = String(config.model || "").trim();
    if (!model) throw new Error(T("模型名称不能为空"));
    const apiKey = cleanKey(config.apiKey);
    guardMetadata(config, apiKey);
    const origin = originOf(baseUrl);
    const authorizedOrigin = config.authorizedOrigin || "";
    if (apiKey && !authorizedOrigin) throw new Error(T("保存密钥前必须确认授权域名"));
    if (apiKey && authorizedOrigin !== origin) throw new Error(T("密钥登记域名与当前 API 地址不一致，请重新确认"));
    if (config.provider && !String(config.provider).trim()) throw new Error(T("供应商名称无效"));
    return Object.freeze({
      provider: String(config.provider || "openai-compatible"),
      baseUrl,
      origin,
      model,
      apiKey,
      authorizedOrigin,
      apiKeySessionOnly: config.apiKeySessionOnly !== false,
      maxOutputTokens: Number.isInteger(config.maxOutputTokens) && config.maxOutputTokens > 0 ? config.maxOutputTokens : 4096,
      timeoutMs: Number.isInteger(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : 120000,
      pricing: config.pricing || null,
      headers: config.headers && typeof config.headers === "object" ? Object.assign({}, config.headers) : {}
    });
  }

  function redactText(value, secrets) {
    let text = String(value === undefined ? "" : value);
    for (const secret of secrets || []) {
      if (secret) text = text.split(String(secret)).join("[REDACTED]");
    }
    return text.replace(/Bearer\s+[A-Za-z0-9._~+\/-]+=*/gi, "Bearer [REDACTED]")
      .replace(/(api[_-]?key|authorization|x-api-key)\s*["']?\s*[:=]\s*["']?[^\s"',}]+/gi, "$1: [REDACTED]");
  }

  function redactConfig(config) {
    const safe = Object.assign({}, config || {});
    if ("apiKey" in safe) safe.apiKey = safe.apiKey ? "[REDACTED]" : "";
    if (safe.headers) {
      safe.headers = Object.assign({}, safe.headers);
      for (const key of Object.keys(safe.headers)) {
        if (/authorization|api-key|token|secret/i.test(key)) safe.headers[key] = "[REDACTED]";
      }
    }
    return safe;
  }

  function estimateCost(usage, pricing) {
    if (!usage || !pricing) return null;
    const input = Number(usage.prompt_tokens || usage.input_tokens || 0);
    const output = Number(usage.completion_tokens || usage.output_tokens || 0);
    const inputPrice = Number(pricing.inputPerMillion || 0);
    const outputPrice = Number(pricing.outputPerMillion || 0);
    return Number(((input * inputPrice + output * outputPrice) / 1000000).toFixed(6));
  }

  function parseModelList(data) {
    let raw;
    if (Array.isArray(data)) raw = data;
    else if (data && Array.isArray(data.data)) raw = data.data;
    else if (data && Array.isArray(data.models)) raw = data.models;
    else throw new errors.ZpaError(errors.ERROR_CODES.RESPONSE_FORMAT, T("模型列表响应格式无效"), {}, false);

    const seen = new Set();
    const models = [];
    for (const item of raw) {
      const rawName = typeof item === "string"
        ? item
        : (item && typeof item === "object" ? (item.id || item.name || item.model) : "");
      const name = typeof rawName === "string" ? rawName.trim() : "";
      if (!name || /[\x00-\x1f]/.test(name) || seen.has(name)) continue;
      seen.add(name);
      models.push(name);
    }
    return models;
  }

  function sanitizeError(error, secrets) {
    if (!error || typeof error !== "object") return error;
    const message = redactText(error.message || "", secrets || []);
    const details = Object.assign({}, error.details || {});
    if (details.cause !== undefined) details.cause = redactText(details.cause, secrets || []);
    if (message === String(error.message || "") && details.cause === (error.details && error.details.cause)) return error;
    if (typeof errors.ZpaError === "function") {
      return new errors.ZpaError(error.code, message, details, error.retryable);
    }
    return error;
  }

  function responseFormatProblem(response) {
    try {
      const contentType = response && response.headers && response.headers.get
        ? String(response.headers.get("content-type") || "").toLowerCase()
        : "";
      if (contentType.includes("text/html")) {
        return T("服务返回了 HTML 页面而不是 API JSON：请检查 API 地址是否为网页入口，聊天端点通常以 /v1/chat/completions 结尾");
      }
    } catch (_error) {}
    return "";
  }

  function responseProblemMessage(response, classified) {
    const base = classified && classified.message ? String(classified.message) : "";
    const htmlHint = responseFormatProblem(response);
    if (!htmlHint || [401, 403, 429].includes(response?.status)) return base;
    const status = response && response.status ? String(response.status) : "";
    if (status === "405") {
      return `${base}；${htmlHint}`;
    }
    if (status === "404") {
      return `${base}；${htmlHint}`;
    }
    return status ? "HTTP " + status + "，" + htmlHint : htmlHint;
  }

  async function discoverModels(fetchImpl, config, options) {
    const input = config && typeof config === "object" ? config : {};
    const opts = options && typeof options === "object" ? options : {};
    const fetchFn = fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    const apiKey = cleanKey(input.apiKey);
    const secrets = apiKey ? [apiKey] : [];
    let timedOut = false;
    let timer = null;
    let controller = null;
    let abortFromCaller = null;

    try {
      if (!fetchFn) throw new errors.ZpaError(errors.ERROR_CODES.CONFIG, T("当前环境没有可用的 fetch 实现"), {}, false);
      const baseUrl = normalizeBaseUrl(input.baseUrl);
      guardMetadata(input, apiKey);
      const origin = originOf(baseUrl);
      const authorizedOrigin = String(input.authorizedOrigin || "");
      if (apiKey && !authorizedOrigin) {
        throw new errors.ZpaError(errors.ERROR_CODES.CONFIG, T("获取模型列表前必须确认授权域名"), {}, false);
      }
      if (apiKey && authorizedOrigin !== origin) {
        throw new errors.ZpaError(errors.ERROR_CODES.CONFIG, T("密钥授权域名与当前 API 地址不一致"), {}, false);
      }
      if (opts.signal && opts.signal.aborted) {
        throw new errors.ZpaError(errors.ERROR_CODES.CANCELLED, T("获取模型列表已取消"), {}, false);
      }

      controller = makeController();
      abortFromCaller = () => {
        try { controller.abort(); } catch (_error) {}
      };
      if (opts.signal && typeof opts.signal.addEventListener === "function") {
        try { opts.signal.addEventListener("abort", abortFromCaller, { once: true }); } catch (_error) {}
      }
      const timeoutMs = Number.isInteger(opts.timeoutMs) && opts.timeoutMs > 0
        ? opts.timeoutMs
        : (Number.isInteger(input.timeoutMs) && input.timeoutMs > 0 ? input.timeoutMs : 120000);
      timer = setTimeout(() => {
        timedOut = true;
        try { controller.abort(); } catch (_error) {}
      }, timeoutMs);

      const endpoint = deriveModelsUrl(baseUrl);
      const headers = Object.assign({ Accept: "application/json" }, input.headers && typeof input.headers === "object" ? input.headers : {});
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const response = await fetchFn(endpoint, {
        method: "GET",
        redirect: "error", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
        timeoutMs,
        headers,
        signal: controller.signal
      });
      if (!response || !response.ok) {
        const status = response ? response.status : 0;
        const retryAfter = response && response.headers && response.headers.get ? response.headers.get("retry-after") : null;
        const classified = errors.classifyStatus(status, retryAfter);
        classified.message = [404, 405].includes(status)
          ? T("模型列表接口不可用（HTTP ") + status + T("），请检查路径或手动指定模型后测试连接")
          : responseProblemMessage(response, classified);
        throw classified;
      }
      const unsupportedFormat = responseFormatProblem(response);
      if (unsupportedFormat) {
        throw new errors.ZpaError(errors.ERROR_CODES.RESPONSE_FORMAT, unsupportedFormat, { status: response.status }, false);
      }
      let data;
      try {
        data = await response.json();
      } catch (error) {
        throw new errors.ZpaError(errors.ERROR_CODES.RESPONSE_FORMAT, T("模型列表响应无法解析（不是有效 JSON）"), {}, false);
      }
      const models = parseModelList(data).filter(name => !apiKey || !name.includes(apiKey));
      return { models, endpoint };
    } catch (error) {
      if (timedOut) {
        throw new errors.ZpaError(errors.ERROR_CODES.TIMEOUT, T("获取模型列表超时"), {}, true);
      }
      if (opts.signal && opts.signal.aborted) {
        throw new errors.ZpaError(errors.ERROR_CODES.CANCELLED, T("获取模型列表已取消"), {}, false);
      }
      throw sanitizeError(errors.normalizeError(error, false), secrets);
    } finally {
      if (timer !== null) clearTimeout(timer);
      if (controller && abortFromCaller && opts.signal && typeof opts.signal.removeEventListener === "function") {
        try { opts.signal.removeEventListener("abort", abortFromCaller); } catch (_error) {}
      }
    }
  }

  // Only answer content is eligible for display. Drop separate reasoning
  // channels, including compatibility servers that wrap them in inline tags.
  function publicText(raw) {
    if (Array.isArray(raw)) return raw.map(p => typeof p === "string" ? p :
      (!p?.type || /^(text|output_text)$/i.test(p.type)) && typeof p?.text === "string" ? p.text : "").join("");
    if (raw && typeof raw === "object") {
      if (/think|reason|analysis/i.test(raw.type || "")) return "";
      const copy = { ...raw };
      for (const name of ["reasoning_content","thinking","analysis","reasoning_details"]) delete copy[name];
      return Object.keys(copy).length ? JSON.stringify(copy) : "";
    }
    return typeof raw === "string" ? raw : "";
  }

  function cleanAnswer(text) {
    return text.replace(/<(think|thinking|analysis|reasoning|reasoning_content)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
      .replace(/^[\s\S]*?<\/(?:think|thinking|analysis|reasoning|reasoning_content)\s*>/i, "").trim();
  }

  function previewOf(answer) {
    // JSON is incomplete during generation. Read only human-facing strings.
    const s = answer.replace(/^\x60{3}(?:json)?\s*/i, "");
    if (!/^[\[{]/.test(s)) return s.slice(-320);
    const fields = /"(question|approach|name|what|how|title|relationSummary|text|shortAnswer|supportedConclusion|evidenceScope|研究问题|判断|方法名称)"\s*:\s*"((?:[^"\\]|\\.)*)/g;
    const lines = [];
    let match;
    while ((match = fields.exec(s))) {
      try { lines.push(JSON.parse('"' + match[2] + '"')); } catch (_) {}
    }
    return lines.filter(Boolean).slice(-3).join("\n").slice(-320);
  }

  // XHR progress supplies cumulative text. Consume complete SSE data frames
  // once, leaving partial JSON and partial UTF-8 characters for the next event.
  function chatStream(report) {
    let offset = 0, content = "", finish = "", usage, seen = false, done = false;
    let thinking = false, damaged = false, failed = false;
    function read(text, final) {
      if (!/^\s*(?:data:|:|event:|id:)/.test(text)) return null;
      const lines = text.slice(offset).split("\n");
      if (!final) lines.pop();
      for (const line of lines) {
        offset += line.length + 1;
        const part = line.trim();
        if (!part.startsWith("data:")) continue;
        const payload = part.slice(5).trim();
        if (!payload) continue;
        if (payload === "[DONE]") { done = true; continue; }
        let data;
        try { data = JSON.parse(payload); } catch (_) { damaged = true; continue; }
        if (data?.error) { failed = true; continue; }
        if (data?.usage) usage = data.usage;
        const c = data?.choices?.find(x => x && !x.index);
        if (!c) continue;
        seen = true;
        const delta = c.delta || c.message || {};
        if (delta.reasoning_content || delta.reasoning || delta.thinking || delta.reasoning_details) thinking = true;
        const fragment = publicText(delta.content ?? c.text);
        content += fragment;
        if (c.finish_reason) finish = c.finish_reason;
      }
      if (!final && seen) {
        const answer = cleanAnswer(content.replace(/<[^>]*$/, ""));
        report({ phase: answer ? "writing" : thinking || /<think/i.test(content) ? "thinking" : "receiving",
          count: answer.length, preview: previewOf(answer) });
      }
      if (!final) return;
      const interrupted = damaged || failed || (!done && !finish);
      if (interrupted && !cleanAnswer(content)) throw new errors.ZpaError(errors.ERROR_CODES.NETWORK,
        T("模型连接中断，未收到完整回答。请重试。"), {}, true);
      return { choices: [{ message: { content }, finish_reason: interrupted ? "interrupted" : finish }], usage };
    }
    return read;
  }

  async function compatibleBody(response, body, tokenField) {
    if (![400, 422].includes(response?.status)) return false;
    try {
      const info = (await response.text()).slice(0, 5000);
      if (!/\b(?:max_tokens|max_completion_tokens|stream(?:ing)?|reasoning_effort)\b|流式|最大输出/i.test(info)) return null;
      const minimal = { model: body.model, messages: body.messages, stream: false };
      if (!/max_tokens|max_completion_tokens|最大输出/i.test(info)) minimal[tokenField] = body[tokenField];
      return minimal;
    } catch (_) { return false; }
  }

  class CloudClient {
    constructor(fetchImpl, config) {
      this.fetch = fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
      this.config = validateConfig(config);
      this.cancelled = false;
      this.requests = 0;
      this.usage = { prompt_tokens: 0, completion_tokens: 0 };
      this.abortControllers = new Set();
      this.lastError = null;
    }

    resetCancellation() {
      this.cancelled = false;
      this.abortControllers.clear();
    }

    cancel() {
      this.cancelled = true;
      for (const controller of this.abortControllers) {
        try { controller.abort(); } catch (_error) {}
      }
      this.abortControllers.clear();
    }

    ensureReady() {
      if (!this.fetch) throw new errors.ZpaError(errors.ERROR_CODES.CONFIG, T("当前环境没有可用的 fetch 实现"), {}, false);
      if (this.cancelled) throw new errors.ZpaError(errors.ERROR_CODES.CANCELLED, T("任务已取消"), {}, false);
      if (this.config.apiKey && this.config.authorizedOrigin !== this.config.origin) {
        throw new errors.ZpaError(errors.ERROR_CODES.CONFIG, T("密钥授权域名不匹配"), {}, false);
      }
    }

    buildHeaders() {
      const headers = Object.assign({ "Content-Type": "application/json", Accept: "application/json" }, this.config.headers);
      if (this.config.apiKey) headers.Authorization = `Bearer ${this.config.apiKey}`;
      return headers;
    }

    async requestChat(messages, options) {
      this.ensureReady();
      const opts = options || {};
      const controller = makeController();
      this.abortControllers.add(controller);
      let timedOut = false;
      const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, opts.timeoutMs || this.config.timeoutMs);
      this.requests++;
      const model = this.config.model;
      const streaming = !opts.testOnly && typeof opts.onProgress === "function";
      const body = { model, messages, stream: streaming };
      const modern = /(^|\/)(gpt-5|o[1-9])([.\-]|$)/i.test(model);
      const tokenField = modern ? "max_completion_tokens" : "max_tokens";
      if (!opts.testOnly) body[tokenField] = opts.maxOutputTokens || this.config.maxOutputTokens;
      if (modern && streaming && !/chat|pro|codex/i.test(model)) body.reasoning_effort = "low";
      if (opts.temperature !== undefined) body.temperature = opts.temperature;
      const report = info => {
        if (controller.signal.aborted || !streaming) return;
        if (info.preview) info.preview = redactText(info.preview,[this.config.apiKey]);
        opts.onProgress(info);
      };
      const stream = chatStream(report);
      try {
        const endpoint = deriveChatUrl(this.config.baseUrl);
        const post = payload => this.fetch(endpoint, {
          method: "POST", redirect: "error", credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", timeoutMs: opts.timeoutMs || this.config.timeoutMs,
          headers: { ...this.buildHeaders(), Accept: payload.stream ? "text/event-stream, application/json" : "application/json" },
          body: JSON.stringify(payload), signal: controller.signal,
          onProgress: payload.stream ? text => stream(text, false) : undefined
        });
        let response = await post(body);
        // Retry only an explicit request parameter rejection. Never replay a
        // generated, rate-limited, cancelled, or timed-out request.
        const fallback = streaming && !response?.ok && await compatibleBody(response, body, tokenField);
        if (fallback && !controller.signal.aborted) {
          if (opts.beforeFallback && !await opts.beforeFallback()) {
            throw new errors.ZpaError(errors.ERROR_CODES.CONFIG,
              T("附件、选区或接口已变化，已停止重试。请重新打开当前文献。"), {}, false);
          }
          if (controller.signal.aborted) throw Object.assign(new Error(T("请求已取消")), {name:"AbortError"});
          this.requests++;
          report({ phase: "buffered" });
          response = await post(fallback);
        }
        if (controller.signal.aborted) { const e = new Error(T("请求已取消")); e.name = "AbortError"; throw e; }
        if (!response || !response.ok) {
          const status = response ? response.status : 0;
          const retryAfter = response && response.headers && response.headers.get ? response.headers.get("retry-after") : null;
          const classified = errors.classifyStatus(status, retryAfter);
          classified.message = responseProblemMessage(response, classified);
          throw classified;
        }
        const unsupportedFormat = responseFormatProblem(response);
        if (unsupportedFormat) {
          throw new errors.ZpaError(errors.ERROR_CODES.RESPONSE_FORMAT, unsupportedFormat, { status: response.status }, false);
        }
        let data;
        try {
          if (typeof response.text === "function") {
            const text = (await response.text()).replace(/^\uFEFF/, "");
            data = stream(text, true) || JSON.parse(text);
          } else data = await response.json();
        } catch (error) {
          if (error instanceof errors.ZpaError) throw error;
          throw new errors.ZpaError(errors.ERROR_CODES.RESPONSE_FORMAT, T("无法读取模型返回的 JSON 或数据流。"), {}, true);
        }
        const choice = data?.choices?.[0];
        const content = cleanAnswer(publicText(choice?.message?.content ?? choice?.text));
        const limited = ["length","max_tokens","max_output_tokens"].includes(choice?.finish_reason);
        if (!content) {
          const message = limited
            ? T("模型已用完输出长度上限，尚未返回正文。可精简重试，服务商仍可能限制输出。")
            : choice?.finish_reason === "content_filter" || choice?.message?.refusal
              ? T("模型拒绝了本次请求，未生成正文。")
              : T("模型没有返回可显示的正文，请重试或更换聊天模型。");
          throw new errors.ZpaError(errors.ERROR_CODES.RESPONSE_FORMAT, message, { limited }, true);
        }
        const usage = data.usage || {};
        this.usage.prompt_tokens += Number(usage.prompt_tokens || 0);
        this.usage.completion_tokens += Number(usage.completion_tokens || 0);
        return {
          text: this.config.apiKey ? content.split(this.config.apiKey).join("[REDACTED]") : content,
          truncated: limited || choice?.finish_reason === "interrupted",
          interrupted: choice?.finish_reason === "interrupted",
          usage,
          requestId: response.headers && response.headers.get ? response.headers.get("x-request-id") : "",
          cost: estimateCost(usage, this.config.pricing),
          requestCount: this.requests
        };
      } catch (error) {
        const normalized = timedOut && !this.cancelled
          ? new errors.ZpaError(errors.ERROR_CODES.TIMEOUT, T("请求超时"), {}, true)
          : errors.normalizeError(error, this.cancelled);
        this.lastError = { code: normalized.code, message: redactText(normalized.message, [this.config.apiKey]), retryable: normalized.retryable };
        throw sanitizeError(normalized, [this.config.apiKey]);
      } finally {
        clearTimeout(timeout);
        this.abortControllers.delete(controller);
      }
    }

    async testConnection() {
      return this.requestChat([
        { role: "user", content: T("连接测试，请只回复 OK。") }
      ], { testOnly: true, timeoutMs: 30000 });
    }

    async complete(taskPrompt, options) {
      if (!taskPrompt || typeof taskPrompt.system !== "string" || typeof taskPrompt.user !== "string") {
        throw new errors.ZpaError(errors.ERROR_CODES.CONFIG, T("请求必须包含 system 与 user"), {}, false);
      }
      return this.requestChat([
        { role: "system", content: taskPrompt.system },
        { role: "user", content: taskPrompt.user }
      ], options || {});
    }

    async completeBatches(batches, options) {
      const results = [];
      const opts = options || {};
      if (!Array.isArray(batches)) throw new Error("batches must be an array");
      for (let index = 0; index < batches.length; index++) {
        if (this.cancelled) {
          this.lastError = { code: errors.ERROR_CODES.CANCELLED, message: T("任务已取消，未发送后续批次"), retryable: false };
          throw new errors.ZpaError(errors.ERROR_CODES.CANCELLED, `${T("任务已取消，剩余")} ${batches.length - index} ${T("批未发送")}`, {}, false);
        }
        const result = await this.complete(batches[index], opts.batchOptions || {});
        results.push(Object.assign({ batchIndex: index }, result));
        if (opts.onProgress) opts.onProgress({ completed: index + 1, total: batches.length, result });
      }
      return results;
    }

    snapshot() {
      return {
        provider: this.config.provider,
        origin: this.config.origin,
        model: this.config.model,
        apiKeySessionOnly: this.config.apiKeySessionOnly,
        requests: this.requests,
        usage: Object.assign({}, this.usage),
        estimatedCost: estimateCost(this.usage, this.config.pricing),
        cancelled: this.cancelled,
        lastError: this.lastError ? Object.assign({}, this.lastError) : null
      };
    }
  }

  function createClient(fetchImpl, config) {
    return new CloudClient(fetchImpl, config);
  }

  return {
    originOf,
    cleanKey,
    normalizeBaseUrl,
    deriveChatUrl,
    deriveModelsUrl,
    guardMetadata, validateConfig,
    redactText,
    redactConfig,
    estimateCost,
    parseModelList,
    discoverModels,
    CloudClient,
    createClient
  };
});
