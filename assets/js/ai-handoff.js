/* Shared AI Chat Handoff component (ChatGPT / Claude / Gemini / Copy)
 * Used identically across /selfcheck/, /sql/, and /qbe/.
 * Guarantees synchronous clipboard copy BEFORE window.open so browsers never
 * drop the clipboard write when the newly opened tab steals focus.
 */
(function (global) {
  "use strict";

  var SPARKLE_SVG =
    '<svg class="ai-handoff-sparkle" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 3l1.9 5.3L19 10.2l-5.1 1.9L12 17.4l-1.9-5.3L5 10.2l5.1-1.9L12 3z"/>' +
    '<path d="M19 3v3M20.5 4.5h-3M5 18v2M6 19H4"/>' +
    "</svg>";

  var CARET_SVG =
    '<svg class="ai-handoff-caret" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M4 6l4 4 4-4"/>' +
    "</svg>";

  var PROVIDER_ICONS = {
    chatgpt:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#10a37f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"/>' +
      '<path d="M8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0"/>' +
      '<path d="M12 3v5.5M12 15.5V21M3.8 8.5l4.8 2.8M15.4 12.7l4.8 2.8M20.2 8.5l-4.8 2.8M8.6 12.7l-4.8 2.8"/>' +
      "</svg>",
    claude:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#d97757" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9"/>' +
      "</svg>",
    gemini:
      '<svg viewBox="0 0 24 24" fill="#4285f4" aria-hidden="true">' +
      '<path d="M12 2c.6 5.2 4.8 9.4 10 10-5.2.6-9.4 4.8-10 10-.6-5.2-4.8-9.4-10-10 5.2-.6 9.4-4.8 10-10z"/>' +
      "</svg>",
    copy:
      '<svg viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<rect x="9" y="9" width="13" height="13" rx="2"/>' +
      '<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>' +
      "</svg>",
  };

  var CHECK_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M20 6L9 17l-5-5"/>' +
    "</svg>";

  var PROVIDERS = [
    {
      id: "chatgpt",
      title: "ChatGPT",
      sub: "відкриє і відправить",
      toast: "Відкрито ChatGPT із повним промптом",
    },
    {
      id: "claude",
      title: "Claude",
      sub: "заповнить поле чату",
      toast: "Відкрито Claude — натисніть Enter",
    },
    {
      id: "gemini",
      title: "Gemini",
      sub: "скопіює → вставте в чат",
      toast: "Промпт скопійовано — вставте в Gemini",
    },
  ];

  var toastEl = null;
  var toastTimer = null;
  var globalListenersBound = false;

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Synchronously copy text while the current document still has user-gesture focus
   * (critical before window.open, because opening a tab blurs the current document
   * and can cause async navigator.clipboard.writeText to reject with NotAllowedError).
   */
  function copyTextSync(text) {
    var copied = false;
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-9999px";
      ta.style.left = "-9999px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      copied = document.execCommand("copy");
      document.body.removeChild(ta);
    } catch (_) {
      copied = false;
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        navigator.clipboard.writeText(text).catch(function () {});
      } catch (_) {}
    }
    return copied;
  }

  function showToast(message) {
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "ai-handoff-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.innerHTML = CHECK_SVG + "<span>" + escapeHtml(message) + "</span>";
    toastEl.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      if (toastEl) toastEl.classList.remove("is-visible");
    }, 4200);
  }

  function buildProviderUrl(providerId, promptText) {
    var text = String(promptText || "");
    if (providerId === "chatgpt") {
      return "https://chatgpt.com/?q=" + encodeURIComponent(text);
    }
    if (providerId === "claude") {
      return "https://claude.ai/new?q=" + encodeURIComponent(text);
    }
    if (providerId === "gemini") {
      return "https://gemini.google.com/app";
    }
    return "";
  }

  function renderHtml(options) {
    var opts = options || {};
    var label = opts.label || "Запитати ШІ";
    var alignClass = opts.align === "right" ? " align-right" : "";
    var extraClass = opts.className ? " " + opts.className : "";
    var idAttr = opts.id ? ' id="' + escapeHtml(opts.id) + '"' : "";
    var triggerIdAttr = opts.triggerId ? ' id="' + escapeHtml(opts.triggerId) + '"' : "";
    var menuId = opts.menuId || (opts.id ? opts.id + "-menu" : "");
    var menuIdAttr = menuId ? ' id="' + escapeHtml(menuId) + '"' : "";
    var controlsAttr = menuId ? ' aria-controls="' + escapeHtml(menuId) + '"' : "";

    var itemsHtml = PROVIDERS.map(function (p) {
      return (
        '<button type="button" class="ai-handoff-item" role="menuitem" data-ai-provider="' +
        p.id +
        '">' +
        '<span class="ai-handoff-item-icon">' +
        PROVIDER_ICONS[p.id] +
        "</span>" +
        '<span class="ai-handoff-item-body">' +
        '<span class="ai-handoff-item-title">' +
        escapeHtml(p.title) +
        "</span>" +
        '<span class="ai-handoff-item-sub">' +
        escapeHtml(p.sub) +
        "</span>" +
        "</span>" +
        "</button>"
      );
    }).join("");

    itemsHtml +=
      '<div class="ai-handoff-divider" role="separator"></div>' +
      '<button type="button" class="ai-handoff-item is-utility" role="menuitem" data-ai-provider="copy">' +
      '<span class="ai-handoff-item-icon">' +
      PROVIDER_ICONS.copy +
      "</span>" +
      '<span class="ai-handoff-item-body">' +
      '<span class="ai-handoff-item-title">Скопіювати промпт</span>' +
      "</span>" +
      "</button>";

    return (
      '<div class="ai-handoff' +
      alignClass +
      extraClass +
      '"' +
      idAttr +
      ">" +
      '<button type="button" class="ai-handoff-trigger"' +
      triggerIdAttr +
      ' aria-haspopup="menu" aria-expanded="false"' +
      controlsAttr +
      ">" +
      SPARKLE_SVG +
      "<span>" +
      escapeHtml(label) +
      "</span>" +
      CARET_SVG +
      "</button>" +
      '<div class="ai-handoff-menu" role="menu"' +
      menuIdAttr +
      " hidden>" +
      itemsHtml +
      "</div>" +
      "</div>"
    );
  }

  function closeAll(exceptRoot) {
    var openRoots = document.querySelectorAll(".ai-handoff.is-open");
    for (var i = 0; i < openRoots.length; i++) {
      var root = openRoots[i];
      if (exceptRoot && root === exceptRoot) continue;
      root.classList.remove("is-open", "is-up");
      var trig = root.querySelector(".ai-handoff-trigger");
      var menu = root.querySelector(".ai-handoff-menu");
      if (trig) trig.setAttribute("aria-expanded", "false");
      if (menu) {
        menu.hidden = true;
        menu.style.left = "";
        menu.style.right = "";
      }
    }
  }

  function positionMenu(root) {
    var menu = root.querySelector(".ai-handoff-menu");
    var trig = root.querySelector(".ai-handoff-trigger");
    if (!menu || !trig) return;

    root.classList.remove("is-up");
    menu.style.left = "0px";
    menu.style.right = "auto";

    var trigRect = trig.getBoundingClientRect();
    var menuWidth = menu.offsetWidth || 248;
    var menuHeight = menu.offsetHeight || 220;
    var vw = window.innerWidth || document.documentElement.clientWidth || 390;
    var vh = window.innerHeight || document.documentElement.clientHeight || 844;
    var pad = 12;

    // Horizontal: stay flush-left under trigger unless it would overflow the right viewport edge
    if (trigRect.left + menuWidth > vw - pad) {
      menu.style.left = "auto";
      menu.style.right = "0px";
      var afterRightRect = menu.getBoundingClientRect();
      if (afterRightRect.left < pad) {
        menu.style.right = "auto";
        menu.style.left = Math.round(pad - trigRect.left) + "px";
      }
    }

    // Vertical: flip upward if not enough room below and more room above
    var spaceBelow = vh - trigRect.bottom;
    var spaceAbove = trigRect.top;
    if (spaceBelow < menuHeight + pad && spaceAbove > spaceBelow) {
      root.classList.add("is-up");
    }
  }

  function openMenu(root) {
    closeAll(root);
    var trig = root.querySelector(".ai-handoff-trigger");
    var menu = root.querySelector(".ai-handoff-menu");
    if (!trig || !menu) return;
    root.classList.add("is-open");
    trig.setAttribute("aria-expanded", "true");
    menu.hidden = false;
    positionMenu(root);
  }

  function toggleMenu(root) {
    if (root.classList.contains("is-open")) {
      closeAll();
    } else {
      openMenu(root);
    }
  }

  function ensureGlobalListeners() {
    if (globalListenersBound) return;
    globalListenersBound = true;

    document.addEventListener("click", function (ev) {
      if (!ev.target.closest || !ev.target.closest(".ai-handoff")) {
        closeAll();
      }
    });

    document.addEventListener("keydown", function (ev) {
      var openRoot = document.querySelector(".ai-handoff.is-open");
      if (!openRoot) return;

      if (ev.key === "Escape") {
        ev.preventDefault();
        var trig = openRoot.querySelector(".ai-handoff-trigger");
        closeAll();
        if (trig) trig.focus();
        return;
      }

      if (ev.key === "ArrowDown" || ev.key === "ArrowUp" || ev.key === "Home" || ev.key === "End") {
        var items = Array.prototype.slice.call(openRoot.querySelectorAll(".ai-handoff-item"));
        if (!items.length) return;
        ev.preventDefault();
        var activeIdx = items.indexOf(document.activeElement);
        var nextIdx = 0;
        if (ev.key === "ArrowDown") {
          nextIdx = activeIdx < 0 ? 0 : (activeIdx + 1) % items.length;
        } else if (ev.key === "ArrowUp") {
          nextIdx = activeIdx <= 0 ? items.length - 1 : activeIdx - 1;
        } else if (ev.key === "End") {
          nextIdx = items.length - 1;
        }
        items[nextIdx].focus();
      }
    });

    window.addEventListener("resize", function () {
      var openRoot = document.querySelector(".ai-handoff.is-open");
      if (openRoot) positionMenu(openRoot);
    });
  }

  function triggerProvider(providerId, promptText) {
    var fullPrompt = String(promptText || "");
    if (!fullPrompt) return;

    if (typeof global.itolympTrack === "function") {
      global.itolympTrack("ai_handoff_click", {
        provider: String(providerId || ""),
        page_path: global.location ? String(global.location.pathname || "/") : "/",
      });
    }

    // 1. Copy synchronously FIRST while current document has focus!
    copyTextSync(fullPrompt);

    // 2. Close dropdown
    closeAll();

    // 3. Open AI chat synchronously in click gesture (or copy-only)
    if (providerId === "copy") {
      showToast("Промпт скопійовано в буфер");
      return;
    }

    var url = buildProviderUrl(providerId, fullPrompt);
    if (url) {
      window.open(url, "_blank", "noopener");
    }

    var provider = null;
    for (var i = 0; i < PROVIDERS.length; i++) {
      if (PROVIDERS[i].id === providerId) {
        provider = PROVIDERS[i];
        break;
      }
    }
    showToast(provider ? provider.toast : "Промпт скопійовано в буфер");
  }

  /**
   * Bind delegated click/keyboard handlers to a container holding one or more `.ai-handoff` widgets.
   * `getPrompt(rootEl, providerId)` must return the full untruncated Ukrainian prompt string.
   */
  function bind(container, getPrompt) {
    if (!container || container.dataset.aiHandoffBound === "1") return;
    container.dataset.aiHandoffBound = "1";
    ensureGlobalListeners();

    container.addEventListener("click", function (ev) {
      var trigger = ev.target.closest ? ev.target.closest(".ai-handoff-trigger") : null;
      if (trigger && container.contains(trigger)) {
        ev.preventDefault();
        ev.stopPropagation();
        var root = trigger.closest(".ai-handoff");
        if (root) toggleMenu(root);
        return;
      }

      var item = ev.target.closest ? ev.target.closest(".ai-handoff-item[data-ai-provider]") : null;
      if (item && container.contains(item)) {
        ev.preventDefault();
        ev.stopPropagation();
        var itemRoot = item.closest(".ai-handoff");
        var providerId = item.getAttribute("data-ai-provider");
        var promptText = typeof getPrompt === "function" ? getPrompt(itemRoot, providerId) : "";
        triggerProvider(providerId, promptText);
      }
    });
  }

  global.ItolympAiHandoff = {
    renderHtml: renderHtml,
    bind: bind,
    closeAll: closeAll,
    buildProviderUrl: buildProviderUrl,
    triggerProvider: triggerProvider,
    showToast: showToast,
    copyTextSync: copyTextSync,
  };
})(window);
