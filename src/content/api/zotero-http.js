(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.zoteroHttp = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  function abortError() {
    const error = new Error(T("请求已取消"));
    error.name = "AbortError";
    return error;
  }

  function headerValue(source, name) {
    if (!source) return null;
    const target = String(name || "").toLowerCase();
    try {
      if (typeof source.get === "function") {
        const direct = source.get(name);
        if (direct !== undefined && direct !== null) return String(direct);
      }
      if (typeof source.entries === "function") {
        for (const pair of source.entries()) {
          if (String(pair && pair[0] || "").toLowerCase() === target) {
            return pair[1] === undefined || pair[1] === null ? null : String(pair[1]);
          }
        }
      } else if (typeof source === "object") {
        for (const key of Object.keys(source)) {
          if (String(key).toLowerCase() === target) {
            const value = source[key];
            return value === undefined || value === null ? null : String(value);
          }
        }
      }
    } catch (_error) {}
    return null;
  }

  function headersObject(source) {
    if (!source || typeof source !== "object") return {};
    const result = {};
    try {
      if (typeof source.entries === "function") {
        for (const pair of source.entries()) {
          if (!pair || pair[0] === undefined || pair[0] === null || pair[1] === undefined || pair[1] === null) continue;
          result[String(pair[0])] = String(pair[1]);
        }
        return result;
      }
      if (typeof source.get === "function") {
        const names = ["Accept", "Authorization", "Content-Type", "User-Agent", "Retry-After", "X-Request-ID"];
        for (const name of names) {
          const value = headerValue(source, name);
          if (value !== null) result[name] = value;
        }
        return result;
      }
      for (const key of Object.keys(source)) {
        if (source[key] !== undefined && source[key] !== null) result[key] = String(source[key]);
      }
    } catch (_error) {}
    return result;
  }

  function responseHeaders(xhr) {
    return {
      get(name) {
        try {
          if (xhr && typeof xhr.getResponseHeader === "function") {
            const value = xhr.getResponseHeader(name);
            if (value !== undefined && value !== null) return String(value);
          }
        } catch (_error) {}
        return headerValue(xhr && xhr.headers, name);
      },
      has(name) {
        return this.get(name) !== null;
      }
    };
  }

  async function responseText(xhr) {
    if (!xhr) return "";
    try {
      if (typeof xhr.responseText === "string") return xhr.responseText;
      if (typeof xhr.response === "string") return xhr.response;
      if (xhr.response && typeof xhr.response.text === "function") {
        const text = await xhr.response.text();
        return text === undefined || text === null ? "" : String(text);
      }
    } catch (_error) {}
    return "";
  }

  function responseFromTransport(xhr, forcedStatus) {
    const status = Number.isFinite(Number(forcedStatus))
      ? Number(forcedStatus)
      : Number(xhr && xhr.status || 0);
    const headers = responseHeaders(xhr);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers,
      async text() {
        return responseText(xhr);
      },
      async json() {
        const text = await responseText(xhr);
        return JSON.parse(text);
      }
    };
  }

  function transportError(error) {
    if (!error) return new Error(T("网络请求失败"));
    const name = String(error.name || "");
    const message = String(error.message || error || "");
    if (name === "CancelledException" || /Request cancelled/i.test(message)) return abortError();
    if (name === "TimeoutException" || /timed out|timeout/i.test(message)) {
      const timeout = new Error(message || T("请求超时"));
      timeout.name = "TimeoutError";
      timeout.code = "ETIMEDOUT";
      return timeout;
    }
    return error;
  }

  /**
   * Adapt Zotero.HTTP.request() to the small fetch-like interface used by the
   * API client. Zotero 10 exposes HTTP through XPCOM/XMLHttpRequest; relying on
   * window.fetch can fail in the plugin bootstrap scope.
   */
  function createZoteroFetch(zotero, options) {
    const http = zotero && zotero.HTTP ? zotero.HTTP : zotero;
    if (!http || typeof http.request !== "function") return null;
    const defaults = options && typeof options === "object" ? options : {};

    return async function zoteroFetch(url, init) {
      const input = init && typeof init === "object" ? init : {};
      const method = String(input.method || "GET").toUpperCase();
      const signal = input.signal || null;
      if (signal && signal.aborted) throw abortError();

      let cancelRequest = null;
      let abortListener = null;
      const requestOptions = {
        headers: headersObject(input.headers),
        anon: defaults.anon !== undefined ? Boolean(defaults.anon) : true,
        successCodes: false,
        followRedirects: false,
        logBodyLength: 0,
        noRetryOnThrottle: true,
        errorDelayMax: 0,
        cancellerReceiver(cancel) {
          cancelRequest = typeof cancel === "function" ? cancel : null;
          if (signal && typeof signal.addEventListener === "function") {
            abortListener = () => {
              if (cancelRequest) {
                try { cancelRequest(); } catch (_error) {}
              }
            };
            signal.addEventListener("abort", abortListener, { once: true });
          }
        }
      };
      if (typeof input.onProgress === "function") {
        requestOptions.requestObserver = xhr => {
          const progress = () => {
            try {
              if (!signal?.aborted && xhr.status >= 200 && xhr.status < 300)
                input.onProgress(xhr.responseText);
            } catch (_) { /* buffered transports still return the full body */ }
          };
          if (xhr && typeof xhr.addEventListener === "function") xhr.addEventListener("progress", progress);
        };
      }
      if (input.body !== undefined && input.body !== null && method !== "GET" && method !== "HEAD") {
        requestOptions.body = typeof input.body === "string" ? input.body : String(input.body);
      }
      // The API client owns end-to-end cancellation/timeout through AbortController.
      // Disable Zotero.HTTP's 30s default so a longer configured timeout is honored,
      // while still allowing direct callers to request an explicit adapter timeout.
      const timeout = input.timeoutMs !== undefined ? Number(input.timeoutMs) : Number(defaults.timeoutMs);
      requestOptions.timeout = Number.isFinite(timeout) && timeout >= 0 ? timeout : 0;

      try {
        const xhr = await http.request(method, String(url || ""), requestOptions);
        if (signal && signal.aborted) throw abortError();
        const status = Number(xhr && xhr.status || 0);
        if (status === 0) throw new Error(T("网络请求失败（HTTP 状态 0）"));
        return responseFromTransport(xhr, status);
      } catch (error) {
        const status = Number(error && (error.status || (error.xmlhttp && error.xmlhttp.status)) || 0);
        if (status >= 100) {
          const xhr = error.xmlhttp || { status, headers: error.headers || {} };
          return responseFromTransport(xhr, status);
        }
        throw transportError(error);
      } finally {
        if (signal && abortListener && typeof signal.removeEventListener === "function") {
          try { signal.removeEventListener("abort", abortListener); } catch (_error) {}
        }
      }
    };
  }

  return { createZoteroFetch, headersObject, responseFromTransport };
});
