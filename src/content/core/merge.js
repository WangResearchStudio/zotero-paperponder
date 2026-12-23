(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.merge = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const COMPLETENESS_STATES = Object.freeze(["unselected", "excluded", "merged", "needsReview", "unexpectedlyOmitted"]);

  function stableKey(record) {
    return record.recordId || `${record.documentId}:${record.localCode}`;
  }

  function mergeSourceCards(existingCards, incomingCard, options) {
    const cards = (existingCards || []).map((card) => Object.assign({}, card, {
      locations: Array.isArray(card.locations) ? card.locations.slice() : []
    }));
    const existingIndex = cards.findIndex((card) => stableKey(card) === stableKey(incomingCard));
    const existingByCode = existingIndex >= 0 ? cards[existingIndex] : cards.find((card) => card.documentId === incomingCard.documentId && card.localCode === incomingCard.localCode);
    const now = (options && options.now) || new Date().toISOString();

    if (!existingByCode) {
      cards.push(Object.assign({}, incomingCard, {
        locations: (incomingCard.locations || []).slice(),
        status: incomingCard.status || "merged",
        updatedAt: now
      }));
      return { cards, action: "created", conflicts: [] };
    }

    const merged = Object.assign({}, existingByCode, {
      locations: (existingByCode.locations || []).concat(incomingCard.locations || []),
      status: existingByCode.status || incomingCard.status || "merged",
      updatedAt: now
    });
    // Keep the first occurrence of an identical location; preserve all distinct occurrences.
    const seen = new Set();
    merged.locations = merged.locations.filter((loc) => {
      const key = JSON.stringify(loc);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const conflicts = [];
    const sameContent = String(existingByCode.text || "") === String(incomingCard.text || "");
    if (!sameContent && existingByCode.localCode === incomingCard.localCode) {
      merged.status = "needsReview";
      merged.conflict = {
        reason: "same-local-code-different-content",
        existingText: existingByCode.text || "",
        incomingText: incomingCard.text || "",
        detectedAt: now
      };
      conflicts.push(merged.conflict);
    }
    if (existingIndex < 0) cards.push(merged);
    else cards[existingIndex] = merged;
    return { cards, action: conflicts.length ? "conflict-preserved" : "merged", conflicts };
  }

  function mergeAll(existingCards, incomingCards, options) {
    let cards = existingCards || [];
    const actions = [];
    const conflicts = [];
    for (const incoming of incomingCards || []) {
      const result = mergeSourceCards(cards, incoming, options);
      cards = result.cards;
      actions.push({ recordId: stableKey(incoming), action: result.action });
      conflicts.push(...result.conflicts);
    }
    return { cards: cards.map((card) => Object.assign({}, card, { locations: (card.locations || []).slice() })), actions, conflicts };
  }

  function assessCompleteness(input) {
    const selected = Array.isArray(input.selectedIds) ? input.selectedIds.slice() : [];
    const received = new Set(Array.isArray(input.receivedIds) ? input.receivedIds : []);
    const states = {};
    const missing = [];
    const unresolvedCodes = [];
    for (const id of selected) {
      if (received.has(id)) states[id] = "merged";
      else {
        states[id] = "unexpectedlyOmitted";
        missing.push(id);
      }
    }
    for (const id of input.unselectedIds || []) states[id] = "unselected";
    for (const id of input.excludedIds || []) states[id] = "excluded";
    for (const id of input.needsReviewIds || []) {
      if (states[id] !== "unexpectedlyOmitted" && states[id] !== "excluded") states[id] = "needsReview";
      if (states[id] === "needsReview") unresolvedCodes.push(id);
    }
    const coverage = input.coverage || {};
    const reasons = [];
    if (missing.length) reasons.push("selected-records-omitted");
    if (unresolvedCodes.length) reasons.push("needs-review");
    if (coverage.partial || coverage.truncated) reasons.push("partial-input");
    if (coverage.missingPages && coverage.missingPages.length) reasons.push("missing-pages");
    if (input.unresolvedCodes && input.unresolvedCodes.length) reasons.push("dangling-or-conflicting-codes");
    if (input.hasUnresolvedHandEditConflict) reasons.push("hand-edit-conflict");
    if (input.hasOldAnalysisOnly) reasons.push("old-analysis-is-not-evidence");
    const complete = reasons.length === 0;
    return Object.freeze({ status: complete ? "complete" : "draft", complete, states, missing, unresolvedCodes, reasons });
  }

  function planSave({ saveTaskID, parentItemKey, noteItemKey, confirmedSnapshot, currentNote, newDraft, userEdited }) {
    if (!saveTaskID || !parentItemKey) throw new Error("saveTaskID and parentItemKey are required");
    const sameSnapshot = confirmedSnapshot === newDraft;
    const action = noteItemKey ? "update" : "create";
    const conflicts = [];
    if (noteItemKey && userEdited && currentNote !== confirmedSnapshot) {
      if (newDraft !== confirmedSnapshot) conflicts.push({ type: "hand-edit-conflict", message: "当前笔记包含用户手改，需读者选择保留或合并" });
    }
    return Object.freeze({
      saveTaskID,
      parentItemKey,
      noteItemKey: noteItemKey || null,
      action,
      idempotencyKey: `${parentItemKey}:${saveTaskID}`,
      sameSnapshot,
      conflicts,
      requiresChoice: conflicts.length > 0,
      canWrite: conflicts.length === 0
    });
  }

  function applySaveResult(registry, plan, result) {
    const next = Object.assign({}, registry);
    const key = plan.idempotencyKey;
    if (next[key]) return { registry: next, reused: true, noteItemKey: next[key].noteItemKey };
    next[key] = { noteItemKey: result.noteItemKey, parentItemKey: plan.parentItemKey, saveTaskID: plan.saveTaskID, savedAt: result.savedAt || new Date().toISOString() };
    return { registry: next, reused: false, noteItemKey: result.noteItemKey };
  }

  return { COMPLETENESS_STATES, mergeSourceCards, mergeAll, assessCompleteness, planSave, applySaveResult };
});
