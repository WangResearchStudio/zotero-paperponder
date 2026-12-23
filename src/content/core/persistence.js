(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.persistence = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // Session-only. Zotero owns the actual note. Keep a snapshot to detect edits.
  class MemoryRepository {
    constructor() { this.bindings = new Map(); }
    getNoteBinding(id) {
      const binding = this.bindings.get(id);
      return binding ? { ...binding } : null;
    }
    putNoteBinding(id,binding) {
      this.bindings.set(id, { ...binding });
      return this.getNoteBinding(id);
    }
    clear() { this.bindings.clear(); }
  }
  return { MemoryRepository };
});
