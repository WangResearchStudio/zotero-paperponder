(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.resultValidator = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const SOURCE_TYPES = Object.freeze(["authorClaim", "authorReport", "sourceFact", "aiAnalysis", "needsReview", "personalAnnotation"]);
  const NOTE_SECTIONS = Object.freeze(["一、研究背景与问题", "二、核心观点与研究发现", "三、研究方法", "四、研究逻辑", "五、研究资料", "六、学术贡献与研究局限"]);
  const LEGACY_NOTE_SECTIONS = Object.freeze([
    "一、研究问题与意义",
    "二、前人研究与本文位置",
    "三、核心观点与概念",
    "四、研究方法",
    "五、研究逻辑",
    "六、资料与证据索引",
    "七、学术贡献",
    "八、批判性评价与未决问题",
    "九、研究启发",
    "十、写作借鉴",
    "十一、综述备用段与回查清单"
  ]);

  function validateResultShape(result, expected) {
    const exp = expected || {};
    const issues = [];
    result = result || {};
    if (!result.documentId) issues.push("missing-document-id");
    if (!result.sourceSnapshot) issues.push("missing-source-snapshot");
    if (!Array.isArray(result.records)) issues.push("records-must-be-array");
    const records = Array.isArray(result.records) ? result.records : [];
    const ids = new Set();
    for (const record of records) {
      const id = record.recordId;
      if (!id) issues.push("missing-record-id");
      else if (ids.has(id)) issues.push(`duplicate-record-id:${id}`);
      ids.add(id);
      if (!record.localCode) issues.push(`missing-local-code:${id || "?"}`);
      if (record.sourceType && !SOURCE_TYPES.includes(record.sourceType)) issues.push(`invalid-source-type:${id}:${record.sourceType}`);
      if (record.kind === "personalAnnotation" && record.permissions && record.permissions.allowModel) {
        issues.push(`personal-annotation-model-permission:${id}`);
      }
      if (record.quote && record.quoteStatus !== "verified" && record.locations && record.locations.length === 0) {
        issues.push(`unverified-quote-without-location:${id}`);
      }
    }
    if (Array.isArray(exp.requiredIds)) {
      for (const id of exp.requiredIds) if (!ids.has(id)) issues.push(`required-record-missing:${id}`);
    }
    if (exp.counts) {
      for (const [kind, expectedCount] of Object.entries(exp.counts)) {
        const actual = records.filter((record) => record.kind === kind).length;
        if (actual !== expectedCount) issues.push(`count-mismatch:${kind}:${actual}/${expectedCount}`);
      }
    }
    return { valid: issues.length === 0, issues, recordCount: records.length };
  }

  function validateNoteDraft(draft, options) {
    const opts = options || {};
    const issues = [];
    if (!draft || typeof draft !== "object") return { valid: false, issues: ["draft-missing"], status: "draft" };
    if (!draft.title) issues.push("missing-title");
    const sections = Array.isArray(draft.sections) ? draft.sections : [];
    const legacy = LEGACY_NOTE_SECTIONS.every(h => sections.some(item => item.heading === h));
    const local = globalThis.ZPA?.i18n?.headingsFor(sections) || NOTE_SECTIONS;
    for (const section of legacy ? LEGACY_NOTE_SECTIONS : local) {
      if (!sections.some((item) => item.heading === section && (item.content === undefined || String(item.content).trim()))) issues.push(`missing-section:${section}`);
    }
    const selectedCards = Array.isArray(opts.selectedCardIds) ? opts.selectedCardIds : [];
    // H records are appended locally. Never require a model to return them
    // and never let generated text stand in for an absent annotation.
    const idsOf = rows => new Set((Array.isArray(rows) ? rows : [])
      .flatMap(row => [row?.localCode, row?.recordId]).filter(Boolean)
      .flatMap(id => [id, String(id).split(":").pop()]));
    const cards = idsOf(draft.sources);
    const highlights = idsOf(draft.annotations);
    const present = id => (/(?:^|:)H[1-9]\d*$/.test(id) ? highlights : cards).has(id);
    for (const id of selectedCards) {
      if (!present(id)) issues.push(`selected-card-missing:${id}`);
    }
    const unresolved = (draft.relations || []).filter((relation) => relation.unresolved || !relation.targetId);
    if (unresolved.length) issues.push("dangling-or-unresolved-relations");
    if (Array.isArray(opts.receivedRecordIds)) {
      const received = new Set(opts.receivedRecordIds);
      for (const id of selectedCards) if (!received.has(id) && !present(id)) issues.push(`selected-card-not-received:${id}`);
    }
    if (draft.coverage && draft.coverage.partial) issues.push("partial-input");
    if (opts.hasOldAnalysisOnly) issues.push("old-analysis-not-evidence");
    if (opts.hasHandEditConflict) issues.push("hand-edit-conflict");
    if (opts.unresolvedCodes && opts.unresolvedCodes.length) issues.push("dangling-local-codes");
    return { valid: issues.length === 0, issues, status: issues.length ? "draft" : "complete" };
  }

  function extractJsonFromModel(text) {
    if (typeof text !== "string") throw new Error("model output must be text");
    const trimmed = text.trim().replace(/^<think>[\s\S]*?<\/think>\s*/i, "");
    const fenced = [...trimmed.matchAll(/\x60{3}(?:json|javascript)?\s*([\s\S]*?)\x60{3}/gi)];
    const candidates = [trimmed];
    if (fenced.length === 1) candidates.push(fenced[0][1].trim());
    // Never extract just the first complete card from an interrupted array.
    if (!fenced.length && !/^[{\[]/.test(trimmed)) {
      const start = trimmed.search(/[\[{]/);
      const end = Math.max(trimmed.lastIndexOf("}"), trimmed.lastIndexOf("]"));
      if (start > 0 && end > start) candidates.push(trimmed.slice(start, end + 1));
    }
    for (const candidate of candidates) {
      try {
        let value = JSON.parse(candidate);
        if (typeof value === "string") value = JSON.parse(value);
        if (value && typeof value === "object") return value;
      } catch (_) {}
    }
    throw new Error("模型响应不是可解析 JSON");
  }

  return { SOURCE_TYPES, NOTE_SECTIONS, validateResultShape, validateNoteDraft, extractJsonFromModel };
});
