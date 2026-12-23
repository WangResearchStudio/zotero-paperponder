# Paper Lens for Zotero

Private development build 0.1.17 · Multilingual edition

## Install and connect

1. Run `python3 scripts/build.py` from the project root or use the supplied `paper-lens-0.1.17.xpi`. In the Zotero 10 or 11 plugin manager, choose **Install Plugin From File** and select the XPI. This single build replaces either 0.1.16 edition. Open the gear icon in Paper Lens and use the first dropdown to choose English or another supported language. This takes effect immediately and persists in your local profile. No API key is needed to change the language. Automatic mode follows Zotero at startup, with English as the fallback.
2. Select a paper with a downloaded, searchable PDF. Expand **Paper Lens** in the right pane and open its settings.
3. Enter the HTTPS base URL of an OpenAI-compatible provider. Check the recipient before entering your key. Loading models sends an authenticated request. Choose a chat model or enter its ID, test the connection and save.
4. **Remember key on this device** is on by default. The Zotero login manager stores one key in the current profile. Changing the endpoint requires entering a key again. On a shared device, uncheck this option and save for session-only use. **Clear key** removes the stored and active key. Clear it before uninstalling. Revoke compromised credentials at the provider.

## Read and ask

Select a difficult passage and type a question. Press **Enter** or click the arrow to send immediately. **Shift + Enter** adds a line. With a selection, the request contains your question and the selected text. Without a selection, the question goes with the readable text of the current paper. Earlier replies are not automatically included. The answer follows the language of the question.

| Tool | What to expect |
| --- | --- |
| Quick Guide | Identify the question, main answer and a passage to revisit. |
| Methods | Examine actual operations, limits and applicability. |
| Reasoning | Trace the argument and choose a claim to check against the evidence. |
| Sources | Extract materials from the selection or, if none, the readable paper. |
| Translate | Select text first. In the English interface, English goes to Simplified Chinese and other languages to English. |
| Paper Note | Review the draft, verify citations and save it as a child note. Personal annotations are appended locally. |

Built-in analyses request the selected language. Custom prompts and existing notes are not translated when you switch. Results appear below the same buttons. Select multiple papers in the library to compare them. Clicking **Compare Papers** starts the request immediately if at least two eligible independent papers are available.

## Privacy and limits

Full-text tools can send readable text, metadata and relevant same-paper results to your provider. Requests can incur fees. Use non-sensitive test material first. Verify quotations, dates, page numbers and interpretations against the PDF. Copy unsaved drafts before upgrading. Notes saved to Zotero may sync with your library.

Desktop checks used Linux, Zotero 10.0.11 and 11.0, synthetic PDFs and a local mock HTTPS service. Live provider quality and Windows or macOS behavior remain unverified.
