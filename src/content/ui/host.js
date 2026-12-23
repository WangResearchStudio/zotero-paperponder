(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.host = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TASK_LABELS = Object.freeze({
    quickGuide: "快速导读",
    researchMethods: "研究方法",
    researchLogic: "研究逻辑",
    argumentCheck: "检验论证",
    sourceExtract: "资料提取",
    literatureNote: "文献笔记",
    translateSelection: "选文翻译",
    compareReadings: "文献对读",
    knowledgeQa: "知识库问答",
    exportAnnotations: "仅导出标注"
  });

  const SELECTION_TASKS = new Set(["translateSelection"]);
  const STRUCTURED_TASKS = new Set(["researchMethods", "researchLogic", "argumentCheck", "sourceExtract", "compareReadings", "knowledgeQa"]);
  const NOTE_CODE_RE = /(?:^|[^A-Za-z0-9])([MAS]\d+)(?![0-9])/g;

  function createHost(deps) {
    const options = deps || {};
    const render = options.render;
    const buttons = options.buttons;
    function buttonRows() {
      if (!buttons) return render.PERSISTENT_ENTRIES;
      const list = buttons.list().map(({id,label,scope})=>({id,label,scope,primary:id==="literatureNote"}));
      const rows = [];
      for (let index=0; index<list.length; index+=2) rows.push(list.slice(index,index+2));
      return rows;
    }
    function buttonFor(id) {
      return buttons?.list().find(item=>item.id===id);
    }
    const compat = options.compat;
    const persistence = options.persistence;
    const core = options.core || {};
    const api = options.api || {};
    const states = new Map();
    const saveRegistry = {};
    let taskCounter = 0;


    // Item-pane instances have independent tasks, selections, drafts and history.
    function ensureState(window, dock) {
      if (!dock) {
        const id = window?.Zotero_Tabs?.selectedID;
        for (const state of states.values()) {
          if (state.window === window && state.dockState?.tabID === id) return state;
        }
      }
      const key = dock || window;
      let state = states.get(key);
      if (!state) {
        state = {
          window,
          document: window && window.document,
          title: "未选择文献",
          locationLabel: "",
          activeEntry: "",
          resultHtml: "",
          result: null,
          histories: new Map(),
          selection: null,
          selectionEpoch: 0,
          selectionVersion: 0,
          records: [],
          documentModels: new Map(),
          knowledge: null,
          compare: null,
          noteDraft: null,
          noteItemKey: null,
          noteConfirmedSnapshot: "",
          lastSavedNote: "",
          pendingSaveTaskID: "",
          settingsOpen: false,
          settingsNotice: "",
          job: null,
          retryTask: null,
          running: null,
          lastError: null,
          askScope: "full",
          question: "",
          sourceFilter: "",
          translationDisplay: "comparison",
          selectedJudgmentId: "",
          item: null,
          attachment: null,
          identity: null,
          documentId: "",
          reader: null,
          selectedItems: [],
          sectionItem: null,
          sectionTabType: "",
          dockState: null,
          dockManager: null
        };
        states.set(key, state);
      }
      return state;
    }

    function getZoteroSafe() {
      try { return compat && typeof compat.getZotero === "function" ? compat.getZotero() : null; } catch (_error) { return null; }
    }

    function fieldOf(item, name) {
      try { return item && typeof item.getField === "function" ? item.getField(name) : ""; } catch (_error) { return ""; }
    }

    function isAttachment(item) {
      try { return Boolean(item && typeof item.isAttachment === "function" && item.isAttachment()); } catch (_error) { return false; }
    }

    function parentOf(attachment, zotero) {
      if (!attachment) return null;
      if (attachment.parentItem) return attachment.parentItem;
      if (attachment.parentItemID !== undefined && zotero && zotero.Items && typeof zotero.Items.get === "function") {
        try { return zotero.Items.get(attachment.parentItemID); } catch (_error) {}
      }
      if (attachment.parentKey && zotero && zotero.Items && typeof zotero.Items.getByLibraryAndKey === "function") {
        try { return zotero.Items.getByLibraryAndKey(attachment.libraryID, attachment.parentKey); } catch (_error) {}
      }
      return null;
    }

    async function awaitMaybe(value) {
      return value && typeof value.then === "function" ? value : value;
    }

    async function resolveItemPair(rawItem, reader) {
      const zotero = getZoteroSafe();
      let item = rawItem || null;
      let attachment = null;
      if (!item && reader && reader.itemID !== undefined && zotero && zotero.Items && typeof zotero.Items.get === "function") {
        try { item = zotero.Items.get(reader.itemID); } catch (_error) { item = null; }
      }
      if (!item) return { item: null, attachment: null, reader: reader || null };
      if (isAttachment(item)) {
        attachment = item;
        item = parentOf(attachment, zotero) || item;
      } else {
        attachment = compat && typeof compat.getBestAttachment === "function" ? await awaitMaybe(compat.getBestAttachment(item)) : null;
      }
      if (!attachment && reader && reader.itemID !== undefined && zotero && zotero.Items && typeof zotero.Items.get === "function") {
        try {
          const candidate = zotero.Items.get(reader.itemID);
          if (isAttachment(candidate)) {
            attachment = candidate;
            if (item === candidate) item = parentOf(candidate, zotero) || item;
          }
        } catch (_error) {}
      }
      return { item, attachment, reader: reader || null };
    }

    const readerVersions = new WeakMap();
    const unavailable = "无法核实当前 PDF 的版本。请确认文件已下载并可读取，再重新选择文献。";
    const changedFile = "PDF 已变化或暂时无法读取，已停止操作。请重新打开当前文件后再试。";

    async function identityOf(pair, passive = false) {
      if (!pair?.item || !pair.attachment) return null;
      try { return await compat.itemIdentity(pair.item, pair.attachment, passive); }
      catch (_) { return null; }
    }

    async function stillCurrent(context) {
      if (!context?.identity || !context.attachment) return false;
      const version = await compat.attachmentVersionOf(context.attachment);
      return !!version && version === context.identity.attachmentVersion;
    }

    async function compareFilesCurrent(state, internal) {
      if (!internal.compareSnapshot) return true;
      if (!state.compare) return false;
      for (const snap of internal.compareSnapshot) {
        const doc = state.compare?.documents?.find(d => d.documentId === snap.documentId);
        if (!doc || !await stillCurrent(doc)) return false;
      }
      return true;
    }

    function selectionVersionFor(state) {
      return state.selection ? state.selection.version : `none-${state.selectionEpoch}`;
    }

    function contextForTask(state, task, selectionOnly) {
      const bound = SELECTION_TASKS.has(task) || (["sourceExtract","custom"].includes(task) && selectionOnly) || (task === "knowledgeQa" && state.askScope === "selection");
      const selectionVersion = bound ? selectionVersionFor(state) : "full";
      const identity = state.identity || null;
      return {
        identity,
        attachment: state.attachment,
        documentId: state.documentId || "",
        selectionVersion,
        selection: state.selection ? Object.assign({}, state.selection, { documentId: state.documentId || state.selection.documentId || "" }) : null
      };
    }

    function currentSelectionForRequest(state) {
      if (!state.selection) return null;
      return {
        text: state.selection.text,
        version: state.selection.version,
        documentId: state.selection.documentId || state.documentId,
        location: state.selection.location || null
      };
    }

    function contextFingerprint(state) {
      const identity = state.identity || {};
      return [
        state.documentId || "",
        identity.libraryID,
        identity.parentItemKey,
        identity.attachmentItemKey,
        identity.attachmentVersion,
        state.attachment && (state.attachment.id || state.attachment.key),
        state.selection ? state.selection.version : "",
        state.selectedItems && state.selectedItems.length
      ].join("|");
    }

    async function refreshContext(state, optionsMayForce) {
      const force = Boolean(optionsMayForce && optionsMayForce.force);
      const sectionItem = state.sectionItem || null;
      const sectionTabType = state.sectionTabType || "";
      const generation = state.contextGeneration = (state.contextGeneration || 0) + 1;
      const tabID = state.dockState?.tabID;
      state.contextReady = false;
      try {
        const reader = await awaitMaybe(compat && typeof compat.getCurrentReader === "function" ? compat.getCurrentReader(state.window, tabID) : null);
        const selectedRaw = await awaitMaybe(compat && typeof compat.getSelectedItems === "function" ? compat.getSelectedItems(state.window, state.dockState?.tabID) : []);
        const selected = Array.isArray(selectedRaw) ? selectedRaw.slice() : [];
        // A parent item may own several PDFs. Prefer the open reader's actual file.
        const activeFile = reader?.itemID != null ? getZoteroSafe()?.Items?.get?.(reader.itemID) : null;
        const isReader = sectionTabType === "reader" || !!reader;
        const primary = isReader ? (isAttachment(activeFile) ? activeFile : null)
          : selected[0] || sectionItem;
        const pair = await resolveItemPair(primary, reader);
        const identity = await identityOf(pair, !!optionsMayForce?.passive && !reader && !state.job);
        if (generation !== state.contextGeneration || state.sectionItem !== sectionItem || (state.sectionTabType || "") !== sectionTabType) return state;
        if (reader && identity && !readerVersions.has(reader)) readerVersions.set(reader, identity.attachmentVersion);
        const previousDocumentId = state.documentId;
        const samePair = state.item?.id === pair.item?.id && state.attachment?.id === pair.attachment?.id;
        state.reader = reader || null;
        state.selectedItems = selected;
        state.item = pair.item || null;
        state.attachment = pair.attachment || null;
        state.identity = identity || null;
        state.documentId = identity && core.identity && typeof core.identity.documentIdFromIdentity === "function"
          ? core.identity.documentIdFromIdentity(identity) : (identity ? `${identity.libraryID}/${identity.parentItemKey}/${identity.attachmentItemKey}@${identity.attachmentVersion}` : "");
        state.title = fieldOf(state.item, "title") || (identity && identity.title) || "未选择文献";
        state.locationLabel = state.reader ? "PDF" : (selected.length > 1 ? `已选 ${selected.length} 项` : state.attachment ? "PDF" : "");
        try {
          const page = reader?._internalReader?._state?.primaryViewStats?.pageIndex;
          if (Number.isInteger(page) && page >= 0) state.locationLabel = "PDF 第 " + (page + 1) + " 页";
        } catch (_) {}
        // Resolving the first digest on demand must not clear a typed question.
        // Changing papers before either digest is available still resets the pane.
        if (!samePair || (previousDocumentId && previousDocumentId !== state.documentId)) {
          if (samePair && previousDocumentId) {
            state.documentModels.delete(previousDocumentId);
            state.records = state.records.filter(r => r.documentId !== previousDocumentId);
          }
          changeDocument(state);
        }
        state.contextReady = Boolean(state.identity && state.documentId);
        if (!force && state._lastFingerprint === contextFingerprint(state)) return state;
        state._lastFingerprint = contextFingerprint(state);
        return state;
      } catch (_error) {
        return state;
      }
    }

    function clearSelectionState(state) {
      state.selection = null;
      state.selectionEpoch += 1;
      state.selectionVersion = state.selectionEpoch;
      state.askScope = state.askScope === "selection" ? "full" : state.askScope;
    }

    function sessionApiKey() {
      if (typeof options.getSessionApiKey === "function") {
        try {
          const current = options.getSessionApiKey();
          return current === null || current === undefined ? "" : String(current);
        } catch (_error) {
          return "";
        }
      }
      return "";
    }

    function configRaw() {
      let base = {};
      try { base = options.getApiConfig ? options.getApiConfig() : {}; } catch (_error) { base = {}; }
      base = base && typeof base === "object" ? Object.assign({}, base) : {};
      base.apiKey = sessionApiKey();
      return base;
    }

    function configStatus(raw) {
      const input = raw || configRaw();
      const fallback = {
        provider: input.provider || "openai-compatible",
        baseUrl: input.baseUrl || "",
        origin: api.originOf ? api.originOf(input.baseUrl || "") : "",
        model: input.model || "",
        apiKey: input.apiKey || "",
        authorizedOrigin: input.authorizedOrigin || "",
        apiKeySessionOnly: true
      };
      try {
        if (api.validateConfig) {
          const validated = api.validateConfig(Object.assign({}, input, { apiKeySessionOnly: true }));
          if (!validated.apiKey) return { ready: false, config: validated, receiver: receiverOf(validated), error: "尚未设置 API 密钥" };
          if (!validated.authorizedOrigin) return { ready: false, config: validated, receiver: receiverOf(validated), error: "尚未确认密钥授权域名" };
          return { ready: true, config: validated, receiver: receiverOf(validated), error: "" };
        }
      } catch (error) {
        const status = String(error && error.message || "API 配置不完整");
        const message = !fallback.baseUrl || !fallback.model ? status
          : (!fallback.apiKey ? "尚未设置 API 密钥"
            : (!fallback.authorizedOrigin ? "尚未确认密钥授权域名" : status));
        return { ready: false, config: fallback, receiver: receiverOf(fallback), error: message };
      }
      if (!fallback.baseUrl || !fallback.model) {
        return { ready: false, config: fallback, receiver: receiverOf(fallback), error: "API 配置不完整" };
      }
      if (!fallback.apiKey) return { ready: false, config: fallback, receiver: receiverOf(fallback), error: "尚未设置 API 密钥" };
      if (!fallback.authorizedOrigin) return { ready: false, config: fallback, receiver: receiverOf(fallback), error: "尚未确认密钥授权域名" };
      return { ready: true, config: fallback, receiver: receiverOf(fallback), error: "" };
    }

    function receiverOf(config) {
      return {
        origin: config && (config.origin || (api.originOf ? api.originOf(config.baseUrl || "") : "")) || "",
        host: config && config.baseUrl ? String(config.baseUrl).replace(/^https?:\/\//i, "").split("/")[0] : "",
        model: config && config.model || ""
      };
    }

    function makeFetch(impl, state) {
      if (typeof impl === "function") return impl;
      if (typeof options.fetchImpl === "function") return options.fetchImpl;
      if (state && state.window && typeof state.window.fetch === "function") return state.window.fetch.bind(state.window);
      return typeof fetch === "function" ? fetch.bind(globalThis) : null;
    }

    function makeClient(config, state) {
      if (!api || typeof api.createClient !== "function") throw new Error("API 客户端不可用");
      return api.createClient(makeFetch(null, state), config);
    }

    function nextTaskID(task) {
      taskCounter += 1;
      return `task-${taskCounter}-${task}`;
    }

    // One timeline per version of an attachment in this pane. Keep only
    // results and their view state. Never retain clients or request bodies.
    const viewKeys = {
      literatureNote: ["noteDraft", "noteDocumentId", "noteItemKey", "noteConfirmedSnapshot", "lastSavedNote", "savedHTML", "pendingSaveTaskID"],
      researchLogic: ["selectedJudgmentId"],
      sourceExtract: ["sourceFilter"],
      translateSelection: ["translation", "translationDisplay"],
      knowledgeQa: ["knowledge"],
      compareReadings: ["compare"]
    };
    function saveView(state) {
      const h = state.histories.get(state.documentId);
      const entry = h?.entries[h.index];
      if (!state.result || state.result.stale || entry?.result !== state.result) return;
      for (const key of viewKeys[state.result.task] || []) {
        const value = state[key];
        // A comparison holds Zotero items and document models. Share those
        // read-only objects, while isolating the editable document list.
        entry.view[key] = key === "compare" && value
          ? { ...value, documents: value.documents.map(d => ({ ...d })) } : value;
      }
    }

    function publishAnswer(state) {
      const result = state.result;
      state.resultHtml = renderResultBody(state);
      if (result && !result.truncated && !result.stale && result.documentId && result.documentId === state.documentId) {
        let h = state.histories.get(result.documentId);
        if (!h) {
          h = { entries: [], index: -1 };
          state.histories.set(result.documentId, h);
        }
        h.index = h.entries.push({ result, view: {}, scroll: 0 }) - 1;
        saveView(state);
      }
      refreshDock(state);
    }

    function historyInfo(state) {
      const h = state.histories?.get(state.documentId);
      if (!h?.entries.length || state.settingsOpen || state.running) return null;
      const current = h.entries[h.index]?.result === state.result;
      const label = i => h.entries[i]?.result.buttonLabel || TASK_LABELS[h.entries[i]?.result.task] || "";
      return { total: h.entries.length, current: current ? h.index + 1 : 0,
        previous: label(h.index - 1), next: label(h.index + 1), resume: label(h.index) };
    }

    function restoreAnswer(state, index) {
      const h = state.histories.get(state.documentId);
      const entry = h?.entries[index];
      if (!entry || entry.result.documentId !== state.documentId) return;
      h.index = index;
      state.result = entry.result;
      Object.assign(state, entry.view);
      if (entry.view.compare) {
        state.compare = { ...entry.view.compare, documents: entry.view.compare.documents.map(d => ({ ...d })) };
      }
      state.activeEntry = entry.result.buttonId || entry.result.task;
      state.retryTask = null;
      state.selectionHint = false;
      state.lastError = null;
      state.resultHtml = renderResultBody(state);
    }

    function stepHistory(state, step) {
      if (state.running || state.job || state.settingsOpen || !state.contextReady) return;
      const h = state.histories.get(state.documentId);
      if (!h?.entries[h.index + step]) return;
      if (state.result === h.entries[h.index].result) {
        h.entries[h.index].scroll = state.dockState?.mount?.querySelector(".zpa-scroll")?.scrollTop || 0;
        saveView(state);
      }
      restoreAnswer(state, h.index + step);
      refreshDock(state);
      const scroll = state.dockState?.mount?.querySelector(".zpa-scroll");
      if (scroll) scroll.scrollTop = h.entries[h.index].scroll;
    }

    function changeDocument(state) {
      clearSelectionState(state);
      Object.assign(state, { result: null, resultHtml: "", retryTask: null, lastError: null, activeEntry: "",
        noteDraft: null, noteDocumentId: "", noteItemKey: null, pendingSaveTaskID: "", noteConfirmedSnapshot: "",
        lastSavedNote: "", savedHTML:"", compare: null, knowledge: null, selectedJudgmentId: "", sourceFilter: "",
        translation: null, askScope: "full", question: "", expandedEntries: false, selectionHint: false });
      const h = state.histories.get(state.documentId);
      if (h) restoreAnswer(state, h.index);
    }

    // Update only the selection indicator. Selecting text must not replace an
    // editor, lose focus or reset the reading position in the result pane.
    function updateSelection(state, hint = false) {
      state.selectionHint = hint;
      const mount = state.dockState?.mount;
      if (!mount) return;
      const chip = mount.querySelector("[data-action='clear-selection']");
      if (chip) {
        chip.hidden = !state.selection;
        chip.textContent = render.selectionLabel(state.selection);
        chip.title = render.selectionTitle(state.selection);
      }
      const note = mount.querySelector(".zpa-select-hint");
      if (note) note.hidden = !hint;
      const scope = mount.querySelector("[data-role='ask-scope']");
      if (scope) scope.value = state.askScope;
    }

    function refreshDock(state) {
      saveView(state);
      const manager = state && state.dockManager;
      if (!manager) return;
      if (state.dockState?.kind === "section" && typeof manager.render === "function") {
        manager.render(state.dockState);
        return;
      }
      if (typeof manager.refreshWindow === "function") manager.refreshWindow(state.window);
      else if (typeof manager.refreshAll === "function") manager.refreshAll();
    }

    function showMessage(state, message, details) {
      state.result = null;
      state.resultHtml = render.renderErrorPanel({ message: message || "操作未完成", retryable: false, draftPreserved: Boolean(details && details.draftPreserved) });
      refreshDock(state);
    }

    // Acquire the lock before reading Zotero or the PDF. A second click must
    // never create another paid request while preparation is still pending.
    function matchesActiveTab(state) {
      const dock = state.dockState, win = state.window;
      if (!dock || !win || win.closed) return false;
      if (dock.tabID && dock.tabID !== win.Zotero_Tabs?.selectedID) return false;
      if (dock.sectionTabType === "reader" || state.reader) {
        return compat.getCurrentReader(win)?.itemID === state.attachment?.id && !!state.attachment;
      }
      const selected = compat.getSelectedItems(win, dock.tabID);
      const itemID = selected?.[0]?.id;
      if (!itemID || (dock.sectionItem && dock.sectionItem.id !== itemID)) return false;
      return itemID === state.item?.id || itemID === state.attachment?.id;
    }

    async function runOnce(state, operation) {
      if (state.job || state.running) return;
      const start = configStatus();
      const job = { receiver: receiverFromStatus(start), apiConfig: { baseUrl: start.config?.baseUrl },
        ready: start.ready, hadDock: Boolean(state.dockState), item: state.sectionItem, tab: state.window?.Zotero_Tabs?.selectedID,
        selection: state.selection?.version };
      state.job = job;
      state.retryTask = null;
      try {
        return await operation(job);
      } catch (_) {
        if (state.job === job) {
          state.running = null;
          showMessage(state, "任务处理失败。请检查当前文献和 API 设置后重试。");
        }
      } finally {
        if (state.job === job) state.job = null;
      }
    }

    function displayReply(state, internal, text, truncated = false) {
      state.result = {
        task: internal.task, buttonId: internal.buttonId, buttonLabel: internal.taskLabel, documentId: internal.context.documentId,
        selectionVersion: internal.context.selectionVersion, sourceLabel: state.title,
        selectionText: internal.selectionOnly ? internal.selectionText : "",
        scopeLabel: internal.scopeLabel, locationLabel: state.locationLabel,
        plain: true, truncated, output: { rawText: text }, complete: false,
        coverageNotice: internal.model?.partial && !internal.selectionOnly
          ? core.workflow.coverageDescription(internal.model).reason : ""
      };
      publishAnswer(state);
    }

    function renderSourceBadgeFor(state, result) {
      if (!result) return "";
      return render.renderSourceBadge({
        label: result.sourceLabel || state.title || "当前文献",
        location: result.locationLabel || state.locationLabel || "",
        documentId: result.documentId || state.documentId
      }, result.stale ? "stale" : "current");
    }

    function recordsForDocument(state, documentId) {
      if (!documentId) return (state.records || []).slice();
      return (state.records || []).filter((record) => record.documentId === documentId);
    }

    function filterRenderableSources(state, cards) {
      if (!state.sourceFilter) return cards || [];
      return (cards || []).filter((card) => (card.type || card.materialType || "") === state.sourceFilter);
    }

    function renderResultBody(state) {
      const result = state.result;
      if (!result) return state.resultHtml || "";
      let body = "";
      const output = result.output || {};
      if (result.plain) {
        body = result.task === "custom" && !result.truncated && !result.stale
          ? render.paragraph(output.rawText) : render.renderReply(output.rawText, result.truncated);
        if (!result.stale && result.task === "compareReadings" && state.compare) {
          body += render.renderCompareControls({ ...state.compare, table: null, notice: "" });
        }
      } else if (result.task === "quickGuide") {
        body = render.renderGuideResult(Object.assign({}, output, {
          inputRange: { label: result.scopeLabel || "当前论文", complete: result.complete !== false },
          pageIndexes: result.stale ? [] : (state.documentModels.get(result.documentId)?.pages || []).filter(p => p.text?.trim()).map(p => p.pdfPageIndex),
          displayState: { collapsed: false }
        }));
      } else if (result.task === "researchMethods") {
        body = render.renderMethodCards(output.methods || output.records || []) + render.paragraph(output.summary);
      } else if (result.task === "researchLogic") {
        const cards = (output.judgments || output.records || []).map((card) => Object.assign({}, card, {
          selected: card.recordId === state.selectedJudgmentId
        }));
        body = render.topic("从什么问题出发", output.question) + render.topic("写作路径", output.approach)
          + render.renderLogic(cards) + render.topic("结论与写作借鉴", output.relationSummary, true);
      } else if (result.task === "argumentCheck") {
        body = render.renderArgumentCheck(output);
      } else if (result.task === "sourceExtract") {
        const cards = filterRenderableSources(state, output.sources || output.records || []);
        body = render.renderSourceCards(cards, { filter: state.sourceFilter });
        if (!cards.length) body += `<div class="zpa-warning">当前筛选条件下没有资料卡。</div>`;
      } else if (result.task === "translateSelection") {
        body = render.renderTranslation(Object.assign({}, state.translation || {}, {
          displayMode: state.translationDisplay,
          original: (state.translation && state.translation.original) || (result.selectionText || ""),
          text: (state.translation && state.translation.text) || output.text || ""
        }));
      } else if (result.task === "literatureNote") {
        body = render.renderNotePreview(state.noteDraft || { status: "draft", markdown: "", completeness: { missing: [] } });
      } else if (result.task === "compareReadings") {
        const compareState = state.compare || {};
        body = render.renderCompareControls(compareState) + render.paragraph(output.question)
          + (compareState.table ? render.renderCompare(compareState.prepared, compareState.table) : "")
          + render.paragraph(output.differences) + render.paragraph(output.sameOrigin) + render.paragraph(output.nextQuestion);
      } else if (result.task === "knowledgeQa") {
        body = render.renderKnowledge(state.knowledge || { hits: [], localAnswer: { answer: "尚无本地结果" } });
      } else if (result.task === "exportAnnotations") {
        body = render.renderAnnotationExport(output.records || [], result.annotationsHtml || "");
      } else {
        body = render.renderGuideResult({ text: output.rawText || output.text || "" });
      }
      if (result.coverageNotice && (result.plain || result.task !== "quickGuide")) body = `<div class="zpa-warning">${render.escapeHtml(result.coverageNotice)}</div>` + body;
      if (result.notice) body = `<div class="zpa-warning">${render.escapeHtml(result.notice)}</div>` + body;
      const title = render.resultTitle(result.task, result.buttonLabel || TASK_LABELS[result.task], result);
      return (result.stale ? renderSourceBadgeFor(state, result) : "") + title + '<div class="zpa-body">' + body + '</div>';
    }

    function mergeIncomingRecords(state, incoming) {
      if (!incoming || !incoming.length) return;
      const existing = state.records || [];
      if (core.merge && typeof core.merge.mergeAll === "function") {
        const merged = core.merge.mergeAll(existing, incoming);
        state.records = merged.cards;
        if (merged.conflicts && merged.conflicts.length) {
          state.lastError = { code: "NEEDS_REVIEW", message: "同一编号出现不同内容，已保留原卡并标记待核", retryable: false };
        }
      } else {
        const byId = new Map(existing.map((record) => [record.recordId, record]));
        for (const record of incoming) byId.set(record.recordId, record);
        state.records = Array.from(byId.values());
      }
    }

    function modelProviderNeeded(task, selectionOnly) {
      return !["translateSelection", "exportAnnotations"].includes(task) && !(["sourceExtract","custom"].includes(task) && selectionOnly);
    }

    async function ensureDocumentModel(state, context) {
      if (!context || !context.identity || !context.attachment) {
        return { ok: false, error: "当前文献缺少真实附件身份，不能建立文档模型" };
      }
      const id = context.documentId;
      if (state.documentModels.get(id)?.complete) return { ok: true, model: state.documentModels.get(id) };
      let fullText = null;
      try {
        const attachmentID = context.attachment.id !== undefined ? context.attachment.id : context.attachment.key;
        if (compat && typeof compat.getFullText === "function") fullText = await awaitMaybe(compat.getFullText(attachmentID));
      } catch (_error) {
        fullText = null;
      }
      if (!await stillCurrent(context)) {
        state.documentModels.delete(id);
        return {ok:false, error:changedFile};
      }
      const model = core.workflow && typeof core.workflow.buildDocumentModel === "function"
        ? core.workflow.buildDocumentModel({
          identity: context.identity,
          documentId: context.documentId,
          attachmentItemID: context.attachment.id !== undefined ? context.attachment.id : context.attachment.key,
          title: state.title
        }, fullText, {
          metadata: {
            title: context.identity?.title || state.title || "",
            creators: context.identity && context.identity.creators || [],
            year: context.identity && context.identity.year || ""
          }
        })
        : { documentId: context.documentId, identity: context.identity, pages: [], text: "", coverage: { status: "needsReview", missingPages: [], partial: true }, complete: false, partial: true, hasText: false, metadata: { title: state.title || "" } };
      if (!model.hasText) {
        state.documentModels.delete(id);
        return { ok: false, error: "没有读到 PDF 正文，未发送请求。请确认附件已下载、能打开并能选中文字。若是扫描件，请先做 OCR 文字识别，再重新点击功能按钮。" };
      }
      state.documentModels.set(id, model);
      return { ok: true, model };
    }

    function receiverFromStatus(status) {
      return status && status.receiver ? status.receiver : { origin: "", host: "", model: "" };
    }

    function normalizedEndpoint(value) {
      try {
        if (typeof api.normalizeBaseUrl === "function") return api.normalizeBaseUrl(value || "");
      } catch (_error) {}
      return String(value || "").trim().replace(/\/+$/, "");
    }

    function receiverStillMatches(internal, status) {
      const previous = internal && internal.receiver || {};
      const current = receiverFromStatus(status);
      if (String(previous.origin || "") !== String(current.origin || "")) return false;
      if (String(previous.host || "") !== String(current.host || "")) return false;
      if (String(previous.model || "") !== String(current.model || "")) return false;
      const previousEndpoint = normalizedEndpoint(internal && internal.apiConfig && internal.apiConfig.baseUrl || "");
      const currentEndpoint = normalizedEndpoint(status && status.config && status.config.baseUrl || "");
      return previousEndpoint === currentEndpoint;
    }

    function prepareModelTask(state, task, settings) {
      if (state.job || state.running) return;
      saveView(state);
      settings = { ...settings, button: settings?.button || buttonFor(task) };
      state.activeEntry = settings.button?.id || task;
      state.result = null;
      state.expandedEntries = false;
      return runOnce(state, job => buildModelTask(state, task, settings, job));
    }

    async function buildModelTask(state, task, settings, job) {
      const opts = settings || {};
      if (state.running) return;
      await refreshContext(state);
      if (state.job !== job) return;
      if (!state.contextReady || !state.identity || !state.attachment) return showMessage(state, unavailable);
      if (state.reader && readerVersions.get(state.reader) !== state.identity.attachmentVersion) {
        return showMessage(state, "当前 PDF 已更新，请关闭旧阅读页，重新打开文件后再分析。");
      }
      const selectionOnly = Boolean(opts.selectionOnly);
      const selection = currentSelectionForRequest(state);
      if (selectionOnly && (!selection || job.selection !== selection.version)) {
        return showMessage(state, "选区已变化，请重新选择文字。");
      }
      if ((SELECTION_TASKS.has(task) || (["sourceExtract","custom"].includes(task) && selectionOnly)) && !selection) {
        return showMessage(state, "当前没有可用的选区；请先在 PDF 中选择文字。");
      }
      if (task === "argumentCheck" && !state.selectedJudgmentId) {
        return showMessage(state, "请先在研究逻辑结果中勾选一条判断，再检验论证。");
      }
      let model = null;
      if (modelProviderNeeded(task, selectionOnly)) {
        state.resultHtml = render.preparing(opts.button?.label || TASK_LABELS[task]);
        refreshDock(state);
        const ensured = await ensureDocumentModel(state, {
          identity: state.identity,
          documentId: state.documentId,
          attachment: state.attachment,
          item: state.item
        });
        if (state.job !== job) return;
        if (!ensured.ok) return showMessage(state, ensured.error);
        model = ensured.model;
        if (!state.contextReady || model.documentId !== state.documentId) return showMessage(state, "提取时已切换文献，请对当前文献重新发起分析。");
      }
      const taskID = nextTaskID(task);
      const context = contextForTask(state, task, selectionOnly);
      const taskContext = core.identity && typeof core.identity.createTaskContext === "function"
        ? core.identity.createTaskContext({
          identity: context.identity,
          taskID,
          selectionVersion: context.selectionVersion,
          selectionText: selection && selection.text || ""
        })
        : { taskID, identity: context.identity, documentId: context.documentId, selectionVersion: context.selectionVersion };
      const status = configStatus();
      const receiver = receiverFromStatus(status);
      const currentContext = {
        identity: context.identity,
        documentId: context.documentId,
        selectionVersion: context.selectionVersion
      };
      let records = recordsForDocument(state, context.documentId);
      let requestInput = {
        task, buttonPrompt: opts.button?.prompt,
        source: context.identity,
        currentContext,
        taskContext,
        receiver,
        scope: { documentIds: [context.documentId] },
        records,
        paper: model,
        metadata: model && model.metadata || { title: state.title },
        selection,
        selectionOnly,
        languageMode: opts.languageMode || "auto",
        targetLanguage: opts.targetLanguage || "",
        question: opts.question || ""
      };
      if (task === "translateSelection" || (task === "custom" && selectionOnly)) {
        requestInput.records = [];
        requestInput.paper = null;
        requestInput.metadata = null;
      } else if (task === "sourceExtract" && selectionOnly) {
        requestInput.records = [];
        requestInput.paper = null;
        requestInput.metadata = model && model.metadata || { title: state.title };
      } else if (task === "researchLogic") {
        requestInput.records = records.filter(r => /^[MS]\d+$/.test(r.localCode || ""));
      } else if (["quickGuide", "researchMethods", "sourceExtract", "custom"].includes(task)) {
        requestInput.records = [];
      } else if (task === "argumentCheck") {
        const selected = records.find((record) => record.recordId === state.selectedJudgmentId && core.scopes.canUse(record, "model"));
        if (!selected) return showMessage(state, "所选判断已不在当前结果中，请重新选择。");
        requestInput.records = records.filter((record) => record.recordId === selected.recordId || (record.localCode || "").startsWith("S") || (record.localCode || "").startsWith("M"));
        requestInput.selectedJudgment = selected;
      } else if (task === "literatureNote") {
        requestInput.records = records;
      }
      let request;
      if (task === "knowledgeQa") {
        request = core.workflow && typeof core.workflow.buildKnowledgeQaRequest === "function"
          ? core.workflow.buildKnowledgeQaRequest({ question: opts.question || "", hits: opts.hits || [], scopeLabel: opts.scopeLabel || "当前文献", receiver })
          : { ok: false, error: "knowledge-request-builder-unavailable" };
      } else if (core.requestBuilder && typeof core.requestBuilder.buildRequest === "function") {
        request = core.requestBuilder.buildRequest(requestInput);
      } else {
        request = { ok: false, error: "request-builder-unavailable" };
      }
      if (!request || !request.ok) {
        return showMessage(state, `请求范围检查未通过：${request && request.error ? request.error : "无法构建请求"}`);
      }
      const internal = {
        task,
        taskID,
        request,
        taskContext,
        context,
        model,
        selectionOnly,
        selectionText: selection && selection.text || "",
        question: opts.question || "",
        prepared: opts.prepared || null,
        hits: opts.hits || [],
        buttonId: opts.button?.id, taskLabel: opts.button?.label || TASK_LABELS[task] || task,
        scopeLabel: model && !selectionOnly
          ? ((task === "argumentCheck" || task === "literatureNote") ? opts.scopeLabel + " · " : "") + core.workflow.coverageDescription(model).label
          : opts.scopeLabel || "仅当前选区",
        configReady: status.ready,
        configError: status.error,
        apiConfig: { baseUrl: status.config?.baseUrl },
        receiver,
        allRecords: records.slice(),
        compareSnapshot: opts.compareSnapshot || null
      };
      return sendTask(state, internal, job);
    }

    function currentTaskIsFresh(state, internal) {
      if (!state.identity || !state.documentId) return false;
      if (internal.context && internal.context.identity) {
        if (core.identity && typeof core.identity.sameIdentity === "function") {
          if (!core.identity.sameIdentity(internal.context.identity, state.identity)) return false;
        } else if (JSON.stringify(internal.context.identity) !== JSON.stringify(state.identity)) return false;
      }
      if (internal.context && internal.context.documentId !== state.documentId) return false;
      const currentVersion = contextForTask(state, internal.task, internal.selectionOnly).selectionVersion;
      if (String(currentVersion) !== String(internal.context.selectionVersion)) return false;
      if (internal.compareSnapshot && !state.compare) return false;
      if (internal.compareSnapshot && state.compare) {
        if (state.compare.prepared?.dimensions?.join("|") !== internal.prepared?.dimensions?.join("|")) return false;
        const currentKeys = new Set(state.selectedItems.map(item => item.key));
        if (state.compare.selectionKeys.some(key => !currentKeys.has(key)) ||
            currentKeys.size !== state.compare.selectionKeys.length) return false;
        const active = (state.compare.documents || []).filter((doc) => !(state.compare.removedIds || []).includes(doc.documentId));
        if (active.length !== internal.compareSnapshot.length) return false;
        for (const snap of internal.compareSnapshot) {
          const doc = active.find(doc => doc.documentId === snap.documentId && doc.attachmentVersion === snap.attachmentVersion);
          if (!doc || doc.attachment?.deleted) return false;
        }
      }
      return true;
    }

    function isTaskCurrent(state, internal) {
      if (!internal || !internal.taskContext) return false;
      const context = contextForTask(state, internal.task, internal.selectionOnly);
      const current = { identity: context.identity, documentId: context.documentId, selectionVersion: context.selectionVersion };
      if (core.identity && typeof core.identity.isResponseCurrent === "function") {
        return core.identity.isResponseCurrent(internal.taskContext, current);
      }
      return internal.context && internal.context.documentId === context.documentId && internal.context.selectionVersion === context.selectionVersion;
    }

    function trackGeneration(state, run) {
      let timer;
      function tick() {
        if (state.running !== run || state.window?.closed) return;
        try { render.updateProgress(state.dockState?.mount, run); } catch (_) {}
        // Also align with the next elapsed second when no stream data arrives.
        const next = 1000 - ((Date.now() - run.started) % 1000);
        timer = setTimeout(tick, Math.min(240, next + 5));
      }
      tick();
      return () => clearTimeout(timer);
    }

    async function sendTask(state, internal, job) {
      if (state.job !== job || state.running) return;
      if (!await compareFilesCurrent(state, internal)) return showMessage(state, changedFile);
      await refreshContext(state);
      if (state.job !== job || state.window?.closed || (job.hadDock && !state.dockState)) return;
      const status = configStatus();
      if (!status.ready) {
        state.resultHtml = "";
        state.result = null;
        return openSettingsForState(state, status.error || "请完成 API 设置，保存后重新点击功能按钮。");
      }
      if (!job.ready || !receiverStillMatches(job, status) || !receiverStillMatches(internal, status)) {
        return showMessage(state, "准备期间 API 地址或模型已变化。未发送，请重新点击功能按钮。");
      }
      if (!matchesActiveTab(state) || job.tab !== state.window?.Zotero_Tabs?.selectedID || job.item?.id !== state.dockState?.sectionItem?.id
          || (internal.selectionOnly && job.selection !== state.selection?.version)) {
        return showMessage(state, "文献或选区已变化，任务已停止。");
      }
      if (internal.request.manifest?.includePersonalContent) {
        return showMessage(state, "本次请求包含个人批注，已停止发送。");
      }
      if (!state.contextReady || (state.reader && readerVersions.get(state.reader) !== state.identity?.attachmentVersion)
          || !isTaskCurrent(state, internal) || !currentTaskIsFresh(state, internal)) {
        showMessage(state, "文献、附件版本或选区已变化，已取消本次发送并保留旧结果来源标识。");
        return;
      }
      const taskID = internal.taskID;
      const client = makeClient(status.config, state);
      state.activeEntry = internal.buttonId || internal.task;
      state.expandedEntries = false;
      state.result = null;
      const run = state.running = { taskID, task: internal.task, taskLabel: internal.taskLabel || TASK_LABELS[internal.task] || internal.task, client,
        scope: internal.scopeLabel, model: status.config.model, started: Date.now(), progress: { phase: "waiting" },
        title: state.title, documentId: state.documentId };
      state.resultHtml = "";
      refreshDock(state);
      const stop = run.stop = trackGeneration(state, run);
      let response;
      try {
        const long = ["researchLogic", "literatureNote", "compareReadings", "sourceExtract"].includes(internal.task);
        const compact = internal.compact;
        const limit = compact ? 32768 : long || /reason|think|r1|o[1-9]|gpt-5/i.test(run.model) ? 16384 : 8192;
        const hint = compact ? "\n本次精简重试。优先完整给出必要字段和结论，每段不超过两句，省去重复说明，保留证据位置。"
          + (internal.task === "researchLogic" ? "仅列最关键的 1 至 3 个判断，控制在 600 字以内，保持 JSON 完整。" : "") : "";
        response = await client.complete({ system: internal.request.prompt + hint, user: internal.request.user }, {
          timeoutMs: Math.max(status.config.timeoutMs || 0, 300000),
          maxOutputTokens: limit,
          beforeFallback: async () => {
            if (!await compareFilesCurrent(state, internal) || !await stillCurrent(internal.context)) return false;
            const live = configStatus();
            return state.job === job && state.running === run && live.ready && live.config.apiKey === status.config.apiKey
              && receiverStillMatches(job, live) && matchesActiveTab(state) && currentTaskIsFresh(state, internal);
          },
          onProgress(info) { if (state.running === run) run.progress = info; }
        });
      } catch (error) {
        if (state.running !== run) return;
        state.running = null;
        if (state.documentId !== internal.context.documentId) { refreshDock(state); return; }
        const normalized = core.errors && typeof core.errors.normalizeError === "function" ? core.errors.normalizeError(error, client.cancelled) : error;
        if (client.cancelled || normalized.code === "CANCELLED") {
          state.resultHtml = `<div class="zpa-warning">任务已取消，未继续发送后续请求。已保留当前内容。</div>`;
          refreshDock(state);
          return;
        }
        state.lastError = {
          limited: !!normalized.details?.limited,
          code: normalized.code || "ERROR",
          message: normalized.message || "任务失败",
          retryable: Boolean(normalized.retryable),
          draftPreserved: internal.task === "literatureNote"
        };
        const errorHtml = render.renderErrorPanel(state.lastError);
        if (internal.task === "literatureNote" && state.noteDraft && state.noteDocumentId === internal.context.documentId) {
          state.resultHtml = render.renderNotePreview(Object.assign({}, state.noteDraft, { notice: state.lastError.message })) + errorHtml;
        } else {
          state.resultHtml = errorHtml;
        }
        if (state.lastError.retryable) state.retryTask = { ...internal, compact: state.lastError.limited || internal.compact };
        refreshDock(state);
        return;
      } finally { stop(); }
      if (state.running !== run) return;
      state.running = null;
      await refreshContext(state);
      if (state.job !== job) return;
      const compareOK = await compareFilesCurrent(state, internal);
      if (state.job !== job) return;
      const sameDocument = compareOK && state.contextReady && state.documentId === internal.context.documentId;
      // A completed translation belongs to the text sent with that request,
      // independent of any later selection. Never change the live selection.
      const translation = sameDocument && internal.task === "translateSelection";
      if (!translation && (!sameDocument || !isTaskCurrent(state, internal) || !currentTaskIsFresh(state, internal))) {
        const result = {
          task: internal.task, buttonId:internal.buttonId, buttonLabel:internal.taskLabel, output: { rawText: response.text }, documentId: internal.context.documentId,
          selectionVersion: internal.context.selectionVersion, sourceLabel: internal.context.identity?.title || internal.scopeLabel,
          locationLabel: "", stale: true, plain: true,
          notice: "生成期间文献或选区已改变。以下保留当时的回答，未写入当前文献。"
        };
        if (!response.truncated && result.documentId) {
          const h = state.histories.get(result.documentId) || { entries: [], index: -1 };
          h.index = h.entries.push({result,view:{},scroll:0}) - 1;
          state.histories.set(result.documentId,h);
        }
        if (sameDocument) {
          state.result = result;
          state.resultHtml = renderResultBody(state);
        }
        refreshDock(state);
        return;
      }
      if (response.truncated) {
        state.retryTask = { ...internal, compact: !response.interrupted };
        return displayReply(state, internal, response.text, response.interrupted ? "interrupted" : true);
      }
      try {
        await applyModelResponse(state, internal, response);
      } catch (_) {
        displayReply(state, internal, response.text);
      }
    }

    function extractMentionedCodes(markdown) {
      const codes = new Set();
      let match;
      NOTE_CODE_RE.lastIndex = 0;
      while ((match = NOTE_CODE_RE.exec(String(markdown || ""))) !== null) codes.add(match[1]);
      return Array.from(codes);
    }

    async function loadAnnotations(state, context) {
      const id = context.documentId;
      if (!context.attachment) return [];
      let raw = [];
      try { raw = compat && typeof compat.getAnnotations === "function" ? await awaitMaybe(compat.getAnnotations(context.attachment)) : []; } catch (_error) { raw = []; }
      const model = state.documentModels.get(id) || { documentId: id };
      const records = core.workflow && typeof core.workflow.annotationsToRecords === "function"
        ? core.workflow.annotationsToRecords(raw || [], model) : [];
      return records;
    }

    function formatKnowledgeAnswer(output) {
      if (!output) return "";
      if (output.shortAnswer) {
        const docs = Array.isArray(output.perDocument) && output.perDocument.length
          ? "\n" + output.perDocument.map((item) => typeof item === "string" ? item : JSON.stringify(item)).join("\n")
          : "";
        return output.shortAnswer + docs + (output.limitations?.length ? "\n" + output.limitations.join("\n") : "");
      }
      return output.rawText || "";
    }

    async function applyModelResponse(state, internal, response) {
      const task = internal.task;
      if (task === "custom") return displayReply(state, internal, response.text);
      const model = internal.model || state.documentModels.get(internal.context.documentId) || { documentId: internal.context.documentId, pages: [], partial: true, coverage: { missingPages: [] } };
      let output;
      try {
        output = core.workflow && typeof core.workflow.normalizeTaskOutput === "function"
          ? core.workflow.normalizeTaskOutput(task, response.text || "", model, {
            existingRecords: recordsForDocument(state, internal.context.documentId),
            selectionText: internal.selectionText,
            languageMode: internal.request && internal.request.material && internal.request.material.languageMode,
            targetLanguage: internal.request && internal.request.material && internal.request.material.targetLanguage,
            prepared: internal.prepared
          })
          : { kind: task, rawText: response.text || "", structured: false, records: [] };
      } catch (_) {
        return displayReply(state, internal, response.text);
      }
      if (STRUCTURED_TASKS.has(task) && !output.structured) {
        return displayReply(state, internal, response.text);
      }
      if (task === "literatureNote") {
        const annotations = await loadAnnotations(state, internal.context);
        if (state.documentId !== internal.context.documentId) {
          return showMessage(state, "读取标注时已切换文献，已停止组装笔记。");
        }
        const records = recordsForDocument(state, internal.context.documentId).slice();
        const allSources = records.concat(annotations).filter((record) => !core.scopes || core.scopes.canUse(record, "note"));
        const selectedIds = allSources.map((record) => record.localCode || record.recordId).filter(Boolean);
        const annotationCodes = annotations.map((record) => record.localCode).filter(Boolean);
        const mentioned = extractMentionedCodes(output.rawText || "");
        const receivedIds = mentioned.concat(annotationCodes);
        const codeSet = new Set(records.map((record) => record.localCode).concat(annotationCodes).filter(Boolean));
        const unresolvedCodes = mentioned.filter((code) => !codeSet.has(code));
        const hasOldAnalysisOnly = allSources.some((record) => record.kind === "aiAnalysis")
          && !model.hasText && !allSources.some((record) => ["authorClaim", "authorReport", "sourceFact"].includes(record.kind));
        const draft = core.workflow && typeof core.workflow.createNoteDraft === "function"
          ? core.workflow.createNoteDraft({
            documentModel: model,
            markdown: output.rawText || "",
            annotations,
            sources: records,
            selectedIds,
            receivedIds,
            unselectedIds: [],
            excludedIds: [],
            needsReviewIds: records.filter((record) => record.status === "needsReview").map((record) => record.localCode),
            coverage: { partial: Boolean(model.partial), missingPages: model.coverage && model.coverage.missingPages || [] },
            unresolvedCodes,
            hasOldAnalysisOnly
          })
          : { title: state.title, status: "draft", markdown: output.rawText || "", sections: [], sources: records, relations: [], completeness: { status: "draft", complete: false, missing: [], reasons: [] } };
        state.noteDraft = draft;
        state.noteDocumentId = internal.context.documentId;
        state.noteConfirmedSnapshot = draft.markdown;
        state.lastSavedNote = "";
        state.pendingSaveTaskID = "";
        const binding = persistence && typeof persistence.getNoteBinding === "function" ? persistence.getNoteBinding(internal.context.documentId) : null;
        state.noteItemKey = binding && binding.noteItemKey || null;
        state.savedHTML = binding?.savedHTML || "";
        state.result = {
          task, buttonId: internal.buttonId, buttonLabel: internal.taskLabel,
          output,
          documentId: internal.context.documentId,
          selectionVersion: internal.context.selectionVersion,
          sourceLabel: state.title || internal.scopeLabel,
          locationLabel: state.locationLabel,
          scopeLabel: internal.scopeLabel,
          complete: draft.status === "complete",
          stale: false
        };
        publishAnswer(state);
        return;
      }
      if (task === "sourceExtract") state.sourceFilter = "";
      if (task === "researchLogic") state.selectedJudgmentId = "";
      if (["researchMethods", "researchLogic", "sourceExtract"].includes(task)) {
        mergeIncomingRecords(state, output.records || []);

      }
      if (task === "translateSelection") {
        state.translation = { text: output.text || "", original: internal.selectionText || "", displayMode: state.translationDisplay || "comparison", requests: 1 };
      }
      if (task === "compareReadings") {
        state.compare = Object.assign({}, state.compare || {}, {
          taskID: internal.taskID,
          table: output.table || null,
          result: output,
          prepared: internal.prepared || (state.compare && state.compare.prepared),
          notice: output.ok ? "" : "比较结果存在待核项或缺少可回查位置，不能标记为完整。",
          independentCount: internal.prepared && internal.prepared.independentCount || 0
        });
      }
      if (task === "knowledgeQa") {
        state.knowledge = Object.assign({}, state.knowledge || {}, {
          answer: formatKnowledgeAnswer(output),
          structuredAnswer: output,
          hits: internal.hits || (state.knowledge && state.knowledge.hits) || []
        });
      }
      state.result = {
        task, buttonId: internal.buttonId, buttonLabel: internal.taskLabel,
        output,
        documentId: internal.context.documentId,
        selectionVersion: internal.context.selectionVersion,
        sourceLabel: state.title || internal.scopeLabel,
        locationLabel: state.locationLabel,
        scopeLabel: internal.scopeLabel,
        selectionText: internal.selectionOnly ? internal.selectionText : "",
        coverageNotice: model?.partial && !internal.selectionOnly && internal.model ? core.workflow.coverageDescription(model).reason : "",
        complete: model && model.complete !== false && !output.partial,
        stale: false
      };
      publishAnswer(state);
    }

    async function runEntry(state, entry, dock) {
      if (!state || !entry || state.job || state.running) return;
      state.settingsOpen = false;
      state.selectionHint = false;
      const button = buttonFor(entry);
      if (buttons && !button && !["compareReadings","argumentCheck","ask"].includes(entry)) return;
      if ((entry === "translateSelection" || button?.scope === "selection") && !state.selection?.text?.trim()) {
        updateSelection(state, true);
        return;
      }
      if (button && button.scope !== "builtin") {
        const selectionOnly = button.scope === "selection";
        return prepareModelTask(state,"custom",{ button, selectionOnly, scopeLabel:selectionOnly ? "仅当前选区" : "当前论文全文" });
      }
      if (entry === "compareReadings") return runOnce(state, () => openCompare(state));
      if (entry === "ask") {
        const question = state.dockState?.mount?.querySelector('[data-role="question"]');
        if (question) { question.focus(); return; }
        state.askScope = state.selection ? "selection" : state.askScope || "full";
        return runKnowledgeQuery(state, { localOnly: true });
      }
      if (entry === "translateSelection") return prepareModelTask(state, "translateSelection", { selectionOnly: true, languageMode: "auto" });
      if (entry === "sourceExtract") return prepareModelTask(state, "sourceExtract", { selectionOnly: Boolean(state.selection), scopeLabel: state.selection ? "仅当前选区" : "当前论文全文" });
      if (entry === "argumentCheck") return prepareModelTask(state, "argumentCheck", { scopeLabel: "选定判断及其证据范围" });
      if (entry === "literatureNote") return prepareModelTask(state, "literatureNote", { scopeLabel: "同篇正文和成果，标注仅本地追加" });
      if (entry === "quickGuide") return prepareModelTask(state, "quickGuide", { scopeLabel: "当前论文可见范围" });
      if (entry === "researchMethods") return prepareModelTask(state, "researchMethods", { scopeLabel: "当前论文全文" });
      if (entry === "researchLogic") return prepareModelTask(state, "researchLogic", { scopeLabel: "当前论文全文" });
      return showMessage(state, `未知入口：${entry}`);
    }

    async function openCompare(state) {
      if (state.running) return showMessage(state, "当前任务仍在生成中，请先取消或等待完成。");
      await refreshContext(state, { force: true });
      let selected = state.selectedItems || [];
      if ((!selected || selected.length < 2) && compat && typeof compat.getSelectedItems === "function") {
        try { selected = await awaitMaybe(compat.getSelectedItems(state.window, state.dockState?.tabID)); } catch (_error) { selected = []; }
      }
      selected = Array.isArray(selected) ? selected : [];
      const documents = [];
      for (const raw of selected) {
        const pair = await resolveItemPair(raw, null);
        const identity = await identityOf(pair);
        if (!identity) continue;
        const documentId = core.identity && typeof core.identity.documentIdFromIdentity === "function"
          ? core.identity.documentIdFromIdentity(identity)
          : `${identity.libraryID}/${identity.parentItemKey}/${identity.attachmentItemKey}@${identity.attachmentVersion}`;
        const context = { identity, documentId, attachment: pair.attachment, item: pair.item };
        const ensured = await ensureDocumentModel(state, context);
        const model = ensured.ok ? ensured.model : { partial: true, hasText: false, coverage: { missingPages: [] } };
        documents.push({
          documentId,
          title: fieldOf(pair.item, "title") || identity.title || "未命名文献",
          shortLabel: String.fromCharCode(65 + documents.length),
          attachmentItemID: pair.attachment && (pair.attachment.id !== undefined ? pair.attachment.id : pair.attachment.key),
          attachmentVersion: identity.attachmentVersion,
          identity,
          item: pair.item,
          attachment: pair.attachment,
          model,
          fullTextAvailable: model.hasText !== false && model.partial !== true
        });
      }
      const prepared = core.compare && typeof core.compare.prepareComparison === "function"
        ? core.compare.prepareComparison(documents, { includeTheory: false })
        : { canCompare: false, documents, dimensions: [], independentCount: 0, reason: "比较模块不可用" };
      state.compare = {
        selectionKeys: selected.map(item => item.key),
        documents,
        removedIds: [],
        includeTheory: false,
        prepared,
        table: null,
        notice: documents.length < 2 ? "请先在文库中多选至少两篇独立文献。" : "",
        noteItemKey: null,
        taskID: ""
      };
      state.result = {
        task: "compareReadings",
        output: {},
        documentId: state.documentId,
        selectionVersion: "full",
        sourceLabel: "文献对读",
        locationLabel: prepared.canCompare ? `独立可用 ${prepared.independentCount} 篇` : "独立文献不足",
        stale: false
      };
      state.resultHtml = renderResultBody(state);
      refreshDock(state);
    }

    function compareRequestInputs(state) {
      const compareState = state.compare || {};
      const active = (compareState.documents || []).filter((doc) => !(compareState.removedIds || []).includes(doc.documentId));
      const prepared = compareState.prepared || (core.compare && typeof core.compare.prepareComparison === "function"
        ? core.compare.prepareComparison(compareState.documents || [], { includeTheory: compareState.includeTheory }) : null);
      const documents = active.map((doc, index) => ({
        documentId: doc.documentId,
        shortLabel: prepared?.documents?.[index]?.shortLabel || doc.shortLabel,
        title: doc.title,
        metadata: doc.model && doc.model.metadata || { title: doc.title },
        sameWorkAs: doc.sameWorkAs || null,
        pages: doc.model && doc.model.pages || [],
        text: doc.model?.pages?.length ? undefined : doc.model?.text || "",
        coverage: doc.model && doc.model.coverage || { partial: true, missingPages: [] }
      }));
      const records = [];
      for (const doc of active) {
        const docRecords = recordsForDocument(state, doc.documentId);
        records.push(...docRecords);
      }
      return { active, prepared, documents, records };
    }

    async function prepareCompareRequest(state, job) {
      if (!state.compare || !state.compare.prepared || !state.compare.prepared.canCompare) {
        return showMessage(state, (state.compare && state.compare.prepared && state.compare.prepared.reason) || "可用独立文献不足两篇，已停止正式比较。");
      }
      const input = compareRequestInputs(state);
      if (!input.prepared || !input.prepared.canCompare || input.active.length < 2) {
        return showMessage(state, input.prepared && input.prepared.reason || "可用独立文献不足两篇，已停止正式比较。");
      }
      const first = input.active[0];
      const identity = state.identity;
      const taskID = nextTaskID("compareReadings");
      const context = { identity, documentId: state.documentId, selectionVersion: "full" };
      const taskContext = core.identity && typeof core.identity.createTaskContext === "function"
        ? core.identity.createTaskContext({ identity, taskID, selectionVersion: "full" }) : { taskID, identity, documentId: first.documentId, selectionVersion: "full" };
      const status = configStatus();
      const receiver = receiverFromStatus(status);
      const requestInput = {
        task: "compareReadings",
        source: identity,
        currentContext: context,
        taskContext,
        receiver,
        scope: { documentIds: input.active.map((doc) => doc.documentId) },
        documents: input.documents,
        records: input.records,
        dimensions: input.prepared.dimensions,
      };
      const request = core.requestBuilder && typeof core.requestBuilder.buildRequest === "function"
        ? core.requestBuilder.buildRequest(requestInput) : { ok: false, error: "request-builder-unavailable" };
      if (!request || !request.ok) return showMessage(state, `对读请求范围检查未通过：${request && request.error || "无法构建请求"}`);
      const compareSnapshot = input.active.map((doc) => ({ documentId: doc.documentId, attachmentVersion: doc.attachmentVersion }));
      const internal = {
        task: "compareReadings",
        taskID,
        request,
        taskContext,
        context,
        model: null,
        selectionOnly: false,
        selectionText: "",
        prepared: input.prepared,
        taskLabel: TASK_LABELS.compareReadings,
        scopeLabel: `已选 ${input.active.length} 篇独立文献（按当前勾选范围）`,
        configReady: status.ready,
        configError: status.error,
        apiConfig: { baseUrl: status.config?.baseUrl },
        receiver,
        compareSnapshot,
        allRecords: input.records.slice()
      };
      return sendTask(state, internal, job);
    }

    function formatCompareMarkdown(state) {
      const compareState = state.compare || {};
      const prepared = compareState.prepared;
      const table = compareState.table;
      if (!prepared || !table) return "";
      const lines = ["# 文献对读笔记", ""];
      for (const row of table.rows || []) {
        lines.push(`## ${row.dimension}`, "");
        for (const doc of table.columns || []) {
          const cell = (row.cells || []).find((item) => item.documentId === doc.documentId);
          const loc = cell && cell.location ? (cell.location.pdfPageIndex !== null ? `（PDF 第 ${cell.location.pdfPageIndex + 1} 页）` : "（位置待核）") : "";
          lines.push(`- **${doc.shortLabel || ""} ${doc.title || doc.documentId}**：${cell ? cell.text || "材料不足" : "材料不足"}${loc}`);
        }
        lines.push("");
      }
      return lines.join("\n");
    }

    async function saveCompareNote(state) {
      const markdown = formatCompareMarkdown(state);
      if (!markdown) return showMessage(state, "尚无可保存的对读结果。");
      const active = (state.compare && state.compare.documents || []).filter((doc) => !(state.compare.removedIds || []).includes(doc.documentId));
      const original = state.compare;
      for (const doc of active) {
        if (!await stillCurrent(doc) || state.compare !== original || !matchesActiveTab(state))
          return showMessage(state, "对读附件发生变化，未写入笔记。请重新选择并对读。");
      }
      const parent = active[0] && active[0].item;
      if (!parent) return showMessage(state, "无父条目，无法保存对读笔记；对读内容可继续查看或复制。", { draftPreserved: true });
      const taskID = (state.compare && state.compare.taskID) || nextTaskID("compare");
      const result = compat && typeof compat.saveChildNote === "function"
        ? await compat.saveChildNote(parent, `<h1>文献对读笔记</h1><pre>${render.escapeHtml(markdown)}</pre>`, {
          noteItemKey: state.compare && state.compare.noteItemKey || null,
          expectedCurrentNote: state.compare?.savedHTML,
          idempotencyKey: `compare:${taskID}`,
          expectedParentKey: parent.key,
          expectedLibraryID: parent.libraryID
        }) : { ok: false, reason: "宿主保存接口不可用", draftPreserved: true };
      if (!result || !result.ok) return showMessage(state, result && result.reason || "对读笔记写入失败，结果仍保留在界面。", { draftPreserved: true });
      if (state.compare) { state.compare.noteItemKey = result.noteItemKey; state.compare.savedHTML = result.savedHTML; }
      state.compare.notice = "对读笔记已保存到 Zotero（独立笔记）。";
      state.resultHtml = renderResultBody(state);
      refreshDock(state);
    }

    async function runKnowledgeQuery(state, options) {
      const opts = options || {};
      const requestedScope = state.askScope;
      await refreshContext(state);
      if (!state.contextReady) return showMessage(state, unavailable);
      if (requestedScope !== state.askScope) return showMessage(state, changedFile);
      const questionEl = state.dockState && state.dockState.mount ? state.dockState.mount.querySelector('[data-role="question"]') : null;
      const question = String(opts.question !== undefined ? opts.question : (questionEl && questionEl.value || state.question || "")).trim();
      if (!question) return showMessage(state, "请输入问题。检索仅在本地进行。");
      const scope = opts.scope || state.askScope || "full";
      let records = recordsForDocument(state, state.documentId);
      const docID = state.documentId;
      if (scope === "judgment") {
        if (!state.selectedJudgmentId) return showMessage(state, "请选择一个研究判断。");
        records = records.filter(r => r.recordId === state.selectedJudgmentId);
        if (!records.length) return showMessage(state, "所选判断已失效，请重新选择。");
      } else if (scope === "selection") {
        const selection = currentSelectionForRequest(state);
        if (!selection?.text?.trim() || selection.documentId !== docID)
          return showMessage(state, "请先在当前 PDF 中选中文字。");
        records = [{documentId:docID, recordId:docID + ":selection", title:"当前选区",
          text:selection.text, location:selection.location, kind:"selection"}];
      } else {
        const context = contextForTask(state, "knowledgeQa", false);
        const current = state.documentModels.get(docID);
        const model = current || (await ensureDocumentModel(state,context)).model;
        if (state.documentId !== docID || state.askScope !== scope) return;
        const pages = model?.pages?.length ? model.pages : model?.text ? [{text:model.text}] : [];
        for (const page of pages) {
          if (!page.text?.trim()) continue;
          const pageLabel = Number.isInteger(page.pdfPageIndex) ? "PDF 第 " + (page.pdfPageIndex + 1) + " 页" : "正文";
          const blocks = page.text.match(/[\s\S]{1,1100}/gu) || [];
          blocks.forEach((text, index) => records.push({recordId:docID + ":" + pageLabel + ":" + index,
            documentId:docID, title:pageLabel, text, kind:"sourceFact", location:{pdfPageIndex:page.pdfPageIndex}}));
        }
      }
      const eligible = core.scopes.filterForPurpose(records, "knowledgeQa", { documentIds:[docID] }).sent;
      const hits = core.workflow.queryKnowledge(eligible, question, { documentIds:[docID] });
      if (scope === "selection" || scope === "judgment") hits.hits = eligible;
      const local = scope === "full" ? hits.localAnswer : {
        answer: scope === "selection" ? "只使用下方选文，点击发送后才向模型提问。" : "只使用下方判断，点击发送后才向模型提问。"
      };
      state.knowledge = {
        scope, selectionVersion:selectionVersionFor(state), judgmentId:state.selectedJudgmentId,
        question,
        documentId: state.documentId,
        scopeLabel: scope === "selection" ? "当前选区" : scope === "judgment" ? "所选判断" : "当前文献",
        hits: (hits.hits || []).slice(0,8),
        localAnswer: local,
        canSendQuestion: Boolean((hits.hits || []).some((hit) => !core.scopes || core.scopes.canUse(hit, "knowledgeQa")))
      };
      state.sourceFilter = "";
      state.result = {
        task: "knowledgeQa",
        output: { rawText: local.answer || "" },
        documentId: state.documentId,
        selectionVersion: contextForTask(state, "knowledgeQa", false).selectionVersion,
        sourceLabel: state.title || "当前文献",
        locationLabel: state.locationLabel || "",
        scopeLabel: state.knowledge.scopeLabel,
        stale: false,
        notice: "本地检索完成；个人标注和未授权材料未进入问答范围，尚未自动外发。"
      };
      state.resultHtml = renderResultBody(state);
      refreshDock(state);
    }

    async function prepareKnowledgeRequest(state, job) {
      const knowledge = state.knowledge;
      if (!knowledge || knowledge.documentId !== state.documentId || !knowledge.question) return showMessage(state, "请先完成本地检索。");
      if (state.question.trim() !== knowledge.question) return showMessage(state, "问题已修改，请重新检索。");
      if (knowledge.scope !== state.askScope ||
          (knowledge.scope === "selection" && knowledge.selectionVersion !== selectionVersionFor(state)) ||
          (knowledge.scope === "judgment" && knowledge.judgmentId !== state.selectedJudgmentId))
        return showMessage(state, "选区或检索范围已变化，请重新检索。");
      const status = configStatus();
      const receiver = receiverFromStatus(status);
      const request = core.workflow && typeof core.workflow.buildKnowledgeQaRequest === "function"
        ? core.workflow.buildKnowledgeQaRequest({ question: knowledge.question, hits: knowledge.hits || [], scopeLabel: knowledge.scopeLabel, receiver })
        : { ok: false, error: "knowledge-request-builder-unavailable" };
      if (!request || !request.ok) return showMessage(state, `知识库问答范围检查未通过：${request && request.error || "无授权命中"}`);
      const taskID = nextTaskID("knowledgeQa");
      const identity = state.identity;
      const context = contextForTask(state, "knowledgeQa", false);
      const taskContext = core.identity && typeof core.identity.createTaskContext === "function"
        ? core.identity.createTaskContext({ identity, taskID, selectionVersion: context.selectionVersion })
        : { taskID, identity, documentId: context.documentId, selectionVersion: context.selectionVersion };
      const internal = {
        task: "knowledgeQa",
        taskID,
        request,
        taskContext,
        context,
        model: state.documentModels.get(state.documentId) || null,
        selectionOnly: false,
        selectionText: "",
        question: knowledge.question,
        hits: knowledge.hits || [],
        taskLabel: TASK_LABELS.knowledgeQa,
        scopeLabel: `${knowledge.scopeLabel || "当前文献"} · 授权命中 ${(knowledge.hits || []).length} 条`,
        configReady: status.ready,
        configError: status.error,
        apiConfig: { baseUrl: status.config?.baseUrl },
        receiver,
        allRecords: knowledge.hits || []
      };
      return sendTask(state, internal, job);
    }

    async function exportAnnotationsLocal(state) {
      await refreshContext(state);
      if (!state.identity || !state.attachment) return showMessage(state, "当前没有带真实 PDF 附件的文献，无法读取个人标注。");
      const annotations = await loadAnnotations(state, state);
      const request = core.requestBuilder && typeof core.requestBuilder.buildRequest === "function"
        ? core.requestBuilder.buildRequest({
          task: "exportAnnotations",
          records: annotations,
          source: state.identity,
          currentContext: { identity: state.identity, documentId: state.documentId, selectionVersion: "full" },
          scope: { documentIds: [state.documentId] }
        }) : { ok: true, localOnly: true, purpose: "exportAnnotations", material: { records: annotations }, manifest: { localOnly: true, recordCount: annotations.length } };
      const html = core.workflow && typeof core.workflow.exportAnnotationsHtml === "function"
        ? core.workflow.exportAnnotationsHtml(request.material && request.material.records || annotations) : annotations.map((record) => `<p>${render.escapeHtml(record.text)}</p>`).join("");
      state.result = {
        task: "exportAnnotations",
        output: { records: request.material && request.material.records || annotations },
        annotationsHtml: html,
        documentId: state.documentId,
        selectionVersion: "full",
        sourceLabel: state.title || "当前文献",
        locationLabel: state.locationLabel || "",
        scopeLabel: "仅导出标注（本地处理，外部请求 0 次）",
        stale: false
      };
      state.resultHtml = renderResultBody(state);
      refreshDock(state);
    }

    // Keep Markdown for the editor and downloads. Zotero setNote() expects HTML.
    function noteHTML(markdown) {
      return String(markdown).split(/\r?\n/).map(line => {
        const heading = /^(#{1,3}) +(.+)$/.exec(line);
        if (!heading) return "<p>" + (render.escapeHtml(line) || "<br/>") + "</p>";
        const h = "h" + heading[1].length;
        return "<" + h + ">" + render.escapeHtml(heading[2]) + "</" + h + ">";
      }).join("");
    }

    async function saveNote(state) {
      if (state.savingNote) return;
      if (!state.contextReady || !matchesActiveTab(state) || !state.noteDocumentId || state.noteDocumentId !== state.documentId || state.result?.stale ||
          state.identity?.parentItemKey !== state.item?.key || state.identity?.libraryID !== state.item?.libraryID)
        return showMessage(state, "文献已变化，未写入。请返回原文献保存。");
      const savedDoc = state.noteDocumentId;
      const savedAnswer = state.result;
      const valid = await stillCurrent({attachment:state.attachment, identity:state.identity});
      if (state.result !== savedAnswer || state.documentId !== savedDoc || !state.dockState) return;
      if (!valid || !matchesActiveTab(state)) {
        state.retryTask = null;
        state.noteDraft = { ...state.noteDraft, status:"draft",
          notice:"附件已变化或不可读取，未写入。请先复制或导出本草稿，再重新打开 PDF。" };
        state.resultHtml = render.renderNotePreview(state.noteDraft);
        return refreshDock(state);
      }
      const binding = persistence?.getNoteBinding?.(savedDoc);
      const expected = state.savedHTML || binding?.savedHTML;
      if (binding?.noteItemKey && !state.noteItemKey) {
        return showMessage(state, "已有更新的笔记，旧草稿仅可复制或导出。");
      }
      if (!state.noteDraft) return showMessage(state, "当前没有可保存的文献笔记草稿。");
      const editor = state.dockState && state.dockState.mount ? state.dockState.mount.querySelector("[data-note-editor]") : null;
      const newDraft = editor ? editor.value : state.noteDraft.markdown || "";
      const parent = state.item;
      const draft = Object.assign({}, state.noteDraft, { markdown: newDraft });
      if (!parent) {
        state.noteDraft = Object.assign({}, draft, { notice: "无父条目，草稿已保留；可复制或导出 Markdown。" });
        state.resultHtml = render.renderNotePreview(state.noteDraft);
        refreshDock(state);
        return;
      }
      if (!state.pendingSaveTaskID) state.pendingSaveTaskID = `save-${++taskCounter}-${state.documentId}`;
      const plan = core.merge && typeof core.merge.planSave === "function"
        ? core.merge.planSave({
          saveTaskID: state.pendingSaveTaskID,
          parentItemKey: parent.key,
          noteItemKey: state.noteItemKey,
          confirmedSnapshot: state.noteConfirmedSnapshot || state.noteDraft.markdown || "",
          currentNote: state.lastSavedNote || state.noteConfirmedSnapshot || "",
          newDraft,
          userEdited: Boolean(state.noteItemKey && state.lastSavedNote && state.lastSavedNote !== state.noteConfirmedSnapshot)
        }) : { canWrite: true, idempotencyKey: `${parent.key}:${state.pendingSaveTaskID}`, noteItemKey: state.noteItemKey };
      if (!plan.canWrite) {
        state.noteDraft = Object.assign({}, draft, { notice: "当前子笔记可能有用户手改，未覆盖原内容；请先确认保留或合并后再保存。" });
        state.resultHtml = render.renderNotePreview(state.noteDraft) + render.renderErrorPanel({ message: state.noteDraft.notice, code: "hand-edit-conflict", retryable: false, draftPreserved: true });
        refreshDock(state);
        return;
      }
      let result = null;
      if (compat && typeof compat.saveChildNote === "function") {
        state.savingNote = true;
        try { result = await compat.saveChildNote(parent, noteHTML(newDraft), {
          noteItemKey: plan.noteItemKey,
          idempotencyKey: plan.idempotencyKey,
          expectedParentKey: parent.key,
          expectedLibraryID: parent.libraryID,
          expectedCurrentNote: expected,
          allowOverwrite: false
        }); } finally { state.savingNote = false; }
        if (state.result !== savedAnswer || state.documentId !== savedDoc) {
          if (result?.ok) persistence?.putNoteBinding?.(savedDoc, {noteItemKey:result.noteItemKey, savedHTML:result.savedHTML, parentItemKey:parent.key, libraryID:parent.libraryID, documentId:savedDoc});
          return;
        }
      } else {
        result = { ok: false, reason: "宿主保存接口不可用", draftPreserved: true, retryable: true };
      }
      if (!result || !result.ok) {
        const message = result && result.reason || "写入失败，草稿已保留，可复制或导出后重试。";
        state.noteDraft = Object.assign({}, draft, { status:"draft", notice: message });
        state.resultHtml = render.renderNotePreview(state.noteDraft) + render.renderErrorPanel({ message, code: result && result.code || "WRITE", retryable: Boolean(!result || result.retryable), draftPreserved: true });
        refreshDock(state);
        return;
      }
      if (core.merge && typeof core.merge.applySaveResult === "function") {
        const applied = core.merge.applySaveResult(saveRegistry, plan, result);
        Object.assign(saveRegistry, applied.registry);
      }
      state.noteItemKey = result.noteItemKey || state.noteItemKey;
      state.savedHTML = result.savedHTML || noteHTML(newDraft);
      state.lastSavedNote = newDraft;
      state.noteConfirmedSnapshot = newDraft;
      state.pendingSaveTaskID = "";
      if (persistence && typeof persistence.putNoteBinding === "function" && state.noteDocumentId) {
        persistence.putNoteBinding(state.noteDocumentId, {
          documentId: state.noteDocumentId,
          parentItemKey: parent.key,
          noteItemKey: state.noteItemKey,
          libraryID: parent.libraryID,
          savedHTML: state.savedHTML, status: "saved"
        });
      }
      state.noteDraft = Object.assign({}, draft, { status: state.noteDraft.completeness && state.noteDraft.completeness.complete ? "complete" : "draft", notice: "已保存为 Zotero 子笔记" });
      state.resultHtml = renderResultBody(state);
      refreshDock(state);
    }

    function openSettingsForState(state, notice) {
      state.settingsOpen = true;
      state.settingsNotice = notice || "";
      refreshDock(state);
    }

    function downloadText(state, filename, text, mime) {
      if (!state.window || !state.window.Blob || !state.window.URL || !state.document) return false;
      const blob = new state.window.Blob([String(text || "")], { type: mime || "text/plain;charset=utf-8" });
      const url = state.window.URL.createObjectURL(blob);
      const a = state.document.createElementNS ? state.document.createElementNS("http://www.w3.org/1999/xhtml", "a") : state.document.createElement("a");
      a.href = url;
      a.download = filename;
      if (typeof a.click === "function") a.click();
      if (state.window.setTimeout) state.window.setTimeout(() => state.window.URL.revokeObjectURL(url), 1000);
      return true;
    }

    async function copyText(state, text) {
      try {
        const clipboard = getZoteroSafe()?.Utilities?.Internal;
        if (typeof clipboard?.copyTextToClipboard === "function") {
          await clipboard.copyTextToClipboard(String(text || ""));
          return true;
        }
        if (state.window && state.window.navigator && state.window.navigator.clipboard && typeof state.window.navigator.clipboard.writeText === "function") {
          await state.window.navigator.clipboard.writeText(String(text || ""));
          return true;
        }
      } catch (_error) {}
      return false;
    }

    function selectedSourceRecords(state) {
      const result = state.result;
      const output = result && result.output || {};
      const cards = output.sources || output.records || [];
      return cards.filter((card) => card.selected !== false);
    }

    async function handleAction(state, action, element) {
      if (action === "history-prev") return stepHistory(state, -1);
      if (action === "history-next") return stepHistory(state, 1);
      if (action === "history-resume") return stepHistory(state, 0);
      if (action === "toggle-entries") {
        state.expandedEntries = !state.expandedEntries;
        refreshDock(state);
        return;
      }
      if (action === "clear-selection") {
        clearSelectionState(state); updateSelection(state);
        return;
      }
      if (action === "copy-result") {
        const body = state.dockState?.mount?.querySelector(".zpa-body");
        if (!body) return;
        const value = body.querySelector("[data-note-editor]")?.value || state.result?.plain && state.result.output.rawText;
        const clone = body.cloneNode(true);
        for (const btn of clone.querySelectorAll("[data-navigate-page]")) btn.replaceWith(" " + btn.textContent.replace("↗", ""));
        for (const btn of clone.querySelectorAll("button,select,input,.zpa-source-toolbar,.zpa-note-toolbar")) btn.remove();
        for (const line of clone.querySelectorAll("div,h3,h4,dt,dd,tr,li,article,td")) line.append("\n");
        const copied = await copyText(state, value || clone.textContent.replace(/\n\s*\n+/g,"\n").trim());
        if (element) element.textContent = copied ? "已复制" : "请手动复制";
        return;
      }
      if (action === "settings") return openSettingsForState(state);
      if (action === "close-settings") {
        state.settingsOpen = false;
        state.gridScroll = 0;
        refreshDock(state);
        return;
      }
      if (action === "copy-reply") {
        const value = state.result?.output?.rawText;
        if (!value) return;
        const copied = await copyText(state, value);
        if (element) element.textContent = copied ? "已复制" : "请选中文字复制";
        return;
      }
      if (action === "cancel-task") {
        if (state.running) {
          const client = state.running.client;
          state.running.stop?.();
          state.running = null;
          state.job = null;
          try { if (client && typeof client.cancel === "function") client.cancel(); } catch (_error) {}
          state.resultHtml = `<div class="zpa-warning">任务已取消。</div>`;
          refreshDock(state);
        }
        return;
      }
      if (action === "retry-request") {
        const retry = state.retryTask;
        if (retry) return runOnce(state, job => sendTask(state, retry, job));
        return showMessage(state, "请重新点击功能按钮。");
      }
      if (action === "argumentCheck") {
        const recordId = element && element.getAttribute ? element.getAttribute("data-record-id") : "";
        if (recordId) state.selectedJudgmentId = recordId;
        return prepareModelTask(state, "argumentCheck", { scopeLabel: "选定判断及其证据范围" });
      }
      if (action === "compare-generate") return runOnce(state, job => prepareCompareRequest(state, job));
      if (action === "save-compare-note") return runOnce(state, () => saveCompareNote(state));
      if (action === "toggle-translation") {
        state.translationDisplay = state.translationDisplay === "translation" ? "comparison" : "translation";
        state.resultHtml = renderResultBody(state);
        refreshDock(state);
        return;
      }
      if (action === "copy-translation") {
        const text = state.translation && state.translation.text || "";
        await copyText(state, text);
        return;
      }
      if (action === "save-note") return runOnce(state, () => saveNote(state));
      if (action === "export-markdown") {
        const draft = state.noteDraft || {};
        const editor = state.dockState && state.dockState.mount ? state.dockState.mount.querySelector("[data-note-editor]") : null;
        downloadText(state, "文献笔记.md", editor ? editor.value : draft.markdown || "");
        return;
      }
      if (action === "copy-note") {
        const editor = state.dockState && state.dockState.mount ? state.dockState.mount.querySelector("[data-note-editor]") : null;
        await copyText(state, editor ? editor.value : (state.noteDraft && state.noteDraft.markdown || ""));
        return;
      }
      if (action === "export-annotations-only") return exportAnnotationsLocal(state);
      if (action === "copy-annotations") {
        const html = state.result && state.result.annotationsHtml || "";
        await copyText(state, html.replace(/<[^>]+>/g, "\n").replace(/\n+/g, "\n").trim());
        return;
      }
      if (action === "download-annotations") {
        const html = state.result && state.result.annotationsHtml || "";
        downloadText(state, "个人标注.html", html, "text/html;charset=utf-8");
        return;
      }
      if (action === "copy-selected-sources") {
        const source = selectedSourceRecords(state).map((card) => `${card.localCode || ""} ${card.title || ""}\n${card.text || ""}\n${card.locationLabel || ""}`).join("\n\n");
        await copyText(state, source);
        return;
      }
      if (action === "export-selected-sources") {
        const md = selectedSourceRecords(state).map((card) => `## ${card.localCode || ""} ${card.title || ""}\n\n${card.text || ""}\n\n${card.locationLabel || ""}`).join("\n\n");
        downloadText(state, "资料卡.md", md);
        return;
      }
      if (action === "prepare-knowledge-qa") return runOnce(state, job => prepareKnowledgeRequest(state, job));
      if (action === "ask") {
        const questionEl = state.dockState && state.dockState.mount ? state.dockState.mount.querySelector('[data-role="question"]') : null;
        const question = questionEl ? questionEl.value : state.question;
        state.question = question || "";
        return runKnowledgeQuery(state, { question: state.question });
      }
      showMessage(state, `操作 ${action} 未定义。`);
    }

    function bind(state, dock) {
      const dockState = state;
      const hostState = ensureState(dockState.window, dockState);
      hostState.dockState = dockState;
      hostState.sectionItem = dockState.sectionItem || null;
      hostState.sectionTabType = dockState.sectionTabType || "";
      hostState.dockManager = dock || hostState.dockManager;
      if (dockState.listener) dockState.mount.removeEventListener("click", dockState.listener);
      if (dockState.changeListener) dockState.mount.removeEventListener("change", dockState.changeListener);
      const panel = dockState.mount.querySelector(".zpa-api-panel");
      if (panel !== dockState.apiPanel) {
        if (dockState.disposeSettings) dockState.disposeSettings();
        dockState.apiPanel = panel;
        dockState.disposeSettings = panel ? options.preferenceBridge.bindForm(panel, hostState.settingsNotice) : null;
      }
      const grid = dockState.mount.querySelector(".zpa-entry-grid");
      if (grid && hostState.gridScroll) grid.scrollTop = hostState.gridScroll;
      const field = dockState.mount.querySelector('[data-role="question"]');
      if (field) {
        field.oninput = () => { hostState.question = field.value; };
        field.onkeydown = event => {
          if (event.key === "Enter" && !event.isComposing && !hostState.running) {
            event.preventDefault();
            dockState.mount.querySelector('[data-action="ask"]')?.click();
          }
        };
      }
      const editor = dockState.mount.querySelector("[data-note-editor]");
      if (editor) editor.oninput = () => {
        if (hostState.noteDraft) {
          hostState.noteDraft = { ...hostState.noteDraft, markdown: editor.value };
          saveView(hostState);
          hostState.resultHtml = renderResultBody(hostState);
        }
      };
      const syncDockContext = () => {
        hostState.dockState = dockState;
        hostState.sectionItem = dockState.sectionItem || null;
        hostState.sectionTabType = dockState.sectionTabType || "";
        hostState.dockManager = dock || hostState.dockManager;
      };
      const clickHandler = async (event) => {
        syncDockContext();
        const target = event.target && event.target.closest ? event.target.closest("[data-entry],[data-action],[data-navigate-page],[data-navigate-document]") : null;
        if (!target || !dockState.mount.contains(target)) return;
        const entry = target.getAttribute("data-entry");
        const action = target.getAttribute("data-action");
        const page = target.getAttribute("data-navigate-page");
        if (page !== null) {
          const answer = hostState.result;
          const comparison = answer?.task === "compareReadings";
          const docId = target.getAttribute("data-navigate-document");
          const group = hostState.compare;
          const doc = comparison ? group?.documents?.find(d => d.documentId === docId) : hostState;
          const identity = doc?.identity;
          const resultId = comparison ? docId : answer?.documentId;
          const tab = hostState.window?.Zotero_Tabs?.selectedID;
          if (!answer || answer.stale || !resultId || !identity || !doc?.attachment?.id ||
              (!comparison && docId) || (comparison && group.removedIds?.includes(docId)) ||
              core.identity.documentIdFromIdentity(identity) !== resultId) {
            return showMessage(hostState, "无法核对结果对应的 PDF，已取消回读。请重新分析。");
          }
          const current = () => hostState.result === answer && hostState.dockState === dockState &&
            dockState.mount?.contains(target) && hostState.window?.Zotero_Tabs?.selectedID === tab &&
            matchesActiveTab(hostState) && doc.documentId === resultId &&
            (!comparison || (hostState.compare === group && group.documents.includes(doc) && !group.removedIds?.includes(docId)));
          if (!current()) return;
          const nav = await compat.navigateToLocation(doc.attachment.id, { pdfPageIndex: Number(page) },
            hostState.window, identity, current);
          if (nav?.ok === false && !nav.cancelled && current()) {
            const scroll = dockState.mount.querySelector(".zpa-scroll");
            if (!scroll) return showMessage(hostState, nav.reason);
            scroll.querySelector("[data-navigation-warning]")?.remove();
            const warning = scroll.ownerDocument.createElementNS("http://www.w3.org/1999/xhtml", "div");
            warning.className = "zpa-warning";
            warning.setAttribute("role", "alert");
            warning.setAttribute("data-navigation-warning", "");
            warning.textContent = nav.reason;
            scroll.prepend(warning);
            scroll.scrollTop = 0;
          }
          return;
        }
        if (entry) {
          const grid = dockState.mount.querySelector(".zpa-entry-grid");
          hostState.gridScroll = grid?.scrollTop || 0;
          return runEntry(hostState, entry, dock);
        }
        if (action) return handleAction(hostState, action, target);
      };
      const changeHandler = async (event) => {
        syncDockContext();
        const target = event.target;
        if (!target || !target.getAttribute) return;
        if (target.hasAttribute("data-select-judgment")) {
          const scroll = dockState.mount.querySelector(".zpa-scroll")?.scrollTop || 0;
          const id = target.getAttribute("data-select-judgment");
          hostState.selectedJudgmentId = target.checked ? id : "";
          hostState.resultHtml = renderResultBody(hostState);
          refreshDock(hostState);
          const content = dockState.mount.querySelector(".zpa-scroll");
          if (content) content.scrollTop = scroll;
          return;
        }
        if (target.hasAttribute("data-select-card")) {
          const id = target.getAttribute("data-select-card");
          const result = hostState.result;
          if (result && result.output) {
            const cards = result.output.sources || result.output.records || [];
            for (const card of cards) if (card.recordId === id) card.selected = Boolean(target.checked);
            for (const record of hostState.records) if (record.recordId === id) record.selected = Boolean(target.checked);
          }
          return;
        }
        if (target.hasAttribute("data-compare-doc") && hostState.compare) {
          const id = target.getAttribute("data-compare-doc");
          const removed = new Set(hostState.compare.removedIds || []);
          if (target.checked) removed.delete(id); else removed.add(id);
          hostState.compare.removedIds = Array.from(removed);
          hostState.compare.prepared = core.compare && typeof core.compare.prepareComparison === "function"
            ? core.compare.prepareComparison(hostState.compare.documents || [], { includeTheory: hostState.compare.includeTheory, removedIds: hostState.compare.removedIds })
            : hostState.compare.prepared;
          hostState.compare.table = null;
          hostState.compare.documents.forEach(doc => { doc.removed = hostState.compare.removedIds.includes(doc.documentId); });
          hostState.result = { ...hostState.result, plain: false, output: {} };
          hostState.compare.notice = hostState.compare.prepared.canCompare ? "" : hostState.compare.prepared.reason;
          hostState.resultHtml = renderResultBody(hostState);
          refreshDock(hostState);
          return;
        }
        if (target.getAttribute("data-role") === "compare-theory" && hostState.compare) {
          hostState.compare.includeTheory = Boolean(target.checked);
          hostState.compare.prepared = core.compare && typeof core.compare.prepareComparison === "function"
            ? core.compare.prepareComparison(hostState.compare.documents || [], { includeTheory: hostState.compare.includeTheory, removedIds: hostState.compare.removedIds })
            : hostState.compare.prepared;
          hostState.compare.table = null;
          hostState.compare.documents.forEach(doc => { doc.removed = hostState.compare.removedIds.includes(doc.documentId); });
          hostState.result = { ...hostState.result, plain: false, output: {} };
          hostState.resultHtml = renderResultBody(hostState);
          refreshDock(hostState);
          return;
        }
        if (target.getAttribute("data-role") === "source-filter") {
          hostState.sourceFilter = target.value || "";
          hostState.resultHtml = renderResultBody(hostState);
          refreshDock(hostState);
          return;
        }
        if (target.getAttribute("data-role") === "ask-scope") {
          hostState.askScope = target.value || "full";
          return;
        }
      };
      dockState.listener = clickHandler;
      dockState.changeListener = changeHandler;
      dockState.mount.addEventListener("click", clickHandler);
      dockState.mount.addEventListener("change", changeHandler);
    }

    const host = {
      mountMarkup: render.mountMarkup,
      get entries() { return buttonRows(); },
      css() {
        return render.css();
      },
      getState(window, dock) {
        return ensureState(window, dock);
      },
      renderDockState(state) {
        const s = state || {};
        const rows = buttonRows();
        let content;
        if (s.settingsOpen) content = render.renderSettings();
        else if (s.running) content = render.renderLoading(s.running.taskLabel, s.running.scope, s.running.model, s.running);
        else content = s.resultHtml || render.home(rows);
        return render.renderDockState(Object.assign({}, s, { resultHtml: content, buttonRows: rows, historyInfo: historyInfo(s) }));
      },
      openSettings(window, notice, dockState) {
        const state = ensureState(window, dockState);
        if (dockState) {
          state.dockState = dockState;
          state.sectionItem = dockState.sectionItem || null;
          state.sectionTabType = dockState.sectionTabType || "";
        }
        return openSettingsForState(state, notice);
      },
      onAttached(dockState, manager) {
        const state = ensureState(dockState.window, dockState);
        state.dockState = dockState;
        state.sectionItem = dockState.sectionItem || null;
        state.sectionTabType = dockState.sectionTabType || "";
        state.dockManager = manager || state.dockManager;
        refreshContext(state, { force: true, passive: true }).then(() => refreshDock(state));
      },
      onDetached(dockState) {
        if (dockState.disposeSettings) dockState.disposeSettings();
        dockState.disposeSettings = null;
        dockState.apiPanel = null;
        const state = states.get(dockState);
        states.delete(dockState);
        if (state && state.dockState === dockState) {
          state.dockState = null;
          state.contextGeneration++;
          state.dockManager = null;
          state.job = null;
          if (state.running) {
            const run = state.running;
            state.running = null;
            run.stop?.();
            run.client.cancel();
            state.resultHtml = "";
          }
        }
      },
      bind,
      refreshContext(window) {
        const state = ensureState(window);
        return refreshContext(state, { force: true });
      },
      onContextChanged(window, dock) {
        const state = ensureState(window, dock);
        if (dock) {
          state.sectionItem = dock.sectionItem || null;
          state.sectionTabType = dock.sectionTabType || "";
        }
        return refreshContext(state, { force: true, passive: true }).then(() => refreshDock(state));
      },
      clearSelection(window) {
        const state = ensureState(window);
        clearSelectionState(state);
        updateSelection(state);
      },
      handleSelection(event) {
        if (!event || !event.reader) return;
        const reader = event.reader;
        const state = Array.from(states.values()).find(s => {
          const win = s.window, dock = s.dockState;
          return win && !win.closed && dock && (!dock.tabID || dock.tabID === win.Zotero_Tabs?.selectedID)
            && compat.getCurrentReader?.(win) === reader && s.reader === reader;
        });
        if (!state) return;
        if (reader.itemID != null && state.attachment?.id != null && reader.itemID !== state.attachment.id) return;
        const text = (event.params && event.params.annotation && event.params.annotation.text)
          || (event.params && event.params.text)
          || (event.annotation && event.annotation.text)
          || "";
        if (!String(text).trim()) {
          clearSelectionState(state);
          updateSelection(state);
          return;
        }
        state.selectionEpoch += 1;
        state.selectionVersion = state.selectionEpoch;
        const entry = {
          text: String(text),
          version: `s${state.selectionEpoch}`,
          documentId: state.documentId || "",
          location: event.params && event.params.annotation && event.params.annotation.position || null
        };
        state.selection = entry;
        state.askScope = "selection";
        updateSelection(state);
      },
      refresh: function (window) { return host.refreshContext(window); },
      formatCompareMarkdown,
      exportLocalAnnotations: exportAnnotationsLocal
    };

    return host;
  }

  return { createHost };
});
