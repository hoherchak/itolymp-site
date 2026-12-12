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

  var APP_ROLES = {
    excel: "Електронні таблиці",
    word: "Текстовий процесор",
    powerpoint: "Презентації",
    access: "Бази даних",
  };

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
    var totalItems = 0;
    var ratedItems = 0;
    var lostItems = 0;

    app.groups.forEach(function (g) {
      g.items.forEach(function (it) {
        totalItems++;
        rawTotal += it.max;
        if (Object.prototype.hasOwnProperty.call(rScores, it.id)) {
          ratedItems++;
          var v = Number(rScores[it.id]);
          rawEarned += v;
          if (v < it.max - 1e-6) lostItems++;
        }
      });
    });

    var scale = app.raw_max ? app.max_points / app.raw_max : 1;
    var scaledEarned = Math.round(rawEarned * scale * 100) / 100;
    if (scaledEarned > app.max_points) scaledEarned = app.max_points;
    var pct = app.max_points > 0 ? (scaledEarned / app.max_points) * 100 : 0;

    return {
      rawEarned: Math.round(rawEarned * 100) / 100,
      rawTotal: Math.round(rawTotal * 100) / 100,
      earned: scaledEarned,
      max: app.max_points,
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
        return { cls: "warning", label: "Залишилось < 15 хв" };
      }
      return { cls: "running", label: "Йде відлік" };
    }
    if (snap.started) {
      return { cls: "paused", label: "На паузі" };
    }
    return { cls: "", label: "Готовий" };
  }

  function updateTimerDisplayOnly(round) {
    var snap = getTimerSnapshot(round);
    var dur = snap.durationSec || 1;
    var pct = Math.max(0, Math.min(100, (snap.remainingSec / dur) * 100));
    var status = getTimerStatusMeta(snap);

    var statusPill = document.getElementById("sc-timer-status");
    if (statusPill) {
      statusPill.textContent = status.label;
      statusPill.className = "sc-drawer-pill" + (status.cls ? " " + status.cls : "");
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
      elapsedEl.textContent = snap.started
        ? "Витрачено часу: " + fmtTime(snap.elapsedSec)
        : "Оберіть тривалість і натисніть «Старт»";
    }
    var fill = document.getElementById("sc-timer-bar-fill");
    if (fill) {
      fill.style.width = pct.toFixed(1) + "%";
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
    var solveSub = snap.running
      ? "Таймер іде · залишилось " + fmtTime(snap.remainingSec)
      : snap.started
      ? "Умови та таймер · витрачено " + fmtTime(snap.elapsedSec)
      : "Умови, таймер і чекліст без спойлерів";

    var checkSub =
      stats.ratedItems > 0
        ? "Оцінено: " + fmtNum(stats.earned) + " / " + fmtNum(stats.max) + " б."
        : "Авторські розв'язки, відео та критерії";

    return (
      '<div class="sc-mode-stepper" role="tablist" aria-label="Режим роботи">' +
      '  <button type="button" role="tab" id="sc-mode-btn-solve" class="sc-mode-step' +
      (mode === "solve" ? " active" : "") +
      '" data-set-mode="solve" aria-selected="' +
      (mode === "solve" ? "true" : "false") +
      '">' +
      '    <span class="sc-mode-num">1</span>' +
      '    <span class="sc-mode-text">' +
      '      <span class="sc-mode-title">Виконання туру</span>' +
      '      <span class="sc-mode-sub">' +
      esc(solveSub) +
      "</span>" +
      "    </span>" +
      "  </button>" +
      '  <span class="sc-mode-arrow" aria-hidden="true"><i class="lni-arrow-right"></i></span>' +
      '  <button type="button" role="tab" id="sc-mode-btn-check" class="sc-mode-step' +
      (mode === "check" ? " active" : "") +
      '" data-set-mode="check" aria-selected="' +
      (mode === "check" ? "true" : "false") +
      '">' +
      '    <span class="sc-mode-num">2</span>' +
      '    <span class="sc-mode-text">' +
      '      <span class="sc-mode-title">Самоперевірка</span>' +
      '      <span class="sc-mode-sub">' +
      esc(checkSub) +
      "</span>" +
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

    var pillsHtml = ROUNDS.map(function (r) {
      return (
        '<button type="button" class="sc-round-pill' +
        (r.id === round.id ? " active" : "") +
        '" data-pick-round="' +
        esc(r.id) +
        '">' +
        esc(r.short_title) +
        "</button>"
      );
    }).join("");

    // 4-task overview: app names + max points ONLY (zero criteria spoilers!)
    var tasksGridHtml = round.apps
      .map(function (app, idx) {
        var role = APP_ROLES[app.id] || "Олімпіадне завдання";
        return (
          '<div class="sc-task-tile">' +
          '  <div class="sc-task-tile-top">' +
          '    <span class="sc-task-idx">Завдання ' + (idx + 1) + "</span>" +
          '    <span class="sc-task-pts">макс. ' + fmtNum(app.max_points) + " б.</span>" +
          "  </div>" +
          '  <div class="sc-task-app-name">' + esc(app.name) + "</div>" +
          '  <div class="sc-task-app-role">' + esc(role) + "</div>" +
          "</div>"
        );
      })
      .join("");

    // Built-in timer card (prominent, always visible)
    var dur = snap.durationSec || 1;
    var pct = Math.max(0, Math.min(100, (snap.remainingSec / dur) * 100));
    var status = getTimerStatusMeta(snap);

    var presets = [
      { sec: 3 * 3600, label: "3 год" },
      { sec: 4 * 3600, label: "4 год (повний тур)" },
      { sec: 1 * 3600, label: "1 год" },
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

    // Compact 5-item pre-submission checklist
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
        "    <span>" +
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
      '  <div class="sc-card sc-solve-card">' +
      '    <div class="sc-round-header">' +
      '      <div class="sc-round-selector-wrap">' +
      '        <label class="sc-label" for="sc-round-select">Оберіть тренувальний тур</label>' +
      '        <div class="sc-round-controls-row">' +
      '          <select id="sc-round-select" class="sc-round-select">' +
      optionsHtml +
      "          </select>" +
      '          <button type="button" id="sc-random-btn" class="sc-random-btn"><i class="lni-shuffle"></i> Випадковий тур</button>' +
      "        </div>" +
      '        <div class="sc-round-pills">' +
      pillsHtml +
      "        </div>" +
      "      </div>" +
      "    </div>" +
      '    <div class="sc-solve-round-body">' +
      '      <h4 class="sc-solve-round-title">' +
      esc(round.title) +
      "</h4>" +
      '      <div class="sc-round-meta">' +
      '        <span class="sc-meta-chip accent"><i class="lni-cup"></i> ' +
      esc(round.year) +
      " · " +
      esc(round.stage) +
      "</span>" +
      '        <span class="sc-meta-chip">' +
      esc(round.region) +
      "</span>" +
      '        <span class="sc-meta-chip">Тема: «' +
      esc(round.theme) +
      "»</span>" +
      '        <span class="sc-meta-chip accent">Максимум: ' +
      fmtNum(stats.max) +
      " балів</span>" +
      '        <span class="sc-meta-chip">Рекомендований час: ' +
      esc(round.recommended_hours) +
      " год</span>" +
      "      </div>" +
      '      <div class="sc-label sc-tasks-heading">Склад туру (4 завдання)</div>' +
      '      <div class="sc-tasks-grid">' +
      tasksGridHtml +
      "      </div>" +
      '      <div class="sc-solve-download-bar">' +
      '        <a id="sc-download-tasks-btn" class="sc-btn sc-btn-primary sc-btn-download" href="' +
      esc(round.links.tasks_url) +
      '" target="_blank" rel="noopener"><i class="lni-download"></i> Завантажити завдання (умови)</a>' +
      '        <span class="sc-spoiler-note"><i class="lni-lock"></i> Лише умови — авторські розв\'язки, критерії та відео приховані до переходу в самоперевірку</span>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="sc-solve-workspace">' +
      '    <div class="sc-card sc-timer-card">' +
      '      <div class="sc-panel-head-row">' +
      '        <div class="sc-drawer-title-group">' +
      '          <span class="sc-drawer-icon"><i class="lni-timer"></i></span>' +
      '          <span><span class="sc-drawer-title">Таймер олімпіади</span><span class="sc-drawer-sub">Автоматично зберігається у браузері</span></span>' +
      "        </div>" +
      '        <span id="sc-timer-status" class="sc-drawer-pill' +
      (status.cls ? " " + status.cls : "") +
      '">' +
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
      '      <div id="sc-timer-elapsed-live" class="sc-timer-elapsed-live">' +
      (snap.started
        ? "Витрачено часу: " + fmtTime(snap.elapsedSec)
        : "Оберіть тривалість і натисніть «Старт»") +
      "</div>" +
      '      <div class="sc-timer-bar"><div id="sc-timer-bar-fill" class="sc-timer-bar-fill' +
      (snap.remainingSec === 0 ? " done" : snap.remainingSec <= 900 ? " warning" : "") +
      '" style="width:' +
      pct.toFixed(1) +
      '%"></div></div>' +
      '      <div class="sc-timer-presets">' +
      presetsHtml +
      "</div>" +
      '      <div class="sc-timer-actions">' +
      '        <button type="button" id="sc-timer-start-btn" class="sc-btn sc-btn-primary sc-btn-timer-main">' +
      startBtnHtml +
      "</button>" +
      '        <button type="button" id="sc-timer-reset-btn" class="sc-btn sc-btn-outline"><i class="lni-reload"></i> Скинути</button>' +
      "      </div>" +
      "    </div>" +
      '    <div class="sc-card sc-checklist-card">' +
      '      <div class="sc-panel-head-row">' +
      '        <div class="sc-drawer-title-group">' +
      '          <span class="sc-drawer-icon"><i class="lni-check-mark-circle"></i></span>' +
      '          <span><span class="sc-drawer-title">Чекліст перед здачею</span><span class="sc-drawer-sub">5 універсальних перевірок олімпіадника</span></span>' +
      "        </div>" +
      '        <span class="sc-drawer-pill' +
      (chkDone === CHECKLIST.length ? " running" : "") +
      '">' +
      chkDone +
      " / " +
      CHECKLIST.length +
      "</span>" +
      "      </div>" +
      '      <ul class="sc-checklist sc-checklist-compact">' +
      chkHtml +
      "</ul>" +
      "    </div>" +
      "  </div>" +
      '  <div class="sc-proceed-card">' +
      '    <div class="sc-proceed-text">' +
      '      <h5>Завершили виконання завдань?</h5>' +
      '      <p>Перейдіть до самоперевірки, щоб відкрити авторські розв\'язки, файли розборів, відеорозбори на YouTube та оцінити свою роботу за офіційними критеріями журі.</p>' +
      '      <p id="sc-proceed-timer-hint" class="sc-proceed-hint"' +
      (snap.running ? "" : ' style="display:none"') +
      '><i class="lni-timer"></i> Таймер автоматично стане на паузу й зафіксує витрачений час.</p>' +
      "    </div>" +
      '    <button type="button" id="sc-go-check-btn" class="sc-btn sc-btn-cta">Перейти до самоперевірки <i class="lni-arrow-right"></i></button>' +
      "  </div>" +
      "</div>"
    );
  }

  // ==================== MODE 2: SELF-CHECK ====================

  function renderCheckHeaderAndMaterials(round, stats, snap) {
    var timeBadgeHtml = snap.started
      ? '<span id="sc-elapsed-badge" class="sc-time-badge"><i class="lni-timer"></i> Витрачений час: <strong>' +
        fmtTime(snap.elapsedSec) +
        "</strong></span>"
      : "";

    var walkthroughLinks = (round.links && round.links.walkthrough_solutions) || [];
    var walkthroughHtml = walkthroughLinks
      .map(function (ws) {
        return (
          '<a class="sc-mat-btn walkthrough" href="' +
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
            '<a class="sc-mat-btn video" href="' +
            esc(v.url) +
            '" target="_blank" rel="noopener"><i class="lni-youtube"></i> ' +
            esc(v.label) +
            "</a>"
          );
        })
        .join("");
    } else {
      videosHtml =
        '<a class="sc-mat-btn video" href="https://www.youtube.com/playlist?list=PL_iXyua4WefnqC9lgR4KRjEn7UQR5-GwD" target="_blank" rel="noopener"><i class="lni-youtube"></i> Усі відеорозбори @itolymp</a>';
    }

    var noteHtml = round.note
      ? '<div class="sc-round-note"><i class="lni-warning"></i> ' + esc(round.note) + "</div>"
      : "";

    return (
      '<div class="sc-card sc-check-card">' +
      '  <div class="sc-check-topbar">' +
      '    <button type="button" id="sc-back-to-solve-btn" class="sc-btn sc-btn-outline sc-back-btn"><i class="lni-arrow-left"></i> Повернутися до виконання</button>' +
      timeBadgeHtml +
      "  </div>" +
      '  <h4 class="sc-check-round-title">' +
      esc(round.title) +
      "</h4>" +
      '  <div class="sc-round-meta">' +
      '    <span class="sc-meta-chip accent"><i class="lni-cup"></i> Тема: «' +
      esc(round.theme) +
      "»</span>" +
      '    <span class="sc-meta-chip">' +
      esc(round.stage) +
      "</span>" +
      '    <span class="sc-meta-chip">' +
      esc(round.region) +
      "</span>" +
      '    <span class="sc-meta-chip">' +
      stats.totalItems +
      " офіційних критеріїв</span>" +
      '    <span class="sc-meta-chip accent">Максимум: ' +
      fmtNum(stats.max) +
      " балів</span>" +
      "  </div>" +
      '  <p class="sc-round-desc">' +
      esc(round.summary) +
      "</p>" +
      noteHtml +
      '  <div id="sc-check-materials" class="sc-materials-panel">' +
      '    <div class="sc-materials-panel-head">' +
      '      <span class="sc-materials-panel-title"><i class="lni-unlock"></i> Матеріали для самоперевірки</span>' +
      "    </div>" +
      '    <div class="sc-materials-groups">' +
      '      <div class="sc-mat-group">' +
      '        <span class="sc-mat-group-label">Розв\'язки</span>' +
      '        <div class="sc-mat-group-links">' +
      '          <a class="sc-mat-btn primary" href="' +
      esc(round.links.solutions_url) +
      '" target="_blank" rel="noopener"><i class="lni-check-mark-circle"></i> Авторські розв\'язки (офіційні)</a>' +
      walkthroughHtml +
      "        </div>" +
      "      </div>" +
      '      <div class="sc-mat-group">' +
      '        <span class="sc-mat-group-label">Критерії та умови</span>' +
      '        <div class="sc-mat-group-links">' +
      '          <a class="sc-mat-btn" href="' +
      esc(round.links.criteria_url) +
      '" target="_blank" rel="noopener"><i class="lni-list"></i> Офіційні критерії (оригінал)</a>' +
      '          <a class="sc-mat-btn subtle" href="' +
      esc(round.links.tasks_url) +
      '" target="_blank" rel="noopener"><i class="lni-download"></i> Умови завдань</a>' +
      "        </div>" +
      "      </div>" +
      '      <div class="sc-mat-group">' +
      '        <span class="sc-mat-group-label">Відеорозбори YouTube</span>' +
      '        <div class="sc-mat-group-links">' +
      videosHtml +
      "        </div>" +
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

    var walkthroughMatch = ((round.links && round.links.walkthrough_solutions) || []).filter(
      function (ws) {
        return ws.app === app.id;
      }
    )[0];

    var walkthroughHeadBtn = walkthroughMatch
      ? '<a class="sc-app-sol-chip" href="' +
        esc(walkthroughMatch.url) +
        '" target="_blank" rel="noopener"><i class="lni-files"></i> ' +
        esc(walkthroughMatch.label) +
        "</a>"
      : "";

    var videoHeadBtn = app.video_url
      ? '<a class="sc-yt-ts" href="' +
        esc(app.video_url) +
        '" target="_blank" rel="noopener"><i class="lni-youtube"></i> Повний відеорозбір</a>'
      : "";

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
            '" target="_blank" rel="noopener"><i class="lni-play"></i> ' +
            esc(it.video_time || "Відео") +
            " · Відеорозбір</a>"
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
            '        <span class="sc-item-num">#' +
            runningNum +
            "</span>" +
            esc(it.text) +
            '        <span class="sc-item-max-tag">макс. ' +
            fmtNum(it.max) +
            "</span>" +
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
      '      <div class="d-flex align-items-center flex-wrap" style="gap:8px;">' +
      '        <span class="sc-file-pill"><i class="lni-files"></i> ' +
      esc(app.output_file) +
      "</span>" +
      walkthroughHeadBtn +
      videoHeadBtn +
      "      </div>" +
      "    </div>" +
      scaleHtml +
      '    <div class="sc-app-toolbar">' +
      '      <div class="sc-filter-group">' +
      filterBtns +
      "</div>" +
      '      <div class="sc-app-quick-actions">' +
      '        <button type="button" class="sc-mini-btn" id="sc-toggle-all-tips">' +
      (ui.allTipsOpen ? "Згорнути підказки" : "Усі підказки") +
      "</button>" +
      '        <button type="button" class="sc-mini-btn" id="sc-mark-app-max">Усі макс.</button>' +
      '        <button type="button" class="sc-mini-btn" id="sc-clear-app">Очистити</button>' +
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
          '<div class="sc-breakdown-row' +
          (app.id === activeAppId ? " active" : "") +
          '" data-select-app="' +
          esc(app.id) +
          '">' +
          '  <div class="sc-breakdown-head">' +
          "    <span>" +
          esc(app.name) +
          "</span>" +
          '    <span class="sc-breakdown-val">' +
          fmtNum(st.earned) +
          " / " +
          fmtNum(st.max) +
          " (" +
          fmtNum(st.pct) +
          "%)</span>" +
          "  </div>" +
          '  <div class="sc-mini-bar"><div class="sc-mini-bar-fill ' +
          barCls +
          '" style="width:' +
          Math.min(100, st.pct) +
          '%"></div></div>' +
          "</div>"
        );
      })
      .join("");

    // Weakest app logic
    var weakestApp = null;
    if (stats.ratedItems > 0) {
      round.apps.forEach(function (app) {
        var st = stats.perApp[app.id];
        if (!weakestApp) {
          weakestApp = { app: app, st: st };
          return;
        }
        if (
          st.pct < weakestApp.st.pct - 0.05 ||
          (Math.abs(st.pct - weakestApp.st.pct) <= 0.05 &&
            st.max - st.earned > weakestApp.st.max - weakestApp.st.earned)
        ) {
          weakestApp = { app: app, st: st };
        }
      });
    }

    var weakHtml = "";
    if (!weakestApp) {
      weakHtml =
        '<div class="sc-weak-box">' +
        '  <div class="sc-weak-title">Підготовка до туру</div>' +
        '  <p class="sc-weak-text">Оцініть виконані пункти у вкладках — і система автоматично визначить найслабший додаток та підкаже безкоштовний курс it:olymp.</p>' +
        '  <div class="sc-weak-links">' +
        '    <a class="sc-course-cta" href="' +
        esc(courseHref("/excel/0/")) +
        '">Excel</a>' +
        '    <a class="sc-course-cta" href="' +
        esc(courseHref("/word/0/")) +
        '">Word</a>' +
        '    <a class="sc-course-cta" href="' +
        esc(courseHref("/powerpoint/0/")) +
        '">PowerPoint</a>' +
        '    <a class="sc-course-cta" href="' +
        esc(courseHref("/access/")) +
        '">Access</a>' +
        "  </div>" +
        "</div>";
    } else if (weakestApp.st.pct >= 99.9) {
      weakHtml =
        '<div class="sc-weak-box">' +
        '  <div class="sc-weak-title">Блискучий результат!</div>' +
        '  <p class="sc-weak-text">Ви набрали максимум за всіма додатками цього туру. Поверніться до виконання та оберіть інший олімпіадний етап!</p>' +
        "</div>";
    } else {
      var wApp = weakestApp.app;
      var wSt = weakestApp.st;
      var lostPts = Math.round((wSt.max - wSt.earned) * 100) / 100;
      var vidBtn = wApp.video_url
        ? '<a class="sc-mat-btn video" href="' +
          esc(wApp.video_url) +
          '" target="_blank" rel="noopener"><i class="lni-youtube"></i> Відеорозбір</a>'
        : "";
      weakHtml =
        '<div class="sc-weak-box warn">' +
        '  <div class="sc-weak-title">Точка росту · ' +
        esc(wApp.name) +
        "</div>" +
        '  <p class="sc-weak-text">Найнижчий результат зараз у <strong>' +
        esc(wApp.name) +
        "</strong> (" +
        fmtNum(wSt.earned) +
        " / " +
        fmtNum(wSt.max) +
        " · " +
        fmtNum(wSt.pct) +
        "%, резерв +" +
        fmtNum(lostPts) +
        " б.). Підтягніть цю тему на безкоштовному курсі:</p>" +
        '  <div class="sc-weak-links">' +
        '    <a class="sc-course-cta" href="' +
        esc(courseHref(wApp.course_url)) +
        '"><i class="lni-graduation"></i> ' +
        esc(wApp.course_label) +
        "</a>" +
        vidBtn +
        "  </div>" +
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
      '      <div class="sc-label">Загальний результат туру</div>' +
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
      " критеріїв</div>" +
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
      '      <button type="button" id="sc-reset-round" class="sc-btn sc-btn-danger-outline"><i class="lni-trash"></i> Скинути бали</button>' +
      "    </div>" +
      '    <div class="sc-autosave-note"><i class="lni-save"></i> Прогрес автоматично зберігається у браузері</div>' +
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

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () {
          showToast("Звіт скопійовано в буфер обміну!");
        },
        function () {
          fallbackCopy(text);
        }
      );
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    try {
      document.execCommand("copy");
      showToast("Звіт скопійовано в буфер обміну!");
    } catch (e) {
      showToast("Не вдалося скопіювати автоматично.");
    }
    document.body.removeChild(ta);
  }

  function render() {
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
    // Top step switcher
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

    appRoot.querySelectorAll("[data-pick-round]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchRound(btn.getAttribute("data-pick-round"));
      });
    });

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

    // Mode 2: Back to solve, app tabs, filters, tips, criteria scoring, summary actions
    var backSolveBtn = document.getElementById("sc-back-to-solve-btn");
    if (backSolveBtn) {
      backSolveBtn.addEventListener("click", function () {
        enterSolveMode(round, true);
      });
    }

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

  render();
})();
