(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.locations = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  function asNonNegativeInt(value) {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }

  function normalizeLocation(input) {
    if (!input || typeof input !== "object") return Object.freeze({ status: "unresolved" });
    const pdfPageIndex = asNonNegativeInt(input.pdfPageIndex);
    const loc = {
      pdfPageIndex,
      pdfPageLabel: typeof input.pdfPageLabel === "string" ? input.pdfPageLabel : "",
      printedPage: input.printedPage === undefined || input.printedPage === null ? "" : String(input.printedPage),
      section: typeof input.section === "string" ? input.section : "",
      figure: typeof input.figure === "string" ? input.figure : "",
      note: typeof input.note === "string" ? input.note : "",
      searchPhrase: typeof input.searchPhrase === "string" ? input.searchPhrase : "",
      status: input.status || (pdfPageIndex !== null || input.section || input.figure || input.note || input.searchPhrase ? "verified" : "unresolved")
    };
    return Object.freeze(loc);
  }

  function locationKey(loc) {
    const x = normalizeLocation(loc);
    return [
      x.pdfPageIndex === null ? "" : `pdf:${x.pdfPageIndex}`,
      x.printedPage ? `printed:${x.printedPage}` : "",
      x.section ? `section:${x.section}` : "",
      x.figure ? `figure:${x.figure}` : "",
      x.note ? `note:${x.note}` : "",
      x.searchPhrase ? `phrase:${x.searchPhrase}` : ""
    ].filter(Boolean).join("|") || "unresolved";
  }

  function dedupeLocations(locations) {
    const seen = new Set();
    const result = [];
    for (const location of locations || []) {
      const normalized = normalizeLocation(location);
      const key = locationKey(normalized);
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(normalized);
    }
    return result;
  }

  function formatLocation(input) {
    const loc = normalizeLocation(input);
    const parts = [];
    if (loc.printedPage) parts.push(`${T("印刷页")} ${loc.printedPage}`);
    if (loc.pdfPageIndex !== null) parts.push(loc.pdfPageLabel || `${T("PDF 第")} ${loc.pdfPageIndex + 1} ${T("页")}`);
    if (loc.section) parts.push(loc.section);
    if (loc.figure) parts.push(loc.figure);
    if (loc.note) parts.push(loc.note);
    if (loc.searchPhrase) parts.push(`${T("检索词“")}${loc.searchPhrase}”`);
    return parts.length ? parts.join("，") : T("位置待核");
  }

  function readerTarget(location, attachmentItemID) {
    const loc = normalizeLocation(location);
    if (loc.status === "unresolved" || loc.pdfPageIndex === null) {
      return Object.freeze({ navigable: false, reason: T("无法精确定位，禁止伪造跳转"), location: loc });
    }
    if (attachmentItemID === undefined || attachmentItemID === null || attachmentItemID === "") {
      return Object.freeze({ navigable: false, reason: T("缺少真实附件标识，禁止伪造跳转"), location: loc });
    }
    return Object.freeze({ navigable: true, attachmentItemID, pageIndex: loc.pdfPageIndex, location: loc });
  }

  function assessCoverage(pages, options) {
    const list = Array.isArray(pages) ? pages.slice() : [];
    const sorted = list.slice().sort((a, b) => Number(a.pdfPageIndex) - Number(b.pdfPageIndex));
    const indexes = sorted.map((page) => Number(page.pdfPageIndex)).filter(Number.isInteger);
    const expected = options && Number.isInteger(options.expectedPageCount) ? options.expectedPageCount : null;
    const missing = [];
    if (expected && expected > 0) {
      for (let i = 0; i < expected; i++) if (!indexes.includes(i)) missing.push(i);
    } else if (indexes.length) {
      const max = Math.max(...indexes);
      for (let i = 0; i <= max; i++) if (!indexes.includes(i)) missing.push(i);
    }
    const emptyPages = sorted.filter((page) => !String(page.text || "").trim()).map((page) => page.pdfPageIndex);
    const outOfOrder = list.some((page, index) => index > 0 && Number(page.pdfPageIndex) < Number(list[index - 1].pdfPageIndex));
    const truncated = Boolean(options && options.truncated);
    return Object.freeze({
      pageCount: list.length,
      sortedPages: sorted,
      missingPages: missing,
      emptyPages,
      outOfOrder,
      truncated,
      partial: missing.length > 0 || emptyPages.length > 0 || outOfOrder || truncated,
      status: missing.length || emptyPages.length || outOfOrder || truncated ? "needsReview" : "complete"
    });
  }

  return { normalizeLocation, locationKey, dedupeLocations, formatLocation, readerTarget, assessCoverage };
});
