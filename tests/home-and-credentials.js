const assert = require("node:assert/strict");
const path = require("node:path");
const { createHash } = require("node:crypto");
const dir = process.argv[2] || path.join(__dirname, "../src/content");
const ui = require(path.join(dir, "ui/render"));
const prompts = require(path.join(dir, "core/prompts"));
const validator = require(path.join(dir, "core/result-validator"));
const api = require(path.join(dir, "api/client"));
const { createPreferencesBridge } = require(path.join(dir, "zotero/preference-pane"));

async function check() {
  const english = Boolean(process.argv[2]);
  for (const task of ui.PERSISTENT_ENTRIES.flat().map(b => b.id).concat(["knowledgeQa", "argumentCheck"])) {
    const html = ui.renderDockState({ result: { task }, resultHtml: "<p>ANSWER</p>" });
    assert.equal(html.match(/data-entry=/g).length, 6);
    assert.match(html, /ANSWER/);
    assert.match(html, /data-action="ask"/);
    assert.doesNotMatch(html, /toggle-entries|confirm-send|close-settings/);
    if (english) assert.doesNotMatch(html, /[\u4e00-\u9fff]/);
  }
  const selection = ui.renderDockState({ selection: { text: "abc" }, question: "<img>" });
  assert.ok(selection.includes(english ? "Selection only" : "仅发送选文"));
  assert.ok(selection.includes("&lt;img&gt;"));
  assert.ok(!ui.renderDockState({settingsOpen: true}).includes('data-action="ask"'));
  if (english) {
    for (const p of [...prompts.generated.prompts, prompts.generated.argumentCheck]) {
      assert.equal(p.sha256, createHash("sha256").update(p.text).digest("hex"));
      assert.doesNotMatch(prompts.buildTaskPrompt(p.key, { material: { paper: {} } }).system, /[\u4e00-\u9fff]/);
    }
    for (const h of validator.NOTE_SECTIONS) assert.ok(prompts.promptFor("literatureNote").text.includes("## " + h));
  }

  let key = "", stored = "", config = {apiKeySessionOnly:true};
  const bridge = createPreferencesBridge({
    api, getConfig: () => config, getSessionApiKey: () => key,
    setSessionApiKey: value => { key = value; },
    storeKey: async (url, value, remember) => { stored = remember ? value : ""; },
    saveApiConfig: next => { assert.ok(!("apiKey" in next)); config = next; }
  });
  const input = {baseUrl:"https://example.invalid/v1", authorizedOrigin:"https://example.invalid",
    model:"test-chat", apiKeySessionOnly:false};
  await bridge.saveConfig({...input, apiKey:"placeholder"});
  assert.equal(stored, "placeholder");
  assert.ok(!("apiKey" in bridge.getConfig()));
  await assert.rejects(bridge.saveConfig({...input, baseUrl:input.baseUrl+"/other"}));
  await bridge.saveConfig({...input, apiKeySessionOnly:true});
  assert.equal(stored, "");
  assert.equal(key, "placeholder");
  await bridge.saveConfig(input);
  assert.equal(stored, key);
  await bridge.clearSessionApiKey();
  assert.equal(stored, "");
  assert.equal(key, "");
  console.log("PASS home, prompts and credential preferences", english ? "en-US" : "zh-CN");
}
check().catch(err => { console.error(err); process.exitCode = 1; });
