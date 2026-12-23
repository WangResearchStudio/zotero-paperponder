<div align="center">

# Paper Lens

<picture>
  <source media="(max-width: 720px)" srcset="docs/brand/intro-en-small.svg">
  <img src="docs/brand/intro-en.svg" alt="An AI reading assistant for humanities and social science researchers using Zotero">
</picture>

[简体中文](README.md)　·　**English**

[Features](#features) · [Three-step setup](#install) · [Customize](#custom) · [User guide](docs/ENGLISH.md) · [Contribute](#support)

Zotero 10 / 11 desktop　·　8 interface languages　·　Bring your own API key　·　[MIT](LICENSE)

</div>

**Which debate does this paper address? What sources does the author use? How far does the evidence support the conclusion?**

Paper Lens puts these questions beside the text in Zotero. Ask about a difficult passage, follow the argument back to its sources and save your annotations alongside the claims you have checked. Each note gives you material for a personal AI knowledge base.

<p align="center">
<img src="docs/images/home-en.png" width="360" alt="White Paper Lens sidebar with the Mencius quotation, six reading tools and a question box">
</p>

<p align="center"><a href="https://github.com/Wangshuaiqi11/zotero-paper-lens/raw/009cc0150eabd2e651b84e5d39f44f3c160f8250/packages/paper-lens-0.1.19.xpi"><strong>Download Paper Lens 0.1.19 (XPI)</strong></a>　·　<a href="docs/release/0.1.19.md#english">Changes and checksum</a></p>

<a id="features"></a>
## Features

| Tool | Why use it? | What you get |
| --- | --- | --- |
| **Quick Guide** | Identify the research question and decide whether to read closely | The debate, the proposed answer and passages to revisit |
| **Methods** | Understand the research design and assess whether it suits your own project | Steps, strengths, weaknesses, assumptions and scope |
| **Reasoning** | Follow the path from question to conclusion and find missing steps | Claims, supporting evidence and premises to examine |
| **Sources** | Distinguish primary material, secondhand accounts and the author’s interpretation | Filterable cards for sources, concepts, quotations and data to copy or export |
| **Translate** | Read difficult terminology and sentences alongside their original wording | Parallel text or a translation you can copy |
| **Paper Note** | Build a collection of consistent, verifiable notes for a personal AI knowledge base | Six editable sections with locally appended annotations, saved as a child note or exported as Markdown |

### Three ways to read more closely

- **Ask as you read.** Select a sentence and press Enter to send a question. Shift + Enter starts a new line. Without a selection, the question includes readable full text. Each request stands alone. Previous and Next revisit earlier results.
- **Check a claim.** Select a claim in Reasoning, then choose Check Argument. Follow an available page link and verify the context and printed page number before citing it.
- **Keep your judgment in the record.** Add doubts and follow-up questions to the draft before clicking Save as Zotero child note. You can import reviewed Markdown into a compatible knowledge base. Paper Lens does not automatically index your library.

<a id="install"></a>
## Installation and setup

### Step 1　Install Zotero desktop

1. Download the desktop application from [Zotero](https://www.zotero.org/download/). The optional browser Connector helps collect references from websites.
2. Run the installer on Windows. On macOS, open the DMG and drag Zotero into Applications. On Linux, extract the archive and run `./zotero` from the application directory.
3. Launch Zotero. Check Help → About Zotero, or the Zotero menu on macOS. This build supports desktop **10.x and 11.x**.

### Step 2　Install Paper Lens

1. [Download the XPI](https://github.com/Wangshuaiqi11/zotero-paper-lens/raw/009cc0150eabd2e651b84e5d39f44f3c160f8250/packages/paper-lens-0.1.19.xpi) or open [paper-lens-0.1.19.xpi](packages/paper-lens-0.1.19.xpi) and click **Download raw file** in the upper right. Keep the XPI intact.
2. Open **Tools → Plugins** in Zotero. Drag the XPI into that window or choose **Install Plugin From File** from the gear menu.
3. Complete the prompts. Check **Paper Lens 0.1.19** is enabled. Restart if prompted.
4. Double-click a PDF to open it in the built-in reader. Expand the right sidebar and look for the purple book icon and Paper Lens. If the library is empty, [add your first attachment](docs/ENGLISH.md#first).

### Step 3　Add your API key and test the connection

1. Obtain an **HTTPS base URL, API key and chat model ID** from a trusted provider supporting OpenAI-compatible Chat Completions. The plugin includes no key or credits.
2. Click the sliders beside Paper Lens and open **API Settings**. Enter the base URL first. Check **Key recipient** and the path. Include a version segment such as `/v1` if required. Omit the final `/chat/completions`. The example domain shown in the screenshot is a placeholder.
3. Enter the key in **API key**. Select a chat model once the list loads. If the list is empty, use **Refresh models** or enter the exact model ID manually.
4. Click **Test connection**, then **Save settings**. On a personal device, Remember key on this device makes it available on restart for the same profile and endpoint. Uncheck it before saving on a shared computer.
5. Return to the reader. Select a short passage you have permission to send. Check for **Selection only**, type “Explain the key concept in this passage in one sentence” and press Enter. Look for the reply in the sidebar.

**Check the material and cost before sending.** Requests may be billed immediately. Questions and Sources can use a selection. Quick Guide, Methods, Reasoning and Paper Note use readable full text. See [privacy and costs](docs/ENGLISH.md#privacy).

<a id="custom"></a>
## Settings and customization

| Language and API | Edit an existing button | Add your own task |
| :---: | :---: | :---: |
| ![Language, endpoint and model](docs/images/settings-en.png) | ![Reorder tools and edit a prompt](docs/images/buttons-en.png) | ![Source criticism with its own scope and prompt](docs/images/custom-en.png) |

- **Choose your tools.** Open Settings → Customize buttons. Rename, move or remove an existing tool. Choose **＋ Add** to create a replacement. Finish with **Save buttons**.
- **Write your own prompts.** Editing a built-in prompt preserves its scope and output format. For a free-form response, add a new button and choose **Selection only** or **PDF Readable text**. Paper Lens attaches the material automatically.
- **Restore defaults.** Use Discard changes for unsaved edits, Restore defaults to reset a built-in tool or Bring back default buttons to recover one you removed.
- **Switch languages.** Follow Zotero or choose Simplified Chinese, English, Japanese, Korean, Spanish, French, German or Brazilian Portuguese. Changes take effect immediately. Your own labels and prompts stay as written.

**Try a Source criticism button.** Click ＋ Add, enter the name, choose Selection only, paste the following prompt and save. Select a quotation and run your new button.

> Separate the source text, the author’s interpretation and what still needs verification. Quote only the selection. Flag missing evidence.

[Full guide](docs/ENGLISH.md) · [Troubleshooting](docs/ENGLISH.md#faq) · [Version notes](docs/release/0.1.19.md#english)

<a id="support"></a>
## Contribute and support

Report a problem or describe a reading task in Issues. Pull requests for translations, documentation and code are welcome. [Feedback template](docs/FEEDBACK.md#english) · [Build instructions](docs/ENGLISH.md#package)

**If Paper Lens helps you, please give the project a ⭐ Star!**

You can also support maintenance with a voluntary contribution via Alipay. Contributions do not unlock features or pay for model usage.

<details>
<summary>Show the Alipay QR code</summary>
<p align="center"><img src="docs/support/alipay.webp" width="260" alt="Alipay QR code for voluntary contributions to Paper Lens"></p>
</details>

## License

The project code is available under the [MIT License](LICENSE). Paper Lens is an independent Zotero plugin. The payment image is provided solely for voluntary support of this project.
