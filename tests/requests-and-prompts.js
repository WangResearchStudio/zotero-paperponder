const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const prompts = require("../src/content/core/prompts");
const ui = require("../src/content/ui/render");
const { buildRequest } = require("../src/content/core/request-builder");
const { buildKnowledgeQaRequest } = require("../src/content/core/workflow");
const api = require("../src/content/api/client");
const { createZoteroFetch } = require("../src/content/api/zotero-http");

const defaultButtons = ui.PERSISTENT_ENTRIES.flat();
const document = readFileSync(join(__dirname, "../docs/PROMPTS.md"), "utf8");
const texts = [...document.matchAll(/\x60{3}text\n([\s\S]+?)\n\x60{3}/g)];
assert.equal(defaultButtons.length, 6);
assert.equal(texts.length, 6);
for (const [index, {id}] of defaultButtons.entries()) {
  const prompt = prompts.promptFor(id);
  assert.equal(texts[index][1], prompt.text, id);
  assert.equal(createHash("sha256").update(prompt.text).digest("hex"), prompt.promptSha256);
}

const annotation = { kind: "personalAnnotation", text: "PRIVATE_DATA", documentId: "docA" };
const record = { kind: "sourceFact", text: "FACT", documentId: "docA", localCode: "S1" };
const input = {
  currentContext: { documentId:"docA", selectionVersion:"s1" },
  paper: { documentId:"docA", pages:[{pdfPageIndex:0, text:"FULL_TEXT"}] },
  metadata: { title:"PAPER_TITLE", notes:"PRIVATE_DATA" },
  records: [annotation, record, {...record, text:"OTHER_DOC", documentId:"docB"}],
  scope: { documentIds:["docA"] },
  selection: { text:"HIGHLIGHTED_SELECTION", version:"s1", documentId:"docA" }
};
for (const {id} of defaultButtons) {
  const result = buildRequest({...input, task:id});
  assert.ok(result.ok, id);
  assert.doesNotMatch(result.user, /PRIVATE_DATA|OTHER_DOC|docA/);
  if (id === "translateSelection") assert.doesNotMatch(result.user, /FULL_TEXT|PAPER_TITLE|FACT/);
}
for (const task of ["translateSelection", "sourceExtract", "custom"]) {
  const req = {...input, task, buttonPrompt:"Test", selectionOnly:true};
  const response = buildRequest(req);
  assert.ok(response.ok);
  assert.doesNotMatch(response.user, /PRIVATE_DATA|FULL_TEXT|OTHER_DOC|FACT/);
  assert.equal(buildRequest({...req, selection:{...req.selection, version:"s0"}}).ok, false);
}
const local = buildRequest({...input, task:"exportAnnotations"});
assert.ok(local.localOnly && !local.user && !local.prompt);
const qa = buildKnowledgeQaRequest({ question:"test", hits:[annotation, record] });
assert.ok(qa.ok && qa.user.includes("FACT") && !qa.user.includes("PRIVATE_DATA"));

async function checkTransport() {
  const base = "https://api.example.org/v1";
  for (const url of ["http://api.example.org", base+"?token=demo", base+"#test"]) {
    assert.throws(() => api.normalizeBaseUrl(url));
  }
  assert.equal(api.deriveChatUrl(base+"/models"), base+"/chat/completions");
  const mock = createZoteroFetch({
    request: async (method, url, options) => {
      assert.equal(options.followRedirects, false);
      assert.equal(options.anon, true);
      assert.equal(options.logBodyLength, 0);
      return {status:200, responseText:"{}"};
    }
  });
  assert.equal((await mock(base, {method:"POST", body:"demo"})).status, 200);
}
checkTransport().then(() => console.log("PASS default prompts, request scope and transport"))
  .catch(error => { console.error(error); process.exitCode = 1; });
