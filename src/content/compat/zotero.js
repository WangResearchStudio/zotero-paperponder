(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.zoteroCompat = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  const saveReceipts = new Map();

  function getZotero() {
    if (typeof Zotero === "undefined") throw new Error("Zotero runtime is not available");
    return Zotero;
  }

  function getMainWindow() {
    const z = getZotero();
    return z.getMainWindow ? z.getMainWindow() : z.getMainWindows && z.getMainWindows()[0];
  }

  function safeCall(target, name, args) {
    if (!target || typeof target[name] !== "function") return undefined;
    try { return target[name].apply(target, args || []); } catch (_error) { return undefined; }
  }

  function getSelectedItems(win, tabID) {
    const pane = win?.ZoteroPane;
    if (tabID && pane?.getLibraryView) {
      const view = safeCall(pane, "getLibraryView", [tabID]);
      if (view) return safeCall(view.itemsView, "getSelectedItems", []) || [];
    }
    if (tabID && tabID !== win?.Zotero_Tabs?.selectedID) return [];
    const fromWindow = win && win.ZoteroPane ? safeCall(win.ZoteroPane, "getSelectedItems", []) : undefined;
    if (fromWindow !== undefined) return fromWindow;
    if (typeof ZoteroPane_Local !== "undefined") {
      const fromLocal = safeCall(ZoteroPane_Local, "getSelectedItems", []);
      if (fromLocal !== undefined) return fromLocal;
    }
    return [];
  }

  function getCurrentReader(win, tabID) {
    const z = getZotero();
    try {
      const tabs = win && win.Zotero_Tabs ? win.Zotero_Tabs : z.Zotero_Tabs;
      const id = tabID || tabs?.selectedID;
      if (!id || !tabs || (id === tabs.selectedID && tabs.selectedType !== "reader")) return null;
      const reader = z.Reader?.getByTabID?.(id);
      return reader && (!reader._window || reader._window === win) ? reader : null;
    } catch (_error) {}
    return null;
  }

  function getBestAttachment(item) {
    if (!item) return null;
    try {
      if (typeof item.isAttachment === "function" && item.isAttachment()) return item;
      if (typeof item.getBestAttachment === "function") return item.getBestAttachment();
      if (typeof item.getAttachments === "function") {
        const ids = item.getAttachments();
        if (ids && typeof ids.then === "function") {
          return ids.then((resolved) => {
            const list = Array.isArray(resolved) ? resolved : [];
            return list.length ? getZotero().Items.get(list[0]) : null;
          });
        }
        const list = Array.isArray(ids) ? ids : [];
        return list.length ? getZotero().Items.get(list[0]) : null;
      }
    } catch (_error) {}
    return null;
  }

  function fieldOf(item, name) {
    return item && typeof item.getField === "function" ? item.getField(name) : "";
  }

  // Only use the on-disk revision, never the sync hash or item dateModified.
  // A passive library selection may reuse a label. Every request and write
  // re-reads the content hash, including same-size files with preserved dates.
  const revisions = new WeakMap();

  async function attachmentVersionOf(attachment, passive = false) {
    try {
      if (!attachment || attachment.deleted || !attachment.isPDFAttachment()) return null;
      const before = await attachment.attachmentModificationTime;
      if (!Number.isFinite(before) || before <= 0) return null;
      const cached = revisions.get(attachment);
      if (passive) return cached?.mtime === before ? cached.version : null;
      const hash = await attachment.attachmentHash;
      const after = await attachment.attachmentModificationTime;
      if (before !== after || typeof hash !== "string" || !hash.trim()) return null;
      const version = String(after) + "-" + hash;
      revisions.set(attachment, {mtime:after, version});
      return version;
    } catch (_) {
      return null;
    }
  }

  async function itemIdentity(item, attachment, passive = false) {
    if (!item || item.deleted || !attachment) return null;
    const attachmentVersion = await attachmentVersionOf(attachment, passive);
    if (!attachmentVersion) return null;
    return {
      libraryID: attachment.libraryID,
      parentItemKey: item.key,
      attachmentItemKey: attachment.key,
      attachmentVersion,
      title: fieldOf(item, "title"),
      creators: typeof item.getCreators === "function" ? item.getCreators() : [],
      year: fieldOf(item, "date")
    };
  }

  function pageIndexFrom(raw, fallback) {
    const value = raw && typeof raw === "object"
      ? (raw.pdfPageIndex !== undefined ? raw.pdfPageIndex : (raw.pageIndex !== undefined ? raw.pageIndex : raw.index))
      : undefined;
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
  }

  function pageTextOf(raw) {
    if (typeof raw === "string") return raw;
    if (!raw || typeof raw !== "object") return "";
    if (typeof raw.text === "string") return raw.text;
    if (typeof raw.content === "string") return raw.content;
    if (typeof raw.str === "string") return raw.str;
    if (Array.isArray(raw.lines)) {
      return raw.lines.map((line) => {
        if (typeof line === "string") return line;
        if (!line || typeof line !== "object") return "";
        if (line.text !== undefined) return String(line.text);
        if (line.str !== undefined) return String(line.str);
        return "";
      }).join("\n");
    }
    return "";
  }

  function normalizePages(pages) {
    if (!Array.isArray(pages)) return [];
    const result = [];
    for (let position = 0; position < pages.length; position++) {
      const raw = pages[position];
      if (raw === null || raw === undefined) continue;
      const pdfPageIndex = pageIndexFrom(raw, position);
      if (!Number.isInteger(pdfPageIndex) || pdfPageIndex < 0) continue;
      const printedPage = raw && typeof raw === "object"
        ? (raw.printedPage !== undefined && raw.printedPage !== null ? String(raw.printedPage)
          : (raw.pageLabel !== undefined && raw.pageLabel !== null ? String(raw.pageLabel) : ""))
        : "";
      result.push({ pdfPageIndex, text: pageTextOf(raw), printedPage });
    }
    return result;
  }

  // Zotero returns { text, totalPages, extractedPages }. In the text field
  // page boundaries are form feeds. Whitespace normalization must happen later.
  function normalizeFullTextPayload(result, source, expected = null) {
    if (result == null) return null;
    const obj = typeof result === "string" ? { text: result } :
      Array.isArray(result) ? { pages: result } : result;
    const nested = obj.document || {};
    const rawPages = [obj.pages, obj.pageTexts, obj.structuredPages, nested.pages].find(Array.isArray);
    const count = [expected, obj.totalPages, obj.pageCount, obj.numPages, obj.pagesCount, nested.totalPages]
      .find(n => Number.isInteger(n) && n > 0) || null;
    const extracted = Number.isInteger(obj.extractedPages) ? obj.extractedPages :
      Array.isArray(obj.extractedPages) ? obj.extractedPages.length : null;
    let pages = normalizePages(rawPages);
    const raw = obj.text ?? obj.fullText ?? nested.text;
    let text = typeof raw === "string" ? raw : "";
    if (!pages.some(page => page.text.trim()) && text.trim()) {
      pages = [];
      const parts = text.split("\f");
      // A trailing form feed may be a file terminator. Drop it only when
      // independent page counts prove that it isn't a blank PDF page.
      if (count && parts.length === count + 1 && !parts[parts.length - 1].trim()) parts.pop();
      if ((count === 1 || parts.length > 1) && (!count || parts.length === count)
        && (extracted == null || extracted === parts.length)) {
        pages = normalizePages(parts);
      }
    }
    if (pages.length) text = pages.map(p => p.text).join("\n");
    const pageCount = count || rawPages?.length || pages.length || null;
    const truncated = Boolean(obj.truncated || (extracted !== null && pageCount && extracted < pageCount));
    const inconsistent = Boolean(count && ((extracted != null && extracted > count)
      || (obj.totalPages && obj.totalPages !== count)));
    const hasText = Boolean(text.trim());
    const needsPageMapping = !pages.length || inconsistent;
    const partial = !!(obj.partial || obj.complete === false || inconsistent || truncated || !hasText
      || needsPageMapping || pages.length !== pageCount
      || pages.some((p, i) => p.pdfPageIndex !== i || !p.text.trim()));
    return {
      source, text, pages, pageCount, extractedPages: extracted ?? (pages.length || null),
      hasText, needsPageMapping, truncated, partial, complete: !partial,
      coverage: { partial, truncated, expectedPageCount: pageCount, pageCount: pages.length }
    };
  }

  // Some workers trim leading/trailing blank pages. Query exact page indexes
  // and cross-check against the original text before accepting any mapping.
  async function recoverPageBoundaries(worker, id, original) {
    const n = original.pageCount;
    if (!n || n < 2 || original.truncated || !original.hasText || original.extractedPages !== n) return null;
    const parts = original.text.split("\f");
    const pages = new Array(n);
    let calls = 0;
    const one = async i => {
      if (++calls > 12) throw new Error("page lookup limit");
      const item = await worker.getFullText(id, [i], true);
      if (item?.totalPages !== n || item.extractedPages !== 1 || typeof item.text !== "string"
          || item.text.includes("\f")) throw new Error("ambiguous page");
      return item.text;
    };
    if (parts.length > 1 && parts.length < n) {
      let start = 0;
      while (start < n) {
        pages[start] = await one(start);
        if (pages[start].trim()) break;
        start++;
      }
      if (start + parts.length > n || pages[start].trim() !== parts[0].trim()) return null;
      for (let i = 0; i < parts.length; i++) pages[start + i] = parts[i];
      for (let i = start + parts.length; i < n; i++) {
        pages[i] = await one(i);
        if (pages[i].trim()) return null;
      }
    } else if (n <= 12) {
      for (let i = 0; i < n; i++) pages[i] = await one(i);
    } else return null;
    const flat = s => s.replace(/\s+/g, "");
    if (flat(pages.join("")) !== flat(original.text)) return null;
    return normalizeFullTextPayload({ pages, totalPages: n, extractedPages: n }, "PDFWorker.pageIndexes");
  }

  async function getFullText(attachmentItemID) {
    const z = getZotero();
    if (!attachmentItemID) throw new Error(T("缺少附件标识"));
    const worker = z.PDFWorker;
    let primary = null;
    if (typeof worker?.getFullText === "function") {
      try {
        primary = normalizeFullTextPayload(await worker.getFullText(attachmentItemID, null, true), "PDFWorker.getFullText");
        if (primary?.hasText && primary.needsPageMapping && !primary.truncated) {
          const recovered = await recoverPageBoundaries(worker, attachmentItemID, primary);
          if (recovered) primary = recovered;
        }
      } catch (_) { /* Retain any readable primary text. */ }
    }
    if (primary?.hasText && primary.pages.length) return primary;
    // Only use page data with actual readable content. SDT metadata or an
    // empty page array must never replace a successful plain-text extraction.
    if (typeof worker?.getStructuredDocumentText === "function" && (!primary?.hasText || !primary.truncated)) {
      try {
        const result = await worker.getStructuredDocumentText(attachmentItemID, { isPriority: true });
        const other = normalizeFullTextPayload(result, "PDFWorker.getStructuredDocumentText", primary?.pageCount);
        if (other?.hasText && (!primary?.hasText || (other.complete && other.text.replace(/\s/g, "") === primary.text.replace(/\s/g, "")))) return other;
      } catch (_) {}
    }
    // A previous version's full-text index can survive a PDF replacement.
    // Both PDFWorker methods above read the live file. Never substitute an
    // unversioned index when the current PDF is unreadable or image-only.
    return primary;
  }

  function normalizeTags(tags) {
    if (!Array.isArray(tags)) return [];
    return tags.map((tag) => {
      if (typeof tag === "string") return tag;
      return tag && typeof tag === "object" ? String(tag.tag || tag.name || "") : "";
    }).filter(Boolean);
  }

  function parseAnnotationPosition(value) {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "string") {
      try { value = JSON.parse(value); } catch (_error) { return null; }
    }
    if (Array.isArray(value)) {
      if (Number.isInteger(Number(value[0])) && Number(value[0]) >= 0) {
        return { pageIndex: Number(value[0]), rects: value.slice(1) };
      }
      return { rects: value };
    }
    if (value && typeof value === "object") return Object.assign({}, value);
    return null;
  }

  function annotationPageIndex(data, position) {
    if (Number.isInteger(data.pageIndex) && data.pageIndex >= 0) return data.pageIndex;
    if (Number.isInteger(data.pdfPageIndex) && data.pdfPageIndex >= 0) return data.pdfPageIndex;
    if (position && Number.isInteger(position.pageIndex) && position.pageIndex >= 0) return position.pageIndex;
    return null;
  }

  async function getAnnotations(attachment) {
    const z = getZotero();
    if (!attachment || typeof attachment.getAnnotations !== "function") return [];
    let annotations;
    try { annotations = await attachment.getAnnotations(); } catch (_error) { return []; }
    if (!Array.isArray(annotations)) annotations = annotations ? [annotations] : [];
    const result = [];
    for (const annotation of annotations) {
      let converted = null;
      try {
        if (z.Annotations && typeof z.Annotations.toJSON === "function") converted = await z.Annotations.toJSON(annotation);
      } catch (_error) {}
      const source = converted && typeof converted === "object" ? converted : {};
      const raw = annotation && typeof annotation === "object" ? annotation : {};
      const position = parseAnnotationPosition(
        raw.annotationPosition !== undefined ? raw.annotationPosition
          : (statement(raw.position) ? raw.position : source.position)
      );
      const data = {
        id: raw.id !== undefined ? raw.id : (source.id !== undefined ? source.id : raw.key),
        key: raw.key || source.key || "",
        type: raw.annotationType || source.type || raw.type || "highlight",
        text: raw.annotationText !== undefined ? raw.annotationText : (source.text !== undefined ? source.text : (raw.text || "")),
        comment: raw.annotationComment !== undefined ? raw.annotationComment : (source.comment !== undefined ? source.comment : (raw.comment || "")),
        color: raw.annotationColor !== undefined ? raw.annotationColor : (source.color !== undefined ? source.color : (raw.color || "")),
        pageLabel: raw.annotationPageLabel !== undefined ? raw.annotationPageLabel : (source.pageLabel !== undefined ? source.pageLabel : (raw.pageLabel || "")),
        tags: raw.tags !== undefined ? normalizeTags(raw.tags) : normalizeTags(source.tags),
        pageIndex: raw.pageIndex !== undefined ? raw.pageIndex : source.pageIndex,
        pdfPageIndex: raw.pdfPageIndex !== undefined ? raw.pdfPageIndex : source.pdfPageIndex,
        dateModified: raw.dateModified || source.dateModified || ""
      };
      result.push({
        annotationID: String(data.key || data.id || ""),
        attachmentItemID: attachment.id,
        type: data.type,
        text: String(data.text || ""),
        comment: String(data.comment || ""),
        color: String(data.color || ""),
        pageLabel: String(data.pageLabel || ""),
        pageIndex: annotationPageIndex(data, position),
        position,
        tags: data.tags,
        dateModified: data.dateModified
      });
    }
    return result;
  }

  function statement(value) {
    return Boolean(value);
  }

  async function navigateToLocation(attachmentItemID, location, ownerWindow, expected, isCurrent) {
    if (!attachmentItemID || !location || !Number.isInteger(location.pdfPageIndex) || location.pdfPageIndex < 0
      || location.status === "unresolved" || location.status === "missing") {
      return { ok: false, reason: T("无法精确定位到真实附件的 PDF 页序") };
    }
    const changed = { ok:false, reason:T("PDF 已更换、移除或暂时无法核实，旧页码已停用。请重新打开文件并分析。") };
    try {
      const z = getZotero();
      const file = z.Items.get(attachmentItemID);
      if (!file || !expected?.attachmentVersion || typeof isCurrent !== "function") return changed;
      // A card can stay visible after an external edit. Always read the live file,
      // including for history entries and individual comparison columns.
      const version = await attachmentVersionOf(file);
      if (!isCurrent()) return {ok:false, cancelled:true};
      if (!version || version !== expected.attachmentVersion || z.Items.get(attachmentItemID) !== file ||
          file.deleted || file.key !== expected.attachmentItemKey || file.libraryID !== expected.libraryID ||
          (file.parentKey || file.key) !== expected.parentItemKey) return changed;
      const parent = file.parentID ? z.Items.get(file.parentID) : file;
      if (!parent || parent.deleted || parent.key !== expected.parentItemKey) return changed;
      if (!z.Reader || typeof z.Reader.open !== "function") {
        return { ok: false, reason: T("当前 Zotero 宿主不提供 Reader.open") };
      }
      // Reader.open selects an existing tab in the owner window or passes
      // the location to a new reader before its internal view is ready.
      await z.Reader.open(attachmentItemID, { pageIndex: location.pdfPageIndex }, { window: ownerWindow });
      return { ok: true, mode: "open-reader", attachmentItemID, pageIndex: location.pdfPageIndex };
    } catch (error) {
      return { ok: false, reason: error && error.message ? error.message : T("打开附件失败") };
    }
  }

  function editable(item) {
    if (!item || typeof item.isEditable !== "function") return true;
    try { return Boolean(item.isEditable()); } catch (_error) { return false; }
  }

  function receiptKey(parentItem, options) {
    if (!options || !options.idempotencyKey) return "";
    return `${parentItem.libraryID || ""}:${parentItem.key || ""}:${options.idempotencyKey}`;
  }

  function getNoteText(note) {
    if (!note || typeof note.getNote !== "function") return "";
    try { return String(note.getNote() || ""); } catch (_error) { return ""; }
  }

  function blockedSave(reason) {
    return { ok:false, reason, draftPreserved:true, retryable:false, code:"save-target-unavailable" };
  }

  function parentProblem(z, parent) {
    if (!parent || parent.deleted) return blockedSave(T("父条目已删除，未写入。请先恢复父条目，或复制、导出草稿。"));
    const live = z.Items.getByLibraryAndKey(parent.libraryID, parent.key);
    if (!live || live.deleted || live.id !== parent.id) return blockedSave(T("父条目已移除或发生变化，未写入。草稿已保留。"));
    if (!editable(live)) return blockedSave(T("文库或父条目只读，未写入。草稿已保留。"));
    return null;
  }

  function targetProblem(parent, note, key) {
    if (!note) return blockedSave(T("原子笔记已不存在，未写入。请复制或导出草稿，另存为新笔记。"));
    if (note.deleted) return blockedSave(T("原子笔记在回收站中，未写入。请恢复后重试，或复制、导出草稿另存为新笔记。"));
    if (!note.isNote() || note.key !== key || note.parentKey !== parent.key || note.libraryID !== parent.libraryID)
      return blockedSave(T("目标笔记归属已变化，未写入。草稿已保留。"));
    if (!editable(note)) return blockedSave(T("目标子笔记只读，未写入。草稿已保留。"));
    return null;
  }

  async function saveChildNote(parentItem, html, options) {
    const z = getZotero();
    const opts = options || {};
    if (!z.Items?.getByLibraryAndKey) return blockedSave(T("无法核对笔记归属，未写入。草稿已保留。"));
    const problem = parentProblem(z, parentItem);
    if (problem) return problem;
    if (opts.expectedParentKey && parentItem.key !== opts.expectedParentKey) {
      return { ok: false, reason: T("父条目与保存任务不一致，已保留草稿"), draftPreserved: true };
    }
    if (opts.expectedLibraryID !== undefined && parentItem.libraryID !== opts.expectedLibraryID) {
      return { ok: false, reason: T("文库与保存任务不一致，已保留草稿"), draftPreserved: true };
    }

    const key = receiptKey(parentItem, opts);
    const prior = key && saveReceipts.get(key);
    if (prior && opts.noteItemKey && prior.noteItemKey !== opts.noteItemKey)
      return blockedSave(T("保存记录与当前目标不一致，未写入。草稿已保留。"));
    const existingKey = opts.noteItemKey || prior?.noteItemKey;
    let note = null;
    if (existingKey) {
      note = z.Items.getByLibraryAndKey(parentItem.libraryID, existingKey);
      const issue = targetProblem(parentItem, note, existingKey);
      if (issue) return issue;
      // A previous save is only reusable while its live content still matches.
      if (prior && getNoteText(note) === String(html)) {
        return {ok:true, noteItemKey:existingKey, savedHTML:getNoteText(note),
          libraryID:note.libraryID, parentKey:note.parentKey, reused:true, action:"reused"};
      }
      if ((opts.expectedCurrentNote === undefined || getNoteText(note) !== String(opts.expectedCurrentNote))
        && opts.allowOverwrite !== true) {
        return {
          ok: false,
          reason: T("当前子笔记包含用户手改，需先确认保留或合并"),
          code: "hand-edit-conflict",
          currentNote: getNoteText(note),
          draftPreserved: true
        };
      }
    } else {
      note = new z.Item("note");
      note.libraryID = parentItem.libraryID;
      note.parentKey = parentItem.key;
    }

    const action = existingKey ? "update" : "create";
    try {
      note.setNote(String(html === undefined || html === null ? "" : html));
      await note.saveTx();
    } catch (error) {
      // setNote mutates the cached object before saveTx commits. Its text is
      // not proof of a successful database write after an exception.
      return {ok:false, reason:T("写入子笔记失败，草稿已保留。请核对原笔记后重试。"), draftPreserved:true, retryable:true};
    }

    const noteKey = note.key || existingKey;
    const live = z.Items.getByLibraryAndKey(parentItem.libraryID, noteKey);
    const failed = parentProblem(z, parentItem) || targetProblem(parentItem, live, noteKey);
    if (failed) return failed;
    if (key && noteKey) {
      saveReceipts.set(key, {
        noteItemKey: noteKey,
        parentItemKey: parentItem.key,
        savedAt: new Date().toISOString()
      });
    }
    return {
      ok: true,
      noteItemKey: noteKey,
      savedHTML: getNoteText(note) || String(html),
      libraryID: note.libraryID,
      parentKey: note.parentKey,
      reused: false,
      action
    };
  }

  async function updateProvisionalDraft(parentItem, html) {
    // Drafts are allowed even when the item is read-only: the caller can copy/export them.
    return { ok: true, html, parentItemKey: parentItem && parentItem.key || "" };
  }

  function readerAddonID() {
    return "zotero-paper-assistant@local.invalid";
  }

  function registerSelectionListener(callback) {
    const z = getZotero();
    if (!z.Reader || typeof z.Reader.registerEventListener !== "function") return () => {};
    const handler = (event) => callback(event);
    z.Reader.registerEventListener("renderTextSelectionPopup", handler, readerAddonID());
    return () => {
      if (typeof z.Reader.unregisterEventListener === "function") {
        z.Reader.unregisterEventListener("renderTextSelectionPopup", handler);
      }
    };
  }

  return {
    getZotero, getMainWindow, getSelectedItems, getCurrentReader, getBestAttachment, itemIdentity, attachmentVersionOf,
    getFullText, getAnnotations, navigateToLocation, saveChildNote, updateProvisionalDraft,
    readerAddonID, registerSelectionListener
  };
});
