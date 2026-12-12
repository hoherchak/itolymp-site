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

  function defaultState() {
    return {
      activeRoundId: ROUNDS[0].id,
      activeAppByRound: {},
      scores: {},
      checklist: {},
      timer: {
        durationSec: 4 * 3600,
        remainingSec: 4 * 3600,
        running: false,
        endAtMs: null,
      },
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          if (parsed.activeRoundId && ROUNDS.some(function (r) { return r.id === parsed.activeRoundId; })) {
            base.activeRoundId = parsed.activeRoundId;
          }
          if (parsed.activeAppByRound && typeof parsed.activeAppByRound === "object") {
            base.activeAppByRound = parsed.activeAppByRound;
          }
          if (parsed.scores && typeof parsed.scores === "object") {
            base.scores = parsed.scores;
          }
          if (parsed.checklist && typeof parsed.checklist === "object") {
            base.checklist = parsed.checklist;
          }
          if (parsed.timer && typeof parsed.timer === "object") {
            base.timer = Object.assign(base.timer, parsed.timer);
          }
        }
      }
    } catch (e) {
      // Ignore storage errors
    }

    // Optional URL param ?round=<id>
    try {
      var params = new URLSearchParams(window.location.search);
      var qRound = params.get("round");
      if (qRound && ROUNDS.some(function (r) { return r.id === qRound; })) {
        base.activeRoundId = qRound;
      }
    } catch (e) {}

    return base;
  }

  var state = loadState();
  var ui = {
    filter: "all", // all | unrated | lost
    allTipsOpen: false,
    openTips: {},
    timerOpen: false,
    checklistOpen: false,
  };

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore quota errors
    }
  }

  function getRound() {
    for (var i = 0; i < ROUNDS.length; i++) {
      if (ROUNDS[i].id === state.activeRoundId) return ROUNDS[i];
    }
    return ROUNDS[0];
  }

  function getActiveAppId(round) {
    var saved = state.activeAppByRound[round.id];
    if (saved && round.apps.some(function (a) { return a.id === saved; })) {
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
    }, 2600);
  }

  // Timer helpers
  function getCurrentRemainingSec() {
    var t = state.timer;
    if (t.running && t.endAtMs) {
      var left = Math.ceil((t.endAtMs - Date.now()) / 1000);
      if (left <= 0) {
        t.running = false;
        t.remainingSec = 0;
        t.endAtMs = null;
        saveState();
        showToast("Час тренувального туру вичерпано! Переходьте до самоперевірки.");
        return 0;
      }
      return left;
    }
    return t.remainingSec;
  }

  function updateTimerDisplayOnly() {
    var rem = getCurrentRemainingSec();
    var dur = state.timer.durationSec || 1;
    var pct = Math.max(0, Math.min(100, (rem / dur) * 100));
    var statusCls = rem === 0 ? "done" : rem <= 900 ? "warning" : state.timer.running ? "running" : "";

    var pill = document.getElementById("sc-timer-pill");
    if (pill) {
      pill.textContent = fmtTime(rem);
      pill.className = "sc-drawer-pill" + (statusCls ? " " + statusCls : "");
    }
    var big = document.getElementById("sc-timer-big");
    if (big) {
      big.textContent = fmtTime(rem);
      big.className = "sc-timer-display" + (rem === 0 ? " done" : rem <= 900 ? " warning" : "");
    }
    var fill = document.getElementById("sc-timer-bar-fill");
    if (fill) {
      fill.style.width = pct.toFixed(1) + "%";
      fill.className = "sc-timer-bar-fill" + (rem === 0 ? " done" : rem <= 900 ? " warning" : "");
    }
    var btn = document.getElementById("sc-timer-start-btn");
    if (btn) {
      btn.innerHTML = state.timer.running
        ? '<i class="lni-pause"></i> Пауза'
        : '<i class="lni-play"></i> Старт';
    }
  }

  setInterval(function () {
    if (state.timer.running) {
      updateTimerDisplayOnly();
    }
  }, 500);

  function courseHref(path) {
    var clean = String(path || "").replace(/^\/+/, "");
    return ROOT_PREFIX + clean;
  }

  function renderRoundCard(round, stats) {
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

    var videosHtml = "";
    if (round.links.videos && round.links.videos.length) {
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
      '<div class="sc-card">' +
      '  <div class="sc-round-header">' +
      '    <div class="sc-round-selector-wrap">' +
      '      <label class="sc-label" for="sc-round-select">Оберіть тренувальний тур</label>' +
      '      <div class="sc-round-controls-row">' +
      '        <select id="sc-round-select" class="sc-round-select">' +
      optionsHtml +
      "        </select>" +
      '        <button type="button" id="sc-random-btn" class="sc-random-btn"><i class="lni-shuffle"></i> Випадковий тренувальний тур</button>' +
      "      </div>" +
      '      <div class="sc-round-pills">' +
      pillsHtml +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="sc-round-meta">' +
      '    <span class="sc-meta-chip accent"><i class="lni-cup"></i> Тема: «' + esc(round.theme) + "»</span>" +
      '    <span class="sc-meta-chip">' + esc(round.stage) + "</span>" +
      '    <span class="sc-meta-chip">' + esc(round.region) + "</span>" +
      '    <span class="sc-meta-chip">' + stats.totalItems + " офіційних критеріїв</span>" +
      '    <span class="sc-meta-chip accent">Максимум: ' + fmtNum(stats.max) + " балів</span>" +
      '    <span class="sc-meta-chip">Рекомендований час: ' + round.recommended_hours + " год</span>" +
      "  </div>" +
      '  <p class="sc-round-desc">' + esc(round.summary) + "</p>" +
      noteHtml +
      '  <div class="sc-materials-bar">' +
      '    <span class="sc-materials-label">Матеріали туру:</span>' +
      '    <a class="sc-mat-btn" href="' + esc(round.links.tasks_url) + '" target="_blank" rel="noopener"><i class="lni-files"></i> Умови</a>' +
      '    <a class="sc-mat-btn" href="' + esc(round.links.solutions_url) + '" target="_blank" rel="noopener"><i class="lni-check-mark-circle"></i> Авторські розв\'язки</a>' +
      '    <a class="sc-mat-btn" href="' + esc(round.links.criteria_url) + '" target="_blank" rel="noopener"><i class="lni-list"></i> Офіційні критерії</a>' +
      videosHtml +
      "  </div>" +
      "</div>"
    );
  }

  function renderToolsGrid(round) {
    var rem = getCurrentRemainingSec();
    var dur = state.timer.durationSec || 1;
    var pct = Math.max(0, Math.min(100, (rem / dur) * 100));
    var statusCls = rem === 0 ? "done" : rem <= 900 ? "warning" : state.timer.running ? "running" : "";

    var presets = [
      { sec: 4 * 3600, label: "4 год (повний тур)" },
      { sec: 3 * 3600, label: "3 год" },
      { sec: 1 * 3600, label: "1 год (одна задача)" },
    ];
    var presetsHtml = presets
      .map(function (p) {
        return (
          '<button type="button" class="sc-preset-btn' +
          (state.timer.durationSec === p.sec ? " active" : "") +
          '" data-timer-preset="' +
          p.sec +
          '">' +
          esc(p.label) +
          "</button>"
        );
      })
      .join("");

    var chkMap = getRoundChecklist(round.id);
    var chkDone = CHECKLIST.filter(function (c) { return !!chkMap[c.id]; }).length;
    var chkHtml = CHECKLIST.map(function (c) {
      var isChecked = !!chkMap[c.id];
      return (
        '<li class="sc-chk-item' + (isChecked ? " checked" : "") + '">' +
        '  <label class="sc-chk-label">' +
        '    <input type="checkbox" data-chk-id="' + esc(c.id) + '"' + (isChecked ? " checked" : "") + ">" +
        "    <span>" +
        '      <span class="sc-chk-title">' + esc(c.title) + "</span>" +
        '      <span class="sc-chk-detail">' + esc(c.detail) + "</span>" +
        "    </span>" +
        "  </label>" +
        "</li>"
      );
    }).join("");

    return (
      '<div class="sc-tools-grid">' +
      '  <div class="sc-drawer' + (ui.timerOpen ? " open" : "") + '" id="sc-timer-drawer">' +
      '    <button type="button" class="sc-drawer-toggle" data-toggle-drawer="timer" aria-expanded="' + (ui.timerOpen ? "true" : "false") + '">' +
      '      <span class="sc-drawer-title-group">' +
      '        <span class="sc-drawer-icon"><i class="lni-timer"></i></span>' +
      '        <span><span class="sc-drawer-title">Олімпіадний таймер</span><span class="sc-drawer-sub">Зберігається при перезавантаженні</span></span>' +
      "      </span>" +
      '      <span class="sc-drawer-right">' +
      '        <span id="sc-timer-pill" class="sc-drawer-pill' + (statusCls ? " " + statusCls : "") + '">' + fmtTime(rem) + "</span>" +
      '        <i class="lni-chevron-down sc-drawer-caret"></i>' +
      "      </span>" +
      "    </button>" +
      '    <div class="sc-drawer-body">' +
      '      <div id="sc-timer-big" class="sc-timer-display' + (rem === 0 ? " done" : rem <= 900 ? " warning" : "") + '">' + fmtTime(rem) + "</div>" +
      '      <div class="sc-timer-bar"><div id="sc-timer-bar-fill" class="sc-timer-bar-fill' + (rem === 0 ? " done" : rem <= 900 ? " warning" : "") + '" style="width:' + pct.toFixed(1) + '%"></div></div>' +
      '      <div class="sc-timer-presets">' + presetsHtml + "</div>" +
      '      <div class="sc-timer-actions">' +
      '        <button type="button" id="sc-timer-start-btn" class="sc-btn sc-btn-primary">' + (state.timer.running ? '<i class="lni-pause"></i> Пауза' : '<i class="lni-play"></i> Старт') + "</button>" +
      '        <button type="button" id="sc-timer-reset-btn" class="sc-btn sc-btn-outline"><i class="lni-reload"></i> Скинути</button>' +
      "      </div>" +
      "    </div>" +
      "  </div>" +
      '  <div class="sc-drawer' + (ui.checklistOpen ? " open" : "") + '" id="sc-checklist-drawer">' +
      '    <button type="button" class="sc-drawer-toggle" data-toggle-drawer="checklist" aria-expanded="' + (ui.checklistOpen ? "true" : "false") + '">' +
      '      <span class="sc-drawer-title-group">' +
      '        <span class="sc-drawer-icon"><i class="lni-check-mark-circle"></i></span>' +
      '        <span><span class="sc-drawer-title">Чекліст перед здачею</span><span class="sc-drawer-sub">5 універсальних перевірок олімпіадника</span></span>' +
      "      </span>" +
      '      <span class="sc-drawer-right">' +
      '        <span class="sc-drawer-pill' + (chkDone === CHECKLIST.length ? " running" : "") + '">' + chkDone + " / " + CHECKLIST.length + "</span>" +
      '        <i class="lni-chevron-down sc-drawer-caret"></i>' +
      "      </span>" +
      "    </button>" +
      '    <div class="sc-drawer-body">' +
      '      <ul class="sc-checklist">' + chkHtml + "</ul>" +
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
            '    <span class="sc-app-tab-name">' + esc(app.name) + "</span>" +
            '    <span class="sc-app-tab-badge">' + fmtNum(st.earned) + " / " + fmtNum(st.max) + "</span>" +
            "  </span>" +
            '  <span class="sc-app-tab-meta">Перевірено: ' + st.ratedItems + " із " + st.totalItems + "</span>" +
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
        '  <span><i class="lni-calculator"></i> ' + esc(app.scale_note) + "</span>" +
        '  <strong>Сирі бали: ' + fmtNum(appStats.rawEarned) + " / " + fmtNum(appStats.rawTotal) + " → " + fmtNum(appStats.earned) + " / " + fmtNum(appStats.max) + "</strong>" +
        "</div>";
    }

    var videoHeadBtn = app.video_url
      ? '<a class="sc-yt-ts" href="' + esc(app.video_url) + '" target="_blank" rel="noopener"><i class="lni-youtube"></i> Повний відеорозбір</a>'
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
            '        <span class="sc-item-num">#' + runningNum + "</span>" +
            esc(it.text) +
            '        <span class="sc-item-max-tag">макс. ' + fmtNum(it.max) + "</span>" +
            "      </div>" +
            '      <div class="sc-item-subactions">' +
            '        <button type="button" class="sc-tip-toggle" data-toggle-tip="' + esc(it.id) + '">' +
            '          <i class="lni-bulb"></i> ' + (tipOpen ? "Сховати підказку" : "Як перевірити себе") +
            "        </button>" +
            ytHtml +
            "      </div>" +
            '      <div class="sc-tip-box">' + esc(it.check_tip) + "</div>" +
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
          '    <h6 class="sc-group-title">' + esc(g.title) + "</h6>" +
          '    <span class="sc-group-score">' + fmtNum(gEarned) + " / " + fmtNum(gMax) + "</span>" +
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
      '      <h4 class="sc-app-title">' + esc(app.name) + ": " + esc(app.task_title) + "</h4>" +
      '      <div class="d-flex align-items-center flex-wrap" style="gap:8px;">' +
      '        <span class="sc-file-pill"><i class="lni-files"></i> ' + esc(app.output_file) + "</span>" +
      videoHeadBtn +
      "      </div>" +
      "    </div>" +
      scaleHtml +
      '    <div class="sc-app-toolbar">' +
      '      <div class="sc-filter-group">' + filterBtns + "</div>" +
      '      <div class="sc-app-quick-actions">' +
      '        <button type="button" class="sc-mini-btn" id="sc-toggle-all-tips">' + (ui.allTipsOpen ? "Згорнути підказки" : "Усі підказки") + "</button>" +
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

  function renderSummaryPanel(round, stats, activeAppId) {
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
        var barCls = st.ratedItems === 0 ? "" : st.pct >= 75 ? "high" : st.pct >= 45 ? "mid" : "low";
        return (
          '<div class="sc-breakdown-row' +
          (app.id === activeAppId ? " active" : "") +
          '" data-select-app="' +
          esc(app.id) +
          '">' +
          '  <div class="sc-breakdown-head">' +
          "    <span>" + esc(app.name) + "</span>" +
          '    <span class="sc-breakdown-val">' + fmtNum(st.earned) + " / " + fmtNum(st.max) + " (" + fmtNum(st.pct) + "%)</span>" +
          "  </div>" +
          '  <div class="sc-mini-bar"><div class="sc-mini-bar-fill ' + barCls + '" style="width:' + Math.min(100, st.pct) + '%"></div></div>' +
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
        '    <a class="sc-course-cta" href="' + esc(courseHref("/excel/0/")) + '">Excel</a>' +
        '    <a class="sc-course-cta" href="' + esc(courseHref("/word/0/")) + '">Word</a>' +
        '    <a class="sc-course-cta" href="' + esc(courseHref("/powerpoint/0/")) + '">PowerPoint</a>' +
        '    <a class="sc-course-cta" href="' + esc(courseHref("/access/")) + '">Access</a>' +
        "  </div>" +
        "</div>";
    } else if (weakestApp.st.pct >= 99.9) {
      weakHtml =
        '<div class="sc-weak-box">' +
        '  <div class="sc-weak-title">Блискучий результат!</div>' +
        '  <p class="sc-weak-text">Ви набрали максимум за всіма додатками цього туру. Спробуйте інший олімпіадний етап кнопкою «Випадковий тренувальний тур»!</p>' +
        "</div>";
    } else {
      var wApp = weakestApp.app;
      var wSt = weakestApp.st;
      var lostPts = Math.round((wSt.max - wSt.earned) * 100) / 100;
      var vidBtn = wApp.video_url
        ? '<a class="sc-mat-btn video" href="' + esc(wApp.video_url) + '" target="_blank" rel="noopener"><i class="lni-youtube"></i> Відеорозбір</a>'
        : "";
      weakHtml =
        '<div class="sc-weak-box warn">' +
        '  <div class="sc-weak-title">Точка росту · ' + esc(wApp.name) + "</div>" +
        '  <p class="sc-weak-text">Найнижчий результат зараз у <strong>' + esc(wApp.name) + "</strong> (" + fmtNum(wSt.earned) + " / " + fmtNum(wSt.max) + " · " + fmtNum(wSt.pct) + "%, резерв +" + fmtNum(lostPts) + " б.). Підтягніть цю тему на безкоштовному курсі:</p>" +
        '  <div class="sc-weak-links">' +
        '    <a class="sc-course-cta" href="' + esc(courseHref(wApp.course_url)) + '"><i class="lni-graduation"></i> ' + esc(wApp.course_label) + "</a>" +
        vidBtn +
        "  </div>" +
        "</div>";
    }

    return (
      '<div class="sc-summary-sticky">' +
      '  <div class="sc-summary-card">' +
      '    <div class="sc-summary-top">' +
      '      <div class="sc-label">Загальний результат туру</div>' +
      '      <div class="sc-total-score">' + fmtNum(stats.earned) + ' <span class="sc-total-max">/ ' + fmtNum(stats.max) + "</span></div>" +
      '      <div class="sc-total-pct-row">' +
      '        <strong>' + fmtNum(stats.pct) + "%</strong>" +
      '        <span class="sc-level-badge ' + levelCls + '">' + esc(levelText) + "</span>" +
      "      </div>" +
      '      <div class="sc-rated-count">Перевірено ' + stats.ratedItems + " із " + stats.totalItems + " критеріїв</div>" +
      '      <div class="sc-total-progress"><div class="sc-total-progress-fill" style="width:' + Math.min(100, stats.pct) + '%"></div></div>' +
      "    </div>" +
      '    <div class="sc-breakdown-list">' + breakdownHtml + "</div>" +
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

  function buildTextReport(round, stats) {
    var lines = [];
    lines.push("Самоперевірка it:olymp — " + round.title);
    lines.push("Загальний бал: " + fmtNum(stats.earned) + " / " + fmtNum(stats.max) + " (" + fmtNum(stats.pct) + "%)");
    lines.push("Перевірено критеріїв: " + stats.ratedItems + " / " + stats.totalItems);
    lines.push("");
    lines.push("Результати за додатками:");
    var rScores = getRoundScores(round.id);
    var lostNotes = [];

    round.apps.forEach(function (app) {
      var st = stats.perApp[app.id];
      var extra = app.raw_max ? " [сирих: " + fmtNum(st.rawEarned) + "/" + fmtNum(st.rawTotal) + "]" : "";
      lines.push("- " + app.name + ": " + fmtNum(st.earned) + " / " + fmtNum(st.max) + " (" + fmtNum(st.pct) + "%)" + extra);
      app.groups.forEach(function (g) {
        g.items.forEach(function (it) {
          if (Object.prototype.hasOwnProperty.call(rScores, it.id)) {
            var v = Number(rScores[it.id]);
            if (v < it.max - 1e-6) {
              lostNotes.push("  • [" + app.name + "] " + it.text + " (" + fmtNum(v) + "/" + fmtNum(it.max) + ")");
            }
          }
        });
      });
    });

    var chkMap = getRoundChecklist(round.id);
    var chkDone = CHECKLIST.filter(function (c) { return !!chkMap[c.id]; }).length;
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
        function () { showToast("Звіт скопійовано в буфер обміну!"); },
        function () { fallbackCopy(text); }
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
    var activeAppId = getActiveAppId(round);
    var activeApp = round.apps.filter(function (a) { return a.id === activeAppId; })[0] || round.apps[0];
    var stats = computeRoundStats(round);

    appRoot.innerHTML =
      renderRoundCard(round, stats) +
      renderToolsGrid(round) +
      '<div class="row">' +
      '  <div class="col-lg-8">' +
      renderAppTabs(round, stats, activeApp.id) +
      renderCriteriaPanel(round, activeApp, stats.perApp[activeApp.id]) +
      "  </div>" +
      '  <div class="col-lg-4">' +
      renderSummaryPanel(round, stats, activeApp.id) +
      "  </div>" +
      "</div>";

    bindEvents(round, activeApp, stats);
  }

  function bindEvents(round, activeApp, stats) {
    var sel = document.getElementById("sc-round-select");
    if (sel) {
      sel.addEventListener("change", function () {
        state.activeRoundId = sel.value;
        ui.filter = "all";
        saveState();
        render();
      });
    }

    var rndBtn = document.getElementById("sc-random-btn");
    if (rndBtn) {
      rndBtn.addEventListener("click", function () {
        var candidates = ROUNDS.filter(function (r) { return r.id !== round.id; });
        var pool = candidates.length ? candidates : ROUNDS;
        var chosen = pool[Math.floor(Math.random() * pool.length)];
        state.activeRoundId = chosen.id;
        ui.filter = "all";
        saveState();
        render();
        showToast("Обрано тур: " + chosen.short_title);
      });
    }

    appRoot.querySelectorAll("[data-pick-round]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.activeRoundId = btn.getAttribute("data-pick-round");
        ui.filter = "all";
        saveState();
        render();
      });
    });

    appRoot.querySelectorAll("[data-toggle-drawer]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var kind = btn.getAttribute("data-toggle-drawer");
        if (kind === "timer") ui.timerOpen = !ui.timerOpen;
        if (kind === "checklist") ui.checklistOpen = !ui.checklistOpen;
        render();
      });
    });

    appRoot.querySelectorAll("[data-timer-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var sec = parseInt(btn.getAttribute("data-timer-preset"), 10);
        state.timer = {
          durationSec: sec,
          remainingSec: sec,
          running: false,
          endAtMs: null,
        };
        saveState();
        render();
      });
    });

    var startBtn = document.getElementById("sc-timer-start-btn");
    if (startBtn) {
      startBtn.addEventListener("click", function () {
        var t = state.timer;
        if (t.running) {
          t.remainingSec = getCurrentRemainingSec();
          t.running = false;
          t.endAtMs = null;
        } else {
          if (t.remainingSec <= 0) t.remainingSec = t.durationSec;
          t.running = true;
          t.endAtMs = Date.now() + t.remainingSec * 1000;
        }
        saveState();
        updateTimerDisplayOnly();
      });
    }

    var resetTimerBtn = document.getElementById("sc-timer-reset-btn");
    if (resetTimerBtn) {
      resetTimerBtn.addEventListener("click", function () {
        state.timer.remainingSec = state.timer.durationSec;
        state.timer.running = false;
        state.timer.endAtMs = null;
        saveState();
        updateTimerDisplayOnly();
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
        copyToClipboard(buildTextReport(round, stats));
      });
    }

    var resetRoundBtn = document.getElementById("sc-reset-round");
    if (resetRoundBtn) {
      resetRoundBtn.addEventListener("click", function () {
        if (!window.confirm("Скинути всі виставлені бали для туру «" + round.short_title + "»?")) {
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
