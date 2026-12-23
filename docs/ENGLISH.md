# Paper Lens for Zotero · User guide

[Home](../README.en.md)　·　[简体中文](USER_GUIDE.md)　·　**English**

[Step 1 · Zotero](#install) · [Step 2 · Plugin](#package) · [Step 3 · API](#api) · [First PDF](#first) · [Reading](#read) · [Customize](#options) · [Privacy](#privacy) · [Update](#update) · [Troubleshoot](#faq)

Have a computer, a PDF you can share with your model provider and your own API credentials ready. Skip the first step if you have a compatible desktop installation.

<a id="install"></a>
## Step 1　Install Zotero desktop

Visit [Zotero Downloads](https://www.zotero.org/download/) and choose the desktop application for your operating system. The browser Connector helps collect references from websites. You can skip it and leave syncing off for this local exercise.

| Platform | Installation |
| --- | --- |
| Windows | Run the installer, follow the prompts and open Zotero from the Start menu |
| macOS | Open the DMG, drag Zotero to Applications and launch it from there |
| Linux | Extract the official archive, enter the application directory and run `./zotero`. See [desktop integration](https://www.zotero.org/support/installation) for shortcuts |

Check **Help → About Zotero** or the Zotero menu on macOS. This build targets **Zotero desktop 10.x and 11.x**. Web libraries, mobile apps and the browser extension cannot load this XPI.

<a id="package"></a>
## Step 2　Install Paper Lens

1. [Download the XPI](https://github.com/Wangshuaiqi11/zotero-paper-lens/raw/009cc0150eabd2e651b84e5d39f44f3c160f8250/packages/paper-lens-0.1.19.xpi) or open [paper-lens-0.1.19.xpi](../packages/paper-lens-0.1.19.xpi) and click **Download raw file** in the upper right. Keep the XPI intact.
2. Open **Tools → Plugins** in Zotero. Drag the XPI into that window or choose **Install Plugin From File** from the gear menu.
3. Complete the prompts. Check **Paper Lens 0.1.19** is enabled. Restart if prompted.
4. Double-click a PDF to open it in the built-in reader. Expand the right sidebar and look for the purple book icon and Paper Lens. If the library is empty, [add your first attachment](ENGLISH.md#first).

**Check the file.** If Firefox tries to install the XPI, cancel and save it to disk. If you downloaded an HTML page, use **Download raw file** on the file page. [Verify SHA-256](release/0.1.19.md#checksum).

### Building from source

Code → Download ZIP downloads the entire project. Extract it and check the `packages` directory for the installer. To build your own copy, install [Python 3](https://www.python.org/downloads/) and open a terminal in the directory containing `src` and `scripts`. Choose the command for your OS.

```sh
# macOS or Linux
python3 scripts/build.py
# On Windows with the Python launcher, use this line instead
py -3 scripts/build.py
```

Install the resulting `dist/paper-lens-0.1.19.xpi`. Keep the source ZIP separate.

<a id="api"></a>
## Step 3　Add your API key and test the connection

<img src="images/settings-en.png" width="370" alt="Settings with the language selector, endpoint, key field and model picker">

1. Obtain an **HTTPS base URL, API key and chat model ID** from a trusted provider supporting OpenAI-compatible Chat Completions. The plugin includes no key or credits.
2. Click the sliders beside Paper Lens and open **API Settings**. Enter the base URL first. Check **Key recipient** and the path. Include a version segment such as `/v1` if required. Omit the final `/chat/completions`. The example domain shown in the screenshot is a placeholder.
3. Enter the key in **API key**. Select a chat model once the list loads. If the list is empty, use **Refresh models** or enter the exact model ID manually.
4. Click **Test connection**, then **Save settings**. On a personal device, Remember key on this device makes it available on restart for the same profile and endpoint. Uncheck it before saving on a shared computer.
5. Return to the reader. Select a short passage you have permission to send. Check for **Selection only**, type “Explain the key concept in this passage in one sentence” and press Enter. Look for the reply in the sidebar.

**Check the material and cost before sending.** Requests may be billed immediately. Questions and Sources can use a selection. Quick Guide, Methods, Reasoning and Paper Note use readable full text. See [privacy and costs](ENGLISH.md#privacy).

The provider name is optional. Create the key in the provider’s developer console. Never paste a website password or use the chat website URL as your endpoint. Connection testing sends a fixed short message. A full book may exceed the model’s limit even after a successful test. Unchecking Remember key and saving removes a stored credential. Clear key removes both stored and session copies. Enter the key again after changing the endpoint, computer or Zotero profile.

<a id="first"></a>
## Open your first paper

1. In My Library, select an existing reference or create an item of the appropriate type and enter its title.
2. Drag the PDF onto the reference. Expand the parent item and double-click the attachment. For a standalone PDF, right-click to create a parent item and complete the metadata.
3. Check that the built-in reader opens and that you can select text. Expand Paper Lens in the right sidebar. Use a writable personal library to avoid sharing drafts with a group.

<img src="images/home-en.png" width="350" alt="Reading tools and question box">

**Ask a question.** Select a passage and check for Selection only. Ask “How does this term differ from everyday usage? Which words support your reading?” Clear the selection and look for Readable full text to ask about the whole document. Each question stands alone. Restate any necessary context. Press Enter or the arrow to send and Shift + Enter for a new line.

<a id="read"></a>
## Choose a reading task

The home panel keeps the tools and results together. Use **Previous** and **Next** to revisit results for this paper during the session. Reopening a result does not call the model. Running again or retrying may cost more. You can cancel a pending request. Export any draft you want to keep.

- **Quick Guide** uses readable text across the PDF. Find the question, the answer and where to reread. Check any gaps in page coverage first.
- **Sources** uses your selection, or readable full text when nothing is selected. Select a passage, run Sources, filter by type and tick relevant cards. Choose **Copy selected** or **Export selected**. Check quotations in context even if the words match. Inspect figures yourself. Cards rely on captions and extractable text.
- **Translate** requires selected text. Compare both languages, show only the translation or copy it. See [language rules](#options) below.

- **Methods** examines the procedure, assumptions, strengths, limits and applicability across the paper. Check what the source base and time period allow you to infer.
- **Reasoning** traces the argument across the paper. Tick a claim and select **Check Argument** to consider evidence and alternative explanations. Click an available page link to verify the passage. PDF page order may differ from printed pagination.
- **Paper Note** can run directly. It uses readable text and eligible results from this version of the file. Try highlighting the last paragraph and adding “Verify the original source” in Zotero first. Check all six sections covering background and question, findings, methods, argument, sources, and contributions and limitations. Review locally appended annotations. Edit the draft and click **Save as Zotero child note**. Expand the parent in your library to verify the note. You can also copy or export Markdown.
- **Export annotations only** in the note toolbar lets you copy annotations or download HTML locally. Generating the preceding note uses the API.

### Build a personal AI knowledge base

Check names, dates, quotations and page numbers. Retain the title and source, record your own comments and flag unresolved questions. Export the reviewed Markdown, organize it by topic and optionally import it into a compatible knowledge base. Check its data policy before uploading.

<a id="options"></a>
## Languages and custom buttons

The first menu in settings switches languages immediately and saves locally. Choose Follow Zotero or Simplified Chinese, English, Japanese, Korean, Spanish, French, German or Brazilian Portuguese. Automatic mode matches Zotero at startup, using Simplified Chinese for Chinese locales, Brazilian Portuguese for Portuguese locales and English for unsupported languages.

Built-in analyses request the interface language. Questions follow the language of the question. Existing results, notes and custom prompts stay as written. In English, Translate targets Simplified Chinese for English passages and English for other languages. The Chinese interface supports Chinese–English translation and rendering classical Chinese in modern Chinese. Other interfaces target their own language, switching to English for same-language selections. Model compliance varies.

<img src="images/buttons-en.png" width="370" alt="Custom button editor showing editable names and prompts">

Go to **Settings → Customize buttons**. Edit, reorder, remove or restore a built-in button, or add a new button and set its scope. Finish with **Save buttons**. Built-in tools retain their original scope and output parser. Changing required formats can break parsing.

### Turn a recurring question into a button

1. Click ＋ Add in Customize buttons, name the task Source criticism and choose Selection only.
2. In Prompt, enter “Separate the source text, the author’s interpretation and what still needs verification. Quote only the selection. Flag missing evidence.”
3. Choose Save buttons, then Back. Select a passage and try the new button. To replace a tool, remove it, move the new task into place and save.
4. Discard changes cancels unsaved edits. Restore defaults resets a built-in button. Copy any custom prompt you want to keep before removing its button.

<img src="images/custom-en.png" width="360" alt="Saving a new Source criticism button">

<a id="privacy"></a>
## Privacy and costs

- Selecting a language, following page links and exporting annotations are local actions. Model discovery sends authentication to your provider. Connection testing sends a short fixed message.
- Full-paper requests can include text, bibliographic details, page references and permitted prior results. Selection tasks may include location and title information. Questions send your question and the indicated text, without earlier exchanges. Custom prompts and anything you paste may be sent.
- Highlights and comments are appended locally as separate records. Their underlying words may still occur in the paper or in your selection. Saved notes may sync or be shared through Zotero. Protect exports, screenshots and clipboard contents.
- The local login manager stores a remembered key for the current profile and normalized base URL. Anyone with access to the unlocked profile may be able to use it. Keep credentials out of URLs, prompts and model names.
- Review your provider’s billing and retention rules and your permission to share each document. Sending is immediate. Cancellation cannot recall delivered text. To limit usage, prefer selection tasks when appropriate.

<a id="update"></a>
## Update or remove

Export drafts and record custom prompts first. Install the new XPI over either 0.1.16 language build, 0.1.17 or 0.1.18 using step 2. These builds share an ID. Verify your language, model and buttons. Updates are manual. Disable the plugin temporarily under Tools → Plugins. Before removal, use **Clear key**, then remove the plugin. Revoke a key at your provider if necessary. Manage saved notes in Zotero.

<a id="faq"></a>
## Troubleshooting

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
