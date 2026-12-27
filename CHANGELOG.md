# Changelog

## 0.8.1

- Runs on DSH 0.4 as well: `engines.dsh` now ends below 0.5.0 (it ended below 0.4.0, which made DSH 0.4 refuse the plugin). Checked on 0.4.0-rc.1.

## 0.8.0

- Uploads and downloads on the DSH page show in the shared transfers card, `ctx.transfers` of [@soffits/dsh-plugin-sdk](https://github.com/soffits/dsh-plugin-sdk) 0.5.0 or later, together with those of other plugins, instead of a second card in the corner. The SDK has to be installed in the profile. The panel's own tab keeps its card.

## 0.7.0

- "Open full screen" on a PDF now covers the whole window inside the app, with a Back button in the corner (or Escape), and returns to the same place in the file. It used to open a page of its own, which a home-screen app on iPhone or iPad has no way to leave.
- On iPhone, iPad and Android a PDF shows all its pages, with pinch and double tap to zoom and a page count. iOS showed only the first page inside the panel. PDFs with a password ask for it. Desktops keep the browser's own viewer.
- "Open in a new tab" is not offered in a home-screen app on iPhone and iPad, where there are no tabs and no way back.
- The panel's files carry an ETag, so opening it again doesn't download what hasn't changed.

## 0.6.1

- Save on iPhone and iPad no longer leaves the app on a full-screen file page with no way back. iPadOS presents itself as a Mac, so it was taking the desktop download path; both now always open the share sheet, and if the file took too long to get ready, a second tap shares it.

## 0.6.0

- Runs on DSH 0.3 as well as 0.2.2. DSH 0.3 checks the sign-in itself and hands each route the signed-in Peer; `connection.admit` no longer works there, so the panel's files under `/sealed-files/` answered 400. They now take the Peer DSH passes and stay owner-only.

## 0.5.2

- The tool description the model reads says "the web UI" instead of naming the harness, so it reads the same on any harness.

## 0.5.1

- A note the assistant puts in without a title is named by the date and time it was made (`2026-11-26 18:55.txt`, the host's local time), no longer by its first line. A one-line note is often a password, and a name shows in every list. A title given is kept. Notes written in the panel were already named `Note <date and time>` when left untitled; the browser tests now check that too.

## 0.5.0

- The assistant's `list` no longer returns any text: no snippet text and no note preview, only names, sizes, who and when, with `hasText` on snippets and notes. Before, listing to find a password snippet put the password into the model's context and the session log.
- `get` takes a `path`: the item (snippet, note or file) is decrypted to that file, created with mode 600 in folders made 700 (an existing file is replaced and made 600), and only the id, path and byte count come back. The tool's description names this as the way to take secrets. Without a path, `get` still returns a snippet's or note's text.
- `text`, `snippet`, `put`, `pin` and `move` answer with the same metadata view, without text.

## 0.4.1

- Copy text in an opened note works on iPhone Safari and home-screen apps: the clipboard write starts within the tap and the text follows as it is decrypted. Before, Safari refused the write because it came after the download.
- A note's preview is no longer stored in `index.json` in the clear: the host reads it from the encrypted file when it builds a device's sealed list. Previews an older version stored are removed from the index on start.

## 0.4.0

- A clipboard at the top of each space for short text: paste or type, press Send, and it is there on every device at once. Each snippet shows its whole text with a Copy button that copies in one tap (also on iPhone), plus Keep and Delete. Snippets are deleted after a day unless kept (`snippetHours`, default 24).
- A snippet is an ordinary item of kind `snippet`, encrypted to the assistant's key like every file. It is sent in one sealed request and its text reaches devices only inside the sealed file list; the file list on disk never holds it.
- The assistant's tool has a `snippet` action to put one in, and `list` and `get` return a snippet's text.

## 0.3.4

- Every change to the device list is logged in `<stateDir>/devices.jsonl` with who made it: pairing, approving and rejecting (in the panel or from outside), renaming, removing from the panel, the assistant's revoke and the sweep of stale or unused devices. Before, only decisions from outside were logged, so a device removed in the panel or swept left no trace.
- The assistant's `revoke` says so when the device doesn't exist, instead of reporting it removed.

## 0.3.3

- A device keeps its pairing on Safari and iPhone home-screen apps across reloads: it stores only its AES-GCM pair key, since WebKit loses a stored non-extractable X25519 key (an IndexedDB read gives null). Before, every reload there asked to add the device again.
- Files get their type from their name when none was stored, and saving or sharing uses it, so a phone offers the right apps (Books for an EPUB, Photos for a picture).

## 0.3.2

- Downloads, previews and saving work where the service worker can't read the device's keys (Safari, iPhone home-screen apps): the page hands the worker each file's key before using it, and the worker asks an open page when it was restarted since. Before, such a download saved the worker's error text as the file.
- A failed download or preview shows its error and is never saved or shared as the file.

## 0.3.1

- Inside DSH the panel follows the page's one change stream instead of opening its own, so it never waits for a free connection (browsers allow only a few per address over HTTP/1.1).

## 0.3.0

- Uploads keep going when you leave the panel or move around DSH: they run in a worker the DSH page keeps.
- A transfers card in the corner of every page (a strip on phones) shows uploads and downloads with progress and time left; the sidebar entry gets a progress ring.
- In Chromium browsers an upload picks itself up after a reload or a closed tab; elsewhere the card says what was sent is kept and picking the same file goes on from there. Leaving the page warns only while an upload couldn't resume by itself.

## 0.2.0

- A device already added shows a new one waiting, with its code, and approves or rejects it right there. While one waits, the Devices button turns accent with a count and the sidebar entry gets a badge, both live.
- `dsh-sealed-files-decide` takes a yes or no from outside the page (a chat button through a job, a script), applied only while the device is pending with that code. Pairing needs no model.
- The assistant's tool no longer approves devices; its answers are plain JSON again (a pending code came back undefined after approval).
- The approval dialog shows the code in full on phones.
- The version shown is read when asked, so an update in place shows at once.

## 0.1.1

- Phones save through the share sheet (the file is fetched as it opens, up to 50 MB) or the browser's own download prompt.
- The device list keeps this device first, then those waiting for approval.
- Releases skip npm when the version is already there.

## 0.1.0

First release: the Sealed Files panel (files and notes encrypted in the browser, resumable uploads, streaming previews with seeking, folders, per-person and shared spaces, devices added by pairing code), Office previews through DSH's converter, and the assistant's `sealedfiles` tool.
