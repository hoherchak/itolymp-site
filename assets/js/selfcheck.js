(function () {
  "use strict";

  var STORAGE_KEY = "itolymp_selfcheck_v1";
  var dataEl = document.getElementById("selfcheck-data");
  var appRoot = document.getElementById("selfcheck-app");
  if (!dataEl || !appRoot) return;

  var DATA;
  try {
    DATA = JSON.parse(dataEl.textContent);
  } catch (e) {
    console.error("Failed to parse selfcheck data", e);
    return;
  }

  var ROUNDS = DATA.rounds || [];
  var CHECKLIST = DATA.checklist || [];
  if (!ROUNDS.length) return;

  var ROOT_PREFIX = appRoot.getAttribute("data-root") || "../";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtNum(val) {
    var r = Math.round(val * 100) / 100;
    if (Math.abs(r - Math.round(r)) < 1e-6) return String(Math.round(r));
    if (Math.abs(r * 10 - Math.round(r * 10)) < 1e-6) return r.toFixed(1);
    return r.toFixed(2);
  }

  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(sec));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var rem = s % 60;
    return (
      String(h).padStart(2, "0") +
      ":" +
      String(m).padStart(2, "0") +
      ":" +
      String(rem).padStart(2, "0")
    );
  }

  function ukCriteria(n) {
    var m10 = n % 10;
    var m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return "критерій";
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return "критерії";
    return "критеріїв";
  }

  function findRoundById(id) {
    for (var i = 0; i < ROUNDS.length; i++) {
      if (ROUNDS[i].id === id) return ROUNDS[i];
    }
    return ROUNDS[0];
  }

  function defaultTimerForRound(round) {
    var hrs = round && round.recommended_hours ? Number(round.recommended_hours) : 4;
    var dur = (hrs > 0 ? hrs : 4) * 3600;
    return {
      durationSec: dur,
      remainingSec: dur,
      running: false,
      endAtMs: null,
      started: false,
      elapsedSec: 0,
    };
  }

  function defaultState() {
    return {
      activeRoundId: ROUNDS[0].id,
      modeByRound: {},
      activeAppByRound: {},
      timerByRound: {},
      scores: {},
      checklist: {},
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          if (
            parsed.activeRoundId &&
            ROUNDS.some(function (r) {
              return r.id === parsed.activeRoundId;
            })
          ) {
            base.activeRoundId = parsed.activeRoundId;
          }
          if (parsed.modeByRound && typeof parsed.modeByRound === "object") {
            base.modeByRound = parsed.modeByRound;
          }
          if (parsed.activeAppByRound && typeof parsed.activeAppByRound === "object") {
            base.activeAppByRound = parsed.activeAppByRound;
          }
          if (parsed.timerByRound && typeof parsed.timerByRound === "object") {
            base.timerByRound = parsed.timerByRound;
          }
          if (parsed.scores && typeof parsed.scores === "object") {
            base.scores = parsed.scores;
          }
          if (parsed.checklist && typeof parsed.checklist === "object") {
            base.checklist = parsed.checklist;
          }
        }
      }
    } catch (e) {
      // Ignore storage errors
    }

    // Optional URL params ?round=<id>&mode=<solve|check>
    try {
      var params = new URLSearchParams(window.location.search);
      var qRound = params.get("round");
      if (
        qRound &&
        ROUNDS.some(function (r) {
          return r.id === qRound;
        })
      ) {
        base.activeRoundId = qRound;
      }
      var qMode = params.get("mode");
      if (qMode === "solve" || qMode === "check") {
        base.modeByRound[base.activeRoundId] = qMode;
      }
    } catch (e) {}

    return base;
  }

  var state = loadState();
  var ui = {
    filter: "all", // all | unrated | lost
    allTipsOpen: false,
    openTips: {},
    checklistOpen: false,
    aiMenuOpen: false,
  };

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore quota errors
    }
  }

  function getRound() {
    return findRoundById(state.activeRoundId);
  }

  function getRoundMode(roundId) {
    return state.modeByRound[roundId] === "check" ? "check" : "solve";
  }

  function getActiveAppId(round) {
    var saved = state.activeAppByRound[round.id];
    if (
      saved &&
      round.apps.some(function (a) {
        return a.id === saved;
      })
    ) {
      return saved;
    }
    return round.apps[0].id;
  }

  function getRoundScores(roundId) {
    if (!state.scores[roundId]) state.scores[roundId] = {};
    return state.scores[roundId];
  }

  function getRoundChecklist(roundId) {
    if (!state.checklist[roundId]) state.checklist[roundId] = {};
    return state.checklist[roundId];
  }

  function getRoundTimer(round) {
    var t = state.timerByRound[round.id];
    if (!t || typeof t !== "object") {
      t = defaultTimerForRound(round);
      state.timerByRound[round.id] = t;
    } else {
      if (!t.durationSec || t.durationSec <= 0) {
        t.durationSec = defaultTimerForRound(round).durationSec;
      }
      if (typeof t.remainingSec !== "number" || isNaN(t.remainingSec)) {
        t.remainingSec = t.durationSec;
      }
      if (typeof t.elapsedSec !== "number" || isNaN(t.elapsedSec)) {
        t.elapsedSec = Math.max(0, t.durationSec - t.remainingSec);
      }
      if (typeof t.started !== "boolean") {
        t.started = t.elapsedSec > 0 || !!t.running;
      }
    }
    return t;
  }

  function getTimerSnapshot(round) {
    var t = getRoundTimer(round);
    if (t.running && t.endAtMs) {
      var leftMs = t.endAtMs - Date.now();
      if (leftMs <= 0) {
        t.running = false;
        t.remainingSec = 0;
        t.elapsedSec = t.durationSec;
        t.endAtMs = null;
        saveState();
        showToast("Час тренувального туру вичерпано! Переходьте до самоперевірки.");
        return {
          durationSec: t.durationSec,
          remainingSec: 0,
          elapsedSec: t.durationSec,
          running: false,
          started: true,
          justFinished: true,
        };
      }
      var elapsed = Math.min(
        t.durationSec,
        Math.max(0, Math.floor((t.durationSec * 1000 - leftMs) / 1000))
      );
      var rem = Math.max(0, t.durationSec - elapsed);
      return {
        durationSec: t.durationSec,
        remainingSec: rem,
        elapsedSec: elapsed,
        running: true,
        started: true,
        justFinished: false,
      };
    }
    return {
      durationSec: t.durationSec,
      remainingSec: Math.max(0, Math.min(t.durationSec, Math.floor(t.remainingSec))),
      elapsedSec: Math.max(0, Math.min(t.durationSec, Math.floor(t.elapsedSec))),
      running: false,
      started: !!t.started || t.elapsedSec > 0,
      justFinished: false,
    };
  }

  function pauseRoundTimer(round) {
    var t = getRoundTimer(round);
    if (!t.running) {
      return { wasRunning: false, elapsedSec: t.elapsedSec };
    }
    var snap = getTimerSnapshot(round);
    t.running = false;
    t.endAtMs = null;
    t.remainingSec = snap.remainingSec;
    t.elapsedSec = snap.elapsedSec;
    t.started = true;
    saveState();
    return { wasRunning: true, elapsedSec: t.elapsedSec };
  }

  function enterCheckMode(round, shouldScroll) {
    var pauseRes = pauseRoundTimer(round);
    state.modeByRound[round.id] = "check";
    saveState();
    render();
    if (pauseRes.wasRunning) {
      showToast(
        "Таймер зупинено на паузі · витрачено " + fmtTime(pauseRes.elapsedSec)
      );
    }
    if (shouldScroll && typeof appRoot.scrollIntoView === "function") {
      try {
        appRoot.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (e) {}
    }
  }

  function enterSolveMode(round, shouldScroll) {
    state.modeByRound[round.id] = "solve";
    saveState();
    render();
    if (shouldScroll && typeof appRoot.scrollIntoView === "function") {
      try {
        appRoot.scrollIntoView({ behavior: "smooth", block: "start" });
      } catch (e) {}
    }
  }

  function switchRound(nextRoundId) {
    var prevRound = getRound();
    if (prevRound.id !== nextRoundId) {
      pauseRoundTimer(prevRound);
    }
    state.activeRoundId = nextRoundId;
    ui.filter = "all";
    saveState();
    render();
  }

  function computeAppStats(round, app) {
    var rScores = getRoundScores(round.id);
    var rawEarned = 0;
    var rawTotal = 0;
    var rawRatedMax = 0;
    var totalItems = 0;
    var ratedItems = 0;
    var lostItems = 0;

    app.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        totalItems++;
        rawTotal += it.max;
        if (Object.prototype.hasOwnProperty.call(rScores, it.id)) {
          ratedItems++;
          rawRatedMax += it.max;
          var v = Number(rScores[it.id]);
          rawEarned += v;
          if (v < it.max - 1e-6) lostItems++;
        }
      });
    });

    var scale = app.raw_max ? app.max_points / app.raw_max : 1;
    var scaledEarned = Math.round(rawEarned * scale * 100) / 100;
    if (scaledEarned > app.max_points) scaledEarned = app.max_points;
    var scaledLostOnRated = Math.round((rawRatedMax - rawEarned) * scale * 100) / 100;
    var pct = app.max_points > 0 ? (scaledEarned / app.max_points) * 100 : 0;

    return {
      rawEarned: Math.round(rawEarned * 100) / 100,
      rawTotal: Math.round(rawTotal * 100) / 100,
      earned: scaledEarned,
      max: app.max_points,
      lostOnRated: Math.max(0, scaledLostOnRated),
      pct: Math.round(pct * 10) / 10,
      totalItems: totalItems,
      ratedItems: ratedItems,
      lostItems: lostItems,
    };
  }

  function computeRoundStats(round) {
    var earned = 0;
    var max = 0;
    var totalItems = 0;
    var ratedItems = 0;
    var perApp = {};

    round.apps.forEach(function (app) {
      var st = computeAppStats(round, app);
      perApp[app.id] = st;
      earned += st.earned;
      max += st.max;
      totalItems += st.totalItems;
      ratedItems += st.ratedItems;
    });

    earned = Math.round(earned * 100) / 100;
    var pct = max > 0 ? Math.round((earned / max) * 1000) / 10 : 0;

    return {
      earned: earned,
      max: max,
      pct: pct,
      totalItems: totalItems,
      ratedItems: ratedItems,
      perApp: perApp,
    };
  }

  // Toast helper
  var toastEl = document.getElementById("sc-toast");
  var toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2800);
  }

  function getTimerStatusMeta(snap) {
    if (snap.remainingSec === 0) {
      return { cls: "done", label: "Час вичерпано" };
    }
    if (snap.running) {
      if (snap.remainingSec <= 900) {
        return { cls: "warning", label: "< 15 хв" };
      }
      return { cls: "running", label: "Йде відлік" };
    }
    if (snap.started) {
      return { cls: "paused", label: "Пауза" };
    }
    return { cls: "", label: "" };
  }

  function updateTimerDisplayOnly(round) {
    var snap = getTimerSnapshot(round);
    var dur = snap.durationSec || 1;
    var pct = Math.max(0, Math.min(100, (snap.remainingSec / dur) * 100));
    var status = getTimerStatusMeta(snap);
    var isIdle = !snap.started && !snap.running;

    var statusPill = document.getElementById("sc-timer-status");
    if (statusPill) {
      if (status.label) {
        statusPill.textContent = status.label;
        statusPill.className = "sc-status-pill" + (status.cls ? " " + status.cls : "");
        statusPill.style.display = "";
      } else {
        statusPill.textContent = "";
        statusPill.style.display = "none";
      }
    }

    var stepperBadge = document.getElementById("sc-stepper-timer-badge");
    if (stepperBadge) {
      if (snap.running) {
        stepperBadge.textContent = "⏱ " + fmtTime(snap.remainingSec);
        stepperBadge.style.display = "";
      } else if (snap.started) {
        stepperBadge.textContent = "⏱ " + fmtTime(snap.elapsedSec);
        stepperBadge.style.display = "";
      } else {
        stepperBadge.style.display = "none";
      }
    }

    var big = document.getElementById("sc-timer-big");
    if (big) {
      big.textContent = fmtTime(snap.remainingSec);
      big.className =
        "sc-timer-display" +
        (snap.remainingSec === 0
          ? " done"
          : snap.remainingSec <= 900
          ? " warning"
          : snap.running
          ? " running"
          : "");
    }

    var elapsedEl = document.getElementById("sc-timer-elapsed-live");
    if (elapsedEl) {
      if (snap.started) {
        elapsedEl.textContent = "Витрачено: " + fmtTime(snap.elapsedSec);
        elapsedEl.style.display = "";
      } else {
        elapsedEl.textContent = "";
        elapsedEl.style.display = "none";
      }
    }

    var bar = document.getElementById("sc-timer-bar");
    if (bar) {
      bar.className = "sc-timer-bar" + (isIdle ? " idle" : "");
    }
    var fill = document.getElementById("sc-timer-bar-fill");
    if (fill) {
      fill.style.width = (isIdle ? 0 : pct).toFixed(1) + "%";
      fill.className =
        "sc-timer-bar-fill" +
        (snap.remainingSec === 0 ? " done" : snap.remainingSec <= 900 ? " warning" : "");
    }

    var btn = document.getElementById("sc-timer-start-btn");
    if (btn) {
      btn.innerHTML = snap.running
        ? '<i class="lni-pause"></i> Пауза'
        : snap.started && snap.remainingSec > 0 && snap.remainingSec < snap.durationSec
        ? '<i class="lni-play"></i> Продовжити'
        : '<i class="lni-play"></i> Старт';
      btn.className =
        "sc-btn sc-btn-timer-main " + (snap.running ? "sc-btn-outline" : "sc-btn-soft");
    }

    var proceedHint = document.getElementById("sc-proceed-timer-hint");
    if (proceedHint) {
      proceedHint.style.display = snap.running ? "" : "none";
    }
  }

  setInterval(function () {
    var round = getRound();
    var t = getRoundTimer(round);
    if (t.running && getRoundMode(round.id) === "solve") {
      updateTimerDisplayOnly(round);
    }
  }, 500);

  function courseHref(path) {
    var clean = String(path || "").replace(/^\/+/, "");
    return ROOT_PREFIX + clean;
  }

  function renderModeStepper(round, mode, stats, snap) {
    var timerBadgeText = snap.running
      ? "⏱ " + fmtTime(snap.remainingSec)
      : snap.started
      ? "⏱ " + fmtTime(snap.elapsedSec)
      : "";

    var timerBadgeHtml =
      '<span id="sc-stepper-timer-badge" class="sc-mode-badge"' +
      (timerBadgeText ? "" : ' style="display:none"') +
      ">" +
      esc(timerBadgeText) +
      "</span>";

    var scoreBadgeHtml =
      stats.ratedItems > 0
        ? '<span class="sc-mode-badge">' +
          fmtNum(stats.earned) +
          " / " +
          fmtNum(stats.max) +
          " б.</span>"
        : "";

    return (
      '<div class="sc-mode-stepper" role="tablist" aria-label="Режим роботи">' +
      '  <button type="button" role="tab" id="sc-mode-btn-solve" class="sc-mode-step' +
      (mode === "solve" ? " active" : "") +
      '" data-set-mode="solve" aria-selected="' +
      (mode === "solve" ? "true" : "false") +
      '">' +
      '    <span class="sc-mode-text">' +
      '      <span class="sc-mode-title">1. Виконання туру</span>' +
      timerBadgeHtml +
      "    </span>" +
      "  </button>" +
      '  <button type="button" role="tab" id="sc-mode-btn-check" class="sc-mode-step' +
      (mode === "check" ? " active" : "") +
      '" data-set-mode="check" aria-selected="' +
      (mode === "check" ? "true" : "false") +
      '">' +
      '    <span class="sc-mode-text">' +
      '      <span class="sc-mode-title">2. Самоперевірка</span>' +
      scoreBadgeHtml +
      "    </span>" +
      "  </button>" +
      "</div>"
    );
  }

  // ==================== MODE 1: SOLVE (SPOILER-FREE) ====================

  function renderSolveView(round, stats, snap) {
    var optionsHtml = ROUNDS.map(function (r) {
      return (
        '<option value="' +
        esc(r.id) +
        '"' +
        (r.id === round.id ? " selected" : "") +
        ">" +
        esc(r.title) +
        "</option>"
      );
    }).join("");

    // Compact inline task summary strip (spoiler-free)
    var inlineTasksHtml = round.apps
      .map(function (app) {
        return (
          '<span class="sc-inline-task"><strong>' +
          esc(app.name) +
          "</strong> " +
          fmtNum(app.max_points) +
          " б.</span>"
        );
      })
      .join('<span class="sc-inline-sep" aria-hidden="true">·</span>');

    var metaLine =
      esc(round.stage) +
      " · Тема «" +
      esc(round.theme) +
      "» · " +
      fmtNum(stats.max) +
      " балів · " +
      esc(round.recommended_hours) +
      " год";

    // Built-in timer card
    var dur = snap.durationSec || 1;
    var pct = Math.max(0, Math.min(100, (snap.remainingSec / dur) * 100));
    var status = getTimerStatusMeta(snap);
    var isIdle = !snap.started && !snap.running;

    var presets = [
      { sec: 1 * 3600, label: "1 год" },
      { sec: 3 * 3600, label: "3 год" },
      { sec: 4 * 3600, label: "4 год" },
    ];
    var presetsHtml = presets
      .map(function (p) {
        return (
          '<button type="button" class="sc-preset-btn' +
          (snap.durationSec === p.sec ? " active" : "") +
          '" data-timer-preset="' +
          p.sec +
          '">' +
          esc(p.label) +
          "</button>"
        );
      })
      .join("");

    var startBtnHtml = snap.running
      ? '<i class="lni-pause"></i> Пауза'
      : snap.started && snap.remainingSec > 0 && snap.remainingSec < snap.durationSec
      ? '<i class="lni-play"></i> Продовжити'
      : '<i class="lni-play"></i> Старт';

    // Collapsible 5-item pre-submission checklist
    var chkMap = getRoundChecklist(round.id);
    var chkDone = CHECKLIST.filter(function (c) {
      return !!chkMap[c.id];
    }).length;

    var chkHtml = CHECKLIST.map(function (c) {
      var isChecked = !!chkMap[c.id];
      return (
        '<li class="sc-chk-item' +
        (isChecked ? " checked" : "") +
        '">' +
        '  <label class="sc-chk-label">' +
        '    <input type="checkbox" data-chk-id="' +
        esc(c.id) +
        '"' +
        (isChecked ? " checked" : "") +
        ">" +
        '    <span class="sc-chk-content">' +
        '      <span class="sc-chk-title">' +
        esc(c.title) +
        "</span>" +
        '      <span class="sc-chk-detail">' +
        esc(c.detail) +
        "</span>" +
        "    </span>" +
        "  </label>" +
        "</li>"
      );
    }).join("");

    return (
      '<div class="sc-solve-view" data-mode-view="solve">' +
      '  <div class="sc-solve-main-grid">' +
      '    <div class="sc-card sc-solve-card">' +
      '      <div class="sc-round-selector-wrap">' +
      '        <label class="sc-label" for="sc-round-select">Тренувальний тур</label>' +
      '        <div class="sc-round-controls-row">' +
      '          <select id="sc-round-select" class="sc-round-select">' +
      optionsHtml +
      "          </select>" +
      '          <button type="button" id="sc-random-btn" class="sc-random-btn"><i class="lni-shuffle"></i> Випадковий тур</button>' +
      "        </div>" +
      '        <p class="sc-solve-meta-line">' +
      metaLine +
      "</p>" +
      "      </div>" +
      '      <div class="sc-inline-tasks" aria-label="Склад туру">' +
      inlineTasksHtml +
      "      </div>" +
      '      <div class="sc-solve-download-bar">' +
      '        <a id="sc-download-tasks-btn" class="sc-btn sc-btn-primary sc-btn-download" href="' +
      esc(round.links.tasks_url) +
      '" target="_blank" rel="noopener"><i class="lni-download"></i> Завантажити завдання (умови)</a>' +
      '        <span class="sc-spoiler-caption"><i class="lni-lock"></i> Без спойлерів — лише умови</span>' +
      "      </div>" +
      "    </div>" +
      '    <div class="sc-card sc-timer-card">' +
      '      <div class="sc-timer-head">' +
      '        <span class="sc-timer-title"><i class="lni-timer"></i> Таймер туру</span>' +
      '        <span id="sc-timer-status" class="sc-status-pill' +
      (status.cls ? " " + status.cls : "") +
      '"' +
      (status.label ? "" : ' style="display:none"') +
      ">" +
      esc(status.label) +
      "</span>" +
      "      </div>" +
      '      <div id="sc-timer-big" class="sc-timer-display' +
      (snap.remainingSec === 0
        ? " done"
        : snap.remainingSec <= 900
        ? " warning"
        : snap.running
        ? " running"
        : "") +
      '">' +
      fmtTime(snap.remainingSec) +
      "</div>" +
      '      <div id="sc-timer-elapsed-live" class="sc-timer-elapsed-live"' +
      (snap.started ? "" : ' style="display:none"') +
      ">" +
      (snap.started ? "Витрачено: " + fmtTime(snap.elapsedSec) : "") +
      "</div>" +
      '      <div id="sc-timer-bar" class="sc-timer-bar' +
      (isIdle ? " idle" : "") +
      '"><div id="sc-timer-bar-fill" class="sc-timer-bar-fill' +
      (snap.remainingSec === 0 ? " done" : snap.remainingSec <= 900 ? " warning" : "") +
      '" style="width:' +
      (isIdle ? 0 : pct).toFixed(1) +
      '%"></div></div>' +
      '      <div class="sc-timer-presets">' +
      presetsHtml +
      "</div>" +
      '      <div class="sc-timer-actions">' +
      '        <button type="button" id="sc-timer-start-btn" class="sc-btn sc-btn-timer-main ' +
      (snap.running ? "sc-btn-outline" : "sc-btn-soft") +
      '">' +
      startBtnHtml +
      "</button>" +
      '        <button type="button" id="sc-timer-reset-btn" class="sc-btn sc-btn-ghost"><i class="lni-reload"></i> Скинути</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <details id="sc-checklist-details" class="sc-checklist-details"' +
      (ui.checklistOpen ? " open" : "") +
      ">" +
      '    <summary class="sc-checklist-summary">' +
      '      <span class="sc-checklist-summary-left">' +
      '        <i class="lni-check-mark-circle"></i>' +
      '        <span class="sc-checklist-summary-title">Чекліст перед здачею</span>' +
      '        <span class="sc-checklist-summary-count' +
      (chkDone === CHECKLIST.length ? " done" : "") +
      '">· ' +
      chkDone +
      "/" +
      CHECKLIST.length +
      "</span>" +
      "      </span>" +
      '      <span class="sc-checklist-caret" aria-hidden="true">▾</span>' +
      "    </summary>" +
      '    <ul class="sc-checklist">' +
      chkHtml +
      "</ul>" +
      "  </details>" +
      '  <div class="sc-proceed-card">' +
      '    <div class="sc-proceed-text">' +
      '      <h5>Завершили тур?</h5>' +
      '      <p>Відкрийте авторські розв\'язки, відеорозбори та оцініть роботу за критеріями журі.' +
      '        <span id="sc-proceed-timer-hint" class="sc-proceed-hint"' +
      (snap.running ? "" : ' style="display:none"') +
      "> Таймер стане на паузу автоматично.</span>" +
      "      </p>" +
      "    </div>" +
      '    <button type="button" id="sc-go-check-btn" class="sc-btn sc-btn-primary sc-btn-proceed">Перейти до самоперевірки →</button>' +
      "  </div>" +
      "</div>"
    );
  }

  // ==================== MODE 2: SELF-CHECK ====================

  function renderCheckHeaderAndMaterials(round, stats, snap) {
    var timeInlineHtml = snap.started
      ? ' · <span id="sc-elapsed-badge" class="sc-inline-elapsed"><i class="lni-timer"></i> Витрачений час: <strong>' +
        fmtTime(snap.elapsedSec) +
        "</strong></span>"
      : "";

    var walkthroughLinks = (round.links && round.links.walkthrough_solutions) || [];
    var walkthroughHtml = walkthroughLinks
      .map(function (ws) {
        return (
          '<a class="sc-mat-link" href="' +
          esc(ws.url) +
          '" target="_blank" rel="noopener"><i class="lni-files"></i> ' +
          esc(ws.label) +
          "</a>"
        );
      })
      .join("");

    var videosHtml = "";
    if (round.links && round.links.videos && round.links.videos.length) {
      videosHtml = round.links.videos
        .map(function (v) {
          return (
            '<a class="sc-mat-link" href="' +
            esc(v.url) +
            '" target="_blank" rel="noopener"><i class="lni-youtube"></i> ' +
            esc(v.label) +
            "</a>"
          );
        })
        .join("");
    } else {
      videosHtml =
        '<a class="sc-mat-link" href="https://www.youtube.com/playlist?list=PL_iXyua4WefnqC9lgR4KRjEn7UQR5-GwD" target="_blank" rel="noopener"><i class="lni-youtube"></i> Усі відеорозбори @itolymp</a>';
    }

    var noteHtml = round.note
      ? '<div class="sc-round-note"><i class="lni-warning"></i> ' + esc(round.note) + "</div>"
      : "";

    return (
      '<div class="sc-card sc-check-card">' +
      '  <div class="sc-check-head">' +
      '    <h4 class="sc-check-round-title">' +
      esc(round.title) +
      "</h4>" +
      '    <div class="sc-check-meta-line">' +
      stats.totalItems +
      " " +
      ukCriteria(stats.totalItems) +
      " · макс. " +
      fmtNum(stats.max) +
      " балів" +
      timeInlineHtml +
      "    </div>" +
      "  </div>" +
      noteHtml +
      '  <div id="sc-check-materials" class="sc-materials-panel">' +
      '    <div class="sc-mat-row">' +
      '      <span class="sc-mat-group-label">Матеріали</span>' +
      '      <div class="sc-mat-group-links">' +
      '        <a class="sc-mat-link primary-tint" href="' +
      esc(round.links.solutions_url) +
      '" target="_blank" rel="noopener"><i class="lni-check-mark-circle"></i> Авторські розв\'язки</a>' +
      walkthroughHtml +
      '        <a class="sc-mat-link" href="' +
      esc(round.links.criteria_url) +
      '" target="_blank" rel="noopener"><i class="lni-list"></i> Офіційні критерії</a>' +
      '        <a class="sc-mat-link" href="' +
      esc(round.links.tasks_url) +
      '" target="_blank" rel="noopener"><i class="lni-download"></i> Умови завдань</a>' +
      "      </div>" +
      "    </div>" +
      '    <div class="sc-mat-row">' +
      '      <span class="sc-mat-group-label">Відеорозбори</span>' +
      '      <div class="sc-mat-group-links">' +
      videosHtml +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      "</div>"
    );
  }

  function renderAppTabs(round, stats, activeAppId) {
    return (
      '<div class="sc-tabs-wrap" role="tablist" aria-label="Додатки туру">' +
      round.apps
        .map(function (app) {
          var st = stats.perApp[app.id];
          var isAct = app.id === activeAppId;
          return (
            '<button type="button" role="tab" aria-selected="' +
            (isAct ? "true" : "false") +
            '" class="sc-app-tab' +
            (isAct ? " active" : "") +
            '" data-select-app="' +
            esc(app.id) +
            '">' +
            '  <span class="sc-app-tab-top">' +
            '    <span class="sc-app-tab-name">' +
            esc(app.name) +
            "</span>" +
            '    <span class="sc-app-tab-badge">' +
            fmtNum(st.earned) +
            " / " +
            fmtNum(st.max) +
            "</span>" +
            "  </span>" +
            '  <span class="sc-app-tab-meta">Перевірено: ' +
            st.ratedItems +
            " із " +
            st.totalItems +
            "</span>" +
            "</button>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function renderAiHandoffDropdown(app) {
    var sparkleSvg =
      '<svg class="sc-ai-trigger-icon" viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">' +
      '<path d="M8 1.2l1.45 4.05L13.5 6.7l-4.05 1.45L8 12.2 6.55 8.15 2.5 6.7l4.05-1.45L8 1.2zm4.3 9.1l.65 1.75 1.75.65-1.75.65-.65 1.75-.65-1.75-1.75-.65 1.75-.65.65-1.75z"/>' +
      "</svg>";

    var chatgptSvg =
      '<svg class="sc-ai-opt-icon sc-ai-icon-chatgpt" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">' +
      '<circle cx="8" cy="8" r="7" fill="#10a37f" fill-opacity="0.12"/>' +
      '<path d="M8 3.6c1.55 0 2.86 1.01 3.31 2.41a3.48 3.48 0 0 1-.82 6.69 3.48 3.48 0 0 1-5.8-.71A3.48 3.48 0 0 1 5.5 5.3a3.47 3.47 0 0 1 2.5-1.7Z" stroke="#0d8c6d" stroke-width="1.25" stroke-linejoin="round"/>' +
      '<circle cx="8" cy="8" r="1.45" fill="#0d8c6d"/>' +
      "</svg>";

    var claudeSvg =
      '<svg class="sc-ai-opt-icon sc-ai-icon-claude" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">' +
      '<circle cx="8" cy="8" r="7" fill="#d97757" fill-opacity="0.14"/>' +
      '<path d="M8 3.2v9.6M3.2 8h9.6M4.6 4.6l6.8 6.8M11.4 4.6l-6.8 6.8" stroke="#c85f3c" stroke-width="1.35" stroke-linecap="round"/>' +
      "</svg>";

    var geminiSvg =
      '<svg class="sc-ai-opt-icon sc-ai-icon-gemini" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">' +
      '<circle cx="8" cy="8" r="7" fill="#2563eb" fill-opacity="0.11"/>' +
      '<path d="M8 2.9c.55 2.65 2.45 4.55 5.1 5.1-2.65.55-4.55 2.45-5.1 5.1-.55-2.65-2.45-4.55-5.1-5.1 2.65-.55 4.55-2.45 5.1-5.1Z" fill="#2563eb"/>' +
      "</svg>";

    var copySvg =
      '<svg class="sc-ai-opt-icon sc-ai-icon-copy" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">' +
      '<rect x="5.5" y="5.5" width="7.5" height="8" rx="1.4" stroke="#475569" stroke-width="1.3"/>' +
      '<path d="M10.5 5.5V4.2A1.2 1.2 0 0 0 9.3 3H4.2A1.2 1.2 0 0 0 3 4.2v6.1a1.2 1.2 0 0 0 1.2 1.2h1.3" stroke="#475569" stroke-width="1.3" stroke-linecap="round"/>' +
      "</svg>";

    return (
      '<div id="sc-ai-dropdown" class="sc-ai-dropdown">' +
      '  <button type="button" id="sc-ai-trigger" class="sc-ai-trigger" aria-haspopup="menu" aria-expanded="false" aria-controls="sc-ai-menu" title="Підготувати промпт із критеріями ' +
      esc(app.name) +
      ' для перевірки у ШІ-чаті">' +
      sparkleSvg +
      '    <span>Перевірити з ШІ</span>' +
      '    <span class="sc-ai-caret" aria-hidden="true">▾</span>' +
      "  </button>" +
      '  <div id="sc-ai-menu" class="sc-ai-menu" role="menu" aria-labelledby="sc-ai-trigger">' +
      '    <button type="button" class="sc-ai-option" role="menuitem" data-ai-provider="chatgpt">' +
      chatgptSvg +
      '      <span class="sc-ai-opt-text">' +
      '        <span class="sc-ai-opt-name">ChatGPT</span>' +
      '        <span class="sc-ai-opt-sub">відкриє і відправить</span>' +
      "      </span>" +
      "    </button>" +
      '    <button type="button" class="sc-ai-option" role="menuitem" data-ai-provider="claude">' +
      claudeSvg +
      '      <span class="sc-ai-opt-text">' +
      '        <span class="sc-ai-opt-name">Claude</span>' +
      '        <span class="sc-ai-opt-sub">заповнить поле чату</span>' +
      "      </span>" +
      "    </button>" +
      '    <button type="button" class="sc-ai-option" role="menuitem" data-ai-provider="gemini">' +
      geminiSvg +
      '      <span class="sc-ai-opt-text">' +
      '        <span class="sc-ai-opt-name">Gemini</span>' +
      '        <span class="sc-ai-opt-sub">скопіює промпт + відкриє чат</span>' +
      "      </span>" +
      "    </button>" +
      '    <div class="sc-ai-divider" role="separator"></div>' +
      '    <button type="button" class="sc-ai-option sc-ai-option-copy" role="menuitem" data-ai-provider="copy">' +
      copySvg +
      '      <span class="sc-ai-opt-text">' +
      '        <span class="sc-ai-opt-name">Скопіювати промпт</span>' +
      "      </span>" +
      "    </button>" +
      "  </div>" +
      "</div>"
    );
  }

  function renderCriteriaPanel(round, app, appStats) {
    var rScores = getRoundScores(round.id);

    var scaleHtml = "";
    if (app.raw_max) {
      scaleHtml =
        '<div class="sc-scale-banner">' +
        '  <span><i class="lni-calculator"></i> ' +
        esc(app.scale_note) +
        "</span>" +
        "  <strong>Сирі бали: " +
        fmtNum(appStats.rawEarned) +
        " / " +
        fmtNum(appStats.rawTotal) +
        " → " +
        fmtNum(appStats.earned) +
        " / " +
        fmtNum(appStats.max) +
        "</strong>" +
        "</div>";
    }

    var filterBtns = [
      { id: "all", label: "Усі (" + appStats.totalItems + ")" },
      { id: "unrated", label: "Не оцінено (" + (appStats.totalItems - appStats.ratedItems) + ")" },
      { id: "lost", label: "Є втрати (" + appStats.lostItems + ")" },
    ]
      .map(function (f) {
        return (
          '<button type="button" class="sc-filter-btn' +
          (ui.filter === f.id ? " active" : "") +
          '" data-set-filter="' +
          f.id +
          '">' +
          esc(f.label) +
          "</button>"
        );
      })
      .join("");

    var groupsHtml = "";
    var runningNum = 0;
    var shownItems = 0;

    app.groups.forEach(function (g) {
      var gEarned = 0;
      var gMax = 0;
      var visibleRows = [];

      g.items.forEach(function (it) {
        runningNum++;
        gMax += it.max;
        var hasVal = Object.prototype.hasOwnProperty.call(rScores, it.id);
        var val = hasVal ? Number(rScores[it.id]) : null;
        if (hasVal) gEarned += val;

        var show = true;
        if (ui.filter === "unrated" && hasVal) show = false;
        if (ui.filter === "lost" && (!hasVal || val >= it.max - 1e-6)) show = false;

        if (!show) return;
        shownItems++;

        var stateCls = "";
        if (hasVal) {
          if (val >= it.max - 1e-6) stateCls = " state-full";
          else if (val <= 1e-6) stateCls = " state-zero";
          else stateCls = " state-partial";
        }
        var tipOpen = ui.allTipsOpen || !!ui.openTips[it.id];

        var stepBtns = it.steps
          .map(function (sv) {
            var isSel = hasVal && Math.abs(val - sv) < 1e-6;
            var selCls = "";
            if (isSel) {
              if (sv >= it.max - 1e-6) selCls = " selected-full";
              else if (sv <= 1e-6) selCls = " selected-zero";
              else selCls = " selected-partial";
            }
            return (
              '<button type="button" class="sc-pt-btn' +
              selCls +
              '" data-item-id="' +
              esc(it.id) +
              '" data-score-val="' +
              sv +
              '" title="Поставити ' +
              fmtNum(sv) +
              ' балів">' +
              fmtNum(sv) +
              "</button>"
            );
          })
          .join("");

        var ytHtml = it.video_url
          ? '<a class="sc-yt-ts" href="' +
            esc(it.video_url) +
            '" target="_blank" rel="noopener">▶ ' +
            esc(it.video_time || "Відео") +
            "</a>"
          : "";

        visibleRows.push(
          '<div class="sc-item' +
            stateCls +
            (tipOpen ? " tip-open" : "") +
            '" data-row-item="' +
            esc(it.id) +
            '">' +
            '  <div class="sc-item-main">' +
            '    <div class="sc-item-info">' +
            '      <div class="sc-item-text-line">' +
            '        <span class="sc-item-num">' +
            runningNum +
            ".</span>" +
            esc(it.text) +
            "      </div>" +
            '      <div class="sc-item-subactions">' +
            '        <button type="button" class="sc-tip-toggle" data-toggle-tip="' +
            esc(it.id) +
            '">' +
            '          <i class="lni-bulb"></i> ' +
            (tipOpen ? "Сховати підказку" : "Як перевірити себе") +
            "        </button>" +
            ytHtml +
            "      </div>" +
            '      <div class="sc-tip-box">' +
            esc(it.check_tip) +
            "</div>" +
            "    </div>" +
            '    <div class="sc-score-btns" role="group" aria-label="Оцінка критерію">' +
            stepBtns +
            "    </div>" +
            "  </div>" +
            "</div>"
        );
      });

      if (visibleRows.length) {
        groupsHtml +=
          '<div class="sc-group">' +
          '  <div class="sc-group-header">' +
          '    <h6 class="sc-group-title">' +
          esc(g.title) +
          "</h6>" +
          '    <span class="sc-group-score">' +
          fmtNum(gEarned) +
          " / " +
          fmtNum(gMax) +
          "</span>" +
          "  </div>" +
          visibleRows.join("") +
          "</div>";
      }
    });

    if (!shownItems) {
      groupsHtml =
        '<div class="sc-empty-filter">' +
        (ui.filter === "unrated"
          ? "Усі критерії цього додатка вже оцінено!"
          : "Немає критеріїв із втраченими балами — чудовий результат!") +
        "</div>";
    }

    return (
      '<div class="sc-app-panel">' +
      '  <div class="sc-app-panel-head">' +
      '    <div class="sc-app-title-row">' +
      '      <h4 class="sc-app-title">' +
      esc(app.name) +
      ": " +
      esc(app.task_title) +
      "</h4>" +
      '      <span class="sc-file-pill"><i class="lni-files"></i> ' +
      esc(app.output_file) +
      "</span>" +
      "    </div>" +
      scaleHtml +
      '    <div class="sc-app-toolbar">' +
      '      <div class="sc-filter-group">' +
      filterBtns +
      "</div>" +
      '      <div class="sc-app-quick-actions">' +
      '        <button type="button" class="sc-ghost-action" id="sc-toggle-all-tips">' +
      (ui.allTipsOpen ? "Згорнути підказки" : "Усі підказки") +
      "</button>" +
      '        <button type="button" class="sc-ghost-action" id="sc-mark-app-max">Усі макс.</button>' +
      '        <button type="button" class="sc-ghost-action" id="sc-clear-app">Очистити</button>' +
      renderAiHandoffDropdown(app) +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="sc-criteria-body">' +
      groupsHtml +
      "  </div>" +
      "</div>"
    );
  }

  function renderSummaryPanel(round, stats, activeAppId, snap) {
    var levelText = "Почніть оцінювання";
    var levelCls = "";
    if (stats.ratedItems > 0) {
      if (stats.pct >= 85) {
        levelText = "Олімпійський рівень";
        levelCls = "high";
      } else if (stats.pct >= 65) {
        levelText = "Сильний результат";
        levelCls = "high";
      } else if (stats.pct >= 40) {
        levelText = "Хороша база";
        levelCls = "mid";
      } else {
        levelText = "Потрібна практика";
        levelCls = "low";
      }
    }

    var breakdownHtml = round.apps
      .map(function (app) {
        var st = stats.perApp[app.id];
        var barCls =
          st.ratedItems === 0 ? "" : st.pct >= 75 ? "high" : st.pct >= 45 ? "mid" : "low";
        return (
          '<button type="button" class="sc-breakdown-row' +
          (app.id === activeAppId ? " active" : "") +
          '" data-select-app="' +
          esc(app.id) +
          '">' +
          '  <span class="sc-breakdown-head">' +
          '    <span class="sc-breakdown-name">' +
          esc(app.name) +
          "</span>" +
          '    <span class="sc-breakdown-val">' +
          fmtNum(st.earned) +
          " / " +
          fmtNum(st.max) +
          "</span>" +
          "  </span>" +
          '  <span class="sc-mini-bar"><span class="sc-mini-bar-fill ' +
          barCls +
          '" style="width:' +
          Math.min(100, st.pct) +
          '%"></span></span>' +
          "</button>"
        );
      })
      .join("");

    // Show a single quiet recommendation ONLY after the student has scored criteria and lost points
    var weakestApp = null;
    if (stats.ratedItems > 0) {
      round.apps.forEach(function (app) {
        var st = stats.perApp[app.id];
        if (st.ratedItems === 0 || st.lostItems === 0 || st.lostOnRated <= 1e-6) return;
        if (!weakestApp) {
          weakestApp = { app: app, st: st };
          return;
        }
        if (
          st.lostOnRated > weakestApp.st.lostOnRated + 0.05 ||
          (Math.abs(st.lostOnRated - weakestApp.st.lostOnRated) <= 0.05 &&
            st.pct < weakestApp.st.pct)
        ) {
          weakestApp = { app: app, st: st };
        }
      });
    }

    var weakHtml = "";
    if (weakestApp) {
      var wApp = weakestApp.app;
      var wSt = weakestApp.st;
      weakHtml =
        '<div class="sc-weak-rec">' +
        '  <span class="sc-weak-rec-label">Втрати у ' +
        esc(wApp.name) +
        " (−" +
        fmtNum(wSt.lostOnRated) +
        " б.):</span> " +
        '  <a class="sc-weak-rec-link" href="' +
        esc(courseHref(wApp.course_url)) +
        '">' +
        esc(wApp.course_label) +
        " →</a>" +
        "</div>";
    }

    var timeLineHtml = snap.started
      ? '<div class="sc-summary-time"><i class="lni-timer"></i> Час виконання: <strong>' +
        fmtTime(snap.elapsedSec) +
        "</strong></div>"
      : "";

    return (
      '<div class="sc-summary-sticky">' +
      '  <div class="sc-summary-card">' +
      '    <div class="sc-summary-top">' +
      '      <div class="sc-label">Результат туру</div>' +
      '      <div class="sc-total-score">' +
      fmtNum(stats.earned) +
      ' <span class="sc-total-max">/ ' +
      fmtNum(stats.max) +
      "</span></div>" +
      '      <div class="sc-total-pct-row">' +
      "        <strong>" +
      fmtNum(stats.pct) +
      "%</strong>" +
      '        <span class="sc-level-badge ' +
      levelCls +
      '">' +
      esc(levelText) +
      "</span>" +
      "      </div>" +
      '      <div class="sc-rated-count">Перевірено ' +
      stats.ratedItems +
      " із " +
      stats.totalItems +
      "</div>" +
      timeLineHtml +
      '      <div class="sc-total-progress"><div class="sc-total-progress-fill" style="width:' +
      Math.min(100, stats.pct) +
      '%"></div></div>' +
      "    </div>" +
      '    <div class="sc-breakdown-list">' +
      breakdownHtml +
      "</div>" +
      weakHtml +
      '    <div class="sc-summary-actions">' +
      '      <button type="button" id="sc-copy-report" class="sc-btn sc-btn-primary"><i class="lni-clipboard"></i> Скопіювати звіт</button>' +
      '      <button type="button" id="sc-reset-round" class="sc-reset-link">Скинути бали</button>' +
      "    </div>" +
      "  </div>" +
      "</div>"
    );
  }

  function renderCheckView(round, activeApp, stats, snap) {
    return (
      '<div class="sc-check-view" data-mode-view="check">' +
      renderCheckHeaderAndMaterials(round, stats, snap) +
      '  <div class="row">' +
      '    <div class="col-lg-8">' +
      renderAppTabs(round, stats, activeApp.id) +
      renderCriteriaPanel(round, activeApp, stats.perApp[activeApp.id]) +
      "    </div>" +
      '    <div class="col-lg-4">' +
      renderSummaryPanel(round, stats, activeApp.id, snap) +
      "    </div>" +
      "  </div>" +
      "</div>"
    );
  }

  function buildTextReport(round, stats, snap) {
    var lines = [];
    lines.push("Самоперевірка it:olymp — " + round.title);
    lines.push(
      "Загальний бал: " +
        fmtNum(stats.earned) +
        " / " +
        fmtNum(stats.max) +
        " (" +
        fmtNum(stats.pct) +
        "%)"
    );
    lines.push("Перевірено критеріїв: " + stats.ratedItems + " / " + stats.totalItems);
    if (snap && snap.started) {
      lines.push("Витрачений час виконання: " + fmtTime(snap.elapsedSec));
    }
    lines.push("");
    lines.push("Результати за додатками:");
    var rScores = getRoundScores(round.id);
    var lostNotes = [];

    round.apps.forEach(function (app) {
      var st = stats.perApp[app.id];
      var extra = app.raw_max
        ? " [сирих: " + fmtNum(st.rawEarned) + "/" + fmtNum(st.rawTotal) + "]"
        : "";
      lines.push(
        "- " +
          app.name +
          ": " +
          fmtNum(st.earned) +
          " / " +
          fmtNum(st.max) +
          " (" +
          fmtNum(st.pct) +
          "%)" +
          extra
      );
      app.groups.forEach(function (g) {
        g.items.forEach(function (it) {
          if (Object.prototype.hasOwnProperty.call(rScores, it.id)) {
            var v = Number(rScores[it.id]);
            if (v < it.max - 1e-6) {
              lostNotes.push(
                "  • [" +
                  app.name +
                  "] " +
                  it.text +
                  " (" +
                  fmtNum(v) +
                  "/" +
                  fmtNum(it.max) +
                  ")"
              );
            }
          }
        });
      });
    });

    var chkMap = getRoundChecklist(round.id);
    var chkDone = CHECKLIST.filter(function (c) {
      return !!chkMap[c.id];
    }).length;
    lines.push("");
    lines.push("Чекліст перед здачею: " + chkDone + " / " + CHECKLIST.length);

    if (lostNotes.length) {
      lines.push("");
      lines.push("Пункти з втраченими балами (що доопрацювати):");
      lines = lines.concat(lostNotes.slice(0, 25));
      if (lostNotes.length > 25) {
        lines.push("  … та ще " + (lostNotes.length - 25) + " пунктів.");
      }
    }

    lines.push("");
    lines.push("https://itolymp.com/selfcheck/?round=" + round.id);
    return lines.join("\n");
  }

  var AI_MAX_URL_LEN = 5500;
  var AI_ROLE_TEXT =
    "Ти — член журі Всеукраїнської олімпіади з інформаційних технологій (ОІТ). Допоможи перевірити мою роботу за офіційними критеріями.";
  var AI_ATTACH_INSTRUCTION =
    "Я прикріплю свій файл роботи у цьому чаті. Якщо я ще не додав файл у цьому повідомленні — не оцінюй роботу навмання, а просто коротко підтвердь, що критерії прийнято, і попроси мене прикріпити файл. Після отримання файлу оціни кожен критерій окремо (бал / макс, що зроблено правильно, що виправити) і підрахуй підсумковий бал.";

  function buildAiPromptHeader(round, app) {
    var lines = [AI_ROLE_TEXT, ""];
    lines.push("Тур: " + round.title);
    var appLine = "Додаток: " + app.name;
    if (app.task_title) {
      appLine += " — " + app.task_title;
    }
    lines.push(appLine);
    if (app.output_file) {
      lines.push("Файл роботи: " + app.output_file);
    }
    var scoreLine = "Максимальний бал: " + fmtNum(app.max_points) + " б.";
    if (app.raw_max) {
      scoreLine +=
        " (сирі бали: " +
        fmtNum(app.raw_max) +
        " → " +
        fmtNum(app.max_points) +
        " б.)";
    }
    lines.push(scoreLine);
    if (round.links && round.links.tasks_url) {
      lines.push("Умови завдань: " + round.links.tasks_url);
    }
    return lines.join("\n");
  }

  function buildAiFullPrompt(round, app) {
    var header = buildAiPromptHeader(round, app);
    var criteriaLines = ["Офіційні критерії журі:"];
    var num = 0;
    app.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        num++;
        criteriaLines.push(
          num +
            ". [" +
            g.title +
            "] " +
            it.text +
            " (макс. " +
            fmtNum(it.max) +
            " б.)"
        );
      });
    });
    return header + "\n\n" + criteriaLines.join("\n") + "\n\n" + AI_ATTACH_INSTRUCTION;
  }

  function buildAiUrlPrompt(round, app, baseUrl) {
    var full = buildAiFullPrompt(round, app);
    if (baseUrl.length + encodeURIComponent(full).length <= AI_MAX_URL_LEN) {
      return full;
    }

    var header = buildAiPromptHeader(round, app);
    var flatItems = [];
    var idx = 0;
    app.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        idx++;
        flatItems.push({
          num: idx,
          group: g.title,
          text: it.text,
          max: it.max,
        });
      });
    });

    function compose(critLines, footerNote) {
      var body = "Критерії:\n" + critLines.join("\n");
      if (footerNote) {
        body += "\n" + footerNote;
      }
      return header + "\n\n" + body + "\n\n" + AI_ATTACH_INSTRUCTION;
    }

    function fits(candidate) {
      return baseUrl.length + encodeURIComponent(candidate).length <= AI_MAX_URL_LEN;
    }

    // Attempt 1: grouped compact without repeating group title on every line
    var groupedLines = [];
    var lastGroup = null;
    flatItems.forEach(function (item) {
      if (item.group !== lastGroup) {
        groupedLines.push("[" + item.group + "]");
        lastGroup = item.group;
      }
      groupedLines.push(item.num + ". " + item.text + " (" + fmtNum(item.max) + " б.)");
    });
    var groupedCand = compose(groupedLines, "");
    if (fits(groupedCand)) {
      return groupedCand;
    }

    // Attempt 2: progressive compact list (full text first, then gently trimmed if too few fit)
    var clipModes = [null, 90, 60];
    var total = flatItems.length;
    var bestPrompt = null;
    var bestCount = -1;

    for (var m = 0; m < clipModes.length; m++) {
      var clipLen = clipModes[m];
      var built = [];
      var included = 0;

      for (var i = 0; i < total; i++) {
        var it = flatItems[i];
        var txt = it.text;
        if (clipLen && txt.length > clipLen) {
          txt = txt.slice(0, clipLen - 1).replace(/\s+$/, "") + "…";
        }
        var line = it.num + ". " + txt + " (" + fmtNum(it.max) + " б.)";
        var rem = total - (included + 1);
        var note =
          rem > 0
            ? "… (+ще " + rem + " із " + total + " критеріїв — повний список у буфері, Ctrl+V)"
            : "";
        var trial = built.concat([line]);
        if (fits(compose(trial, note))) {
          built.push(line);
          included++;
        } else {
          break;
        }
      }

      if (included > bestCount) {
        var finalRem = total - included;
        var finalNote =
          finalRem > 0
            ? "… (+ще " + finalRem + " із " + total + " критеріїв — повний список у буфері, Ctrl+V)"
            : "";
        bestPrompt = compose(built, finalNote);
        bestCount = included;
      }
      if (included >= Math.min(total, 5)) {
        return bestPrompt;
      }
    }

    if (bestPrompt && fits(bestPrompt)) {
      return bestPrompt;
    }

    // Final hard guard so URL never exceeds AI_MAX_URL_LEN
    var minimal =
      header +
      "\n\nПовний список критеріїв (" +
      total +
      " шт.) скопійовано в буфер обміну.\n\n" +
      AI_ATTACH_INSTRUCTION;
    if (fits(minimal)) {
      return minimal;
    }
    var trimmed = minimal;
    while (trimmed.length > 40 && !fits(trimmed)) {
      trimmed = trimmed.slice(0, Math.floor(trimmed.length * 0.85));
    }
    return trimmed;
  }

  function copyToClipboard(text, opts) {
    var options = typeof opts === "string" ? { successMsg: opts } : opts || {};
    var successMsg = options.successMsg || "Звіт скопійовано в буфер обміну!";
    var silent = !!options.silent;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () {
          if (!silent) showToast(successMsg);
        },
        function () {
          fallbackCopy(text, { successMsg: successMsg, silent: silent });
        }
      );
    } else {
      fallbackCopy(text, { successMsg: successMsg, silent: silent });
    }
  }

  function fallbackCopy(text, opts) {
    var options = typeof opts === "string" ? { successMsg: opts } : opts || {};
    var successMsg = options.successMsg || "Звіт скопійовано в буфер обміну!";
    var silent = !!options.silent;

    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand("copy");
      if (!silent) showToast(successMsg);
    } catch (e) {
      if (!silent) showToast("Не вдалося скопіювати автоматично.");
    }
    document.body.removeChild(ta);
  }

  function setAiMenuOpen(isOpen, opts) {
    var options = opts || {};
    ui.aiMenuOpen = !!isOpen;
    var dropdown = document.getElementById("sc-ai-dropdown");
    var trigger = document.getElementById("sc-ai-trigger");
    var menu = document.getElementById("sc-ai-menu");
    if (!dropdown || !trigger || !menu) {
      ui.aiMenuOpen = false;
      return;
    }

    dropdown.classList.toggle("open", ui.aiMenuOpen);
    trigger.setAttribute("aria-expanded", ui.aiMenuOpen ? "true" : "false");

    if (ui.aiMenuOpen) {
      menu.classList.remove("align-left");
      if (window.innerWidth > 575) {
        var rect = menu.getBoundingClientRect();
        if (rect.left < 12) {
          menu.classList.add("align-left");
        }
      }
      if (options.focusItem) {
        var items = menu.querySelectorAll('[role="menuitem"]');
        if (items.length) {
          var target =
            options.focusItem === "last" ? items[items.length - 1] : items[0];
          target.focus();
        }
      }
    } else if (options.returnFocus) {
      trigger.focus();
    }
  }

  function handleAiHandoff(provider, round, app) {
    var fullPrompt = buildAiFullPrompt(round, app);
    setAiMenuOpen(false);

    if (provider === "copy") {
      copyToClipboard(fullPrompt, {
        successMsg: "Промпт для ШІ скопійовано в буфер",
      });
      return;
    }

    // Always copy the full unabridged prompt to clipboard first
    copyToClipboard(fullPrompt, { silent: true });

    if (provider === "chatgpt") {
      var chatgptBase = "https://chatgpt.com/?q=";
      var chatgptPrompt = buildAiUrlPrompt(round, app, chatgptBase);
      window.open(chatgptBase + encodeURIComponent(chatgptPrompt), "_blank", "noopener");
      showToast("Відкрито ChatGPT із промптом (також скопійовано в буфер)");
      return;
    }

    if (provider === "claude") {
      var claudeBase = "https://claude.ai/new?q=";
      var claudePrompt = buildAiUrlPrompt(round, app, claudeBase);
      window.open(claudeBase + encodeURIComponent(claudePrompt), "_blank", "noopener");
      showToast("Відкрито Claude із заповненим промптом — натисніть Enter");
      return;
    }

    if (provider === "gemini") {
      window.open("https://gemini.google.com/app", "_blank", "noopener");
      showToast("Промпт скопійовано — вставте в Gemini (Ctrl+V / ⌘V)");
    }
  }

  function render() {
    ui.aiMenuOpen = false;
    var round = getRound();
    var mode = getRoundMode(round.id);
    var activeAppId = getActiveAppId(round);
    var activeApp =
      round.apps.filter(function (a) {
        return a.id === activeAppId;
      })[0] || round.apps[0];
    var stats = computeRoundStats(round);
    var snap = getTimerSnapshot(round);

    appRoot.setAttribute("data-active-mode", mode);
    appRoot.setAttribute("data-active-round", round.id);

    appRoot.innerHTML =
      renderModeStepper(round, mode, stats, snap) +
      (mode === "check"
        ? renderCheckView(round, activeApp, stats, snap)
        : renderSolveView(round, stats, snap));

    bindEvents(round, activeApp, stats);
  }

  function bindEvents(round, activeApp, stats) {
    // Top segmented mode switcher
    appRoot.querySelectorAll("[data-set-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var targetMode = btn.getAttribute("data-set-mode");
        var currentMode = getRoundMode(round.id);
        if (targetMode === currentMode) return;
        if (targetMode === "check") {
          enterCheckMode(round, false);
        } else {
          enterSolveMode(round, false);
        }
      });
    });

    // Mode 1: Round picker, random tour, timer, checklist, go-to-check CTA
    var sel = document.getElementById("sc-round-select");
    if (sel) {
      sel.addEventListener("change", function () {
        switchRound(sel.value);
      });
    }

    var rndBtn = document.getElementById("sc-random-btn");
    if (rndBtn) {
      rndBtn.addEventListener("click", function () {
        var candidates = ROUNDS.filter(function (r) {
          return r.id !== round.id;
        });
        var pool = candidates.length ? candidates : ROUNDS;
        var chosen = pool[Math.floor(Math.random() * pool.length)];
        switchRound(chosen.id);
        showToast("Обрано тур: " + chosen.short_title);
      });
    }

    appRoot.querySelectorAll("[data-timer-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var sec = parseInt(btn.getAttribute("data-timer-preset"), 10);
        state.timerByRound[round.id] = {
          durationSec: sec,
          remainingSec: sec,
          running: false,
          endAtMs: null,
          started: false,
          elapsedSec: 0,
        };
        saveState();
        render();
      });
    });

    var startBtn = document.getElementById("sc-timer-start-btn");
    if (startBtn) {
      startBtn.addEventListener("click", function () {
        var t = getRoundTimer(round);
        if (t.running) {
          pauseRoundTimer(round);
        } else {
          if (t.remainingSec <= 0) {
            t.remainingSec = t.durationSec;
            t.elapsedSec = 0;
          }
          t.started = true;
          t.running = true;
          t.endAtMs = Date.now() + t.remainingSec * 1000;
          saveState();
        }
        render();
      });
    }

    var resetTimerBtn = document.getElementById("sc-timer-reset-btn");
    if (resetTimerBtn) {
      resetTimerBtn.addEventListener("click", function () {
        var t = getRoundTimer(round);
        t.remainingSec = t.durationSec;
        t.elapsedSec = 0;
        t.running = false;
        t.endAtMs = null;
        t.started = false;
        saveState();
        render();
      });
    }

    var chkDetails = document.getElementById("sc-checklist-details");
    if (chkDetails) {
      chkDetails.addEventListener("toggle", function () {
        ui.checklistOpen = chkDetails.open;
      });
    }

    appRoot.querySelectorAll("[data-chk-id]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        var map = getRoundChecklist(round.id);
        map[cb.getAttribute("data-chk-id")] = cb.checked;
        saveState();
        render();
      });
    });

    var goCheckBtn = document.getElementById("sc-go-check-btn");
    if (goCheckBtn) {
      goCheckBtn.addEventListener("click", function () {
        enterCheckMode(round, true);
      });
    }

    // Mode 2: App tabs, filters, tips, AI handoff dropdown, criteria scoring, summary actions
    appRoot.querySelectorAll("[data-select-app]").forEach(function (el) {
      el.addEventListener("click", function () {
        state.activeAppByRound[round.id] = el.getAttribute("data-select-app");
        ui.filter = "all";
        saveState();
        render();
      });
    });

    appRoot.querySelectorAll("[data-set-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        ui.filter = btn.getAttribute("data-set-filter");
        render();
      });
    });

    appRoot.querySelectorAll("[data-toggle-tip]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-toggle-tip");
        if (ui.allTipsOpen) {
          ui.allTipsOpen = false;
          ui.openTips = {};
        } else {
          ui.openTips[id] = !ui.openTips[id];
        }
        render();
      });
    });

    var toggleAllTips = document.getElementById("sc-toggle-all-tips");
    if (toggleAllTips) {
      toggleAllTips.addEventListener("click", function () {
        ui.allTipsOpen = !ui.allTipsOpen;
        if (!ui.allTipsOpen) ui.openTips = {};
        render();
      });
    }

    var markMaxBtn = document.getElementById("sc-mark-app-max");
    if (markMaxBtn) {
      markMaxBtn.addEventListener("click", function () {
        var rScores = getRoundScores(round.id);
        activeApp.groups.forEach(function (g) {
          g.items.forEach(function (it) {
            rScores[it.id] = it.max;
          });
        });
        saveState();
        render();
        showToast("Усі критерії " + activeApp.name + " позначено на максимум.");
      });
    }

    var clearAppBtn = document.getElementById("sc-clear-app");
    if (clearAppBtn) {
      clearAppBtn.addEventListener("click", function () {
        var rScores = getRoundScores(round.id);
        activeApp.groups.forEach(function (g) {
          g.items.forEach(function (it) {
            delete rScores[it.id];
          });
        });
        saveState();
        render();
        showToast("Бали для " + activeApp.name + " очищено.");
      });
    }

    var aiTrigger = document.getElementById("sc-ai-trigger");
    var aiMenu = document.getElementById("sc-ai-menu");
    if (aiTrigger && aiMenu) {
      aiTrigger.addEventListener("click", function (e) {
        e.stopPropagation();
        setAiMenuOpen(!ui.aiMenuOpen);
      });

      aiTrigger.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setAiMenuOpen(true, { focusItem: "first" });
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          setAiMenuOpen(true, { focusItem: "last" });
        }
      });

      aiMenu.addEventListener("keydown", function (e) {
        var items = Array.prototype.slice.call(
          aiMenu.querySelectorAll('[role="menuitem"]')
        );
        if (!items.length) return;
        var cur = items.indexOf(document.activeElement);
        if (e.key === "ArrowDown") {
          e.preventDefault();
          items[(cur + 1) % items.length].focus();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          items[(cur - 1 + items.length) % items.length].focus();
        } else if (e.key === "Home") {
          e.preventDefault();
          items[0].focus();
        } else if (e.key === "End") {
          e.preventDefault();
          items[items.length - 1].focus();
        } else if (e.key === "Escape") {
          e.preventDefault();
          setAiMenuOpen(false, { returnFocus: true });
        } else if (e.key === "Tab") {
          setAiMenuOpen(false);
        }
      });

      aiMenu.querySelectorAll("[data-ai-provider]").forEach(function (optBtn) {
        optBtn.addEventListener("click", function (e) {
          e.stopPropagation();
          var provider = optBtn.getAttribute("data-ai-provider");
          handleAiHandoff(provider, round, activeApp);
        });
      });
    }

    appRoot.querySelectorAll("[data-item-id][data-score-val]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.getAttribute("data-item-id");
        var val = parseFloat(btn.getAttribute("data-score-val"));
        var rScores = getRoundScores(round.id);
        if (
          Object.prototype.hasOwnProperty.call(rScores, id) &&
          Math.abs(Number(rScores[id]) - val) < 1e-6
        ) {
          delete rScores[id];
        } else {
          rScores[id] = val;
        }
        saveState();
        render();
      });
    });

    var copyBtn = document.getElementById("sc-copy-report");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        copyToClipboard(buildTextReport(round, stats, getTimerSnapshot(round)));
      });
    }

    var resetRoundBtn = document.getElementById("sc-reset-round");
    if (resetRoundBtn) {
      resetRoundBtn.addEventListener("click", function () {
        if (
          !window.confirm(
            "Скинути всі виставлені бали для туру «" + round.short_title + "»?"
          )
        ) {
          return;
        }
        state.scores[round.id] = {};
        saveState();
        render();
        showToast("Бали туру скинуто.");
      });
    }
  }

  // Global close handlers for AI handoff popover (registered once)
  document.addEventListener("click", function (e) {
    if (!ui.aiMenuOpen) return;
    var dropdown = document.getElementById("sc-ai-dropdown");
    if (dropdown && !dropdown.contains(e.target)) {
      setAiMenuOpen(false);
    }
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && ui.aiMenuOpen) {
      setAiMenuOpen(false, { returnFocus: true });
    }
  });

  render();
})();
