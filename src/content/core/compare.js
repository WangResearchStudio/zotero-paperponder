(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.compare = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  const defaultDimensions = () => Object.freeze([T("核心观点"), T("材料与方法"), T("分歧和证据边界"), T("未决问题")]);
  const optionalDimension = () => T("理论脉络");

  function dimensionList(options) {
    const opts = options || {};
    const dims = defaultDimensions().slice();
    if (opts.includeTheory) dims.push(optionalDimension());
    return Object.freeze(dims);
  }

  function normalizeDocuments(documents, removedIds) {
    const removed = new Set(removedIds || []);
    return (documents || []).filter((doc) => !removed.has(doc.documentId || doc.id));
  }

  function independentDocumentGroups(documents) {
    const groups = new Map();
    for (const doc of documents || []) {
      const id = doc.documentId || doc.id;
      if (!id) continue;
      const groupId = doc.sameWorkAs || id;
      if (!groups.has(groupId)) groups.set(groupId, []);
      groups.get(groupId).push(doc);
    }
    return groups;
  }

  function prepareComparison(documents, options) {
    const opts = options || {};
    const active = normalizeDocuments(documents, opts.removedIds);
    const groups = independentDocumentGroups(active);
    const duplicateGroups = [];
    for (const [groupId, docs] of groups.entries()) {
      if (docs.length > 1) duplicateGroups.push({ groupId, documentIds: docs.map((d) => d.documentId || d.id) });
    }
    const available = active.filter((doc) => doc.fullTextAvailable !== false && doc.visible !== false && !doc.missingFullText);
    const independentAvailable = independentDocumentGroups(available);
    const sufficient = independentAvailable.size >= 2;
    const assignments = active.map((doc, index) => Object.assign({}, doc, {
      shortLabel: String.fromCharCode(65 + index),
      documentId: doc.documentId || doc.id
    }));
    return Object.freeze({
      status: sufficient ? "ready" : "insufficient-independent-sources",
      sufficient,
      canCompare: sufficient,
      documents: assignments,
      dimensions: dimensionList(opts),
      duplicateGroups,
      independentCount: independentAvailable.size,
      missingFullText: active.filter((doc) => available.indexOf(doc) < 0).map((doc) => doc.documentId || doc.id),
      reason: sufficient ? "" : T("可用的独立文献不足两篇；请列明同篇异版、缺全文或移除造成的缺口，不开始正式比较。")
    });
  }

  function buildComparisonTable(prepared, cells) {
    if (!prepared || !prepared.canCompare) {
      return { ok: false, status: "blocked", table: null, issues: [{ reason: prepared ? prepared.reason : "missing-prepared-comparison" }] };
    }
    const allowedDocIds = new Set(prepared.documents.map((doc) => doc.documentId));
    const allowedDims = new Set(prepared.dimensions);
    const issues = [];
    const normalized = [];
    for (const cell of cells || []) {
      const issue = !allowedDocIds.has(cell.documentId) ? "document-not-in-comparison"
        : !allowedDims.has(cell.dimension) ? "dimension-not-selected"
        : cell.status === "unverified-quote" ? "quote-unverified"
        : !cell.location ? "missing-location"
        : "";
      if (issue) issues.push({ cell, reason: issue });
      else normalized.push(Object.assign({}, cell));
    }
    if (issues.length) return { ok: false, status: "needsReview", table: null, issues };
    const rows = prepared.dimensions.map((dimension) => ({
      dimension,
      cells: prepared.documents.map((doc) => {
        const cell = normalized.find((item) => item.dimension === dimension && item.documentId === doc.documentId);
        return cell || { documentId: doc.documentId, dimension, status: "not-discussed", text: T("作者未讨论"), location: null };
      })
    }));
    return { ok: true, status: "complete", table: { columns: prepared.documents, dimensions: prepared.dimensions, rows }, issues: [] };
  }

  function countIndependentEvidenceAcrossDocuments(sources) {
    const groups = new Set();
    let independent = 0;
    for (const source of sources || []) {
      if (source.sameOriginGroup) {
        if (!groups.has(source.sameOriginGroup)) {
          groups.add(source.sameOriginGroup);
          independent++;
        }
      } else {
        independent++;
      }
    }
    return independent;
  }

  function summarizeSameOrigin(sources) {
    const groups = new Map();
    for (const source of sources || []) {
      if (!source.sameOriginGroup) continue;
      if (!groups.has(source.sameOriginGroup)) groups.set(source.sameOriginGroup, []);
      groups.get(source.sameOriginGroup).push({
        documentId: source.documentId,
        recordId: source.recordId || `${source.documentId}:${source.localCode}`,
        locations: source.locations || (source.location ? [source.location] : [])
      });
    }
    return Array.from(groups.entries()).map(([groupId, occurrences]) => ({ groupId, occurrences, countedAsIndependentEvidence: 1 }));
  }

  function recomputeAfterRemoval(documents, removedIds, options) {
    const next = prepareComparison(documents, Object.assign({}, options, { removedIds }));
    return Object.assign({}, next, { removedIds: Array.from(removedIds || []) });
  }

  return {
    get DEFAULT_DIMENSIONS(){ return defaultDimensions(); },
    get OPTIONAL_DIMENSION(){ return optionalDimension(); },
    dimensionList,
    prepareComparison,
    buildComparisonTable,
    countIndependentEvidenceAcrossDocuments,
    summarizeSameOrigin,
    recomputeAfterRemoval
  };
});
