<div align="center">

# Paper Lens

**Read a difficult passage, check the evidence and save a note beside the paper in Zotero.**

[简体中文](README.md)　·　**English**

[Install from scratch](docs/ENGLISH.md#install)　·　[Try the example](docs/ENGLISH.md#walkthrough)　·　[Privacy and costs](docs/ENGLISH.md#privacy)　·　[Version notes](docs/release/0.1.18.md#english)

Zotero 10 / 11 desktop　·　8 interface languages　·　Bring your own API key　·　Private build 0.1.18

</div>

![Zotero 10 showing a fictional garden section and the Paper Lens answer about the view from B](docs/images/reading-en.png)

<sub>Captured in Zotero. The site, diagram and measurements are fictional. A local mock service supplied the example responses. Download the [English PDF](docs/samples/demo-en.pdf) or [Chinese PDF](docs/samples/demo-zh.pdf). Both describe the same example.</sub>

## Why does the pavilion disappear as you get closer?

At A, you can see the roof over the wall. At B, you are closer to the pavilion, yet the roof is hidden. **Does the drawing prove that the designer meant to hide it?**

Ask how the sightline changes. Check the method and the evidence behind the answer. Then save a note that separates what the diagram shows from what you still need to find out.

> The mind’s task is to think. By thinking we gain insight. Without thought, we do not.<br>
> — Mencius, *Gaozi I*, translated for Paper Lens

## First run

1. [Install Zotero desktop](https://www.zotero.org/download/) and confirm that the major version is 10 or 11.
2. Install the test XPI under **Tools → Plugins**. **There is no public release yet.** If you have the source, follow the [build instructions](docs/ENGLISH.md#package).
3. Open the settings icon beside Paper Lens. Enter an HTTPS endpoint compatible with OpenAI Chat Completions, your key and a chat model. Test and save.
4. Open the [fictional example](docs/samples/demo-en.pdf), select a passage and type a question. Enter sends it. Shift + Enter adds a line.

**Check the scope below the question box.** A question includes the selected passage or, without a selection, all readable text from the paper. Analysis and comparison buttons send requests immediately. Your provider may charge for them.

## Six tools on the home panel

| Tool | What you can do | Material used |
| --- | --- | --- |
| Quick Guide | Find the question, the answer and a passage worth rereading | Readable PDF text |
| Methods | Examine the steps, strengths, limitations and conditions of use | Readable PDF text |
| Reasoning | Follow the argument and pick a claim to examine | Readable text and eligible results from this paper |
| Sources | Filter, copy or export cards for evidence such as quotations, figures and data | Selection if present, otherwise readable text |
| Translate | Compare the original and translation, switch to translation only or copy it | Selection only |
| Paper Note | Edit a six-section draft, save a child note or export Markdown | Readable text and eligible results from the same version. Annotations are appended locally |

| Examine a method | Trace a claim | Edit a note |
| :---: | :---: | :---: |
| ![Sightline analysis and its limits](docs/images/researchMethods-en.png) | ![Research question and claim A1](docs/images/researchLogic-en.png) | ![Draft with save and export controls](docs/images/literatureNote-en.png) |

## Beyond the six buttons

- **Ask about a passage.** Select a sentence or clear the selection to ask about the paper. Each question stands alone. Earlier replies are not sent automatically. Previous and Next revisit results for the current paper.
- **Check Argument.** Choose a claim in Reasoning to inspect supporting evidence, alternative explanations and ways to tell them apart. Use a verified page link to check the PDF.
- **Compare Papers.** Select two or more independent works in the library. Compare claims, sources and methods, disagreements and open questions. Optionally include theoretical context.
- **Keep your own annotations.** Export annotations locally or review highlights and comments at the end of a note. A conflicting manual edit stops an overwrite.
- **Customize the panel.** Rename, reorder, remove or add buttons and edit prompts. The same build supports Simplified Chinese, English, Japanese, Korean, Spanish, French, German and Brazilian Portuguese.

## Limits and help

Use PDFs with selectable text. Scans may need OCR. A figure card can draw on its caption and extracted text. Check the image itself, as well as quotations, page numbers and interpretations, before citing a result.

[Illustrated manual](docs/ENGLISH.md) · [Troubleshooting](docs/ENGLISH.md#faq) · [Privacy](docs/ENGLISH.md#privacy) · [Reporting a problem](docs/FEEDBACK.md#english) · [Build and verification](docs/ENGLISH.md#package)

Desktop checks used Linux with Zotero 10.0.11 and 11.0, fictional documents and a local mock service. Windows, macOS and live provider output have not been fully verified. Paper Lens is an independent plugin.
