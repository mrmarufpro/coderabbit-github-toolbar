"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const SCRIPT = fs.readFileSync(path.join(__dirname, "..", "content.js"), "utf8");

// Load content.js into a fresh jsdom built from `bodyHTML`, then expose the
// internal hooks. We call inject() explicitly instead of relying on the
// MutationObserver/rAF so the assertions stay deterministic.
function load(bodyHTML) {
  const dom = new JSDOM(`<!doctype html><html><body>${bodyHTML}</body></html>`, {
    runScripts: "outside-only",
    pretendToBeVisual: true,
  });
  dom.window.__CRM_TEST__ = true;
  dom.window.eval(SCRIPT);
  return dom.window;
}

const RABBIT = ".crm-btn";

// --- Fixtures -------------------------------------------------------------

// A classic comment composer: <markdown-toolbar> with <md-*> controls + a
// Copilot button, owning a textarea via the `for` attribute.
const classicComposer = `
  <form class="comment-form">
    <markdown-toolbar for="ta-1" class="toolbar-commenting">
      <md-bold><button aria-label="Bold"><svg class="octicon octicon-bold"></svg></button></md-bold>
      <md-italic><button aria-label="Italic"><svg class="octicon octicon-italic"></svg></button></md-italic>
      <md-quote><button aria-label="Quote"><svg class="octicon octicon-quote"></svg></button></md-quote>
      <button class="copilot-btn" aria-label="Copilot"><svg class="octicon octicon-copilot"></svg></button>
    </markdown-toolbar>
    <textarea id="ta-1"></textarea>
  </form>`;

// A newer editor: plain buttons with formatting octicons (no <md-*>), two or
// more of them, in a div whose class contains "toolbar".
const modernComposer = `
  <form>
    <div class="MarkdownEditor-toolbar">
      <button aria-label="Bold"><svg class="octicon octicon-bold"></svg></button>
      <button aria-label="Italic"><svg class="octicon octicon-italic"></svg></button>
      <button aria-label="Unordered list"><svg class="octicon octicon-list-unordered"></svg></button>
    </div>
    <textarea></textarea>
  </form>`;

// Issue #2 — a PR "Files changed" row action bar. Copilot + Viewed + Comment +
// kebab, inside the big review form that also owns the review-summary textarea.
const filesChangedRow = `
  <form class="js-pull-refresh">
    <div class="file">
      <div class="file-actions">
        <button aria-label="Ask Copilot about this file"><svg class="octicon octicon-copilot"></svg></button>
        <input type="checkbox" aria-label="Viewed">
        <button aria-label="Comment on this file"><svg class="octicon octicon-comment"></svg></button>
        <button aria-label="More options"><svg class="octicon octicon-kebab-horizontal"></svg></button>
      </div>
    </div>
    <textarea id="review-body"></textarea>
  </form>`;

// Issue #3 — the single-file blob/diff header bar. Has Copilot and a "code
// symbols" button (octicon-code) plus a link (octicon-link), but no textarea
// and no real formatting controls.
const blobHeaderBar = `
  <div class="react-blob-header-edit-and-raw-actions">
    <a href="#"><svg class="octicon octicon-file-directory"></svg></a>
    <button aria-label="Ask Copilot about this file"><svg class="octicon octicon-copilot"></svg></button>
    <a href="#"><svg class="octicon octicon-history"></svg></a>
    <a class="btn" href="#">Raw</a>
    <button aria-label="Copy raw content"><svg class="octicon octicon-copy"></svg></button>
    <a aria-label="Download raw file" href="#"><svg class="octicon octicon-download"></svg></a>
    <a aria-label="Edit file" href="#"><svg class="octicon octicon-pencil"></svg></a>
    <button aria-label="Open symbols"><svg class="octicon octicon-code"></svg></button>
    <a aria-label="Permalink" href="#"><svg class="octicon octicon-link"></svg></a>
  </div>`;

// A global navbar that (contrived) contains a markdown editor: must still be
// skipped because it lives under the header.
const navbar = `
  <header role="banner" class="AppHeader">
    <markdown-toolbar for="hidden-ta">
      <md-bold><button aria-label="Bold"><svg class="octicon octicon-bold"></svg></button></md-bold>
    </markdown-toolbar>
    <textarea id="hidden-ta"></textarea>
  </header>`;

