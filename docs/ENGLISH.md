# Paper Lens for Zotero · User guide

[Home](../README.en.md)　·　[简体中文](USER_GUIDE.md)　·　**English**

[Install](#install) · [Connect](#api) · [Try the example](#walkthrough) · [Compare](#compare) · [Customize](#options) · [Privacy](#privacy) · [Update](#update) · [Troubleshoot](#faq)

Already have the plugin? Start with [your provider](#api). If you can already send questions, [download the sample](samples/demo-en.pdf) and go straight to the exercise.

<a id="install"></a>
## 1　Install Zotero desktop

Visit [Zotero Downloads](https://www.zotero.org/download/) and choose the desktop application for your operating system. The browser Connector helps collect references from websites. You can skip it and leave syncing off for this local exercise.

| Platform | Installation |
| --- | --- |
| Windows | Run the installer, follow the prompts and open Zotero from the Start menu |
| macOS | Open the DMG, drag Zotero to Applications and launch it from there |
| Linux | Extract the official archive, enter the application directory and run `./zotero`. See [desktop integration](https://www.zotero.org/support/installation) for shortcuts |

Check **Help → About Zotero** or the Zotero menu on macOS. This build targets **Zotero desktop 10.x and 11.x**. Web libraries, mobile apps and the browser extension cannot load this XPI.

<a id="package"></a>
### Get the installer

- **If you have the private build**, keep `paper-lens-0.1.18.xpi` intact. All eight languages are included. If Firefox tries to open the file, right-click the link and save it instead. Skip the build commands.
- **If you have access to the source**, open the repository and choose Code → Download ZIP. Extract it. Install [Python 3](https://www.python.org/downloads/), then open a terminal in the directory containing `src` and `scripts`. Run the command for your system. The output is `dist/paper-lens-0.1.18.xpi`. [Check the digest](release/0.1.18.md#english).
- There is no public release yet. For future releases, look under Assets for the XPI. Renaming a GitHub source archive will not install the plugin.

```sh
# macOS or Linux
python3 scripts/build.py
# On Windows with the Python launcher, use this line instead
py -3 scripts/build.py
```

### Load Paper Lens

1. In **Zotero**, open **Tools → Plugins**. Drag the XPI into the window or choose **Install Plugin From File** from the gear menu and locate the file.
2. Complete the prompts. Check that **Paper Lens 0.1.18** is enabled. Restart Zotero if prompted.
3. Select a library item or open a PDF in the built-in reader. Expand the right sidebar and look for Paper Lens. If your library is empty, first add the [sample in section 3](#walkthrough).

<a id="api"></a>
## 2　Connect a model

Open the settings icon beside Paper Lens or go to Zotero Settings → Paper Lens. You need an HTTPS base URL, an API key and a model that supports OpenAI-compatible Chat Completions.

<img src="images/settings-en.png" width="370" alt="Settings with the language selector, endpoint, key field and model picker">

1. Enter the base URL supplied by your provider. Check **Key recipient** and the full path **before entering a key**. The example domain in the screenshot is a placeholder. Never give it a real key. Keep any required version path such as `/v1` exactly once and omit the final `/chat/completions`.
2. Enter the key in its own field. This may request the model list immediately. Choose a chat model or enter the exact model ID manually if discovery is unavailable.
3. Select **Test connection**, then **Save settings**. A successful short test cannot predict whether an entire book will fit.
4. **Remember key on this device** is on by default. To keep the key only for this session, uncheck it and save. This removes the stored credential. **Clear key** removes both the saved and session copies. A new computer, Zotero profile or endpoint requires re-entry.

Requests may incur charges. Check [what gets sent](#privacy) before opening sensitive material.

<a id="walkthrough"></a>
## 3　Ask a question you can check

1. Open [Willow Court](samples/demo-en.pdf) and download the original file from GitHub. All features of the site and its measurements are fictional. The screenshots show a local mock service. Your answers will vary.
2. In My Library, create a new Journal Article titled “Willow Court · Fictional exercise”. Drag the PDF onto the item. Expand the parent and double-click the attachment. For a standalone PDF, right-click it to create a parent item and enter the details manually. Use a writable library so you can save a child note later.
3. Select the passage containing 2.625 m. Check for **Selection only** under the question box. Ask “What does 2.625 m measure at B? How far below the top of the wall is it?” Press Enter or click the arrow. Shift + Enter adds a line.
4. Clear the selection and check for **Readable full text**. Ask “Does the section establish that the designer intended to hide the roof? What evidence would we need?” Each question stands alone. Restate any relevant details from earlier answers.

![Zotero 10 with the fictional garden on the left and the Paper Lens reply on the right](images/reading-en.png)

**Check the arithmetic.** Eye level is 1.5 m, the roof is 4.5 m high and the wall stands 5 m from the pavilion. At B, 8 m from the pavilion, the sightline crosses the wall at `4.5 − (4.5 − 1.5) × 5 ÷ 8 = 2.625` m. That is 0.775 m below the 3.4 m wall. At C the wall is behind you. Geometry explains the changing view. Establishing design intent requires independent evidence.

## 4　Choose a reading task

The home panel keeps the tools and results together. Use **Previous** and **Next** to revisit results for this paper during the session. Reopening a result does not call the model. Running again or retrying may cost more. You can cancel a pending request. Export any draft you want to keep.

| Quick Guide | Sources | Translate |
| :---: | :---: | :---: |
| ![Question and findings](images/quickGuide-en.png) | ![Filter and select cards](images/sourceExtract-en.png) | ![Original and translation](images/translation-en.png) |

- **Quick Guide** uses readable text across the PDF. Find the question, the answer and where to reread. Check any gaps in page coverage first.
- **Sources** uses your selection, or readable full text when nothing is selected. Select the measurements, run Sources, filter by type and tick relevant cards. Choose **Copy selected** or **Export selected**. Check quotations in context even if the words match. Inspect figures yourself. Cards rely on captions and extractable text.
- **Translate** requires selected text. Compare both languages, show only the translation or copy it. See [language rules](#options) below.

| Methods | Reasoning | Paper Note |
| :---: | :---: | :---: |
| ![Procedure and assumptions](images/researchMethods-en.png) | ![A claim and its evidence](images/researchLogic-en.png) | ![Editable note draft](images/literatureNote-en.png) |

- **Methods** examines the procedure, assumptions, strengths, limits and applicability across the paper. Check whether the example assumes level ground and a constant eye height.
- **Reasoning** traces the argument across the paper. Tick a claim and select **Check Argument** to consider evidence and alternative explanations. Click an available page link to verify the passage. PDF page order may differ from printed pagination.
- **Paper Note** can run directly. It uses readable text and eligible results from this version of the file. Try highlighting the last paragraph and adding “Look for design records” in Zotero first. Check all six sections covering background and question, findings, methods, argument, sources, and contributions and limitations. Review locally appended annotations. Edit the draft and click **Save as Zotero child note**. Expand the parent in your library to verify the note. You can also copy or export Markdown.
- **Export annotations only** in the note toolbar lets you copy annotations or download HTML locally. Generating the preceding note uses the API.

<a id="compare"></a>
## 5　Compare papers

In the library, hold Ctrl (Command on Mac) and select two or more distinct parent items with readable local PDFs. The two language samples here describe the same case and should not count as independent evidence.

1. Confirm you can send all selected works. **Compare Papers** starts immediately.
2. Check each column for claims, sources and methods, disagreements and open questions. Trace each page reference back to its own paper.
3. Uncheck a work to exclude it or add **Theoretical context** as a fifth dimension. Click **Compare again** to rerun.
4. Click **Save comparison note**. Look for a separate child note under the **first participating work**.

<a id="options"></a>
## 6　Languages and custom buttons

The first menu in settings switches languages immediately and saves locally. Choose Follow Zotero or Simplified Chinese, English, Japanese, Korean, Spanish, French, German or Brazilian Portuguese. Automatic mode matches Zotero at startup, using Simplified Chinese for Chinese locales, Brazilian Portuguese for Portuguese locales and English for unsupported languages.

Built-in analyses request the interface language. Questions follow the language of the question. Existing results, notes and custom prompts stay as written. In English, Translate targets Simplified Chinese for English passages and English for other languages. The Chinese interface supports Chinese–English translation and rendering classical Chinese in modern Chinese. Other interfaces target their own language, switching to English for same-language selections. Model compliance varies.

<img src="images/buttons-en.png" width="370" alt="Custom button editor showing editable names and prompts">

Go to **Settings → Customize buttons**. Edit, reorder, remove or restore a built-in button, or add a new button and set its scope. Finish with **Save buttons**. Built-in tools retain their original scope and output parser. Changing required formats can break parsing.

Try a new selection-only button called “Check evidence”. Use “List observations, inferences and missing evidence separately. Use only this passage. Flag anything it does not establish.” Select the final paragraph and compare the answer with the text.

<a id="privacy"></a>
## 7　Privacy and costs

- Selecting a language, following page links and exporting annotations are local actions. Model discovery sends authentication to your provider. Connection testing sends a short fixed message.
- Full-paper requests can include text, bibliographic details, page references and permitted prior results. Comparison sends participating materials. Selection tasks may include location and title information. Questions send your question and the indicated text, without earlier exchanges. Custom prompts and anything you paste may be sent.
- Highlights and comments are appended locally as separate records. Their underlying words may still occur in the paper or in your selection. Saved notes may sync or be shared through Zotero. Protect exports, screenshots and clipboard contents.
- The local login manager stores a remembered key for the current profile and normalized base URL. Anyone with access to the unlocked profile may be able to use it. Keep credentials out of URLs, prompts and model names.
- Review your provider’s billing and retention rules and your permission to share each document. Sending is immediate. Cancellation cannot recall delivered text. To limit usage, prefer selection tasks when appropriate.

<a id="update"></a>
## 8　Update or remove

Export drafts and record custom prompts first. Install the new XPI over either 0.1.16 language build or 0.1.17 using section 1. These builds share an ID. Verify your language, model and buttons. Updates are manual. Disable the plugin temporarily under Tools → Plugins. Before removal, use **Clear key**, then remove the plugin. Revoke a key at your provider if necessary. Manage saved notes in Zotero.

<a id="faq"></a>
## 9　Troubleshooting

| Symptom | Next step |
| --- | --- |
| No panel | Check the plugin is enabled and the right sidebar is expanded in the built-in reader |
| Key missing after restart | Verify the save option, profile and exact base URL. Unlock the local credential store and save again |
| No models or failed test | Verify HTTPS path, key, account permissions and model ID. Try manual model entry |
| File version unavailable or page link disabled | Download the attachment, reopen it and analyze the current version again |
| Sparse text or missing pages | Inspect coverage. Run OCR locally on scans, reopen and retry |
| Truncated or malformed result | Copy the draft. Check output limits, restore the default prompt and test a short PDF |
| Note changed elsewhere | Export the draft and merge your changes manually |
| Note trashed or permanently deleted | Restore a trashed note before retrying. For permanent deletion, keep the draft and paste it into a new note |

Session history and links to saved notes are kept in memory. After restarting, check existing child notes before saving again.

[Report a problem](FEEDBACK.md#english) · [Zotero installation](https://www.zotero.org/support/installation) · [Plugins](https://www.zotero.org/support/plugins) · [Adding items](https://www.zotero.org/support/adding_items_to_zotero) · [Home](../README.en.md)
