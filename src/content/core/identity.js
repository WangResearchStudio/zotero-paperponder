(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.identity = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const CODE_PATTERN = /^(M|A|S|H)([1-9][0-9]*)$/;

  function requireText(value, name) {
    if (typeof value !== "string" || !value.trim()) throw new Error(`${name} must be a non-empty string`);
    return value.trim();
  }

  function normalizeIdentity(input) {
    if (!input || typeof input !== "object") throw new Error("identity is required");
    const libraryID = input.libraryID;
    if (libraryID === undefined || libraryID === null || libraryID === "") throw new Error("identity.libraryID is required");
    const parentItemKey = requireText(input.parentItemKey, "identity.parentItemKey");
    const attachmentItemKey = requireText(input.attachmentItemKey, "identity.attachmentItemKey");
    const attachmentVersion = input.attachmentVersion === undefined ? "unknown" : String(input.attachmentVersion);
    return Object.freeze({
      libraryID,
      parentItemKey,
      attachmentItemKey,
      attachmentVersion,
      title: typeof input.title === "string" ? input.title : "",
      creators: Array.isArray(input.creators) ? input.creators.slice() : [],
      year: input.year === undefined ? "" : String(input.year)
    });
  }

  function documentIdFromIdentity(input) {
    const id = normalizeIdentity(input);
    return `${id.libraryID}/${id.parentItemKey}/${id.attachmentItemKey}@${id.attachmentVersion}`;
  }

  function sameIdentity(a, b) {
    try {
      const left = normalizeIdentity(a);
      const right = normalizeIdentity(b);
      return left.libraryID === right.libraryID
        && left.parentItemKey === right.parentItemKey
        && left.attachmentItemKey === right.attachmentItemKey
        && left.attachmentVersion === right.attachmentVersion;
    } catch (_error) {
      return false;
    }
  }

  function validateLocalCode(code) {
    if (typeof code !== "string" || !CODE_PATTERN.test(code)) {
      throw new Error(`invalid local code: ${String(code)}`);
    }
    return code;
  }

  function sourceRef(documentId, localCode) {
    return Object.freeze({
      documentId: requireText(documentId, "documentId"),
      localCode: validateLocalCode(localCode)
    });
  }

  function stableRecordId(documentId, localCode) {
    return `${requireText(documentId, "documentId")}:${validateLocalCode(localCode)}`;
  }

  function allocateLocalCode(prefix, existingCodes) {
    const kind = String(prefix || "").toUpperCase();
    if (!/^[MASH]$/.test(kind)) throw new Error(`invalid prefix: ${prefix}`);
    const used = new Set((existingCodes || []).map((code) => String(code).toUpperCase()));
    let max = 0;
    for (const code of used) {
      const match = /^[MASH]([1-9][0-9]*)$/.exec(code);
      if (match && code[0] === kind) max = Math.max(max, Number(match[1]));
    }
    let next = max + 1;
    while (used.has(`${kind}${next}`)) next++;
    return `${kind}${next}`;
  }

  function createTaskContext(input) {
    const identity = normalizeIdentity(input.identity);
    const taskID = requireText(input.taskID, "taskID");
    const selectionVersion = input.selectionVersion === undefined ? "full" : String(input.selectionVersion);
    return Object.freeze({
      taskID,
      identity,
      documentId: documentIdFromIdentity(identity),
      selectionVersion,
      sourceView: typeof input.sourceView === "string" ? input.sourceView : "reader",
      selectionText: typeof input.selectionText === "string" ? input.selectionText : "",
      createdAt: input.createdAt || new Date().toISOString()
    });
  }

  function isResponseCurrent(task, current) {
    if (!task || !current) return false;
    if (task.cancelled || task.status === "cancelled" || task.status === "stale") return false;
    if (!sameIdentity(task.identity, current.identity)) return false;
    if (String(task.selectionVersion) !== String(current.selectionVersion)) return false;
    return task.documentId === documentIdFromIdentity(current.identity);
  }

  function markStale(task) {
    return Object.assign({}, task, { status: "stale", staleAt: new Date().toISOString() });
  }

  return {
    CODE_PATTERN,
    normalizeIdentity,
    documentIdFromIdentity,
    sameIdentity,
    validateLocalCode,
    sourceRef,
    stableRecordId,
    allocateLocalCode,
    createTaskContext,
    isResponseCurrent,
    markStale
  };
});
