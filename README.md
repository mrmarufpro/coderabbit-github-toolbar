# CodeRabbit GitHub Toolbar

A tiny Chrome extension that adds a 🐰 button to the GitHub PR / issue comment
toolbar — right beside the Copilot button — so you can mention `@coderabbitai`
and fire its common commands without typing.

![CodeRabbit button beside Copilot in the GitHub comment toolbar, with the command dropdown open](assets/screenshot.png)

## What it does

- Injects a CodeRabbit button into every GitHub comment toolbar (classic
  `markdown-toolbar` **and** the newer React composer).
- Clicking it opens a dropdown of CodeRabbit commands:
  - Mention `@coderabbitai`
  - Review (incremental)
  - Full review
  - Summary
  - Generate docstrings
  - Resolve comments
  - Pause / Resume reviews
  - Show configuration
  - Help
- Picking an item inserts the text at the cursor in the matching comment box
  (preserves undo, fires the input event React needs).
- Re-injects automatically across GitHub's SPA navigation.

## Install (load unpacked)

1. Open `chrome://extensions`.
2. Toggle **Developer mode** (top-right).
3. Click **Load unpacked**.
4. Select this folder: `coderabbit-github-toolbar/`.
5. Open any GitHub PR, scroll to **Add a comment** — the 🐰 button sits at the
   left of the toolbar.

To update after editing files, hit the refresh icon on the extension card.

## Permissions

None. It's a content script scoped to `https://github.com/*` only — no host
permissions, no network, no storage.

## Notes

- Commands reference: https://docs.coderabbit.ai/guides/commands
- If GitHub changes its toolbar markup and the button disappears, the detection
  lives in `findToolbars()` / `getTextareaFor()` in `content.js`.
