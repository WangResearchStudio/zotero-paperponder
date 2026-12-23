(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./prompts.generated.js"));
  else {
    root.ZPA = root.ZPA || {};
    root.ZPA.prompts = factory(root.ZPA.promptsGenerated);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (generated) {
  "use strict";

  if (!generated || !Array.isArray(generated.prompts) || generated.prompts.length !== 7) {
    throw new Error("prompts.generated.js must contain seven prompts");
  }

  const byKey = new Map(generated.prompts.map((prompt) => [prompt.key, prompt]));
  const ALLOWED_INPUTS = Object.freeze({
    quickGuide: ["paperText", "metadata", "locations"],
    researchMethods: ["paperText", "metadata", "locations"],
    researchLogic: ["paperText", "metadata", "locations", "selectedJudgment"],
    argumentCheck: ["paperText", "metadata", "locations", "selectedJudgment"],
    sourceExtract: ["selectionOrFullText", "metadata", "locations", "imageCaptions"],
    literatureNote: ["sameVersionPaper", "selectedOutputs"],
    translateSelection: ["selectionText", "languageMode"],
    compareReadings: ["selectedPapers", "metadata", "locations", "dimensions", "question"]
  });

  function getPrompt(key) {
    const prompt = byKey.get(key) || (key === "argumentCheck" ? generated.argumentCheck : null);
    if (!prompt) throw new Error(`unknown prompt: ${key}`);
    return prompt;
  }

  function promptFor(key, options) {
    const prompt = getPrompt(key);
    const lang = globalThis.ZPA?.i18n;
    const text = lang?.prompt(key) || prompt.text;
    return {
      key,
      title: prompt.title,
      version: text === prompt.text ? generated.promptVersion : "0.1.18-" + lang.code,
      sourceSha256: text === prompt.text ? generated.sourceSha256 : undefined,
      promptSha256: text === prompt.text ? prompt.sha256 : undefined,
      text
    };
  }

  function assertPromptIntegrity(now) {
    const fingerprint = JSON.stringify({
      count: generated.prompts.length,
      sourceSha256: generated.sourceSha256,
      hashes: generated.prompts.map((p) => [p.key, p.length, p.sha256]),
      argumentCheck: [generated.argumentCheck.length, generated.argumentCheck.sha256]
    });
    if (now && now !== fingerprint) throw new Error("prompt contract changed");
    return fingerprint;
  }

  function validateInputScope(key, provided) {
    const allowed = new Set(ALLOWED_INPUTS[key] || []);
    const providedList = Array.isArray(provided) ? provided : [];
    const rejected = providedList.filter((item) => !allowed.has(item));
    return { ok: rejected.length === 0, allowed: Array.from(allowed), rejected };
  }

  const FORMATS = {
    researchMethods: { methods: [{ localCode: "M1", name: "方法名称及命名依据", what: "是什么", how: "怎么用", pros: "优点", limits: "局限", scope: "适用范围", location: {} }], summary: "方法如何配合" },
    researchLogic: { question: "研究问题及缘起", approach: "按行文组织的箭头提纲", judgments: [{ localCode: "A1", title: "判断", reasoning: "写了什么、为什么写、依据、判断及衔接", premises: "隐含前提、缺环或检验建议", location: {} }], relationSummary: "结论、条件和可借鉴的写法" },
    sourceExtract: { sources: [{ localCode: "S1", title: "资料名称", type: "史料、概念、引文、数据、案例、图像、档案、实地调查或学术文献之一", text: "材料内容、出处、转引路径与作者用法", quote: "可逐字核实的原文或空字符串", boundary: "证据边界、关联编号与回查建议", searchTerms: ["检索词"], locations: [{}] }] },
    argumentCheck: { evidenceScope: "原判断、限定、证据及位置", alternativeExplanations: ["竞争解释"], waysToDistinguish: ["核查办法"], supportedConclusion: "可支持的结论" },
    compareReadings: { question: "共同问题及可比性", rows: [{ dimension: "沿用输入中的维度名", cells: [{ documentId: "A", text: "该篇结论与可读定位", location: {} }] }], differences: "一致、分歧及原因", sameOrigin: ["同源材料"], nextQuestion: "回查与下一步" }
  };

  function outputFormat(key) {
    if (key === "literatureNote") return "\n正文依次用指定的六个二级标题，观点小标题用三级。只沿用输入已有的 M、A、S 编号并写名称，不新编编号。只给出笔记，个人标注由插件另行追加。";
    if (!FORMATS[key]) return "";
    return "\n\n交付格式：上述标题描述内容要求，实际输出仅为一个合法 JSON 对象，不加代码围栏、开场白或额外段落。键名严格沿用以下结构，值用中文，按实际数量增减数组项，不照抄占位文字。\n"
      + JSON.stringify(FORMATS[key])
      + "\nlocation 为位置对象，locations 为位置数组。可用字段为 pdfPageIndex（仅采用输入中从 0 起的整数页索引）、printedPage、section、figure、note、searchPhrase。只填有依据的字段，不可定位时留空对象。没有可提取记录时返回空数组，并用 message 字段说明原因。"
      + (key === "researchLogic" ? "按写作顺序精炼每步，保留并列关系，确保 JSON 完整闭合。" : "")
      + (key === "compareReadings" ? "每个选中维度一行，每篇文献一个单元格，documentId 使用输入的 shortLabel。不得遗漏行列，材料不足时在对应格子如实说明。" : "");
  }

  function buildTaskPrompt(key, options) {
    const p = promptFor(key, options);
    const opts = options || {};
    const override = typeof opts.buttonPrompt === "string" && opts.buttonPrompt.trim() && opts.buttonPrompt !== p.text;
    const request = { task: key, material: opts.material || {} };
    const lang = globalThis.ZPA?.i18n;
    if (lang && lang.code !== "zh-CN") {
      const format = FORMATS[key] ? "\nReturn only JSON matching this schema. Replace placeholders. Use pdfPageIndex (zero based), printedPage, section or searchPhrase for locations. Use {} if unknown. For comparison preserve dimension names and use shortLabel as documentId.\n" + JSON.stringify(FORMATS[key], (_,value) => typeof value === "string" && /[一-鿿]/.test(value) ? "..." : value) : "";
      return Object.freeze({
        system: (override ? opts.buttonPrompt : p.text) + format + (request.material.paper ? "\nCite displayed PDF pages as pdfPageIndex + 1. State coverage gaps." : ""),
        user: JSON.stringify(request), metadata: Object.freeze({ key, version:override ? "custom" : p.version })
      });
    }
    const legacyNote = key === "literatureNote" && override && opts.buttonPrompt.includes("十一、综述备用段与回查清单");
    return Object.freeze({
      system: (override ? opts.buttonPrompt : p.text) + (legacyNote ? "\n用 Markdown 二级标题保留原十一节。个人记录由本地添加。" : outputFormat(key)) + (request.material.paper ?
        "\n\n本次输入说明：paper.pages 按 PDF 页序提供正文，pdfPageIndex 从 0 起，显示 PDF 页序时加 1。没有逐页信息时使用 paper.text，按节名或可检索的短语定位，不编造页码。若部分页面无文字，根据已提供的可读内容完成任务，并说明局限。" : ""),
      user: JSON.stringify(request),
      metadata: Object.freeze(override ? {key, version:"custom"} : { key, version: p.version, promptSha256: p.promptSha256, sourceSha256: p.sourceSha256 })
    });
  }

  function listPrompts() {
    return generated.prompts.map(({ key }) => {
      const { title, version, text, promptSha256 } = promptFor(key);
      return { key, title, version, length: text.length, sha256: promptSha256 };
    });
  }

  return { generated, ALLOWED_INPUTS, getPrompt, promptFor, assertPromptIntegrity, validateInputScope, buildTaskPrompt, listPrompts };
});
