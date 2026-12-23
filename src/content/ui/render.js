(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.ui = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const COLOR = Object.freeze({ primary: "#660874", primaryText: "#ffffff", selectedBackground: "#f1e3f3", selectedText: "#4a0754" });
  const PERSISTENT_ENTRIES = Object.freeze([
    [{ id: "quickGuide", label: "快速导读" }, { id: "researchMethods", label: "研究方法" }],
    [{ id: "researchLogic", label: "研究逻辑" }, { id: "sourceExtract", label: "资料提取" }],
    [{ id: "translateSelection", label: "翻译" }, { id: "literatureNote", label: "生成文献笔记", primary: true }]
  ]);
  const SCENARIO_ENTRIES = Object.freeze({
    multiSelect: [{ id: "compareReadings", label: "文献对读" }],
    judgment: [{ id: "argumentCheck", label: "检验论证" }]
  });

  function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\uFFFE\uFFFF]/g, "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  const paths = {
    custom: "M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z",
    quickGuide: "M12 6C10 4 6 4 3 4v15c3 0 7 0 9 2 2-2 6-2 9-2V4c-3 0-7 0-9 2v15",
    researchMethods: "M3 3h7v7H3z M14 14h7v7h-7z M6.5 10v4q0 3.5 3.5 3.5h4",
    researchLogic: "M5 3a3 3 0 1 0 .01 0M19 3a3 3 0 1 0 .01 0M12 16a3 3 0 1 0 .01 0M5 9v1q0 2 2 2h10q2 0 2-2V9 M12 12v4",
    sourceExtract: "M3 8V5q0-2 2-2h3m8 0h3q2 0 2 2v3M3 16v3q0 2 2 2h3m8 0h3q2 0 2-2v-3M7 8h10M7 12h10M7 16h6",
    literatureNote: "M12 3H5v18h15V11M3 7h4M3 12h4M3 17h4M11 13l1-4 7-7 3 3-7 7z",
    translateSelection: "M2 5h12M8 2v3M5 8q2 5 8 8M12 5Q11 12 3 16M13 21l4.5-11L22 21M15 17h5",
    compareReadings: "M3 4h18v16H3zM12 4v16",
    argumentCheck: "M2 6h20M12 3v18M8 21h8M5 6l-4 9q4 5 8 0L5 6M19 6l-4 9q4 5 8 0L19 6",
    ask: "M21 11a9 9 0 0 1-13 8L3 21l1.5-5A9 9 0 1 1 21 11z",
    pdf: "M5 2h9l5 5v15H5zM14 2v6h5M8 12h8M8 16h7",
    settings: "M3 7h3m5 0h10M3 17h10m5 0h3M6 5h5v4H6zM13 15h5v4h-5z",
    copy: "M15 6V3H3v12h3M9 9h12v12H9z",
    arrow: "M12 20V4M5 11l7-7 7 7",
    back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", close:"M6 6l12 12M6 18L18 6",
    check:"M5 12l4 4 10-10", clock:"M12 2a10 10 0 1 1-.01 0M12 6v6l4 2"
  };
  function icon(name) {
    return `<svg xmlns="http://www.w3.org/2000/svg" class="zpa-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.ask}" /></svg>`;
  }
  function entryButton(entry, state, cls) {
    const selected = entry.id === state?.activeEntry;
    const custom = entry.scope === "selection" || entry.scope === "full";
    const hint = custom ? " · " + (entry.scope === "selection" ? "仅选中文字" : "PDF 可读全文") : "";
    return `<button type="button" class="${cls}${entry.primary ? " zpa-primary" : ""}${selected ? " zpa-selected" : ""}" title="${escapeHtml(entry.label+hint)}" data-entry="${escapeHtml(entry.id)}"${state?.running ? ' disabled="disabled"' : ""}>${icon(custom ? "custom" : entry.id)}<span>${escapeHtml(entry.label)}</span></button>`;
  }
  function renderEntryGrid(s) {
    const rows = s?.buttonRows || PERSISTENT_ENTRIES;
    if (!rows.length) return '<div class="zpa-entry-row"><button data-action="settings">设置首页按钮</button></div>';
    return `<div class="zpa-entry-grid">${rows.map(row => `<div class="zpa-entry-row">${row.map(entry => entryButton(entry,s,"zpa-entry")).join("")}</div>`).join("")}</div>`;
  }
  function selectionLabel(selection) {
    return selection ? "已选 " + Array.from(selection.text || "").length + " 字 ×" : "";
  }
  function selectionTitle(selection) {
    return selection ? "点击清除选区 · " + String(selection.text || "").slice(0, 80) : "";
  }

  function renderHistory(h) {
    if (!h || !h.total) return "";
    if (!h.current) return `<div class="zpa-history zpa-resume"><button class="zpa-tool" data-action="history-resume">${icon("back")}返回上次结果 · ${escapeHtml(h.resume)}</button></div>`;
    const button = (id,label,name) => `<button class="zpa-tool" data-action="history-${id}" aria-label="${label}" title="${label}${name ? " · " + escapeHtml(name) : ""}"${name ? "" : ' disabled="disabled"'}>${id === "prev" ? icon("back") : ""}${label}${id === "next" ? icon("next") : ""}</button>`;
    return `<nav class="zpa-history" aria-label="本篇文献的生成记录">${button("prev","上一条",h.previous)}<span aria-live="polite" title="当前结果序号 / 本篇生成总数">${h.current} / ${h.total}</span>${button("next","下一条",h.next)}</nav>`;
  }
  function tag(text) { return text ? `<span class="zpa-tag">${escapeHtml(text)}</span>` : ""; }
  function head(key,label,scope,actions) {
    return `<div class="zpa-head">${icon(key)}<strong>${escapeHtml(label)}</strong>${tag(scope)}<span class="zpa-space"></span>${actions || ""}</div>`;
  }
  function keyForScope(result) {
    if (result.task !== "custom") return "";
    return result.selectionText ? "选段" : result.coverageNotice ? "部分可读" : "全文";
  }
  function resultTitle(task,label,result) {
    const scope = result.stale ? "旧来源" : result.truncated ? "未完成" : keyForScope(result) || (result.selectionText && ["translateSelection","sourceExtract"].includes(task) ? "选段" :
      result.coverageNotice || result.output?.partial ? "部分可读" : task === "literatureNote" ? "预览" : task === "argumentCheck" ? "追问" :
      ["researchLogic","researchMethods","quickGuide","sourceExtract"].includes(task) ? "全文" : "");
    return head(task,label || task,scope, `<button class="zpa-tool" data-action="copy-result" aria-label="复制结果" title="复制结果">${icon("copy")}</button>`);
  }
  function topic(label, value, callout) {
    const body = paragraph(value);
    return body ? `<div class="${callout ? "zpa-callout" : "zpa-topic"}"><h4>${escapeHtml(label)}</h4>${body}</div>` : "";
  }
  function home(rows) {
    if (rows && (rows.flat().length !== 6 || rows.flat().some((b,i)=>b.label!==PERSISTENT_ENTRIES.flat()[i]?.label))) {
      return `<section class="zpa-home">${head("quickGuide","阅读这篇论文","")}
      ${topic("首页按钮","在设置里的「自定义按钮」中，可修改名称、提示词和排列顺序。")}
      <div class="zpa-meta">点击按钮将按其范围发送材料。下方提问先在本地检索。</div></section>`;
    }
    return `<section class="zpa-home">${head("quickGuide","阅读这篇论文","")}
      ${topic("先读哪一段？","快速导读概括核心问题、作者的回答和建议回读的位置。")}
      ${topic("结论是怎样得到的？","从研究方法了解作者如何使用材料，再从研究逻辑逐条核对判断与证据。")}
      ${topic("整理自己的笔记","提取可回查的资料卡，生成笔记预览后再保存到 Zotero。")}
      <div class="zpa-meta">选中文字后点「翻译」可查看原译对照。点击分析按钮会向已配置的模型发送对应材料。下方提问先在本地检索。</div></section>`;
  }
  function renderSourceBadge(source, state) {
    if (!source) return "";
    return `<div class="zpa-source-badge" data-source-state="${escapeHtml(state || "current")}">来源：${escapeHtml(source.label || source.documentId || "当前文献")}${source.location ? ` · ${escapeHtml(source.location)}` : ""}${state === "stale" ? " · 旧选区（不可作为当前输入）" : ""}</div>`;
  }

  function renderGuideResult(result) {
    const r = result || {};
    const text = r.text || r.rawText || "模型未返回导读正文，请重试。";
    let body = escapeHtml(text).replace(/^(?:#{1,4}\s*)?(?:\*\*)?(为什么读|为什么要读|作者的回答|带着什么疑问读|建议回读|回读位置)(?:\*\*)?[｜|：: ]*(?:\*\*)?/gm, "<strong>$1</strong>").replace(/<\/strong>\n/g,"</strong>");
    const validPages = new Set(r.pageIndexes || []);
    body = body.replace(/PDF\s*第?\s*([1-9]\d*)\s*页/gi,(label,n) =>
      validPages.has(Number(n)-1) ? pageLink({pdfPageIndex:Number(n)-1}) : label);
    const links = (r.rereadLocations || []).map(loc => {
      const label = escapeHtml(loc.label || loc.searchPhrase || loc.section || "回读位置");
      return `<div>${pageLink(loc)} ${label}</div>`;
    }).join("");
    return `<section class="zpa-result"><div class="zpa-result-text">${body}</div>
      ${r.partial ? `<div class="zpa-warning">${escapeHtml(r.partialReason || "仅基于可读部分分析。")}</div>` : ""}
      ${links ? `<div class="zpa-reread">${links}</div>` : ""}<div class="zpa-meta">${escapeHtml(r.inputRange?.label)}</div></section>`;
  }
  function pageLink(loc) {
    return Number.isInteger(loc?.pdfPageIndex) && loc.pdfPageIndex >= 0 && loc.status !== "unresolved"
      ? `<button class="zpa-link" data-navigate-page="${loc.pdfPageIndex}" title="回读 PDF 第 ${loc.pdfPageIndex + 1} 页">p. ${loc.pdfPageIndex + 1} ↗</button>` : "";
  }
  function renderMethodCards(cards) {
    return `<div class="zpa-cards">${(cards || []).map(c => `<article class="zpa-card" data-record-id="${escapeHtml(c.recordId)}">
      <div class="zpa-line">${tag(c.localCode)}<strong>${escapeHtml(c.name)}</strong>${pageLink(c.location)}</div>
      ${topic("是什么",c.what || c["是什么"])}${topic("怎么用",c.how || c["怎么用"])}
      <dl><dt>优点</dt><dd>${escapeHtml(c.pros || c["优点"] || "材料不足")}</dd>
      <dt>局限</dt><dd>${escapeHtml(c.limits || c["局限"] || "材料不足")}</dd></dl>
      ${topic("适用范围",c.scope || c["适用范围"],true)}${paragraph(c.example)}${renderPosition(c.location)}</article>`).join("")}</div>`;
  }
  function renderLogic(cards) {
    return `<div class="zpa-logic">${(cards || []).map(c => `<article class="zpa-card zpa-judgment" data-record-id="${escapeHtml(c.recordId)}">
      <div class="zpa-line"><label><input type="checkbox" data-select-judgment="${escapeHtml(c.recordId)}" ${c.selected ? 'checked="checked"' : ""} />${tag(c.localCode)}<strong>${escapeHtml(c.title)}</strong></label>${pageLink(c.location)}</div>
      ${paragraph(c.reasoning)}${c.premises ? `<div class="zpa-meta">前提与待核处${paragraph(c.premises)}</div>` : ""}${renderPosition(c.location)}
      </article>`).join("")}</div>`;
  }

  function renderSourceCards(cards, options) {
    const opts = options || {};
    const currentFilter = opts.filter || "";
    return `<div class="zpa-source-toolbar"><select data-role="source-filter"><option value="">全部类型</option>${["史料", "概念", "引文", "数据", "案例", "图像", "档案", "实地调查", "学术文献"].map((type) => `<option value="${type}"${currentFilter === type ? ' selected="selected"' : ""}>${type}</option>`).join("")}</select><button class="zpa-secondary" data-action="export-selected-sources">导出所选</button><button class="zpa-secondary" data-action="copy-selected-sources">复制所选</button></div><div class="zpa-cards">${(cards || []).map((card) => `<article class="zpa-card" data-record-id="${escapeHtml(card.recordId)}"><label><input type="checkbox" data-select-card="${escapeHtml(card.recordId)}" ${card.selected ? 'checked="checked"' : ""} /> ${tag(card.localCode)} <strong>${escapeHtml(card.title || card.type || "")}</strong></label><div>${escapeHtml(card.text || "")}</div>${card.quote ? `<div class="zpa-meta">引文：${escapeHtml(card.quote)} ${card.quoteStatus === "verified" ? "（已逐字核验）" : "（待核）"}</div>` : ""}<div class="zpa-location">${escapeHtml(card.locationLabel || "")}${card.locations && card.locations.length > 1 ? ` · 共 ${card.locations.length} 处出处` : ""}</div><div class="zpa-boundary">${escapeHtml(card.boundary || "")}</div>${card.searchTerms && card.searchTerms.length ? `<div class="zpa-meta">检索词：${escapeHtml(card.searchTerms.join("、"))}</div>` : ""}${(card.locations || []).map((loc) => loc.pdfPageIndex !== null && loc.status !== "unresolved" ? `<button class="zpa-link" data-navigate-page="${escapeHtml(loc.pdfPageIndex)}">p. ${escapeHtml(loc.pdfPageIndex + 1)} ↗</button>` : "").join("")}</article>`).join("")}</div>`;
  }

  function renderNotePreview(draft) {
    const d = draft || {};
    const missing = d.completeness && Array.isArray(d.completeness.missing) ? d.completeness.missing : [];
    const reasons = d.completeness && Array.isArray(d.completeness.reasons) ? d.completeness.reasons : [];
    return `<div class="zpa-note-preview"><div class="zpa-note-toolbar"><button class="zpa-primary" data-action="save-note">保存为 Zotero 子笔记</button><button class="zpa-secondary" data-action="export-markdown">导出 Markdown</button><button class="zpa-secondary" data-action="copy-note">复制</button><button class="zpa-secondary" data-action="export-annotations-only" data-no-model="true">仅导出标注</button></div><div class="zpa-note-status" data-status="${escapeHtml(d.status || "draft")}">${d.status === "complete" ? "已确认内容" : "可恢复草稿"}</div>${d.notice ? `<div class="zpa-warning">${escapeHtml(d.notice)}</div>` : ""}<textarea class="zpa-note-editor" data-note-editor="">${escapeHtml(d.markdown || "")}</textarea><div class="zpa-completeness">${missing.map((id) => `<span class="zpa-warning">遗漏：${escapeHtml(id)}</span>`).join("")}${reasons.map((reason) => `<span class="zpa-warning">${escapeHtml(reason)}</span>`).join("")}</div>${d.actionsHtml || ""}</div>`;
  }

  function renderCompareControls(comparison) {
    const c = comparison || {};
    const docs = c.documents || [];
    const prepared = c.prepared || { canCompare: false, reason: "尚未准备比较" };
    return `<section class="zpa-compare-controls"><div class="zpa-meta">独立可用文献：${escapeHtml(prepared.independentCount || 0)} 篇</div><ul>${docs.map((doc) => `<li><label><input type="checkbox" data-compare-doc="${escapeHtml(doc.documentId)}" ${doc.removed ? "" : 'checked="checked"'} /> ${escapeHtml(doc.shortLabel || "")} · ${escapeHtml(doc.title || doc.documentId)}</label></li>`).join("")}</ul><label><input type="checkbox" data-role="compare-theory" ${c.includeTheory ? 'checked="checked"' : ""} /> 增加第五维“理论脉络”</label><div><button class="zpa-primary" data-action="compare-generate">生成比较表</button>${c.table ? `<button class="zpa-secondary" data-action="save-compare-note">保存对读笔记</button>` : ""}</div>${prepared.canCompare ? "" : `<div class="zpa-warning">${escapeHtml(prepared.reason || "独立文献不足两篇")}</div>`}${c.notice ? `<div class="zpa-warning">${escapeHtml(c.notice)}</div>` : ""}</section>`;
  }

  function renderCompare(prepared, table) {
    if (!prepared || !prepared.canCompare) return `<div class="zpa-warning">${escapeHtml(prepared ? prepared.reason : "尚无可比较文献")}</div>`;
    const columns = (table && table.columns) || prepared.documents;
    const rows = (table && table.rows) || prepared.dimensions.map((dimension) => ({ dimension, cells: [] }));
    return `<div class="zpa-compare-wrap"><table class="zpa-compare"><thead><tr><th>维度</th>${columns.map((doc) => `<th>${escapeHtml(doc.shortLabel || "")} · ${escapeHtml(doc.title || doc.documentId)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr><th>${escapeHtml(row.dimension)}</th>${columns.map((doc) => { const cell = (row.cells || []).find((item) => item.documentId === doc.documentId); return `<td>${cell && cell.location && cell.location.pdfPageIndex !== null ? `<button class="zpa-cell-link" data-navigate-document="${escapeHtml(doc.documentId)}" data-navigate-page="${escapeHtml(cell.location.pdfPageIndex)}">${escapeHtml(cell.text || "")}</button>` : escapeHtml(cell ? cell.text || "作者未讨论" : "材料不足")}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
  }

  function renderSettings() {
    return `<section class="zpa-card zpa-settings"><button class="zpa-secondary" data-action="close-settings"><span class="zpa-caption">返回</span></button>
      <div class="zpa-api-panel"></div></section>`;
  }

  // Zotero hosts item sections in an XML document. Parse in the HTML namespace
  // explicitly, including when the parent section's default namespace is XUL.
  function mountMarkup(target, markup) {
    const doc = target.ownerDocument;
    const Parser = doc.defaultView.DOMParser;
    const xml = '<div xmlns="http://www.w3.org/1999/xhtml">' + markup + '</div>';
    const parsed = new Parser().parseFromString(xml, "application/xhtml+xml");
    if (parsed.documentElement.localName !== "div" || parsed.getElementsByTagName("parsererror").length) {
      throw new Error("Invalid XHTML");
    }
    const fragment = doc.createDocumentFragment();
    for (const child of parsed.documentElement.childNodes) fragment.appendChild(doc.importNode(child, true));
    target.replaceChildren(fragment);
  }

  function paragraph(value) {
    const text = Array.isArray(value) ? value.filter(v => typeof v === "string").join("\n") : value;
    return typeof text === "string" && text.trim()
      ? `<div class="zpa-prose">${escapeHtml(text)}</div>` : "";
  }

  function renderReply(text, truncated) {
    const note = truncated === "interrupted" ? "数据流中断，以下内容不完整。" : truncated ? "回复达到长度上限，以下内容可能不完整。"
      : "以下为模型原回答，可直接阅读或复制。";
    return `<section class="zpa-reply"><div class="zpa-meta">${note}</div>
      ${paragraph(text)}
      <button type="button" class="zpa-secondary" data-action="copy-reply">复制回答</button> ${truncated ? `<button class="zpa-primary" data-action="retry-request" title="重新调用模型，可能产生费用">${truncated === "interrupted" ? "重试" : "精简重试"}</button>` : ""}</section>`;
  }

  function renderPosition(loc) {
    if (!loc) return "";
    const label = [loc.printedPage && "印刷页 " + loc.printedPage, loc.section, loc.figure, loc.note, loc.searchPhrase].filter(Boolean).join(" · ");
    return label ? `<div class="zpa-location">${escapeHtml(label)}</div>` : "";
  }

  function preparing(label) {
    return head("pdf",label,"本地") + '<div class="zpa-status"><i></i>正在读取 PDF 正文和页码…</div>';
  }
  function stage(run) {
    return ({waiting:"等待模型响应", buffered:"接口切换为完整返回", thinking:"模型正在思考", receiving:"模型已响应", writing:"正在生成正文"})[run?.progress?.phase] || "等待模型响应";
  }
  function elapsed(run) {
    const n = Math.max(0,Math.floor((Date.now() - (run?.started || Date.now())) / 1000));
    return Math.floor(n/60) + ":" + String(n%60).padStart(2,"0");
  }
  function updateProgress(mount,run) {
    const panel = mount?.querySelector(".zpa-loading");
    if (!panel) return;
    const set = (name,value) => {
      const node = panel.querySelector(".zpa-"+name);
      if (node && node.textContent !== value) {
        node.textContent = value;
        if (name === "preview") node.scrollTop = node.scrollHeight;
      }
    };
    set("stage",stage(run)); set("elapsed",elapsed(run));
    set("count",run.progress.count ? "已接收 " + run.progress.count + " 个正文字符" : "");
    set("preview",run.progress.preview || "");
  }
  function renderLoading(label,scope,model,run) {
    const p = run?.progress || {};
    return `<section class="zpa-loading">${head(run?.task || "clock",label || "分析","生成中")}
      <div class="zpa-meta">${escapeHtml(model)}</div>
      <div class="zpa-range">${icon("check")}${escapeHtml(scope || "已准备材料")}</div>
      <div class="zpa-status"><i></i><strong class="zpa-stage" role="status">${stage(run)}</strong><span class="zpa-space"></span><span class="zpa-elapsed">${elapsed(run)}</span></div>
      <div class="zpa-preview">${escapeHtml(p.preview)}</div><div class="zpa-count">${p.count ? "已接收 " + p.count + " 个正文字符" : ""}</div>
      <button class="zpa-secondary" data-action="cancel-task">取消任务</button></section>`;
  }

  function renderErrorPanel(error) {
    const e = error || {};
    return `<section class="zpa-card"><div class="zpa-warning">${escapeHtml(e.message || "任务失败，已保留可恢复草稿")}</div><div class="zpa-meta">${e.code ? `错误类型：${escapeHtml(e.code)}` : ""}${e.retryable ? " · 可重试" : ""}</div>${e.retryable ? `<button class="zpa-primary" data-action="retry-request" title="重新调用模型，可能产生费用">${e.limited ? "精简重试" : "重试"}</button>` : ""}${e.draftPreserved ? `<span class="zpa-meta">草稿已保留，可复制或导出。</span>` : ""}</section>`;
  }

  function renderTranslation(result) {
    const r = result || {};
    return `<section class="zpa-translation">
      <div class="zpa-translate-tools"><button data-action="toggle-translation">${r.displayMode === "translation" ? "原译对照" : "只看译文"}</button><button data-action="copy-translation">${icon("copy")}复制译文</button></div>
      ${r.displayMode !== "translation" ? `<div class="zpa-meta">原文</div><div class="zpa-original">${escapeHtml(r.original)}</div>` : ""}
      <div class="zpa-meta">译文</div><div class="zpa-prose">${escapeHtml(r.text)}</div>
      </section>`;
  }

  function renderArgumentCheck(result) {
    const r = result || {};
    return `<section class="zpa-card"><h3>检验论证</h3>${r.evidenceScope ? `<div><strong>证据范围</strong><div>${escapeHtml(r.evidenceScope)}</div></div>` : ""}${r.supportedConclusion ? `<div><strong>可支持结论</strong><div>${escapeHtml(r.supportedConclusion)}</div></div>` : ""}${(r.alternativeExplanations || []).length ? `<div><strong>替代解释</strong><ul>${r.alternativeExplanations.map((x) => `<li>${escapeHtml(typeof x === "string" ? x : JSON.stringify(x))}</li>`).join("")}</ul></div>` : ""}${(r.waysToDistinguish || []).length ? `<div><strong>区分办法</strong><ul>${r.waysToDistinguish.map((x) => `<li>${escapeHtml(typeof x === "string" ? x : JSON.stringify(x))}</li>`).join("")}</ul></div>` : ""}${r.rawText && !r.structured ? `<div>${escapeHtml(r.rawText)}</div>` : ""}</section>`;
  }

  function renderAnnotationExport(records, html) {
    const cards = (records || []).map((record) => `<article class="zpa-card" data-annotation-id="${escapeHtml(record.annotationID || "")}"><strong>${escapeHtml(record.localCode)} · ${escapeHtml(record.annotationType || "highlight")}</strong><div>${escapeHtml(record.text || "")}</div>${record.comment ? `<div class="zpa-meta">我的批注：${escapeHtml(record.comment)}</div>` : ""}<div class="zpa-meta">${escapeHtml(record.location && record.location.pdfPageIndex !== null ? `PDF 第 ${record.location.pdfPageIndex + 1} 页` : "位置待核")}</div></article>`).join("");
    return `<section><div class="zpa-meta">仅导出标注：本地处理，外部请求 0 次。</div>${(records || []).length ? `<div class="zpa-note-toolbar"><button class="zpa-secondary" data-action="copy-annotations">复制标注</button><button class="zpa-secondary" data-action="download-annotations">下载标注 HTML</button></div>${cards}` : `<div class="zpa-warning">当前附件没有可导出标注。</div>`}</section>`;
  }

  function renderKnowledge(result) {
    const r = result || {};
    const hits = r.hits || [];
    return `<section class="zpa-knowledge"><div class="zpa-meta">${escapeHtml(r.scopeLabel || "当前文献")} · 本地命中 ${hits.length} 条 · ${r.answer ? "已完成模型问答" : "仅在本地检索"}</div><div class="zpa-card"><strong>本地检索</strong><div>${escapeHtml(r.localAnswer && r.localAnswer.answer || "无本地结果")}</div></div>${hits.map((hit) => `<article class="zpa-card"><strong>${escapeHtml(hit.localCode || "")} · ${escapeHtml(hit.title || hit.recordId)}</strong><div>${escapeHtml(hit.text || "")}</div><div class="zpa-meta">${escapeHtml(hit.location && Number.isInteger(hit.location.pdfPageIndex) && hit.location.status !== "unresolved" ? `PDF 第 ${hit.location.pdfPageIndex + 1} 页` : "位置待核")}</div>${hit.location && Number.isInteger(hit.location.pdfPageIndex) && hit.location.status !== "unresolved" ? `<button class="zpa-secondary" data-navigate-page="${escapeHtml(hit.location.pdfPageIndex)}">回读</button>` : ""}</article>`).join("")}${r.canSendQuestion ? `<button class="zpa-primary" data-action="prepare-knowledge-qa">发送命中内容并提问</button>` : ""}${r.answer ? `<div class="zpa-card"><strong>回答</strong>${paragraph(r.answer)}</div>` : ""}</section>`;
  }

  function renderDockState(state) {
    const s = state || {};
    const selected = s.selection;
    const multiple = s.selectedItems?.length > 1;
    const detail = !s.expandedEntries && !s.running && s.result && !s.result.stale &&
      ["researchLogic","researchMethods","sourceExtract","argumentCheck","literatureNote","compareReadings"].includes(s.result.task);
    const title = s.running?.title || s.title || "未选择文献";
    const header = `<header class="zpa-header">${icon("pdf")}<span title="${escapeHtml(title)}">${escapeHtml(title)}</span>
      <button class="zpa-tool zpa-selection-chip" data-action="clear-selection" title="${escapeHtml(selectionTitle(selected))}" aria-label="清除选区"${selected ? "" : ' hidden="hidden"'}>${escapeHtml(selectionLabel(selected))}</button>
      <small>${escapeHtml(s.running && s.documentId !== s.running.documentId ? "原文献" : s.locationLabel)}</small>
      ${s.dockManager?.useItemPaneSections ? "" : `<button class="zpa-tool" aria-label="设置" title="API 设置" data-action="settings">${icon("settings")}</button>`}</header>`;
    const nav = detail ? `<div class="zpa-subnav"><button class="zpa-tool" data-action="toggle-entries">${icon("back")}返回阅读</button></div>`
      : renderEntryGrid(s) + (multiple ? `<div class="zpa-entry-row">${entryButton(SCENARIO_ENTRIES.multiSelect[0],s,"zpa-secondary")}</div>` : "");
    const logic = (s.buttonRows || PERSISTENT_ENTRIES).flat().find(b=>b.id==="researchLogic");
    const follow = detail && !s.result.plain && s.result.task === "researchMethods"
      ? `<div class="zpa-follow"><button data-action="copy-result">${icon("copy")}复制方法</button>${logic ? `<button class="zpa-primary" data-entry="researchLogic">${icon("researchLogic")}${escapeHtml(logic.label)}</button>` : ""}</div>`
      : detail && !s.result.plain && s.result.task === "researchLogic"
      ? `<div class="zpa-follow"><button data-action="copy-result">${icon("copy")}复制提纲</button><button class="zpa-primary" data-action="argumentCheck"${s.selectedJudgmentId ? "" : ' disabled="disabled" title="请先勾选一条判断"'}>${icon("argumentCheck")}检验论证</button></div>` : "";
    const inlineCheck = !detail && !s.running && s.result?.task === "researchLogic" && !s.result.stale && s.selectedJudgmentId
      ? `<button class="zpa-primary" data-action="argumentCheck">${icon("argumentCheck")}检验论证</button>` : "";
    const ask = `<footer class="zpa-ask"><input data-role="question" aria-label="文献提问" value="${escapeHtml(s.question)}" placeholder="就这篇论文提问…" />
      <div>${icon("pdf")}<select aria-label="检索范围" data-role="ask-scope">${[["full","全文"],["selection","当前选区"],["judgment","所选判断"]].map(([id,label]) => `<option value="${id}"${s.askScope === id ? ' selected="selected"' : ""}>${label}</option>`).join("")}</select>
      <span class="zpa-space"></span><button class="zpa-primary" title="先在本地检索" aria-label="检索" data-action="ask"${s.running ? ' disabled="disabled"' : ""}>${icon("arrow")}</button></div></footer>`;
    return `<div class="zpa-dock">${s.settingsOpen ? "" : header + nav + `<div class="zpa-select-hint" role="status"${s.selectionHint ? "" : ' hidden="hidden"'}>请先在 PDF 中选中文字，再点击按钮。</div>` + renderHistory(s.historyInfo)}<div class="zpa-scroll">${s.resultHtml || home()}${inlineCheck}</div>${s.settingsOpen ? "" : follow || ask}</div>`;
  }

  function css() {
    return `
.zpa-section-host,.zpa-dock-host,.zpa-mount,.zpa-dock {width:100%;min-width:0;max-width:100%;box-sizing:border-box}
.zpa-dock-host .zpa-dock {
 --p:#660874;--t:#231e30;--m:#696074;--b:#e5dcea;--soft:#f5eaf7;--card:#faf7fb;--bg:white;--accent:#800d91;
 background:var(--bg);color:var(--t);font:13px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Noto Sans CJK SC",sans-serif;
 display:flex;flex-direction:column;overflow-wrap:anywhere;text-align:left;padding:0 0 10px;
 height:clamp(430px,calc(100vh - 182px),920px);min-height:0;container-type:inline-size;
}
.zpa-dock *{box-sizing:border-box;min-width:0}
.zpa-dock .zpa-icon{flex:none;display:inline-block;vertical-align:middle;pointer-events:none;width:15px;height:15px}
.zpa-dock .zpa-space{flex:1}
.zpa-dock .zpa-header,.zpa-dock .zpa-head,.zpa-dock .zpa-entry-row,.zpa-dock .zpa-follow,.zpa-dock .zpa-status,.zpa-dock .zpa-line,.zpa-dock .zpa-line label,.zpa-dock .zpa-ask>div,.zpa-dock .zpa-range,.zpa-dock .zpa-selection{display:flex;align-items:center;gap:0}
.zpa-dock .zpa-header>*+*,.zpa-dock .zpa-head>*+*,.zpa-dock .zpa-line>*+*,.zpa-dock .zpa-line label>*+*,.zpa-dock .zpa-status>*+*,.zpa-dock .zpa-range>*+*{margin-inline-start:7px}
.zpa-dock-host .zpa-dock .zpa-entry-row button+button,.zpa-dock-host .zpa-dock .zpa-follow button+button{margin-inline-start:6px!important}
.zpa-dock .zpa-range svg,.zpa-dock .zpa-ask svg{margin-inline-end:5px}
.zpa-dock .zpa-header{margin:0 12px;height:41px;flex:none;font-size:12px}
.zpa-dock .zpa-header .zpa-icon:first-child{color:#cc514a}
.zpa-dock .zpa-header span{flex:1;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.zpa-dock .zpa-header small{font-size:11px;color:var(--m);flex:none}
.zpa-dock .zpa-entry-row{margin:0 12px 6px}
.zpa-dock .zpa-subnav{margin:0 12px 4px;color:var(--m);font-size:12px}
.zpa-dock .zpa-follow{padding:10px 12px 0;border-top:1px solid var(--b)}
.zpa-dock-host .zpa-dock button{
 appearance:none!important;-moz-appearance:none!important;display:inline-flex!important;align-items:center!important;justify-content:center;
 gap:0;cursor:pointer;font:inherit!important;font-size:12px!important;line-height:1.45!important;letter-spacing:normal;
 margin:0!important;padding:6px 10px!important;min-height:33px!important;max-height:none!important;height:auto!important;
 min-width:0!important;max-width:100%;background:var(--bg)!important;color:var(--t)!important;
 border:1px solid var(--b)!important;border-radius:7px!important;box-shadow:none!important;white-space:normal!important;
}
.zpa-dock button .zpa-icon{margin-inline-end:6px}
.zpa-dock button.zpa-tool .zpa-icon,.zpa-dock .zpa-ask button .zpa-icon{margin:0}
.zpa-dock-host .zpa-dock button:disabled{opacity:.54;cursor:default}
.zpa-dock-host .zpa-dock button:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.zpa-dock .zpa-entry-row button,.zpa-dock .zpa-follow button{flex:1 1 0}
.zpa-dock .zpa-entry-grid{overflow-y:auto;max-height:38%;flex:0 0 auto;scrollbar-width:thin}
.zpa-dock .zpa-entry-grid .zpa-entry-row{align-items:stretch}
.zpa-dock-host .zpa-dock .zpa-entry-row button{justify-content:flex-start!important;padding-inline:12px 6px!important;text-align:left!important;overflow-wrap:anywhere}
.zpa-dock .zpa-entry-row button span{min-width:0;overflow-wrap:anywhere;white-space:normal}
.zpa-dock .zpa-head strong{overflow-wrap:anywhere}
.zpa-dock .zpa-entry-grid .zpa-entry-row:last-child button:only-child{flex:0 0 calc(50% - 3px)}
.zpa-dock-host .zpa-dock button:not(:disabled):hover,.zpa-dock-host .zpa-dock button.zpa-selected{background:var(--soft)!important;color:var(--accent)!important;border-color:#c28dcb!important}
.zpa-dock-host .zpa-dock button.zpa-selected{font-weight:600!important}
.zpa-dock-host .zpa-dock button.zpa-primary,.zpa-dock-host .zpa-dock button.zpa-primary.zpa-selected{background:var(--p)!important;border-color:var(--p)!important;color:white!important}
.zpa-dock-host .zpa-dock button.zpa-primary:not(:disabled):hover{background:#80178d!important;color:white!important}
.zpa-dock-host .zpa-dock button.zpa-tool,.zpa-dock-host .zpa-dock button.zpa-link{border:0!important;padding:3px 5px!important;min-height:24px!important;color:var(--m)!important;flex:none}
.zpa-dock-host .zpa-dock button.zpa-link,.zpa-dock .zpa-tag{border-radius:4px!important;padding:2px 6px!important;min-height:0!important;font-size:11px!important;background:var(--soft)!important;color:var(--accent)!important;line-height:1.55!important;flex:none}
.zpa-dock .zpa-scroll{min-height:132px;overflow:auto;flex:1 1 auto;border-top:1px solid var(--b);padding:12px 14px 16px;margin-top:7px;scrollbar-width:thin}
.zpa-dock .zpa-head{font-size:15px;margin-bottom:13px;min-height:25px}
.zpa-dock .zpa-head>.zpa-icon{color:var(--accent);width:17px;height:17px}
.zpa-dock h3,.zpa-dock h4{line-height:1.6;font:inherit;font-weight:650;margin:0 0 2px;color:var(--t)}
.zpa-dock .zpa-prose,.zpa-dock .zpa-result-text,.zpa-dock .zpa-preview{white-space:pre-wrap}
.zpa-dock .zpa-result-text strong{display:block;margin-bottom:2px}
.zpa-dock .zpa-card+.zpa-card,.zpa-dock .zpa-logic,.zpa-dock .zpa-reread,.zpa-dock .zpa-home .zpa-meta{margin-top:13px;padding-top:12px;border-top:1px solid var(--b)}
.zpa-dock .zpa-topic,.zpa-dock .zpa-callout,.zpa-dock .zpa-location,.zpa-dock .zpa-note-toolbar,.zpa-dock .zpa-source-toolbar,.zpa-dock .zpa-line,.zpa-dock .zpa-range{margin:0 0 11px}
.zpa-dock .zpa-callout,.zpa-dock .zpa-preview{background:var(--card);padding:10px 12px;border:1px solid var(--b);border-radius:8px;margin-top:12px}
.zpa-dock .zpa-line label,.zpa-dock .zpa-line>strong{flex:1}
.zpa-dock .zpa-line label{cursor:pointer}
.zpa-dock dl{display:grid;grid-template-columns:50px 1fr;gap:7px;margin:10px 0}
.zpa-dock dd{margin:0}
.zpa-dock .zpa-meta,.zpa-dock .zpa-source-badge,.zpa-dock .zpa-location,.zpa-dock dt,.zpa-dock .zpa-range,.zpa-dock .zpa-count,.zpa-dock .zpa-note-status,.zpa-dock .zpa-boundary{color:var(--m);font-size:12px;margin-top:7px}
.zpa-dock .zpa-meta .zpa-prose{display:inline;margin-left:6px}
.zpa-dock .zpa-source-badge,.zpa-dock .zpa-warning{padding:9px 11px;background:var(--card);border-left:3px solid var(--accent);margin:8px 0 12px;border-radius:0 6px 6px 0}
.zpa-dock .zpa-note-toolbar,.zpa-dock .zpa-source-toolbar{display:flex;flex-wrap:wrap;gap:5px}
.zpa-dock .zpa-compare-wrap{max-width:100%;overflow:auto}
.zpa-dock .zpa-compare{border-collapse:collapse;margin-top:10px}
.zpa-dock .zpa-compare th,.zpa-dock .zpa-compare td{padding:7px;border:1px solid var(--b);min-width:110px;vertical-align:top}
.zpa-dock .zpa-compare th{background:var(--card);color:var(--accent)}
.zpa-dock .zpa-status{margin:14px 0 10px;color:var(--accent)}
.zpa-dock .zpa-status i{width:13px;height:13px;border-radius:50%;border:2px solid var(--b);border-top-color:var(--accent);animation:zpaSpin 1s linear infinite}
@keyframes zpaSpin{to{transform:rotate(360deg)}}
@media(prefers-reduced-motion:reduce){.zpa-dock .zpa-status i{animation:none}}
.zpa-dock .zpa-elapsed{font-variant-numeric:tabular-nums}
.zpa-dock .zpa-preview{max-height:230px;overflow:auto}
.zpa-dock .zpa-preview:empty,.zpa-dock .zpa-count:empty{display:none}
.zpa-dock .zpa-loading button{margin-top:16px!important}
.zpa-dock input[type="checkbox"]{accent-color:var(--p);margin:0 3px 0 0;flex:none}
.zpa-dock select,.zpa-dock textarea,.zpa-dock input:not([type="checkbox"]){box-sizing:border-box!important;margin:0!important;padding:5px 7px!important;font:inherit!important;max-width:100%;border-radius:6px!important;border:1px solid var(--b)!important;background:var(--bg)!important;color:var(--t)!important}
.zpa-dock .zpa-note-editor{resize:vertical;min-height:220px;height:38vh;width:100%;line-height:1.7!important}
.zpa-dock .zpa-ask{background:var(--bg);padding:6px 10px 7px;border:1px solid #dbcde1;border-radius:12px;margin:8px 12px 0;box-shadow:0 2px 5px #47214f0a;flex:none}
.zpa-dock .zpa-ask:focus-within{border-color:#ad75ba}
.zpa-dock .zpa-ask>div{gap:3px;color:var(--m)}
.zpa-dock .zpa-ask input[data-role],.zpa-dock .zpa-ask select{appearance:none!important;box-shadow:none!important;padding:1px 0!important;border:0!important;outline:none!important}
.zpa-dock .zpa-ask input[data-role]{width:100%!important;height:27px!important;min-height:27px!important;margin-bottom:5px!important}
.zpa-dock .zpa-ask select{font-size:12px!important;color:var(--m)!important;width:90px;appearance:auto!important;min-height:22px!important}
.zpa-dock-host .zpa-dock .zpa-ask button.zpa-primary{width:26px!important;height:26px!important;min-height:26px!important;padding:0!important}
@container(max-width:280px){.zpa-dock .zpa-follow .zpa-icon{display:none}.zpa-dock .zpa-entry-row{margin-inline:6px;gap:0}}
.zpa-dock-host .zpa-dock .zpa-selection-chip[hidden],.zpa-dock .zpa-select-hint[hidden]{display:none!important}
.zpa-dock-host .zpa-dock button.zpa-selection-chip{background:var(--soft)!important;color:var(--accent)!important;font-size:11px!important;min-height:22px!important;padding:1px 6px!important;white-space:nowrap!important;margin-inline-start:6px!important}
.zpa-dock .zpa-translate-tools{display:flex;margin:0 0 14px}
.zpa-dock .zpa-translate-tools button{flex:1}
.zpa-dock-host .zpa-dock .zpa-translate-tools button+button{margin-inline-start:6px!important}
.zpa-dock .zpa-original{margin:5px 0 16px;padding:10px 12px;border-left:2px solid #c68b23;border-radius:0 7px 7px 0;background:rgba(227,169,32,.09);white-space:pre-wrap}
.zpa-dock .zpa-translation .zpa-prose{margin-top:6px}
.zpa-dock .zpa-select-hint{font-size:12px;color:var(--accent);margin:1px 12px 5px}
.zpa-dock .zpa-history{display:flex;align-items:center;justify-content:space-between;color:var(--m);padding:5px 10px;border-top:1px solid var(--b);margin-top:6px;flex:none;font-size:12px;font-variant-numeric:tabular-nums}
.zpa-dock .zpa-history>span{color:var(--accent);font-weight:550}
.zpa-dock .zpa-history+.zpa-scroll{margin-top:0}
.zpa-dock-host .zpa-dock .zpa-history button.zpa-tool{min-height:25px!important;padding-inline:3px!important;color:var(--accent)!important;gap:2px}
.zpa-dock-host .zpa-dock .zpa-history button.zpa-tool:disabled{color:var(--m)!important;opacity:.55}
.zpa-dock .zpa-history .zpa-icon{width:14px;height:14px}
.zpa-dock .zpa-history.zpa-resume{justify-content:center}
@container(max-width:275px){.zpa-dock-host .zpa-dock .zpa-entry-row button{padding-inline:6px 3px!important}.zpa-dock .zpa-entry-row button .zpa-icon{margin-inline-end:4px}.zpa-dock .zpa-header small{display:none}}
@media(prefers-color-scheme:dark){.zpa-dock-host .zpa-dock{--t:#f4eef9;--m:#c6bacc;--bg:#242227;--b:#4e4754;--card:#302c34;--soft:#48334c;--accent:#ebaef6;--p:#811590}}

`;
  }

  return {
    topic, resultTitle, home, preparing, updateProgress, mountMarkup, COLOR, PERSISTENT_ENTRIES, SCENARIO_ENTRIES, escapeHtml, renderEntryGrid, selectionLabel, selectionTitle, renderHistory, renderSourceBadge,
    renderGuideResult, renderMethodCards, renderLogic, renderSourceCards, renderNotePreview, renderCompareControls,
    renderCompare, renderSettings, renderReply, paragraph, renderLoading, renderErrorPanel, renderTranslation,
    renderArgumentCheck, renderAnnotationExport, renderKnowledge, renderDockState, css
  };
});
