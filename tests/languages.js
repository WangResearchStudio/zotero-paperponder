const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "../src/content");
require("../src/content/core/messages");
require("../src/content/core/i18n");
const ui = require("../src/content/ui/render");
const prompts = require("../src/content/core/prompts");
const validator = require("../src/content/core/result-validator");
const workflow = require("../src/content/core/workflow");
const compare = require("../src/content/core/compare");
require("../src/content/ui/buttons");
const { i18n, languageData: { languages, messages } } = globalThis.ZPA;
const codes = Object.keys(languages);
assert.equal(codes.length,8);
let pref = "auto";
const persist = code => { pref = code; };
for (const [app, target] of Object.entries({"de-DE":"de","pt-PT":"pt-BR","EN_us":"en","zh-TW":"zh-CN","xx":"en"})) {
  i18n.init("auto",app,persist);
  assert.equal(i18n.code,target);
}
assert.throws(()=>i18n.select("invalid"));
assert.equal(pref,"auto");

const strings = new Set();
function checkStrings(dir) {
  for (const item of fs.readdirSync(dir, { withFileTypes:true })) {
    const file=path.join(dir,item.name);
    if (item.isDirectory()) checkStrings(file);
    else if (file.endsWith(".js") && item.name !== "messages.js") {
      for (const match of fs.readFileSync(file,"utf8").matchAll(/\bT\(("(?:[^"\\]|\\.)*")\)/g))
        strings.add(JSON.parse(match[1]));
    }
  }
}
checkStrings(root);
assert.deepEqual(new Set(Object.keys(messages)), strings);
const notes = [];
let stored = "";
const createStore = () => ZPA.buttons.createStore(ui,prompts,()=>stored,v=>{stored=v;},()=>{});
const original = createStore();
const list = original.list();
list[1].label = "My method 甲";
list.push({id:"custom-abc",label:"My button",prompt:"Keep my exact text 甲",scope:"selection"});
original.save(list,0);
const previous = stored;
const allLabels = new Set();
for (const code of codes) {
  i18n.select(code);
  i18n.init(pref,"en-US",persist);
  assert.equal(i18n.code,code);
  assert.equal(i18n.options.length,9);
  const catalog = prompts.listPrompts();
  assert.deepEqual(catalog.map(p=>p.key), prompts.generated.prompts.map(p=>p.key));
  for (const entry of catalog) {
    const active = prompts.promptFor(entry.key);
    assert.equal(entry.length, active.text.length);
    assert.equal(entry.version, active.version);
    assert.equal(entry.sha256, active.promptSha256);
    if (code === "zh-CN") assert.equal(entry.sha256, prompts.getPrompt(entry.key).sha256);
  }
  const labels = ui.PERSISTENT_ENTRIES.flat().map(e=>e.label);
  assert.equal(new Set(labels).size,6);
  allLabels.add(labels.join("/"));
  const markup = ui.renderDockState({question:"My question 甲",selection:{text:"My PDF"}});
  assert.ok(markup.includes("My question 甲") && markup.includes(i18n.t("心之官则思，思则得之，不思则不得也。")));
  const source = i18n.t("——《孟子·告子上》");
  assert.ok(markup.includes(`<cite>${source}</cite>`));
  assert.equal(markup.match(/class="pl-motto"/g).length, 1);
  assert.ok(markup.indexOf('class="pl-motto"') < markup.indexOf('class="zpa-header"'));
  assert.ok(!ui.renderDockState({settingsOpen:true}).includes('class="pl-motto"'));
  assert.equal(markup.match(/data-entry=/g).length,6);
  for (const key of strings) {
    if (code!=="zh-CN") assert.equal(typeof messages[key][code],"string",code+" "+key);
    assert.doesNotMatch(i18n.t(key), /<[^>]+>/);
  }
  const buttons = createStore().list();
  assert.equal(buttons[0].label, labels[0]);
  assert.equal(buttons[1].label,"My method 甲");
  assert.equal(buttons.at(-1).prompt,"Keep my exact text 甲");
  assert.equal(stored,previous);
  const request = prompts.buildTaskPrompt("literatureNote",{material:{paper:{text:"Source 甲"}}});
  for (const title of languages[code].sections) assert.ok(request.system.includes(title),title);
  assert.equal(JSON.parse(request.user).material.paper.text, "Source 甲");
  if (code!=="zh-CN") assert.ok(request.system.includes(languages[code].english));
  assert.ok(prompts.buildTaskPrompt("quickGuide",{buttonPrompt:"MY PROMPT"}).system.startsWith("MY PROMPT"));
  assert.equal(compare.DEFAULT_DIMENSIONS[0],i18n.t("核心观点"));
  notes.push({title:"Test",sections:languages[code].sections.map(heading=>({heading,content:"Sample"}))});
}
assert.equal(allLabels.size,8);
for (const code of codes) {
  i18n.select(code);
  for (const draft of notes) {
    assert.equal(validator.validateNoteDraft(draft).valid,true);
    assert.equal(validator.validateNoteDraft({...draft,sections:draft.sections.slice(1)}).valid,false);
  }
  const annotations = [{annotationID:"1",localCode:"H1",text:"Quoted line"}];
  const one=workflow.appendAnnotationsSection("# Test",annotations);
  const two=workflow.appendAnnotationsSection(one,annotations);
  assert.equal(one,two);
}
i18n.select("auto");
assert.equal(i18n.code,"en");
console.log("PASS eight languages, settings, custom buttons, note validation, prompts and",strings.size,"interface strings");