// An action bar with a single stray formatting octicon — must not be enough.
const singleOcticonBar = `
  <form>
    <div class="file-actions">
      <button aria-label="Quote reply"><svg class="octicon octicon-quote"></svg></button>
      <button aria-label="Ask Copilot"><svg class="octicon octicon-copilot"></svg></button>
    </div>
    <textarea></textarea>
  </form>`;

// --- Tests: the button SHOWS in a real comment toolbar ---------------------

test("injects into a classic markdown-toolbar composer", () => {
  const win = load(classicComposer);
  win.__crm.inject();

  const btns = win.document.querySelectorAll(RABBIT);
  assert.equal(btns.length, 1, "exactly one rabbit button");

  const btn = btns[0];
  assert.equal(btn.tagName, "BUTTON");
  assert.equal(btn.getAttribute("aria-label"), "Mention CodeRabbit (@coderabbitai)");
  assert.ok(btn.closest("markdown-toolbar"), "lives inside the comment toolbar");
  // Sits right before the Copilot button.
  assert.ok(btn.nextElementSibling?.classList.contains("copilot-btn"));
});

test("injects into a modern octicon toolbar composer", () => {
  const win = load(modernComposer);
  win.__crm.inject();

  const btns = win.document.querySelectorAll(RABBIT);
  assert.equal(btns.length, 1);
  assert.ok(btns[0].closest(".MarkdownEditor-toolbar"), "lives inside the toolbar");
});

// --- Tests: the button does NOT show anywhere else -------------------------

test("issue #2 — does NOT inject in the Files-changed row action bar", () => {
  const win = load(filesChangedRow);
  win.__crm.inject();
  assert.equal(win.document.querySelectorAll(RABBIT).length, 0);
});

test("issue #3 — does NOT inject in the blob/diff header bar", () => {
  const win = load(blobHeaderBar);
  win.__crm.inject();
  assert.equal(win.document.querySelectorAll(RABBIT).length, 0);
});

test("does NOT inject into the global navbar", () => {
  const win = load(navbar);
  win.__crm.inject();
  assert.equal(win.document.querySelectorAll(RABBIT).length, 0);
});

test("does NOT inject for a single stray formatting octicon", () => {
  const win = load(singleOcticonBar);
  win.__crm.inject();
  assert.equal(win.document.querySelectorAll(RABBIT).length, 0);
});

// --- Tests: behaviour on a full page + idempotency -------------------------

test("on a full page, injects ONLY in the comment composer", () => {
  const win = load(
    navbar + filesChangedRow + blobHeaderBar + singleOcticonBar + classicComposer
  );
  win.__crm.inject();

  const btns = win.document.querySelectorAll(RABBIT);
  assert.equal(btns.length, 1, "one button across the whole page");
  assert.ok(btns[0].closest(".comment-form"), "and it is the comment composer");
});

test("re-running inject() does not duplicate the button", () => {
  const win = load(classicComposer);
  win.__crm.inject();
  win.__crm.inject();
  win.__crm.inject();
  assert.equal(win.document.querySelectorAll(RABBIT).length, 1);
});

// --- Unit: the toolbar classifier -----------------------------------------

test("isCommentToolbar: true for md-* and 2+ octicons, false otherwise", () => {
  const win = load("");
  const { isCommentToolbar } = win.__crm;
  const make = (html) => {
    const d = win.document.createElement("div");
    d.innerHTML = html;
    return d;
  };

  assert.equal(isCommentToolbar(make('<md-bold></md-bold>')), true);
  assert.equal(
    isCommentToolbar(make('<i class="octicon octicon-bold"></i><i class="octicon octicon-italic"></i>')),
    true
  );
  assert.equal(isCommentToolbar(make('<i class="octicon octicon-code"></i>')), false);
  assert.equal(isCommentToolbar(make('<i class="octicon octicon-quote"></i>')), false);
  assert.equal(isCommentToolbar(make('<i class="octicon octicon-copilot"></i>')), false);
});
