(function (root) {
  "use strict";
  const T = text => globalThis.ZPA?.i18n?.t(text) ?? text;
  const NS = "http://www.w3.org/1999/xhtml";
  const scopes = () => ({ quickGuide: T("全文导读"), researchMethods: T("全文 · 方法卡片"), researchLogic: T("全文 · 写作逻辑"),
    sourceExtract: T("选区或全文 · 资料卡片"), translateSelection: T("仅选区 · 原译对照"), literatureNote: T("全文与已有成果 · 笔记预览") });
  function createStore(ui, prompts, read, write, notify) {
    const defaults = ui.PERSISTENT_ENTRIES.flat().map(({id,label}) =>
      ({id,label,prompt:prompts.promptFor(id).text,scope:"builtin"}));
    const builtins = new Map(defaults.map(b=>[b.id,b]));
    const duplicate = items => items.map(item=>({...item}));
    function normalize(items) {
      if (!Array.isArray(items)) throw Error(T("按钮配置无效。"));
      const ids = new Set();
      return items.map(({id,label,prompt,scope}, i) => {
        const preset = builtins.get(id);
        if (typeof id !== "string" || ids.has(id) || (!preset && !/^custom-[a-z0-9-]+$/.test(id))) throw Error(T("按钮标识无效，请重新添加。"));
        ids.add(id);
        if (!preset && scope !== "full" && scope !== "selection") throw Error(T("请设置按钮的输入范围。"));
        if (typeof label !== "string" || !label.trim() || /[\r\n]/.test(label)) throw Error(T("请填写第 ") + (i+1) + T(" 个按钮的名称。"));
        if (typeof prompt !== "string" || !prompt.trim()) throw Error(T("请填写「")+label.trim()+T("」的提示词。"));
        return { id, label:label.trim(), prompt, scope:preset ? "builtin" : scope };
      });
    }
    let entries = duplicate(defaults), revision = 0;
    try {
      const raw = read();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.version === 1) entries = normalize(parsed.buttons.map(item=>({...builtins.get(item.id),...item})));
      }
    } catch (_) { /* Invalid preferences must not prevent the sidebar from opening. */ }
    return {
      defaults:()=>duplicate(defaults),
      list:()=>duplicate(entries),
      version:()=>revision,
      save(items, expected) {
        if (expected !== revision) throw Error(T("另一处设置已更新，请点「撤销修改」重新载入。"));
        const next = normalize(items);
        const buttons = next.map(b => {
          const preset = builtins.get(b.id);
          if (!preset) return b;
          const row = {id:b.id};
          if (b.label !== preset.label) row.label=b.label;
          if (b.prompt !== preset.prompt) row.prompt=b.prompt;
          return row;
        });
        write(JSON.stringify({version:1,buttons}));
        entries=next;
        revision++;
        notify();
      }
    };
  }

  function mount(panel,store, previous) {
    const doc=panel.ownerDocument;
    panel.classList.add("zpa-config-surface");
    function add(parent,tag,attrs,text) {
      const el=doc.createElementNS(NS,tag);
      for (const [key,value] of Object.entries(attrs||{})) el.setAttribute(key,value);
      if (text!=null) el.textContent=text;
      parent.appendChild(el);
      return el;
    }
    function button(parent,id,text,primary=false) {
      const el=add(parent,"button",{type:"button","data-btn":id,class:primary?"zpa-primary":"zpa-secondary"});
      add(el,"span",{class:"zpa-caption"},text);
      return el;
    }
    const api=panel.querySelector(".zpa-api-form");
    if (!api) return;
    const tabs=add(panel,"div",{class:"zpa-config-tabs"});
    panel.insertBefore(tabs,api);
    const connection=button(tabs,"api",T("API 设置"));
    const edit=button(tabs,"edit",T("自定义按钮"));
    const box=add(panel,"div",{class:"zpa-button-config"});
    const groups=()=>add(box,"div",{class:"zpa-config-row"});
    const picker=groups();
    picker.classList.add("zpa-choice-heading");
    const count=add(picker,"strong",{});
    const plus=button(picker,"add",T("＋ 新增"));
    const list=add(box,"div",{"data-btn":"list",class:"zpa-choices",role:"group","aria-label":T("选择要编辑的按钮")});
    const tools=groups();
    const up=button(tools,"up",T("↑ 上移")), down=button(tools,"down",T("↓ 下移")), remove=button(tools,"remove",T("移除"));
    const form=add(box,"div",{class:"zpa-button-fields"});
    function field(title,type,id,extra={}) {
      const label=add(form,"label",{},title);
      return add(label,type,{"data-btn":id,"aria-label":title, ...extra});
    }
    const name=field(T("按钮名称"),"input","name",{type:"text",autocomplete:"off",placeholder:T("例如，史料辨析")});
    const range=add(form,"div",{class:"zpa-range-field"});
    add(range,"strong",{},T("发送范围"));
    const scope=add(range,"div",{class:"zpa-scope-choices",role:"group","aria-label":T("发送范围")});
    const selection=button(scope,"selection",T("仅选中文字"));
    const full=button(scope,"full",T("PDF 可读全文"));
    const desc=add(form,"div",{class:"zpa-config-info"});
    const prompt=field(T("提示词"),"textarea","prompt",{rows:"7",spellcheck:"false",placeholder:T("说明希望模型完成的任务和回答格式。原文将自动附带。")});
    const info=add(form,"div",{class:"zpa-config-info"});
    const restore=button(form,"restore",T("恢复此按钮默认值"));
    const missing=add(box,"div",{class:"zpa-removed"});
    add(missing,"strong",{},T("加回默认按钮"));
    const missingList=add(missing,"div",{class:"zpa-choices",role:"group","aria-label":T("已移除的默认按钮")});
    const actions=groups();
    const save=button(actions,"save",T("保存按钮"),true), cancel=button(actions,"discard",T("撤销修改"));
    const message=add(box,"div",{role:"status","aria-live":"polite",class:"zpa-config-status"});
    const defaults=store.defaults();
    const preset = id => defaults.find(x=>x.id===id);
    let draft=[], index=0, revision=-1, dirty=false, seq=0;
    function status(text,kind="") {
      message.textContent=text; message.setAttribute("data-kind",kind);
    }
    function modified() { dirty=true; status(T("修改待保存，保存后首页立即更新。")); }
    function setScope(value) {
      selection.setAttribute("aria-pressed",String(value==="selection"));
      full.setAttribute("aria-pressed",String(value==="full"));
    }
    function reveal() {
      const active=list.children[index];
      if (!active || !list.clientHeight) return;
      const top=active.offsetTop, bottom=top+active.offsetHeight;
      if (top<list.scrollTop) list.scrollTop=top;
      else if (bottom>list.scrollTop+list.clientHeight) list.scrollTop=bottom-list.clientHeight;
    }
    function paint(rebuild=true) {
      const item=draft[index], base=item && preset(item.id);
      count.textContent=T("首页按钮 · ")+draft.length;
      if (rebuild) {
        const y=list.scrollTop;
        list.replaceChildren();
        draft.forEach((b,i)=>{
          const text=b.label.trim() || T("未命名按钮");
          const tile=add(list,"button",{type:"button",class:"zpa-choice","data-choice":b.id,title:text});
          add(tile,"span",{class:"zpa-number","aria-hidden":"true"},String(i+1).padStart(2,"0"));
          add(tile,"span",{class:"zpa-caption"},text);
          tile.onclick=()=>{ if(index!==i) { index=i; paint(false); } };
        });
        if (!item) add(list,"div",{class:"zpa-empty"},T("点击「新增」，或在下方加回默认按钮。"));
        list.scrollTop=y;
      }
      draft.forEach((b,i)=>list.children[i].setAttribute("aria-pressed",String(i===index)));
      reveal();
      up.disabled=index<=0; down.disabled=index>=draft.length-1;
      remove.disabled=!item; tools.hidden=form.hidden=!item;
      if (item) {
        name.value=item.label; prompt.value=item.prompt;
        range.hidden=!!base;
        setScope(item.scope);
        prompt.scrollTop=0;
        restore.hidden=!base;
        desc.textContent=base ? T("内置功能 · ")+scopes()[item.id] : T("仅发送所选范围的材料，回答以正文显示。");
        info.textContent=base ? T("保留内置的输入范围和展示方式。如需自由格式，可新增按钮。") : T("原文由插件自动附带，无需填写变量。");
      }
      missingList.replaceChildren();
      for (const b of defaults) if (!draft.some(x=>x.id===b.id)) {
        const restoreOne=button(missingList,"bring-back","＋ "+b.label);
        restoreOne.setAttribute("data-restore-id",b.id);
        restoreOne.onclick=()=>insert(b);
      }
      missing.hidden=!missingList.children.length;
    }
    function load() {
      const id=draft[index]?.id;
      revision=store.version(); draft=store.list(); dirty=false;
      index=Math.max(0,draft.findIndex(x=>x.id===id)); paint();
      status(T("按钮设置保存在本机，与 API 设置分开保存。"));
    }
    function tab(custom) {
      if (custom && !dirty && revision!==store.version()) load();
      api.hidden=custom; box.hidden=!custom;
      if (custom) reveal();
      edit.setAttribute("aria-pressed",String(custom)); connection.setAttribute("aria-pressed",String(!custom));
    }
    connection.onclick=()=>tab(false); edit.onclick=()=>tab(true);
    name.oninput=()=>{
      draft[index].label=name.value;
      const tile=list.children[index];
      tile.title=name.value.trim() || T("未命名按钮");
      tile.querySelector(".zpa-caption").textContent=tile.title;
      modified();
    };
    prompt.oninput=()=>{draft[index].prompt=prompt.value;modified();};
    for (const control of [selection,full]) control.onclick=()=>{
      if (!draft[index] || preset(draft[index].id)) return;
      draft[index].scope=control.getAttribute("data-btn"); setScope(draft[index].scope); modified();
    };
    function insert(item) {
      draft.push({...item}); index=draft.length-1; paint(); modified(); name.focus(); name.select();
    }
    plus.onclick=()=>{
      let id;
      do { id="custom-"+Date.now().toString(36)+"-"+(++seq); } while (draft.some(x=>x.id===id));
      insert({id,label:T("新按钮"),scope:"selection",prompt:""});
    };
    function move(delta) {
      const target=index+delta;
      if (!draft[target]) return;
      [draft[index],draft[target]]=[draft[target],draft[index]];
      index=target; paint(); modified();
    }
    up.onclick=()=>move(-1); down.onclick=()=>move(1);
    remove.onclick=()=>{draft.splice(index,1);index=Math.max(0,Math.min(index,draft.length-1));paint();modified();};
    restore.onclick=()=>{draft[index]={...preset(draft[index].id)};paint();modified();};
    cancel.onclick=load;
    save.onclick=()=>{
      const bad=draft.findIndex(b=>!b.label.trim()||!b.prompt.trim());
      if (bad>=0) {
        index=bad;paint();(!draft[index].label.trim()?name:prompt).focus();
        status(T("请填写第 ")+(index+1)+T(" 个按钮的名称和提示词。"),"error"); return;
      }
      try {
        store.save(draft,revision); load();
        status(T("已保存 ")+draft.length+T(" 个首页按钮。"),"ok");
      } catch (err) {status(err.message || T("保存失败，请重试。"),"error");}
    };
    if (previous?.dirty) {
      draft=previous.draft.map(b => {
        const old=previous.defaults.find(x=>x.id===b.id), fresh=preset(b.id);
        if (!old || !fresh) return b;
        return {...b, label:b.label===old.label?fresh.label:b.label, prompt:b.prompt===old.prompt?fresh.prompt:b.prompt};
      });
      index=previous.index;
      revision=previous.revision;
      paint(); modified();
    }
    tab(Boolean(previous?.custom));
    return () => ({draft,defaults,index,revision,dirty,custom:!box.hidden});
  }

  root.ZPA.buttons={createStore,mount};
})(globalThis);
