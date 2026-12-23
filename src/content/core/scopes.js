(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.scopes = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const PURPOSES = Object.freeze(["model", "knowledgeQa", "note", "exportAnnotations"]);
  const PERSONAL_KINDS = new Set(["personalAnnotation", "highlight", "underline", "comment"]);

  function defaultPermissions(kind) {
    const personal = PERSONAL_KINDS.has(kind);
    return Object.freeze({
      includeInNote: true,
      allowModel: personal ? false : true,
      allowKnowledgeQa: personal ? false : true
    });
  }

  function normalizePermissions(input, kind) {
    const defaults = defaultPermissions(kind);
    if (!input || typeof input !== "object") return defaults;
    return Object.freeze({
      includeInNote: input.includeInNote === undefined ? defaults.includeInNote : Boolean(input.includeInNote),
      allowModel: input.allowModel === undefined ? defaults.allowModel : Boolean(input.allowModel),
      allowKnowledgeQa: input.allowKnowledgeQa === undefined ? defaults.allowKnowledgeQa : Boolean(input.allowKnowledgeQa)
    });
  }

  function canUse(record, purpose) {
    if (!record || typeof record !== "object") return false;
    if (!PURPOSES.includes(purpose)) return false;
    if ((purpose === "model" || purpose === "knowledgeQa") && isPersonal(record)) return false;
    const permissions = normalizePermissions(record.permissions, record.kind || record.type);
    if (purpose === "model") return permissions.allowModel === true;
    if (purpose === "knowledgeQa") return permissions.allowKnowledgeQa === true;
    if (purpose === "note") return permissions.includeInNote === true;
    if (purpose === "exportAnnotations") return PERSONAL_KINDS.has(record.kind || record.type) || Boolean(record.personal);
    return false;
  }

  function filterForPurpose(records, purpose, options) {
    const sent = [];
    const excluded = [];
    const reasons = {};
    const scope = options || {};
    const allowedDocumentIds = Array.isArray(scope.documentIds) ? new Set(scope.documentIds) : null;
    for (const record of records || []) {
      let reason = "";
      if (allowedDocumentIds && !allowedDocumentIds.has(record.documentId)) reason = "outside-document-scope";
      else if (!canUse(record, purpose)) reason = "permission-denied";
      else if (scope.onlySelected && record.selected !== true) reason = "not-selected";
      else if (scope.excludedRecordIds && scope.excludedRecordIds.includes(record.recordId)) reason = "actively-excluded";
      if (reason) {
        excluded.push({ recordId: record.recordId || "", reason });
        reasons[record.recordId || `anonymous-${excluded.length}`] = reason;
      } else {
        sent.push(record);
      }
    }
    return Object.freeze({ sent, excluded, reasons, purpose, sentCount: sent.length, excludedCount: excluded.length });
  }

  function buildRequestManifest(payload, receiver, purpose) {
    const records = Array.isArray(payload.records) ? payload.records : [];
    const ids = records.map((record) => record.recordId || `${record.documentId}:${record.localCode || "?"}`);
    return Object.freeze({
      purpose,
      receiver: receiver || { origin: "", host: "", model: "" },
      recordCount: records.length,
      recordIds: ids,
      includePersonalContent: records.some((record) => PERSONAL_KINDS.has(record.kind || record.type)),
      payloadCharacters: JSON.stringify(payload).length,
      createdAt: new Date().toISOString()
    });
  }

  function validateSelection(input, currentContext) {
    if (!input || typeof input.text !== "string" || !input.text.trim()) return { valid: false, reason: "empty-selection" };
    if (!currentContext) return { valid: true, selectionVersion: input.version || 0 };
    if (input.version !== currentContext.selectionVersion) return { valid: false, reason: "stale-selection" };
    if (input.documentId && input.documentId !== currentContext.documentId) return { valid: false, reason: "wrong-document" };
    return { valid: true, selectionVersion: input.version };
  }

  // Copy only documented primitives. Never serialize a Zotero object, attachment
  // identity, permissions or an entire model response into a later request.
  function fields(source, names) {
    const out = {};
    for (const k of names.split(" ")) {
      const v = source?.[k];
      if ((typeof v === "string" && v !== "") || typeof v === "number" || typeof v === "boolean") out[k] = v;
    }
    return out;
  }
  function modelLocation(value) {
    return fields(value,"pdfPageIndex printedPage pdfPageLabel section figure note searchPhrase");
  }
  function modelMetadata(value) {
    const meta = fields(value,"title year publicationTitle volume issue pages DOI");
    if (Array.isArray(value?.creators)) meta.creators = value.creators.map(person =>
      typeof person === "string" ? person : fields(person, "firstName lastName name creatorType"));
    return meta;
  }
  function modelPaper(value) {
    const pages = (value?.pages || []).map(page => fields(page, "pdfPageIndex printedPage text"));
    const paper = pages.length ? {pages} : fields(value,"text");
    if (value?.coverage) {
      paper.coverage = fields(value.coverage,"partial truncated expectedPageCount extractedPages needsPageMapping");
      if (Array.isArray(value.coverage.missingPages)) paper.coverage.missingPages = value.coverage.missingPages.filter(Number.isInteger);
    }
    return paper;
  }
  function modelRecord(record) {
    const card = fields(record, "localCode title kind sourceType text quote quoteStatus what how pros limits scope premises boundary");
    if (record.locations?.length) card.locations = record.locations.map(modelLocation);
    else if (record.location) card.location = modelLocation(record.location);
    return card;
  }
  function isPersonal(record) {
    return !!record && (record.personal === true || [record.kind,record.type,record.sourceType].some(k => PERSONAL_KINDS.has(k)));
  }

  return { fields, modelLocation, modelMetadata, modelPaper, modelRecord, isPersonal, PURPOSES, PERSONAL_KINDS, defaultPermissions, normalizePermissions, canUse, filterForPurpose, buildRequestManifest, validateSelection };
});
