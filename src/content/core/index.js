(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.index = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function tokenize(text) {
    const value = String(text || "").toLowerCase();
    const latin = value.match(/[a-z0-9][a-z0-9_-]*/g) || [];
    const cjk = value.match(/[\u3400-\u9fff]+/g) || [];
    const tokens = latin.slice();
    for (const run of cjk) {
      if (run.length <= 2) tokens.push(run);
      else for (let i = 0; i < run.length - 1; i++) tokens.push(run.slice(i, i + 2));
    }
    return Array.from(new Set(tokens));
  }

  function normalizeRecord(record) {
    return {
      recordId: record.recordId || `${record.documentId}:${record.localCode}`,
      documentId: record.documentId,
      localCode: record.localCode || "",
      title: record.title || "",
      kind: record.kind || record.type || "sourceFact",
      text: record.text || "",
      tags: Array.isArray(record.tags) ? record.tags : [],
      location: record.location || record.locations && record.locations[0] || null,
      permissions: record.permissions,
      sourceType: record.sourceType || record.kind || record.type || "",
      score: 0,
      matchedTokens: []
    };
  }

  function addRecords(existing, records) {
    const byId = new Map((existing || []).map((record) => [record.recordId, record]));
    for (const incoming of records || []) {
      const normalized = normalizeRecord(incoming);
      if (!normalized.recordId) continue;
      const previous = byId.get(normalized.recordId);
      byId.set(normalized.recordId, Object.assign({}, previous || {}, normalized, {
        tokens: tokenize([normalized.title, normalized.text, ...normalized.tags, normalized.localCode].join(" "))
      }));
    }
    return Array.from(byId.values());
  }

  function search(index, query, options) {
    const queryTokens = tokenize(query);
    const opts = options || {};
    if (!queryTokens.length) return [];
    const terms = String(query || "").toLowerCase().trim();
    const results = [];
    for (const record of index || []) {
      const haystack = `${record.title} ${record.text} ${record.tags.join(" ")} ${record.localCode}`.toLowerCase();
      const matched = queryTokens.filter((token) => (record.tokens || tokenize(haystack)).includes(token));
      let score = matched.length ? matched.length / queryTokens.length : 0;
      if (terms && haystack.includes(terms)) score += 1;
      if (opts.documentIds && !opts.documentIds.includes(record.documentId)) continue;
      if (opts.kinds && opts.kinds.length && !opts.kinds.includes(record.kind)) continue;
      if (opts.tags && opts.tags.length && !opts.tags.some((tag) => record.tags.includes(tag))) continue;
      if (opts.permissionPurpose && !(record.permissions && record.permissions[opts.permissionPurpose === "knowledgeQa" ? "allowKnowledgeQa" : "allowModel"])) {
        if (opts.enforcePermission !== false) continue;
      }
      if (score > 0) results.push(Object.assign({}, record, { score: Number(score.toFixed(3)), matchedTokens: matched }));
    }
    results.sort((a, b) => b.score - a.score || String(a.recordId).localeCompare(String(b.recordId)));
    return results;
  }

  function query(records, text, options) {
    const idx = addRecords([], records || []);
    return search(idx, text, options);
  }

  function localAnswer(records, question, options) {
    const hits = query(records, question, options);
    if (!hits.length) return { found: false, answer: "当前资料中没有足够依据回答这个问题。", citations: [], gaps: ["无匹配记录"] };
    const citations = hits.slice(0, 5).map((hit) => ({
      recordId: hit.recordId,
      documentId: hit.documentId,
      localCode: hit.localCode,
      kind: hit.sourceType || hit.kind,
      location: hit.location,
      score: hit.score
    }));
    return { found: true, answer: `本地检索命中 ${citations.length} 条记录；需结合出处与证据边界判断。`, citations, gaps: [] };
  }

  function invalidate(index, predicate) {
    return (index || []).filter((record) => !predicate(record));
  }

  return { tokenize, addRecords, search, query, localAnswer, invalidate };
});
