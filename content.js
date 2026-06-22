(() => {
  "use strict";

  const BTN_CLASS = "crm-btn";

  const ICON_SVG = `
    <svg width="16" height="16" viewBox="200 160 810 765" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M1008.3 501.114C1008.3 501.114 924.706 394.25 819.62 388.138C751.807 384.136 735.379 393.196 732.434 399.943C728.226 364.955 698.322 202.86 491.729 168.508C518.102 358.089 627.02 308.691 691.161 439.36C691.161 439.36 582.921 292.234 404.969 346.403C404.969 346.403 469.83 482.569 661.676 510.391C661.676 510.391 677.05 563.086 681.684 572.362C681.684 572.362 386.224 418.279 296.512 714.004C229.747 698.882 207.352 771.359 284.09 820.869C284.09 820.869 297.147 769.019 328.943 753.63C328.943 753.63 260.711 829.726 340.946 920.859H628.925C635.883 909.334 666.68 848.69 590.514 802.784C644.278 802.016 688.042 903.432 735.128 921.558H803.61C805.927 915.928 810.771 899.066 799.395 883.895C781.857 863.778 743.46 866.502 743.802 829.299C757.062 656.245 1016.55 709.387 1008.3 501.114Z"/>
    </svg>`;

  // CodeRabbit chat commands — https://docs.coderabbit.ai/guides/commands
  const COMMANDS = [
    { label: "Mention @coderabbitai", insert: "@coderabbitai ", trailingSpace: false },
    { label: "Review (incremental)", insert: "@coderabbitai review" },
    { label: "Full review", insert: "@coderabbitai full review" },
    { label: "Summary", insert: "@coderabbitai summary" },
    { label: "Generate docstrings", insert: "@coderabbitai generate docstrings" },
    { label: "Resolve comments", insert: "@coderabbitai resolve" },
    { label: "Pause reviews", insert: "@coderabbitai pause" },
    { label: "Resume reviews", insert: "@coderabbitai resume" },
    { label: "Show configuration", insert: "@coderabbitai configuration" },
    { label: "Help", insert: "@coderabbitai help" },
  ];

  let menuEl = null;
  let menuOpenForBtn = null;
  let currentTextarea = null;

  // The Copilot toolbar button in a comment composer. Matches by aria-label, class,
  // data-testid, or octicon name so we stay robust to GitHub markup tweaks.
  const COPILOT_SELECTOR = [
    "[aria-label*='copilot' i]",
    "[data-testid*='copilot' i]",
    "[class*='opilot']",
    ".octicon-copilot",
    "svg.octicon-copilot",
  ].join(",");

  // The global navbar lives here — never decorate it.
  const HEADER_SELECTOR = "header, [role='banner'], .AppHeader, nav";

  // Markdown formatting controls that exist inside a real comment editor toolbar.
  // This is an allow-list anchor: we decorate a toolbar only if it owns these.
  // The Copilot/action buttons on PR "Files changed" rows (issue #2) and the
  // single-file blob/diff header bar — Code/Blame/Raw/Copy/Edit (issue #3) — sit
  // in action bars with no formatting controls, so they never match. That's what
  // keeps the rabbit out of the code-review UI.
  //
  // Unambiguous markers: the classic <md-*> custom elements live only inside a
  // <markdown-toolbar>.
  const MD_ELEMENTS =
    "md-bold, md-italic, md-header, md-quote, md-code, md-link, " +
    "md-unordered-list, md-ordered-list, md-task-list";

  // Octicons used by the newer editor. These are intentionally the *unambiguous*
  // ones — note octicon-code and octicon-link are excluded, as a blob header has
  // a "code symbols" button and links appear all over the page. A toolbar must
  // carry two or more of these to count, which a blob/file-change bar never does.
  const FORMAT_OCTICONS = [
    ".octicon-bold", ".octicon-italic", ".octicon-heading", ".octicon-quote",
    ".octicon-list-unordered", ".octicon-list-ordered", ".octicon-tasklist",
  ];

  // All formatting markers, for locating candidate toolbars + an inject anchor.
  const FORMAT_SELECTOR = MD_ELEMENTS + "," + FORMAT_OCTICONS.join(",");

  // The toolbar element a formatting control lives in (innermost wins).
  const TOOLBAR_SELECTOR =
    "markdown-toolbar, [role='toolbar'], [data-testid*='toolbar' i], [class*='toolbar' i]";

  // A toolbar is a comment composer only if it carries an <md-*> element or two
  // or more distinct formatting octicons. One stray octicon-code/link won't do.
  function isCommentToolbar(toolbar) {
    if (toolbar.querySelector(MD_ELEMENTS)) return true;
    let count = 0;
    for (const sel of FORMAT_OCTICONS) {
      if (toolbar.querySelector(sel) && ++count >= 2) return true;
    }
    return false;
  }

  // Comment composer toolbars only: derive each toolbar from its formatting
  // controls so we land on the real markdown editor and nothing else.
  function findCommentToolbars() {
    const toolbars = new Set();
    document.querySelectorAll(FORMAT_SELECTOR).forEach((fmt) => {
      const toolbar = fmt.closest(TOOLBAR_SELECTOR) || fmt.closest("form");
      if (!toolbar) return;
      if (toolbar.closest(HEADER_SELECTOR)) return; // skip navbar
      if (!isCommentToolbar(toolbar)) return; // real markdown editor, not an action bar
      if (!getTextareaFor(toolbar)) return; // must own a comment textarea
      toolbars.add(toolbar);
    });
    return [...toolbars];
  }

  // Formatting buttons inside a toolbar, excluding the Write/Preview tabs and our own button.
  function formattingButtons(toolbar) {
    return [
      ...toolbar.querySelectorAll("button[aria-label], [role='button'][aria-label]"),
    ].filter(
      (btn) =>
        !btn.classList.contains(BTN_CLASS) &&
        !btn.closest("[role='tablist']") &&
        btn.getAttribute("role") !== "tab"
    );
  }

  function getTextareaFor(toolbar) {
    if (toolbar.matches("markdown-toolbar")) {
      const id = toolbar.getAttribute("for");
      if (id) {
        const el = document.getElementById(id);
        if (el) return el;
      }
    }
    // Scope to the enclosing comment form so we never bind to a textarea from a
    // different composer elsewhere on the page (e.g. a Copilot reference in the timeline).
    const form = toolbar.closest("form");
    if (form) {
      const ta = form.querySelector("textarea");
      if (ta) return ta;
    }
    // Fallback climb for composers that aren't wrapped in a <form>. Stop at a
    // .TimelineItem boundary: a Copilot mention in a timeline event has no textarea
    // of its own, and climbing past it would wrongly bind to the page composer.
    let node = toolbar;
    for (let depth = 0; depth < 8 && node; depth++) {
      const ta = node.querySelector("textarea");
      if (ta) return ta;
      if (node.matches && node.matches(".TimelineItem")) break;
      node = node.parentElement;
    }
    return null;
  }

  function insertText(textarea, text) {
    textarea.focus();
    const pos = textarea.selectionStart ?? textarea.value.length;
    const prevChar = pos > 0 ? textarea.value[pos - 1] : "";
    const needsSpace = prevChar && !/\s/.test(prevChar);
    const out = (needsSpace ? " " : "") + text;

    let ok = false;
    try {
      ok = document.execCommand("insertText", false, out);
    } catch (_) {
      ok = false;
    }
    if (!ok) {
      const start = textarea.selectionStart ?? textarea.value.length;
      const end = textarea.selectionEnd ?? textarea.value.length;
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLTextAreaElement.prototype,
        "value"
      ).set;
      setter.call(textarea, textarea.value.slice(0, start) + out + textarea.value.slice(end));
      const caret = start + out.length;
      textarea.setSelectionRange(caret, caret);
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function buildMenu() {
    menuEl = document.createElement("div");
    menuEl.className = "crm-menu";
    COMMANDS.forEach((cmd) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "crm-menu-item";

      const title = document.createElement("span");
      title.className = "crm-title";
      title.textContent = cmd.label;

      const code = document.createElement("code");
      code.className = "crm-cmd";
      code.textContent = cmd.insert.trim();

      item.append(title, code);
      item.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        if (currentTextarea) insertText(currentTextarea, cmd.insert);
        closeMenu();
      });
      menuEl.appendChild(item);
    });
    document.body.appendChild(menuEl);
  }

  function openMenu(button, textarea) {
    if (!menuEl) buildMenu();
    currentTextarea = textarea;
    menuOpenForBtn = button;
    menuEl.style.display = "block";

    const rect = button.getBoundingClientRect();
    const menuWidth = menuEl.offsetWidth || 260;
    const menuHeight = menuEl.offsetHeight || 320;

    let left = rect.left;
    if (left + menuWidth > window.innerWidth - 8) left = window.innerWidth - menuWidth - 8;

    let top = rect.bottom + 6;
    if (top + menuHeight > window.innerHeight - 8) {
      const above = rect.top - 6 - menuHeight;
      if (above > 8) top = above;
    }

    menuEl.style.left = Math.max(8, left) + "px";
    menuEl.style.top = Math.max(8, top) + "px";
  }

  function closeMenu() {
    if (menuEl) menuEl.style.display = "none";
    menuOpenForBtn = null;
    currentTextarea = null;
  }

  function isMenuOpen() {
    return menuEl && menuEl.style.display === "block";
  }

  // Clone GitHub's own button classes from a sibling so we inherit its exact box
  // and vertical centering; our stylesheet only tweaks color.
  function createButton(toolbar, sibling) {
    const button = document.createElement("button");
    button.type = "button";
    button.className =
      sibling && sibling.className
        ? `${sibling.className} ${BTN_CLASS}`
        : `${BTN_CLASS} crm-btn-fallback`;
    button.setAttribute("aria-label", "Mention CodeRabbit (@coderabbitai)");
    button.title = "Mention @coderabbitai";
    button.innerHTML = ICON_SVG;
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const textarea = getTextareaFor(toolbar);
      if (!textarea) return;
      if (isMenuOpen() && menuOpenForBtn === button) {
        closeMenu();
        return;
      }
      openMenu(button, textarea);
    });
    return button;
  }

  function inject() {
    findCommentToolbars().forEach((toolbar) => {
      if (toolbar.querySelector(`.${BTN_CLASS}`)) return;

      // Sit next to the toolbar's Copilot button when there is one; otherwise
      // next to the first formatting control so we always live in the toolbar.
      const copilot = toolbar.querySelector(COPILOT_SELECTOR);
      const copilotBtn = copilot && copilot.closest("button, a, [role='button']");
      const fmt = toolbar.querySelector(FORMAT_SELECTOR);
      const fmtBtn = fmt && fmt.closest("button, a, [role='button']");
      const anchor = copilotBtn || fmtBtn || formattingButtons(toolbar)[0];

      const button = createButton(toolbar, anchor);
      if (anchor && anchor.parentElement) {
        anchor.parentElement.insertBefore(button, anchor);
      } else {
        toolbar.insertBefore(button, toolbar.firstChild);
      }
    });
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      inject();
    });
  }

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });

  document.addEventListener("turbo:load", schedule);
  document.addEventListener("pjax:end", schedule);

  document.addEventListener("click", (event) => {
    if (!isMenuOpen()) return;
    if (menuEl.contains(event.target)) return;
    if (menuOpenForBtn && menuOpenForBtn.contains(event.target)) return;
    closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });
  window.addEventListener("scroll", closeMenu, true);
  window.addEventListener("resize", closeMenu);

  schedule();

  // Test-only hook. The flag is never set in the extension's isolated world, so
  // this is a no-op in the browser; the test suite sets it before loading.
  if (typeof globalThis !== "undefined" && globalThis.__CRM_TEST__) {
    globalThis.__crm = { inject, findCommentToolbars, isCommentToolbar, getTextareaFor };
  }
})();
