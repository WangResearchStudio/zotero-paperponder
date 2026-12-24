(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.dock = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;

  const TAB_EVENTS = new Set(["select", "load", "add", "close"]);
  const PLUGIN_ID = "zotero-paper-assistant@local.invalid";
  const SECTION_PANE_ID = "zpa-paper-assistant";
  const SECTION_BODY_XHTML = `<html:div xmlns:html="http://www.w3.org/1999/xhtml" class="zpa-section-host"></html:div>`;

  function callMaybe(target, name, args) {
    try {
      if (target && typeof target[name] === "function") return target[name].apply(target, args || []);
    } catch (_error) {}
    return undefined;
  }

  function addListener(target, type, handler) {
    if (!target || typeof target.addEventListener !== "function") return () => {};
    try { target.addEventListener(type, handler); } catch (_error) { return () => {}; }
    return () => {
      try {
        if (typeof target.removeEventListener === "function") target.removeEventListener(type, handler);
      } catch (_error) {}
    };
  }

  function appendNode(parent, node) {
    if (!parent || !node) return;
    if (typeof parent.append === "function") parent.append(node);
    else if (typeof parent.appendChild === "function") parent.appendChild(node);
  }

  function removeNode(node) {
    try {
      if (node && typeof node.remove === "function") node.remove();
    } catch (_error) {}
  }

  function tabType(window) {
    const tabs = window && window.Zotero_Tabs;
    let raw = tabs && tabs.selectedType;
    if (!raw && tabs && typeof tabs.parseTabType === "function") {
      try { raw = tabs.parseTabType().tabContentType; } catch (_error) {}
    }
    const value = String(raw || "zotero-pane").toLowerCase();
    if (value === "zotero-pane" || value === "library" || value === "library-loading") return "library";
    if (value === "reader" || value === "reader-loading") return "reader";
    if (value === "note" || value === "note-loading") return "note";
    return "unknown";
  }

  function closestByTag(node, tagName) {
    const wanted = String(tagName || "").toLowerCase();
    if (!wanted) return null;
    if (node && typeof node.closest === "function") {
      try {
        const found = node.closest(wanted);
        if (found) return found;
      } catch (_error) {}
    }
    let current = node;
    while (current) {
      const local = String(current.localName || current.tagName || "").toLowerCase();
      if (local === wanted) return current;
      current = current.parentNode || current.parent || null;
    }
    return null;
  }

  // Zotero 11 has a library item pane in each tab and a separate reader deck.
  // The latter lives outside tab-content, so use its item-details owner.
  function tabForBody(body) {
    const details = closestByTag(body, "item-details");
    return details?.dataset?.tabId || closestByTag(body, "tab-content")?.id || details?.tabID || "";
  }

  class DockManager {
    constructor(host) {
      this.host = host;
      this.docks = new Map();
      this.sectionStates = new Map();
      this.windowSections = new Map();
      this.itemPaneManager = null;
      this.useItemPaneSections = false;
      this.sectionID = "";
      this.cleanupSelection = null;
      this.selectionVersion = 0;
      this.activeContext = null;
      this.notifierObserverID = null;
      this.notifierRegistered = false;
      this.notifier = null;
      this.zotero = typeof Zotero !== "undefined" ? Zotero : null;
      this.registerItemPaneSection();
    }

    ensureLocalization(window) {
      try {
        if (window && window.MozXULElement
          && typeof window.MozXULElement.insertFTLIfNeeded === "function") {
          window.MozXULElement.insertFTLIfNeeded("zpaper.ftl");
        }
      } catch (_error) {}
    }

    registerItemPaneSection() {
      const manager = this.zotero && this.zotero.ItemPaneManager;
      if (!manager || typeof manager.registerSection !== "function") return;
      this.itemPaneManager = manager;
      try {
        const sectionID = manager.registerSection({
          paneID: SECTION_PANE_ID,
          pluginID: PLUGIN_ID,
          header: {
            l10nID: "zpaper-pane-header",
            icon: "chrome://zpaper/content/icons/icon16.svg"
          },
          sidenav: {
            l10nID: "zpaper-pane-sidenav",
            icon: "chrome://zpaper/content/icons/icon20.svg"
          },
          bodyXHTML: SECTION_BODY_XHTML,
          sectionButtons: [{
            type: "zpaSettings",
            icon: "chrome://zpaper/content/icons/settings16.svg",
            l10nID: "zpaper-section-settings",
            onClick: ({ body }) => this.openSettingsForBody(body)
          }],
          onInit: ({ doc, body, item, tabType: currentTabType }) => {
            this.ensureLocalization(doc && doc.defaultView);
            if (body) this.renderSection({ doc, body, item, tabType: currentTabType });
          },
          onDestroy: ({ body }) => this.detachSectionBody(body),
          onItemChange: ({ body, item, tabType: currentTabType, setEnabled }) => {
            const state = this.sectionStates.get(body);
            if (state) {
              state.sectionItem = item || null;
              state.sectionTabType = currentTabType || "";
            }
            if (typeof setEnabled === "function") setEnabled(Boolean(item));
          },
          onRender: ({ doc, body, item, tabType: currentTabType }) => {
            this.renderSection({ doc, body, item, tabType: currentTabType });
          }
        });
        if (sectionID) {
          this.sectionID = String(sectionID);
          this.useItemPaneSections = true;
        }
      } catch (_error) {
        this.itemPaneManager = manager;
        this.sectionID = "";
        this.useItemPaneSections = false;
      }
    }

    target(window) {
      const document = window && window.document;
      if (!document || typeof document.getElementById !== "function") return null;
      const type = tabType(window);
      if (type === "reader" || type === "note") {
        return document.getElementById("zotero-context-pane-inner")
          || document.getElementById("zotero-context-pane-deck")
          || document.getElementById("zotero-context-pane");
      }
      if (type === "library") {
        return document.getElementById("zotero-item-pane")
          || document.getElementById("zotero-item-pane-content");
      }
      return document.getElementById("zotero-context-pane-inner")
        || document.getElementById("zotero-item-pane")
        || document.getElementById("zotero-context-pane");
    }

    createNode(document, name) {
      if (document && typeof document.createElementNS === "function") {
        return document.createElementNS("http://www.w3.org/1999/xhtml", name);
      }
      if (document && typeof document.createElement === "function") return document.createElement(name);
      return null;
    }

    windowFor(doc, body) {
      return (doc && doc.defaultView)
        || (body && body.ownerDocument && body.ownerDocument.defaultView)
        || (body && body.defaultView)
        || null;
    }

    sectionHostIn(body, doc) {
      let sectionHost = null;
      if (body && typeof body.querySelector === "function") {
        try { sectionHost = body.querySelector(".zpa-section-host"); } catch (_error) {}
      }
      if (!sectionHost) {
        sectionHost = this.createNode(doc, "div");
        if (sectionHost) {
          sectionHost.className = "zpa-section-host";
          appendNode(body, sectionHost);
        }
      }
      return sectionHost;
    }

    createSectionState(props) {
      const body = props && props.body;
      const doc = (props && props.doc) || (body && body.ownerDocument) || null;
      const sectionHost = this.sectionHostIn(body, doc);
      if (!sectionHost) return null;
      const host = this.createNode(doc, "div");
      const mount = this.createNode(doc, "div");
      if (!host || !mount) return null;
      host.className = "zpa-dock-host";
      const style = this.createNode(doc, "style");
      if (style) {
        style.textContent = typeof this.host.css === "function" ? this.host.css() : "";
        appendNode(host, style);
      }
      mount.className = "zpa-mount";
      appendNode(host, mount);
      appendNode(sectionHost, host);

      const window = this.windowFor(doc, body);
      const cleanups = [];
      cleanups.push(addListener(window, "unload", () => this.detachSectionBody(body)));
      cleanups.push(addListener(window, "close", () => this.detachSectionBody(body)));

      return {
        kind: "section",
        tabID: tabForBody(body),
        window,
        document: doc,
        body,
        sectionHost,
        host,
        mount,
        cleanups,
        listener: null,
        clickListener: null,
        changeListener: null,
        sectionItem: props && props.item || null,
        sectionTabType: props && props.tabType || ""
      };
    }

    renderSection(props) {
      const body = props && props.body;
      if (!body) return null;
      const doc = (props && props.doc) || body.ownerDocument || null;
      let state = this.sectionStates.get(body) || null;
      if (state && state.sectionHost && typeof body.contains === "function") {
        try {
          if (!body.contains(state.sectionHost)) {
            this.detachSectionBody(body);
            state = null;
          }
        } catch (_error) {}
      }
      const firstRender = !state;
      if (!state) {
        state = this.createSectionState({ doc, body, item: props.item, tabType: props.tabType });
        if (!state) return null;
        this.sectionStates.set(body, state);
        if (state.window) {
          let states = this.windowSections.get(state.window);
          if (!states) {
            states = new Set();
            this.windowSections.set(state.window, states);
          }
          states.add(state);
        }
      } else {
        state.sectionItem = props.item || null;
        state.sectionTabType = props.tabType || "";
        if (doc) state.document = doc;
      }

      state.tabID = tabForBody(body) || state.tabID;
      const changed = state.renderedItem !== state.sectionItem || state.renderedType !== state.sectionTabType;
      state.renderedItem = state.sectionItem;
      state.renderedType = state.sectionTabType;
      if (firstRender) callMaybe(this.host, "onAttached", [state, this]);
      this.render(state);
      if (changed && !firstRender) this.onContextChanged(state.window, state);
      return state;
    }

    attach(window) {
      if (!window || window.closed) return null;
      this.ensureLocalization(window);
      if (this.useItemPaneSections) {
        const states = this.windowSections.get(window);
        return states && states.size ? states.values().next().value : null;
      }
      if (this.docks.has(window)) return this.docks.get(window) || null;
      const document = window.document;
      if (!document) return null;
      const target = this.target(window);
      if (!target) return null;
      const host = this.createNode(document, "div");
      if (!host) return null;
      host.id = "zpa-dock-root";
      host.className = "zpa-dock-host";
      const style = this.createNode(document, "style");
      if (style) {
        style.textContent = typeof this.host.css === "function" ? this.host.css() : "";
        host.append(style);
      }
      const mount = this.createNode(document, "div");
      mount.className = "zpa-mount";
      host.append(mount);
      appendNode(target, host);
      const cleanups = [];
      cleanups.push(addListener(window, "unload", () => this.detach(window)));
      cleanups.push(addListener(window, "close", () => this.detach(window)));
      const state = {
        window,
        document,
        target,
        host,
        mount,
        cleanups,
        listener: null,
        clickListener: null,
        changeListener: null
      };
      this.docks.set(window, state);
      callMaybe(this.host, "onAttached", [state, this]);
      this.render(state);
      return state;
    }

    render(state) {
      if (!state || !state.mount) return;
      try {
        const current = typeof this.host.getState === "function" ? this.host.getState(state.window, state) : {};
        const rendered = typeof this.host.renderDockState === "function" ? this.host.renderDockState(current) : "";
        if (!rendered || !rendered.trim()) throw new Error("Empty markup");
        // Preserve the live password field and in-flight model lookup on host refresh.
        if (!(current.settingsOpen && state.apiPanel && state.mount.contains(state.apiPanel))) {
          this.host.mountMarkup(state.mount, rendered);
        }
        this.host.bind(state, this);
      } catch (error) {
        this.zotero?.debug?.(T("PaperPonder：侧栏加载异常 ") + (error?.name || "Error") + " " + (error?.lineNumber || ""));
        // Keep the six local entry points usable even on a parser failure.
        const node = (parent, tag, cls, text) => {
          const el = this.createNode(state.document, tag);
          el.className = cls;
          if (text) el.textContent = text;
          parent.appendChild(el);
          return el;
        };
        const mount = state.mount;
        mount.replaceChildren();
        const grid = node(mount, "div", "zpa-entry-grid");
        for (const entries of this.host.entries) {
          const row = node(grid, "div", "zpa-entry-row");
          for (const entry of entries) {
            node(row, "button", "zpa-entry" + (entry.wide ? " zpa-wide" : ""), entry.label).setAttribute("data-entry", entry.id);
          }
        }
        const settings = this.host.getState(state.window, state).settingsOpen;
        node(mount, "button", "zpa-secondary", settings ? T("返回") : T("设置")).setAttribute("data-action", settings ? "close-settings" : "settings");
        if (settings) node(mount, "div", "zpa-api-panel");
        else node(mount, "div", "zpa-warning", T("内容显示异常，请重新选择文献后重试。"));
        this.host.bind(state, this);
      }
    }

    refreshWindow(window) {
      if (window && window.closed) {
        this.detach(window);
        return;
      }
      const sectionSet = this.windowSections.get(window);
      if (sectionSet) {
        for (const sectionState of Array.from(sectionSet)) this.render(sectionState);
      }
      const state = this.docks.get(window);
      if (!state) return;
      const target = this.target(window);
      if (target && target !== state.target) {
        const host = state.host;
        removeNode(host);
        if (target) appendNode(target, host);
        state.target = target;
      }
      this.render(state);
    }

    activeWindows() {
      const windows = new Set();
      for (const window of this.docks.keys()) windows.add(window);
      for (const window of this.windowSections.keys()) windows.add(window);
      return Array.from(windows);
    }

    refreshAll() {
      for (const window of this.activeWindows()) this.refreshWindow(window);
    }

    refreshContext(window) {
      return callMaybe(this.host, "refreshContext", [window]);
    }

    onContextChanged(window, dock) {
      return callMaybe(this.host, "onContextChanged", [window, dock]);
    }

    detachLibraryView(window, libraryView) {
      if (!libraryView) return;
      for (const state of Array.from(this.windowSections.get(window) || [])) {
        if (libraryView.contains?.(state.body)) this.detachSectionBody(state.body);
      }
    }

    registerNotifier() {
      if (this.notifierRegistered) return;
      const z = this.zotero || (typeof Zotero !== "undefined" ? Zotero : null);
      const notifier = z && z.Notifier;
      if (!notifier || typeof notifier.registerObserver !== "function") return;
      const observer = {
        notify: (event, type, ids, extraData) => {
          if (type !== "tab" || !TAB_EVENTS.has(event)) return;
          for (const win of this.activeWindows()) {
            if (win.closed) { this.detach(win); continue; }
            const tabs = win.Zotero_Tabs;
            if (ids?.length && tabs?.isOwnTabEvent &&
                !ids.some(id => tabs.isOwnTabEvent(extraData, id))) continue;
            if (!this.useItemPaneSections) {
              this.onContextChanged(win, this.docks.get(win));
              continue;
            }
            for (const section of this.windowSections.get(win) || []) {
              section.tabID = tabForBody(section.body) || section.tabID;
              if (section.tabID && section.tabID !== tabs?.selectedID) continue;
              if (event === "select" || event === "load") this.onContextChanged(win, section);
            }
          }
        }
      };
      try {
        this.notifierObserverID = notifier.registerObserver(observer, ["tab"], "zotero-paper-assistant-dock", 100);
        this.notifier = notifier;
        this.notifierRegistered = true;
      } catch (_error) {
        this.notifierObserverID = null;
        this.notifierRegistered = false;
        this.notifier = null;
      }
    }

    openSettingsForBody(body) {
      const state = this.sectionStates.get(body);
      if (!state) return;
      const collapsible = closestByTag(body, "collapsible-section");
      if (collapsible) collapsible.open = true;
      callMaybe(this.host, "openSettings", [state.window, null, state]);
      this.render(state);
    }

    detachSectionBody(body) {
      const state = this.sectionStates.get(body);
      if (!state) return;
      this.sectionStates.delete(body);
      if (state.window) {
        const states = this.windowSections.get(state.window);
        if (states) {
          states.delete(state);
          if (!states.size) this.windowSections.delete(state.window);
        }
      }
      for (const cleanup of state.cleanups || []) {
        try { cleanup(); } catch (_error) {}
      }
      state.cleanups = [];
      if (state.mount) {
        const clickListener = state.listener || state.clickListener;
        const changeListener = state.changeListener;
        try { if (clickListener && typeof state.mount.removeEventListener === "function") state.mount.removeEventListener("click", clickListener); } catch (_error) {}
        try { if (changeListener && typeof state.mount.removeEventListener === "function") state.mount.removeEventListener("change", changeListener); } catch (_error) {}
      }
      state.listener = null;
      state.clickListener = null;
      state.changeListener = null;
      removeNode(state.host);
      callMaybe(this.host, "onDetached", [state]);
    }

    detach(window) {
      const sectionSet = this.windowSections.get(window);
      if (sectionSet) {
        for (const state of Array.from(sectionSet)) this.detachSectionBody(state.body);
      }
      const state = this.docks.get(window);
      if (!state) return;
      this.docks.delete(window);
      for (const cleanup of state.cleanups || []) {
        try { cleanup(); } catch (_error) {}
      }
      state.cleanups = [];
      if (state.mount) {
        if (typeof state.mount.removeEventListener === "function") {
          const clickListener = state.listener || state.clickListener;
          const changeListener = state.changeListener;
          try { if (clickListener) state.mount.removeEventListener("click", clickListener); } catch (_error) {}
          try { if (changeListener) state.mount.removeEventListener("change", changeListener); } catch (_error) {}
        }
      }
      state.listener = null;
      state.clickListener = null;
      state.changeListener = null;
      removeNode(state.host);
      callMaybe(this.host, "onDetached", [state]);
    }

    dispose() {
      for (const window of Array.from(this.docks.keys())) this.detach(window);
      for (const body of Array.from(this.sectionStates.keys())) this.detachSectionBody(body);
      if (this.sectionID && this.itemPaneManager
        && typeof this.itemPaneManager.unregisterSection === "function") {
        try { this.itemPaneManager.unregisterSection(this.sectionID); } catch (_error) {}
      }
      this.sectionID = "";
      this.useItemPaneSections = false;
      if (this.notifierRegistered && this.notifier && typeof this.notifier.unregisterObserver === "function") {
        try { this.notifier.unregisterObserver(this.notifierObserverID); } catch (_error) {}
      }
      this.notifierRegistered = false;
      this.notifierObserverID = null;
      this.notifier = null;
      if (this.cleanupSelection) {
        this.cleanupSelection();
        this.cleanupSelection = null;
      }
      this.activeContext = null;
    }
  }

  function createDockManager(host) {
    const manager = new DockManager(host);
    manager.registerNotifier();
    return manager;
  }

  return { DockManager, createDockManager, tabType, PLUGIN_ID, SECTION_PANE_ID };
});
