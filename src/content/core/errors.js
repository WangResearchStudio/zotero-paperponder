(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.errors = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  const ERROR_CODES = Object.freeze({
    CANCELLED: "CANCELLED",
    TIMEOUT: "TIMEOUT",
    RATE_LIMIT: "RATE_LIMIT",
    AUTH: "AUTH",
    NETWORK: "NETWORK",
    RESPONSE_FORMAT: "RESPONSE_FORMAT",
    PERMISSION: "PERMISSION",
    CONFIG: "CONFIG",
    WRITE: "WRITE"
  });

  class ZpaError extends Error {
    constructor(code, message, details, retryable) {
      super(message || code);
      this.name = "ZpaError";
      this.code = code || "UNKNOWN";
      this.details = details || {};
      this.retryable = Boolean(retryable);
    }
  }

  function classifyStatus(status, retryAfter) {
    if (status === 401 || status === 403) return new ZpaError(ERROR_CODES.AUTH, T("认证或权限不足（HTTP ") + status + T("），请检查密钥和模型访问权限"), { status }, false);
    if (status === 429) return new ZpaError(ERROR_CODES.RATE_LIMIT, T("请求受限（HTTP 429），请检查额度或稍后重试"), { status, retryAfter: retryAfter || null }, true);
    if (status === 408 || status === 504) return new ZpaError(ERROR_CODES.TIMEOUT, T("请求超时"), { status }, true);
    if (status === 404) return new ZpaError(ERROR_CODES.RESPONSE_FORMAT, T("接口地址不存在（HTTP 404）：请检查 API 路径，例如 /v1/chat/completions"), { status }, false);
    if (status === 405) return new ZpaError(ERROR_CODES.RESPONSE_FORMAT, T("接口不接受 POST（HTTP 405）：请检查 API 地址是否为聊天请求端点，例如 /v1/chat/completions"), { status }, false);
    if (status === 400) return new ZpaError(ERROR_CODES.RESPONSE_FORMAT, T("请求参数无效（HTTP 400）：请检查模型名称与接口格式"), { status }, false);
    if (status >= 500) return new ZpaError(ERROR_CODES.NETWORK, T("服务暂时不可用（HTTP ") + status + "）", { status }, true);
    return new ZpaError(ERROR_CODES.RESPONSE_FORMAT, `${T("服务返回异常状态：")}${status}`, { status }, false);
  }

  function normalizeError(error, cancelled) {
    if (cancelled) return new ZpaError(ERROR_CODES.CANCELLED, T("任务已取消"), {}, false);
    if (error instanceof ZpaError) return error;
    if (error && error.name === "AbortError") return new ZpaError(ERROR_CODES.CANCELLED, T("任务已取消"), {}, false);
    if (error && error.code === "ETIMEDOUT") return new ZpaError(ERROR_CODES.TIMEOUT, T("连接超时"), {}, true);
    return new ZpaError(ERROR_CODES.NETWORK, T("网络请求失败或响应无法解析"), {}, true);
  }

  function recoverableMessage(error) {
    const normalized = normalizeError(error);
    return {
      code: normalized.code,
      message: normalized.message,
      retryable: normalized.retryable,
      keepDraft: normalized.code !== ERROR_CODES.CANCELLED
    };
  }

  return { ERROR_CODES, ZpaError, classifyStatus, normalizeError, recoverableMessage };
});
