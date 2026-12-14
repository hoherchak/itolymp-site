(function (root) {
  "use strict";

  var PROGRESS_KEY = "itolymp_dbm_progress_v1";

  var dataScript = document.getElementById("dbm-data");
  if (!dataScript) return;
  var APP_DATA = JSON.parse(dataScript.textContent || "{}");
  var SCENARIOS = APP_DATA.scenarios || [];
  if (!SCENARIOS.length) return;

  // DOM refs
  var elSelect = document.getElementById("dbm-scenario-select");
  var elProgressText = document.getElementById("dbm-progress-text");
  var elProgressBar = document.getElementById("dbm-progress-bar");
  var elBtnExcel = document.getElementById("dbm-btn-excel");
  var elExcelClose = document.getElementById("dbm-excel-close");
  var elExcelPanel = document.getElementById("dbm-excel-panel");
  var elExcelHead = document.getElementById("dbm-excel-thead");
  var elExcelBody = document.getElementById("dbm-excel-tbody");
  var elSummary = document.getElementById("dbm-summary");
  var elBankCount = document.getElementById("dbm-bank-count");
  var elMobileTargetPills = document.getElementById("dbm-mobile-target-pills");
  var elBankList = document.getElementById("dbm-bank-list");
  var elBtnAddTable = document.getElementById("dbm-btn-add-table");
  var elBtnAddRel = document.getElementById("dbm-btn-add-rel");
  var elRelPopover = document.getElementById("dbm-add-rel-popover");
  var elRelParentSel = document.getElementById("dbm-rel-parent");
  var elRelChildSel = document.getElementById("dbm-rel-child");
  var elRelErr = document.getElementById("dbm-rel-err");
  var elRelConfirm = document.getElementById("dbm-rel-confirm");
  var elRelCancel = document.getElementById("dbm-rel-cancel");
  var elBtnDdl = document.getElementById("dbm-btn-ddl");
  var elBtnDdlCopy = document.getElementById("dbm-ddl-copy");
  var elBtnHint = document.getElementById("dbm-btn-hint");
  var elHintBox = document.getElementById("dbm-hint-box");
  var elHintText = document.getElementById("dbm-hint-text");
  var elDdlBox = document.getElementById("dbm-ddl-box");
  var elDdlCode = document.getElementById("dbm-ddl-code");
  var elCanvasShell = document.getElementById("dbm-canvas-shell");
  var elCanvasInner = document.getElementById("dbm-canvas-inner");
  var elBtnCheck = document.getElementById("dbm-btn-check");
  var elBtnNext = document.getElementById("dbm-btn-next");
  var elBtnReset = document.getElementById("dbm-btn-reset");
  var elAiSlot = document.getElementById("dbm-ai-slot");
  var elResults = document.getElementById("dbm-results");
  var elRelEditPopover = document.getElementById("dbm-rel-edit-popover");

  // App state
  var state = {
    scenarioIdx: 0,
    tables: [], // [{ id, name, x, y, hasSurrogatePk, attrs: [{ attrId, isPk }] }]
    rels: [],   // [{ id, parentId, childId, fkIsPk }]
    activeTableId: null,
    selectedRelId: null,
    lastReport: null,
    tableSeq: 1,
    relSeq: 1,
    solvedIds: loadProgress(),
    dragAttrId: null,
  };

  function loadProgress() {
    try {
      var raw = localStorage.getItem(PROGRESS_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(state.solvedIds));
    } catch (e) {}
  }

  function escHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function currentScenario() {
    return SCENARIOS[state.scenarioIdx] || SCENARIOS[0];
  }

  function getAttrMeta(sc, attrId) {
    for (var i = 0; i < sc.attributes.length; i++) {
      if (sc.attributes[i].id === attrId) return sc.attributes[i];
    }
    return null;
  }

  function getTableById(id) {
    for (var i = 0; i < state.tables.length; i++) {
      if (state.tables[i].id === id) return state.tables[i];
    }
    return null;
  }

  function slugifyFk(tableName) {
    var clean = String(tableName || "parent")
      .trim()
      .replace(/\s+/g, "_")
      .replace(/[^\p{L}\p{N}_]/gu, "");
    return "id_" + (clean || "parent");
  }

  /* =========================================================
     Scenario Setup (starts with 2 starter cards with generous 122px gap)
     ========================================================= */
  function initScenario(idx) {
    state.scenarioIdx = idx;
    state.tables = [];
    state.rels = [];
    state.tableSeq = 1;
    state.relSeq = 1;
    state.activeTableId = null;
    state.selectedRelId = null;
    state.lastReport = null;

    var t1 = createTableObj("Таблиця_1", 16, 28);
    var t2 = createTableObj("Таблиця_2", 344, 28);
    state.tables.push(t1, t2);
    state.activeTableId = t1.id;

    // Reset collapsible boxes
    if (elHintBox) elHintBox.hidden = true;
    if (elBtnHint) elBtnHint.classList.remove("is-active");
    if (elDdlBox) elDdlBox.hidden = true;
    if (elBtnDdl) {
      elBtnDdl.classList.remove("is-active");
      elBtnDdl.setAttribute("aria-expanded", "false");
    }
    if (elResults) elResults.hidden = true;
    closePopovers();
    renderAll();
  }

  function createTableObj(name, x, y) {
    var id = "t" + state.tableSeq++;
    return {
      id: id,
      name: name || "Таблиця_" + (state.tables.length + 1),
      x: x,
      y: y,
      hasSurrogatePk: true,
      attrs: [],
    };
  }

  function addTable() {
    var count = state.tables.length;
    var col = count % 3;
    var row = Math.floor(count / 3);
    var x = 28 + col * 256;
    var y = 32 + row * 195;
    var tbl = createTableObj("Таблиця_" + (count + 1), x, y);
    state.tables.push(tbl);
    state.activeTableId = tbl.id;
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    renderAll();
  }

  function deleteTable(tableId) {
    state.tables = state.tables.filter(function (t) { return t.id !== tableId; });
    state.rels = state.rels.filter(function (r) {
      return r.parentId !== tableId && r.childId !== tableId;
    });
    if (state.activeTableId === tableId) {
      state.activeTableId = state.tables.length ? state.tables[0].id : null;
    }
    state.selectedRelId = null;
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    closePopovers();
    renderAll();
  }

  function addAttrToTable(attrId, tableId) {
    var targetId = tableId || state.activeTableId;
    var tbl = getTableById(targetId);
    if (!tbl) {
      addTable();
      tbl = state.tables[state.tables.length - 1];
    }
    // If already in this table, remove it (toggle behavior from bank) or keep
    var alreadyHere = tbl.attrs.some(function (a) { return a.attrId === attrId; });
    if (alreadyHere) {
      tbl.attrs = tbl.attrs.filter(function (a) { return a.attrId !== attrId; });
    } else {
      // Remove from other tables so clicking moves cleanly without accidental duplicates
      state.tables.forEach(function (other) {
        other.attrs = other.attrs.filter(function (a) { return a.attrId !== attrId; });
      });
      tbl.attrs.push({ attrId: attrId, isPk: false });
    }
    state.activeTableId = tbl.id;
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    renderAll();
  }

  function removeAttrFromTable(tableId, attrId) {
    var tbl = getTableById(tableId);
    if (!tbl) return;
    tbl.attrs = tbl.attrs.filter(function (a) { return a.attrId !== attrId; });
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    renderAll();
  }

  function toggleAttrPk(tableId, attrId) {
    var tbl = getTableById(tableId);
    if (!tbl) return;
    for (var i = 0; i < tbl.attrs.length; i++) {
      if (tbl.attrs[i].attrId === attrId) {
        tbl.attrs[i].isPk = !tbl.attrs[i].isPk;
        break;
      }
    }
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    renderAll();
  }

  function toggleSurrogatePk(tableId) {
    var tbl = getTableById(tableId);
    if (!tbl) return;
    tbl.hasSurrogatePk = !tbl.hasSurrogatePk;
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    renderAll();
  }

  function toggleFkPk(relId) {
    for (var i = 0; i < state.rels.length; i++) {
      if (state.rels[i].id === relId) {
        state.rels[i].fkIsPk = !state.rels[i].fkIsPk;
        break;
      }
    }
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    renderAll();
  }

  function addRelationship(parentId, childId) {
    if (!parentId || !childId) return "Оберіть обидві таблиці.";
    if (parentId === childId) return "Не можна зв'язати таблицю саму з собою в цій задачі.";
    var dup = state.rels.some(function (r) {
      return (r.parentId === parentId && r.childId === childId) ||
             (r.parentId === childId && r.childId === parentId);
    });
    if (dup) return "Між цими таблицями вже є зв'язок. Клікніть по лінії, щоб змінити напрямок або видалити.";
    state.rels.push({
      id: "r" + state.relSeq++,
      parentId: parentId,
      childId: childId,
      fkIsPk: false,
    });
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    renderAll();
    return null;
  }

  function flipRelationship(relId) {
    for (var i = 0; i < state.rels.length; i++) {
      if (state.rels[i].id === relId) {
        var tmp = state.rels[i].parentId;
        state.rels[i].parentId = state.rels[i].childId;
        state.rels[i].childId = tmp;
        state.rels[i].fkIsPk = false;
        break;
      }
    }
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    closePopovers();
    renderAll();
  }

  function deleteRelationship(relId) {
    state.rels = state.rels.filter(function (r) { return r.id !== relId; });
    state.selectedRelId = null;
    state.lastReport = null;
    if (elResults) elResults.hidden = true;
    closePopovers();
    renderAll();
  }

  function closePopovers() {
    if (elRelPopover) elRelPopover.hidden = true;
    if (elBtnAddRel) elBtnAddRel.setAttribute("aria-expanded", "false");
    if (elRelEditPopover) elRelEditPopover.hidden = true;
    state.selectedRelId = null;
  }

  /* =========================================================
     Deterministic 6-Check Relational Modeling Grader
     ========================================================= */
  function tupleKey(row, attrIds) {
    var parts = [];
    for (var i = 0; i < attrIds.length; i++) {
      parts.push(String(row[attrIds[i]] == null ? "" : row[attrIds[i]]));
    }
    return parts.join("\u001F");
  }

  function distinctCount(rows, attrIds) {
    if (!attrIds.length) return 0;
    var set = {};
    var cnt = 0;
    for (var i = 0; i < rows.length; i++) {
      var k = tupleKey(rows[i], attrIds);
      if (!set[k]) {
        set[k] = true;
        cnt++;
      }
    }
    return cnt;
  }

  function checkFunctionalDetermines(rows, detIds, depIds) {
    // Returns null if detIds -> depIds holds across all rows,
    // otherwise returns { detVal, depVals: [v1, v2] } counterexample
    if (!detIds.length || !depIds.length) return null;
    var map = {};
    for (var i = 0; i < rows.length; i++) {
      var dk = tupleKey(rows[i], detIds);
      var vk = tupleKey(rows[i], depIds);
      if (map[dk] === undefined) {
        map[dk] = vk;
      } else if (map[dk] !== vk) {
        return {
          detVal: detIds.map(function (id) { return rows[i][id]; }).join(", "),
          v1: map[dk].split("\u001F").join(", "),
          v2: vk.split("\u001F").join(", "),
        };
      }
    }
    return null;
  }

  function evaluateSchema(sc, tables, rels) {
    var sampleRows = sc.sampleRows || [];
    var allAttrs = sc.attributes || [];
    var checks = [];

    // Filter out completely empty tables that have no attrs AND no relationships
    var activeTables = tables.filter(function (t) {
      var hasRel = rels.some(function (r) { return r.parentId === t.id || r.childId === t.id; });
      return t.attrs.length > 0 || hasRel;
    });

    if (!activeTables.length) {
      return {
        allPassed: false,
        passedCount: 0,
        totalCount: 6,
        checks: [
          {
            id: "coverage",
            title: "Розподіл полів вихідної таблиці",
            passed: false,
            detail: "Додайте поля з «Банку полів» у таблиці на схемі, щоб розпочати перевірку.",
          },
        ],
      };
    }

    var tableById = {};
    activeTables.forEach(function (t) { tableById[t.id] = t; });
    var activeRels = rels.filter(function (r) {
      return tableById[r.parentId] && tableById[r.childId];
    });

    // ---- CHECK 1: Attribute coverage (no missing, no duplicate source attributes) ----
    var placement = {};
    var duplicates = [];
    activeTables.forEach(function (t) {
      t.attrs.forEach(function (a) {
        if (!placement[a.attrId]) placement[a.attrId] = [];
        placement[a.attrId].push(t.name);
      });
    });
    var missing = [];
    allAttrs.forEach(function (a) {
      if (!placement[a.id] || placement[a.id].length === 0) {
        missing.push(a.name);
      } else if (placement[a.id].length > 1) {
        duplicates.push(a.name + " (" + placement[a.id].join(", ") + ")");
      }
    });
    var coveragePass = missing.length === 0 && duplicates.length === 0;
    var coverageDetail = coveragePass
      ? "Усі " + allAttrs.length + " полів вихідної таблиці розподілено без втрат і дублювання."
      : (missing.length ? "Ще не розподілено: " + missing.join(", ") + "." : "") +
        (duplicates.length ? (missing.length ? " " : "") + "Дублюються поля: " + duplicates.join("; ") + "." : "");
    checks.push({
      id: "coverage",
      title: "Покриття полів вихідної таблиці",
      passed: coveragePass,
      detail: coverageDetail,
    });

    // ---- Helper: Ancestor attribute closure per table ----
    var parentsOf = {};
    var childrenOf = {};
    activeTables.forEach(function (t) {
      parentsOf[t.id] = [];
      childrenOf[t.id] = [];
    });
    activeRels.forEach(function (r) {
      parentsOf[r.childId].push(r.parentId);
      childrenOf[r.parentId].push(r.childId);
    });

    // Detect directed cycles
    var visitState = {}; // 0=unvisited, 1=visiting, 2=done
    var hasCycle = false;
    function dfsCycle(tid) {
      visitState[tid] = 1;
      var ps = parentsOf[tid] || [];
      for (var i = 0; i < ps.length; i++) {
        if (visitState[ps[i]] === 1) {
          hasCycle = true;
          return;
        }
        if (!visitState[ps[i]]) dfsCycle(ps[i]);
      }
      visitState[tid] = 2;
    }
    activeTables.forEach(function (t) {
      if (!visitState[t.id]) dfsCycle(t.id);
    });

    var ancCache = {};
    function getAncAttrs(tid, seen) {
      if (ancCache[tid]) return ancCache[tid];
      seen = seen || {};
      if (seen[tid]) return [];
      seen[tid] = true;
      var tbl = tableById[tid];
      var set = {};
      var res = [];
      if (tbl) {
        tbl.attrs.forEach(function (a) {
          if (!set[a.attrId]) { set[a.attrId] = true; res.push(a.attrId); }
        });
      }
      (parentsOf[tid] || []).forEach(function (pid) {
        var pa = getAncAttrs(pid, seen);
        pa.forEach(function (aid) {
          if (!set[aid]) { set[aid] = true; res.push(aid); }
        });
      });
      ancCache[tid] = res;
      return res;
    }

    // ---- CHECK 2: Primary Keys (PK presence + uniqueness on sample data) ----
    var pkIssues = [];
    activeTables.forEach(function (t) {
      var attrPks = t.attrs.filter(function (a) { return a.isPk; }).map(function (a) { return a.attrId; });
      var fkPks = activeRels
        .filter(function (r) { return r.childId === t.id && r.fkIsPk; })
        .map(function (r) { return r.parentId; });
      var hasAnyPk = t.hasSurrogatePk || attrPks.length > 0 || fkPks.length > 0;
      if (!hasAnyPk) {
        pkIssues.push("У таблиці «" + t.name + "» не задано первинний ключ (PK).");
        return;
      }
      // If using a natural / composite PK (no surrogate id), verify uniqueness on sampleRows!
      if (!t.hasSurrogatePk) {
        var pkEffectiveAttrs = attrPks.slice();
        fkPks.forEach(function (pid) {
          getAncAttrs(pid).forEach(function (aid) {
            if (pkEffectiveAttrs.indexOf(aid) === -1) pkEffectiveAttrs.push(aid);
          });
        });
        var allTableAttrs = getAncAttrs(t.id);
        var bad = checkFunctionalDetermines(sampleRows, pkEffectiveAttrs, allTableAttrs);
        if (bad) {
          var pkLabels = attrPks.map(function (id) {
            var m = getAttrMeta(sc, id);
            return m ? m.name : id;
          });
          pkIssues.push(
            "У таблиці «" + t.name + "» обраний ключ (" + (pkLabels.join(", ") || "FK") +
            ") містить повтори на даних («" + bad.detVal + "») і не визначає рядок однозначно."
          );
        }
      }
    });
    checks.push({
      id: "keys",
      title: "Первинні ключі (PK)",
      passed: pkIssues.length === 0,
      detail: pkIssues.length === 0
        ? "Кожна таблиця має коректний первинний ключ (сурогатний id або унікальний природний ключ)."
        : pkIssues[0],
    });

    // ---- CHECK 3: Relationships 1–∞ direction & graph connectivity ----
    var relIssues = [];
    if (hasCycle) {
      relIssues.push("У зв'язках 1–∞ утворився цикл — схема має бути ациклічною.");
    }
    // Connectivity (undirected)
    if (activeTables.length > 1) {
      var visited = {};
      var queue = [activeTables[0].id];
      visited[activeTables[0].id] = true;
      while (queue.length) {
        var cur = queue.shift();
        (parentsOf[cur] || []).concat(childrenOf[cur] || []).forEach(function (nb) {
          if (!visited[nb]) {
            visited[nb] = true;
            queue.push(nb);
          }
        });
      }
      var disconnected = activeTables.filter(function (t) { return !visited[t.id]; });
      if (disconnected.length > 0) {
        relIssues.push(
          "Не всі таблиці пов'язані в єдину схему — без зв'язків залишилися: " +
          disconnected.map(function (t) { return "«" + t.name + "»"; }).join(", ") + "."
        );
      }
    }

    // Direction check on sampleRows: for each Parent (1) -> Child (∞),
    // Child's own context must map to at most 1 Parent tuple!
    if (!hasCycle) {
      activeRels.forEach(function (r) {
        var pTbl = tableById[r.parentId];
        var cTbl = tableById[r.childId];
        var pAttrs = getAncAttrs(r.parentId);
        // Child's own attributes + attributes from its OTHER parents
        var cOwn = cTbl.attrs.map(function (a) { return a.attrId; });
        (parentsOf[r.childId] || []).forEach(function (otherPid) {
          if (otherPid === r.parentId) return;
          getAncAttrs(otherPid).forEach(function (aid) {
            if (cOwn.indexOf(aid) === -1) cOwn.push(aid);
          });
        });
        if (!pAttrs.length) {
          relIssues.push("Батьківська таблиця «" + pTbl.name + "» порожня — додайте в неї поля.");
          return;
        }
        // Pure junction table (0 own attrs & >=2 parents): valid 1->∞ from both parents
        if (cTbl.attrs.length === 0 && (parentsOf[r.childId] || []).length >= 2) {
          return;
        }
        if (cOwn.length > 0) {
          var violation = checkFunctionalDetermines(sampleRows, cOwn, pAttrs);
          if (violation) {
            // Check if reverse direction holds!
            var reverseViolation = checkFunctionalDetermines(sampleRows, pAttrs, cOwn);
            if (!reverseViolation) {
              relIssues.push(
                "Зв'язок «" + pTbl.name + " (1) → " + cTbl.name + " (∞)» напрямлений у зворотний бік: " +
                "одному запису в «" + cTbl.name + "» відповідає кілька записів у «" + pTbl.name + "». " +
                "Клікніть по лінії, щоб змінити напрямок 1↔∞."
              );
            } else {
              relIssues.push(
                "Між «" + pTbl.name + "» та «" + cTbl.name + "» зв'язок багато-до-багатьох (M:N): " +
                "їх не можна з'єднати напряму 1–∞ — потрібна проміжна таблиця-зв'язка."
              );
            }
          }
        }
      });
    }
    // Also verify no M:N pair is wired directly via 1->∞ instead of through a junction table
    if (!hasCycle) {
      (sc.m2mPairs || []).forEach(function (pair) {
        activeTables.forEach(function (t) {
          var hasALocal = t.attrs.some(function (a) { return a.attrId === pair.a; });
          var hasBLocal = t.attrs.some(function (a) { return a.attrId === pair.b; });
          var anc = getAncAttrs(t.id);
          if ((hasALocal && !hasBLocal && anc.indexOf(pair.b) !== -1) ||
              (hasBLocal && !hasALocal && anc.indexOf(pair.a) !== -1)) {
            relIssues.push(
              "Зв'язок «" + pair.label + "» є багато-до-багатьох (M:N): таблиця «" + t.name +
              "» не може посилатися напряму через 1–∞ — додайте окрему проміжну таблицю-зв'язку (1 → ∞ від обох таблиць)."
            );
          }
        });
      });
    }
    checks.push({
      id: "relationships",
      title: "Зв'язки 1–∞ та цілісність графа",
      passed: relIssues.length === 0,
      detail: relIssues.length === 0
        ? (activeTables.length === 1
            ? "Поки що лише одна таблиця — розбийте її та додайте зв'язки 1–∞."
            : "Усі таблиці пов'язані коректними зв'язками 1–∞ у правильному напрямку.")
        : relIssues[0],
    });
    if (activeTables.length === 1 && (sc.entities || []).length > 1) {
      checks[checks.length - 1].passed = false;
    }

    // ---- CHECK 4: 2NF / 3NF Normalization (FD redundancy + misplaced attributes + M:N) ----
    var nfIssues = [];
    if (!hasCycle) {
      // 4a. Check every FD (det -> dep) for partial / transitive redundancy or misplacement
      (sc.fds || []).forEach(function (fd) {
        var depMeta = getAttrMeta(sc, fd.dep);
        var detNames = fd.det.map(function (id) {
          var m = getAttrMeta(sc, id);
          return m ? m.name : id;
        }).join(" + ");

        activeTables.forEach(function (t) {
          var hasDepLocally = t.attrs.some(function (a) { return a.attrId === fd.dep; });
          if (!hasDepLocally) return;

          var tAnc = getAncAttrs(t.id);
          // 1) Does table T even determine dep on sampleRows?
          // (Catches e.g. putting "Кількість у замовленні" inside "Товари")
          var detCheck = checkFunctionalDetermines(sampleRows, tAnc, [fd.dep]);
          // If T has only dep itself (like an extracted lookup table e.g. Країни(Країна)), skip
          if (t.attrs.length === 1 && (parentsOf[t.id] || []).length === 0) {
            return;
          }
          // Check if T's own key/other attrs determine dep
          var tWithoutDep = tAnc.filter(function (id) { return id !== fd.dep; });
          if (tWithoutDep.length > 0) {
            var badPlacement = checkFunctionalDetermines(sampleRows, tWithoutDep, [fd.dep]);
            if (badPlacement) {
              nfIssues.push(
                "Поле «" + (depMeta ? depMeta.name : fd.dep) + "» не належить таблиці «" + t.name + "»: " +
                "для одного значення («" + badPlacement.detVal + "») воно має різні значення (" +
                badPlacement.v1 + " та " + badPlacement.v2 + "). Перенесіть його в таблицю, де є «" + detNames + "»."
              );
              return;
            }
          }

          // 2) Check 2NF / 3NF redundancy: is table T strictly finer-grained than fd.det?
          // If distinctCount(tAnc) > distinctCount(fd.det), then fd.dep repeats across rows of T!
          var dTable = distinctCount(sampleRows, tAnc);
          var dDet = distinctCount(sampleRows, fd.det);
          if (dTable > dDet) {
            nfIssues.push(
              "Порушення нормалізації (2НФ/3НФ) у таблиці «" + t.name + "»: поле «" +
              (depMeta ? depMeta.name : fd.dep) + "» залежить лише від «" + detNames +
              "» (" + dDet + " унік. значень замість " + dTable + " рядків таблиці) і буде дублюватися. " +
              "Винесіть «" + detNames + "» та залежні поля в окрему батьківську таблицю."
            );
          }
        });
      });

      // 4b. Check M:N pairs explicitly
      (sc.m2mPairs || []).forEach(function (pair) {
        var metaA = getAttrMeta(sc, pair.a);
        var metaB = getAttrMeta(sc, pair.b);
        var tblA = activeTables.filter(function (t) {
          return t.attrs.some(function (a) { return a.attrId === pair.a; });
        })[0];
        var tblB = activeTables.filter(function (t) {
          return t.attrs.some(function (a) { return a.attrId === pair.b; });
        })[0];
        if (tblA && tblB && tblA.id === tblB.id) {
          nfIssues.push(
            "Зв'язок «" + pair.label + "» є багато-до-багатьох (M:N): «" +
            (metaA ? metaA.name : pair.a) + "» і «" + (metaB ? metaB.name : pair.b) +
            "» не мають лежати в одній таблиці «" + tblA.name + "» — розділіть їх і додайте проміжну таблицю-зв'язку."
          );
        }
      });

      // 4c. Check that non-junction attributes weren't split into disconnected 1:1 shards without key
      activeTables.forEach(function (t) {
        if (t.attrs.length === 0 && (parentsOf[t.id] || []).length < 2) {
          nfIssues.push("Таблиця «" + t.name + "» порожня — додайте в неї поля або видаліть її.");
        }
      });
    }
    checks.push({
      id: "normalForm",
      title: "Нормалізація (2НФ / 3НФ — без надлишковості)",
      passed: !hasCycle && nfIssues.length === 0,
      detail: nfIssues.length === 0
        ? "Часткових і транзитивних залежностей не виявлено — кожен атрибут зберігається в єдиному місці без дублювання."
        : nfIssues[0],
    });

    // ---- CHECK 5: Insertion Anomaly Stress-Test (Independent Entities) ----
    var anomalyFails = [];
    var anomalyPasses = [];
    if (!hasCycle) {
      (sc.entities || []).forEach(function (ent) {
        if (!ent.independent) return;
        var expectedDistinct = distinctCount(sampleRows, ent.keyAttrs);
        // Must exist a table containing ent.keyAttrs whose granularity equals expectedDistinct
        var matchingTbl = null;
        for (var i = 0; i < activeTables.length; i++) {
          var t = activeTables[i];
          var hasKeys = ent.keyAttrs.every(function (kid) {
            return t.attrs.some(function (a) { return a.attrId === kid; });
          });
          if (!hasKeys) continue;
          var tAnc = getAncAttrs(t.id);
          if (distinctCount(sampleRows, tAnc) === expectedDistinct) {
            matchingTbl = t;
            break;
          }
        }
        if (matchingTbl) {
          anomalyPasses.push(ent.insertTest);
        } else {
          anomalyFails.push("«" + ent.insertTest + "» — не виконується (винесіть сутність «" + ent.label + "» у власну таблицю).");
        }
      });
    }
    checks.push({
      id: "anomalies",
      title: "Стрес-тест на аномалії додавання",
      passed: !hasCycle && anomalyFails.length === 0,
      detail: anomalyFails.length === 0
        ? "Пройдено (" + anomalyPasses.length + "/" + anomalyPasses.length + "): " + anomalyPasses.join("; ") + "."
        : anomalyFails[0],
    });

    // ---- CHECK 6: Lossless Join Reconstruction on real sampleRows ----
    var losslessPass = false;
    var losslessDetail = "";
    if (!coveragePass || hasCycle || relIssues.length > 0) {
      losslessDetail = "Спершу розподіліть усі поля й налаштуйте коректні зв'язки 1–∞ для перевірки відновлення даних.";
    } else {
      // Simulate projecting sampleRows into student's tables with synthetic PK/FK ids
      // and joining them back along student's declared relationships!
      var proj = {}; // tid -> { rows: [{ _id, data, fk: { parentId: parentRowId } }], keyToId: {} }

      // Topological sort: parents before children
      var topo = [];
      var inDeg = {};
      activeTables.forEach(function (t) { inDeg[t.id] = (parentsOf[t.id] || []).length; });
      var q = activeTables.filter(function (t) { return inDeg[t.id] === 0; }).map(function (t) { return t.id; });
      while (q.length) {
        var u = q.shift();
        topo.push(u);
        (childrenOf[u] || []).forEach(function (v) {
          inDeg[v]--;
          if (inDeg[v] === 0) q.push(v);
        });
      }

      if (topo.length !== activeTables.length) {
        losslessDetail = "Неможливо відновити дані через циклічність зв'язків.";
      } else {
        // Populate each table from sampleRows
        var rowIdsPerSample = []; // sampleIdx -> { tid: rowId }
        for (var si = 0; si < sampleRows.length; si++) rowIdsPerSample.push({});

        topo.forEach(function (tid) {
          var t = tableById[tid];
          var localIds = t.attrs.map(function (a) { return a.attrId; });
          var pIds = parentsOf[tid] || [];
          var tableRows = [];
          var keyMap = {};
          for (var si = 0; si < sampleRows.length; si++) {
            var srow = sampleRows[si];
            var fkObj = {};
            var fkParts = [];
            for (var pi = 0; pi < pIds.length; pi++) {
              var pid = pIds[pi];
              fkObj[pid] = rowIdsPerSample[si][pid];
              fkParts.push(pid + "=" + fkObj[pid]);
            }
            var sig = tupleKey(srow, localIds) + "|" + fkParts.join(",");
            if (keyMap[sig] === undefined) {
              var newId = tableRows.length + 1;
              keyMap[sig] = newId;
              var dataCopy = {};
              localIds.forEach(function (aid) { dataCopy[aid] = srow[aid]; });
              tableRows.push({ _id: newId, data: dataCopy, fk: fkObj });
            }
            rowIdsPerSample[si][tid] = keyMap[sig];
          }
          proj[tid] = tableRows;
        });

        // Reconstruct by joining all tables along activeRels (BFS order over undirected graph)
        var joinedIds = {};
        var startTid = topo[topo.length - 1]; // start from a leaf (fact/junction table)
        var acc = proj[startTid].map(function (r) {
          var obj = { _ids: {}, data: Object.assign({}, r.data) };
          obj._ids[startTid] = r._id;
          return obj;
        });
        joinedIds[startTid] = true;

        var safety = 0;
        while (Object.keys(joinedIds).length < activeTables.length && safety < 30) {
          safety++;
          var nextRel = null;
          var nextTid = null;
          var direction = null; // "up" (join parent) or "down" (join child)
          for (var ri = 0; ri < activeRels.length; ri++) {
            var r = activeRels[ri];
            if (joinedIds[r.childId] && !joinedIds[r.parentId]) {
              nextRel = r; nextTid = r.parentId; direction = "up"; break;
            }
            if (joinedIds[r.parentId] && !joinedIds[r.childId]) {
              nextRel = r; nextTid = r.childId; direction = "down"; break;
            }
          }
          if (!nextTid) break;

          // Also collect ALL edges connecting nextTid to already-joined tables
          var relsToJoined = activeRels.filter(function (r) {
            return (r.parentId === nextTid && joinedIds[r.childId]) ||
                   (r.childId === nextTid && joinedIds[r.parentId]);
          });

          var nextAcc = [];
          var candRows = proj[nextTid];
          for (var ai = 0; ai < acc.length; ai++) {
            var curRow = acc[ai];
            for (var ci = 0; ci < candRows.length; ci++) {
              var cand = candRows[ci];
              var match = true;
              for (var rji = 0; rji < relsToJoined.length; rji++) {
                var rr = relsToJoined[rji];
                if (rr.parentId === nextTid) {
                  // cand is parent, curRow has child
                  var childRowId = curRow._ids[rr.childId];
                  var childObj = proj[rr.childId][childRowId - 1];
                  if (!childObj || childObj.fk[nextTid] !== cand._id) {
                    match = false; break;
                  }
                } else {
                  // cand is child, curRow has parent
                  var parentRowId = curRow._ids[rr.parentId];
                  if (cand.fk[rr.parentId] !== parentRowId) {
                    match = false; break;
                  }
                }
              }
              if (match) {
                var mergedIds = Object.assign({}, curRow._ids);
                mergedIds[nextTid] = cand._id;
                nextAcc.push({
                  _ids: mergedIds,
                  data: Object.assign({}, curRow.data, cand.data),
                });
                if (nextAcc.length > sampleRows.length * 8) break;
              }
            }
            if (nextAcc.length > sampleRows.length * 8) break;
          }
          acc = nextAcc;
          joinedIds[nextTid] = true;
        }

        // Compare reconstructed tuples to sampleRows
        var allAttrIds = allAttrs.map(function (a) { return a.id; });
        var origSet = sampleRows.map(function (r) { return tupleKey(r, allAttrIds); }).sort();
        var recSet = acc.map(function (r) { return tupleKey(r.data, allAttrIds); }).sort();
        var exactMatch = origSet.length === recSet.length && origSet.every(function (v, idx) {
          return v === recSet[idx];
        });

        if (exactMatch) {
          losslessPass = true;
          losslessDetail = "Вихідна таблиця (" + sampleRows.length + " рядків) точно відновлюється через INNER JOIN без зайвих і загублених записів.";
        } else {
          losslessDetail =
            "Під час об'єднання таблиць за вашими зв'язками отримано " + recSet.length +
            " рядків замість " + origSet.length + " — перевірте зв'язки та розташування полів (втрата або розмноження рядків).";
        }
      }
    }
    checks.push({
      id: "lossless",
      title: "Відновлення вихідної таблиці (Lossless Join)",
      passed: losslessPass,
      detail: losslessDetail,
    });

    var passedCount = checks.filter(function (c) { return c.passed; }).length;
    return {
      allPassed: passedCount === checks.length,
      passedCount: passedCount,
      totalCount: checks.length,
      checks: checks,
    };
  }

  /* =========================================================
     Live SQL DDL Generator
     ========================================================= */
  function slugifyCol(name) {
    return String(name || "field")
      .trim()
      .replace(/,/g, "")
      .replace(/\s+/g, "_")
      .replace(/[^\p{L}\p{N}_]/gu, "");
  }

  function generateSqlDdl() {
    var sc = currentScenario();
    if (!state.tables.length) return "-- Додайте таблиці на схему";
    var blocks = state.tables.map(function (t) {
      var lines = [];
      var pkCols = [];
      if (t.hasSurrogatePk) {
        lines.push("  id INTEGER PRIMARY KEY");
      }
      t.attrs.forEach(function (a) {
        var meta = getAttrMeta(sc, a.attrId);
        var colName = meta ? slugifyCol(meta.name) : a.attrId;
        var sqlType = meta ? meta.sqlType : "TEXT";
        lines.push('  "' + colName + '" ' + sqlType + " NOT NULL");
        if (a.isPk && !t.hasSurrogatePk) pkCols.push('"' + colName + '"');
      });
      var fks = state.rels.filter(function (r) { return r.childId === t.id; });
      fks.forEach(function (r) {
        var pTbl = getTableById(r.parentId);
        if (!pTbl) return;
        var fkCol = slugifyFk(pTbl.name);
        lines.push('  "' + fkCol + '" INTEGER NOT NULL REFERENCES "' + pTbl.name + '"(id)');
        if (r.fkIsPk && !t.hasSurrogatePk) pkCols.push('"' + fkCol + '"');
      });
      if (!t.hasSurrogatePk && pkCols.length > 0) {
        lines.push("  PRIMARY KEY (" + pkCols.join(", ") + ")");
      }
      return 'CREATE TABLE "' + t.name + '" (\n' + (lines.length ? lines.join(",\n") : "  -- додайте поля") + "\n);";
    });
    return blocks.join("\n\n");
  }

  /* =========================================================
     AI Handoff Prompt Builder
     ========================================================= */
  function buildAiPrompt() {
    var sc = currentScenario();
    var lines = [
      "Допоможи розібратися із проєктуванням реляційної бази даних (підготовка до олімпіади з ІТ, рівень MS Access / 3НФ).",
      "",
      "Задача: " + sc.title + " (" + sc.difficulty + ")",
      "Умова: " + sc.summary,
      "Поля вихідної таблиці: " + sc.attributes.map(function (a) { return a.name; }).join(", "),
      "",
      "Моя поточна схема:",
    ];
    state.tables.forEach(function (t) {
      var cols = [];
      if (t.hasSurrogatePk) cols.push("id [PK]");
      t.attrs.forEach(function (a) {
        var m = getAttrMeta(sc, a.attrId);
        cols.push((m ? m.name : a.attrId) + (a.isPk ? " [PK]" : ""));
      });
      state.rels.filter(function (r) { return r.childId === t.id; }).forEach(function (r) {
        var p = getTableById(r.parentId);
        if (p) cols.push(slugifyFk(p.name) + " [FK → " + p.name + "]" + (r.fkIsPk ? " [PK]" : ""));
      });
      lines.push("- " + t.name + ": " + (cols.length ? cols.join(", ") : "(порожня)"));
    });
    if (state.rels.length) {
      lines.push("Зв'язки 1–∞:");
      state.rels.forEach(function (r) {
        var p = getTableById(r.parentId);
        var c = getTableById(r.childId);
        if (p && c) lines.push("- " + p.name + " (1) → " + c.name + " (∞)");
      });
    }
    if (state.lastReport) {
      lines.push("");
      lines.push("Результат автоперевірки (" + state.lastReport.passedCount + "/" + state.lastReport.totalCount + "):");
      state.lastReport.checks.forEach(function (c) {
        lines.push((c.passed ? "✓ " : "✗ ") + c.title + ": " + c.detail);
      });
    }
    lines.push("");
    lines.push("Поясни українською, що саме варто виправити в таблицях, ключах або зв'язках 1–∞ (без готової повної відповіді, а з навідними кроками).");
    return lines.join("\n");
  }

  /* =========================================================
     Rendering
     ========================================================= */
  function renderScenarioPicker() {
    if (!elSelect) return;
    elSelect.innerHTML = SCENARIOS.map(function (sc, i) {
      var done = state.solvedIds.indexOf(sc.id) !== -1 ? "✓ " : "";
      return '<option value="' + i + '"' + (i === state.scenarioIdx ? " selected" : "") + ">" +
        escHtml(done + (i + 1) + ". " + sc.title + " (" + sc.difficulty + ")") + "</option>";
    }).join("");

    var solved = state.solvedIds.length;
    var total = SCENARIOS.length;
    var pct = total ? Math.round((solved / total) * 100) : 0;
    if (elProgressText) elProgressText.textContent = solved + " / " + total;
    if (elProgressBar) {
      elProgressBar.style.width = pct + "%";
      elProgressBar.setAttribute("aria-valuenow", String(pct));
    }
  }

  function renderExcelPreview() {
    var sc = currentScenario();
    if (!elExcelHead || !elExcelBody) return;
    elExcelHead.innerHTML = "<tr>" + sc.attributes.map(function (a) {
      return "<th>" + escHtml(a.name) + "</th>";
    }).join("") + "</tr>";
    elExcelBody.innerHTML = (sc.sampleRows || []).map(function (row) {
      return "<tr>" + sc.attributes.map(function (a) {
        return "<td>" + escHtml(row[a.id]) + "</td>";
      }).join("") + "</tr>";
    }).join("");
  }

  function renderSidebar() {
    var sc = currentScenario();
    if (elSummary) elSummary.textContent = sc.summary || "";
    if (elHintText) elHintText.textContent = sc.hint || "";

    var placedMap = {};
    state.tables.forEach(function (t) {
      t.attrs.forEach(function (a) {
        placedMap[a.attrId] = t.name;
      });
    });

    var placedCount = 0;
    sc.attributes.forEach(function (a) {
      if (placedMap[a.id]) placedCount++;
    });
    if (elBankCount) elBankCount.textContent = placedCount + " / " + sc.attributes.length;

    if (elMobileTargetPills) {
      elMobileTargetPills.innerHTML = state.tables.map(function (t) {
        var activeCls = t.id === state.activeTableId ? " is-active" : "";
        return '<button type="button" class="dbm-target-pill' + activeCls + '" data-mobile-target="' + escHtml(t.id) + '">' + escHtml(t.name) + "</button>";
      }).join("");
    }

    if (elBankList) {
      elBankList.innerHTML = sc.attributes.map(function (a) {
        var inTbl = placedMap[a.id];
        var cls = "dbm-attr-chip" + (inTbl ? " is-placed" : "");
        var rightHtml = inTbl
          ? '<span class="dbm-attr-chip-placed-tag">✓ ' + escHtml(inTbl) + "</span>"
          : '<span class="dbm-attr-chip-icon" aria-hidden="true">+</span>';
        return '<button type="button" class="' + cls + '" draggable="true" data-bank-attr="' + escHtml(a.id) + '" title="Клікніть або перетягніть у таблицю">' +
          '<span class="dbm-attr-chip-main">' +
            '<span class="dbm-attr-chip-name">' + escHtml(a.name) + "</span>" +
            '<span class="dbm-attr-chip-sample">· ' + escHtml(a.sample) + "</span>" +
          "</span>" +
          rightHtml +
        "</button>";
      }).join("");
    }
  }

  function renderCanvas() {
    var sc = currentScenario();
    if (!elCanvasInner) return;

    // Compute dynamic canvas bounds
    var maxX = 760;
    var maxY = 320;
    state.tables.forEach(function (t) {
      var relCount = state.rels.filter(function (r) { return r.childId === t.id; }).length;
      var estH = 84 + (t.attrs.length + relCount + (t.hasSurrogatePk ? 1 : 0)) * 30;
      if (t.x + 250 > maxX) maxX = t.x + 250;
      if (t.y + estH + 28 > maxY) maxY = t.y + estH + 28;
    });
    elCanvasInner.style.minWidth = maxX + "px";
    elCanvasInner.style.minHeight = maxY + "px";

    if (!state.tables.length) {
      elCanvasInner.innerHTML =
        '<div class="dbm-empty-canvas">' +
          "<div>Натисніть <strong>+ Таблиця</strong>, щоб створити першу таблицю.</div>" +
        "</div>";
      return;
    }

    var cardsHtml = state.tables.map(function (t) {
      var isActive = t.id === state.activeTableId;
      var fkRels = state.rels.filter(function (r) { return r.childId === t.id; });
      var rowsHtml = [];

      if (t.hasSurrogatePk) {
        rowsHtml.push(
          '<li class="dbm-field-row is-pk" data-field-anchor="pk">' +
            '<span class="dbm-field-name">id</span>' +
            '<span class="dbm-field-actions">' +
              '<button type="button" class="dbm-key-pill pk" data-toggle-surrogate="' + escHtml(t.id) + '" title="Прибрати сурогатний id (щоб задати власний ключ)">PK</button>' +
            "</span>" +
          "</li>"
        );
      }

      t.attrs.forEach(function (a) {
        var meta = getAttrMeta(sc, a.attrId);
        var label = meta ? meta.name : a.attrId;
        var pkCls = a.isPk ? "dbm-key-pill pk" : "dbm-key-pill pk-off";
        rowsHtml.push(
          '<li class="dbm-field-row' + (a.isPk ? " is-pk" : "") + '" data-field-attr="' + escHtml(a.attrId) + '">' +
            '<span class="dbm-field-name" title="' + escHtml(label) + '">' + escHtml(label) + "</span>" +
            '<span class="dbm-field-actions">' +
              '<button type="button" class="' + pkCls + '" data-toggle-pk="' + escHtml(t.id) + "|" + escHtml(a.attrId) + '" title="Позначити або зняти первинний ключ (PK)">PK</button>' +
              '<button type="button" class="dbm-field-rm-btn" data-rm-attr="' + escHtml(t.id) + "|" + escHtml(a.attrId) + '" title="Прибрати поле з таблиці" aria-label="Прибрати поле">×</button>' +
            "</span>" +
          "</li>"
        );
      });

      fkRels.forEach(function (r) {
        var pTbl = getTableById(r.parentId);
        if (!pTbl) return;
        var fkName = slugifyFk(pTbl.name);
        var pkPill = !t.hasSurrogatePk
          ? '<button type="button" class="dbm-key-pill ' + (r.fkIsPk ? "pk" : "pk-off") + '" data-toggle-fk-pk="' + escHtml(r.id) + '" title="Включити FK до складеного первинного ключа">PK</button>'
          : "";
        rowsHtml.push(
          '<li class="dbm-field-row' + (r.fkIsPk ? " is-pk" : "") + '" data-fk-rel="' + escHtml(r.id) + '">' +
            '<span class="dbm-field-name" title="Зовнішній ключ → ' + escHtml(pTbl.name) + '">' + escHtml(fkName) + "</span>" +
            '<span class="dbm-field-actions">' +
              pkPill +
              '<span class="dbm-key-pill fk" title="Зв\'язок із таблицею «' + escHtml(pTbl.name) + '»">FK</span>' +
            "</span>" +
          "</li>"
        );
      });

      if (!t.attrs.length && !fkRels.length) {
        var placeholder = isActive ? "Оберіть поля з «Банку полів»" : "Клікніть, щоб обрати таблицю";
        rowsHtml.push('<li class="dbm-table-empty-drop">' + placeholder + "</li>");
      }

      var restoreIdHtml = !t.hasSurrogatePk
        ? '<div class="dbm-restore-id-row"><button type="button" class="dbm-card-mini-btn" data-toggle-surrogate="' + escHtml(t.id) + '">+ Повернути id (PK)</button></div>'
        : "";

      return (
        '<div class="dbm-table-card' + (isActive ? " is-active" : "") + '" data-table-id="' + escHtml(t.id) + '" style="left:' + t.x + "px;top:" + t.y + 'px;">' +
          '<div class="dbm-table-head" data-drag-table="' + escHtml(t.id) + '">' +
            '<div class="dbm-table-name-wrap">' +
              '<input type="text" class="dbm-table-name-input" data-rename-table="' + escHtml(t.id) + '" value="' + escHtml(t.name) + '" title="Натисніть, щоб перейменувати таблицю" aria-label="Назва таблиці" maxlength="32">' +
              '<span class="dbm-edit-hint" aria-hidden="true">✎</span>' +
            "</div>" +
            '<button type="button" class="dbm-table-del-btn" data-del-table="' + escHtml(t.id) + '" title="Видалити таблицю" aria-label="Видалити таблицю">×</button>' +
          "</div>" +
          '<ul class="dbm-table-fields">' + rowsHtml.join("") + "</ul>" +
          restoreIdHtml +
        "</div>"
      );
    }).join("");

    elCanvasInner.innerHTML = '<svg class="dbm-svg-layer" id="dbm-svg-layer" aria-hidden="true"></svg>' + cardsHtml;
    renderRelationshipLines();
  }

  function renderRelationshipLines() {
    var svg = document.getElementById("dbm-svg-layer");
    if (!svg || !elCanvasInner) return;
    var innerRect = elCanvasInner.getBoundingClientRect();
    var parts = [];

    state.rels.forEach(function (r) {
      var pCard = elCanvasInner.querySelector('.dbm-table-card[data-table-id="' + r.parentId + '"]');
      var cCard = elCanvasInner.querySelector('.dbm-table-card[data-table-id="' + r.childId + '"]');
      if (!pCard || !cCard) return;

      var pRect = pCard.getBoundingClientRect();
      var cRect = cCard.getBoundingClientRect();
      var fkRow = cCard.querySelector('.dbm-field-row[data-fk-rel="' + r.id + '"]');
      var pkRow = pCard.querySelector(".dbm-field-row.is-pk") || pCard.querySelector(".dbm-field-row");

      var pY = pkRow
        ? (pkRow.getBoundingClientRect().top + pkRow.getBoundingClientRect().height / 2 - innerRect.top)
        : (pRect.top + 48 - innerRect.top);
      var cY = fkRow
        ? (fkRow.getBoundingClientRect().top + fkRow.getBoundingClientRect().height / 2 - innerRect.top)
        : (cRect.top + 60 - innerRect.top);

      var pLeft = pRect.left - innerRect.left;
      var pRight = pRect.right - innerRect.left;
      var cLeft = cRect.left - innerRect.left;
      var cRight = cRect.right - innerRect.left;

      var x1, x2, dir1, dir2;
      if (pRight + 16 <= cLeft) {
        x1 = pRight; x2 = cLeft; dir1 = 1; dir2 = -1;
      } else if (cRight + 16 <= pLeft) {
        x1 = pLeft; x2 = cRight; dir1 = -1; dir2 = 1;
      } else {
        x1 = pRight; x2 = cRight; dir1 = 1; dir2 = 1;
      }

      var dx = Math.max(48, Math.abs(x2 - x1) * 0.45);
      var cx1 = x1 + dir1 * dx;
      var cx2 = x2 + dir2 * dx;
      var d = "M " + x1.toFixed(1) + " " + pY.toFixed(1) +
              " C " + cx1.toFixed(1) + " " + pY.toFixed(1) + ", " +
              cx2.toFixed(1) + " " + cY.toFixed(1) + ", " +
              x2.toFixed(1) + " " + cY.toFixed(1);

      var midX = 0.125 * x1 + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x2;
      var midY = 0.125 * pY + 0.375 * pY + 0.375 * cY + 0.125 * cY;

      var oneX = x1 + dir1 * 20;
      var infX = x2 + dir2 * 20;
      var isSel = state.selectedRelId === r.id;

      parts.push(
        '<g class="dbm-rel-group' + (isSel ? " is-selected" : "") + '" data-rel-id="' + escHtml(r.id) + '">' +
          '<path class="dbm-rel-hit" d="' + d + '" data-rel-click="' + escHtml(r.id) + '"></path>' +
          '<path class="dbm-rel-line" d="' + d + '"></path>' +
          '<text class="dbm-rel-end-label" x="' + oneX.toFixed(1) + '" y="' + (pY - 8).toFixed(1) + '" text-anchor="middle">1</text>' +
          '<text class="dbm-rel-end-label" x="' + infX.toFixed(1) + '" y="' + (cY - 8).toFixed(1) + '" text-anchor="middle">∞</text>' +
          '<rect class="dbm-rel-pill-bg" x="' + (midX - 20).toFixed(1) + '" y="' + (midY - 10).toFixed(1) + '" width="40" height="20" rx="10" data-rel-click="' + escHtml(r.id) + '"></rect>' +
          '<text class="dbm-rel-pill-text" x="' + midX.toFixed(1) + '" y="' + midY.toFixed(1) + '">1–∞</text>' +
        "</g>"
      );
    });
    svg.innerHTML = parts.join("");
  }

  function renderDdl() {
    if (elDdlCode && elDdlBox && !elDdlBox.hidden) {
      elDdlCode.textContent = generateSqlDdl();
    }
  }

  function renderResults() {
    if (!elResults) return;
    var hasNext = state.scenarioIdx + 1 < SCENARIOS.length;
    var isSolvedNow = Boolean(state.lastReport && state.lastReport.allPassed);

    if (elBtnNext && elBtnCheck) {
      if (isSolvedNow && hasNext) {
        elBtnNext.hidden = false;
        elBtnCheck.className = "dbm-btn-secondary-check";
      } else {
        elBtnNext.hidden = true;
        elBtnCheck.className = "dbm-btn-primary";
      }
    }

    if (!state.lastReport) {
      elResults.hidden = true;
      return;
    }
    var rep = state.lastReport;
    elResults.hidden = false;
    var bannerCls = rep.allPassed ? "dbm-results-banner is-pass" : "dbm-results-banner is-fail";
    var bannerMsg = rep.allPassed
      ? "✓ Схема коректна (3НФ) — пройдено всі " + rep.totalCount + " перевірок!"
      : "Потрібні правки — пройдено " + rep.passedCount + " з " + rep.totalCount + " перевірок";

    // Show failing checks first with full actionable detail; passing checks stay ultra-compact 1-line rows
    var orderedChecks = rep.checks.filter(function (c) { return !c.passed; })
      .concat(rep.checks.filter(function (c) { return c.passed; }));

    var itemsHtml = orderedChecks.map(function (c) {
      var cls = "dbm-check-item " + (c.passed ? "is-pass" : "is-fail");
      var detailHtml = c.passed ? "" : '<div class="dbm-check-detail">' + escHtml(c.detail) + "</div>";
      return (
        '<li class="' + cls + '">' +
          '<span class="dbm-check-icon" aria-hidden="true">' + (c.passed ? "✓" : "✕") + "</span>" +
          '<div class="dbm-check-body">' +
            '<div class="dbm-check-title">' + escHtml(c.title) + "</div>" +
            detailHtml +
          "</div>" +
        "</li>"
      );
    }).join("");

    elResults.innerHTML =
      '<div class="' + bannerCls + '">' +
        "<span>" + escHtml(bannerMsg) + "</span>" +
      "</div>" +
      '<ul class="dbm-checks-list">' + itemsHtml + "</ul>";
  }

  function renderAiSlot() {
    if (!elAiSlot || !root.ItolympAiHandoff) return;
    var showAi = Boolean(state.lastReport && !state.lastReport.allPassed);
    elAiSlot.hidden = !showAi;
    if (showAi && !elAiSlot.dataset.rendered) {
      elAiSlot.innerHTML = root.ItolympAiHandoff.renderHtml({
        label: "Розібрати з ШІ",
        menuId: "dbm-ai-menu",
      });
      root.ItolympAiHandoff.bind(elAiSlot, function () {
        return buildAiPrompt();
      });
      elAiSlot.dataset.rendered = "1";
    }
  }

  function renderAll() {
    renderScenarioPicker();
    renderExcelPreview();
    renderSidebar();
    renderCanvas();
    renderDdl();
    renderResults();
    renderAiSlot();
  }

  /* =========================================================
     Event Handlers
     ========================================================= */
  if (elSelect) {
    elSelect.addEventListener("change", function () {
      initScenario(parseInt(elSelect.value, 10) || 0);
    });
  }

  function setExcelOpen(open) {
    if (!elExcelPanel || !elBtnExcel) return;
    elExcelPanel.hidden = !open;
    elBtnExcel.classList.toggle("is-active", open);
    elBtnExcel.setAttribute("aria-expanded", String(open));
  }

  if (elBtnExcel) {
    elBtnExcel.addEventListener("click", function () {
      setExcelOpen(elExcelPanel.hidden);
    });
  }

  if (elExcelClose) {
    elExcelClose.addEventListener("click", function () {
      setExcelOpen(false);
    });
  }

  if (elMobileTargetPills) {
    elMobileTargetPills.addEventListener("click", function (ev) {
      var pill = ev.target.closest("[data-mobile-target]");
      if (!pill) return;
      state.activeTableId = pill.getAttribute("data-mobile-target");
      renderSidebar();
      renderCanvas();
    });
  }

  if (elBtnAddTable) {
    elBtnAddTable.addEventListener("click", function () {
      closePopovers();
      addTable();
    });
  }

  if (elBtnAddRel) {
    elBtnAddRel.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var opening = elRelPopover.hidden;
      closePopovers();
      if (!opening) return;
      if (state.tables.length < 2) {
        addTable();
      }
      var opts = state.tables.map(function (t) {
        return '<option value="' + escHtml(t.id) + '">' + escHtml(t.name) + "</option>";
      }).join("");
      elRelParentSel.innerHTML = opts;
      elRelChildSel.innerHTML = opts;
      if (state.tables.length >= 2) {
        elRelParentSel.value = state.tables[0].id;
        elRelChildSel.value = state.tables[1].id;
      }
      if (elRelErr) elRelErr.hidden = true;
      elRelPopover.hidden = false;
      elBtnAddRel.setAttribute("aria-expanded", "true");
    });
  }

  if (elRelConfirm) {
    elRelConfirm.addEventListener("click", function () {
      var err = addRelationship(elRelParentSel.value, elRelChildSel.value);
      if (err) {
        elRelErr.textContent = err;
        elRelErr.hidden = false;
      } else {
        closePopovers();
      }
    });
  }

  if (elRelCancel) {
    elRelCancel.addEventListener("click", closePopovers);
  }

  if (elBtnHint) {
    elBtnHint.addEventListener("click", function () {
      var nextOpen = elHintBox.hidden;
      elHintBox.hidden = !nextOpen;
      elBtnHint.classList.toggle("is-active", nextOpen);
    });
  }

  if (elBtnDdl) {
    elBtnDdl.addEventListener("click", function () {
      var nextOpen = elDdlBox.hidden;
      elDdlBox.hidden = !nextOpen;
      elBtnDdl.classList.toggle("is-active", nextOpen);
      elBtnDdl.setAttribute("aria-expanded", String(nextOpen));
      if (nextOpen) renderDdl();
    });
  }

  if (elBtnDdlCopy) {
    elBtnDdlCopy.addEventListener("click", function () {
      var sql = generateSqlDdl();
      if (root.ItolympAiHandoff && root.ItolympAiHandoff.copyTextSync) {
        root.ItolympAiHandoff.copyTextSync(sql);
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(sql);
      }
      elBtnDdlCopy.textContent = "Скопійовано ✓";
      setTimeout(function () { elBtnDdlCopy.textContent = "Копіювати"; }, 1600);
    });
  }

  if (elBtnNext) {
    elBtnNext.addEventListener("click", function () {
      if (state.scenarioIdx + 1 < SCENARIOS.length) {
        initScenario(state.scenarioIdx + 1);
      }
    });
  }

  if (elBtnReset) {
    elBtnReset.addEventListener("click", function () {
      initScenario(state.scenarioIdx);
    });
  }

  if (elBtnCheck) {
    elBtnCheck.addEventListener("click", function () {
      closePopovers();
      var sc = currentScenario();
      var rep = evaluateSchema(sc, state.tables, state.rels);
      state.lastReport = rep;
      if (rep.allPassed && state.solvedIds.indexOf(sc.id) === -1) {
        state.solvedIds.push(sc.id);
        saveProgress();
        renderScenarioPicker();
      }
      renderResults();
      renderAiSlot();
      if (elResults && elResults.scrollIntoView) {
        elResults.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  }

  // Bank click & drag
  if (elBankList) {
    elBankList.addEventListener("click", function (ev) {
      var chip = ev.target.closest("[data-bank-attr]");
      if (!chip) return;
      addAttrToTable(chip.getAttribute("data-bank-attr"), state.activeTableId);
    });

    elBankList.addEventListener("dragstart", function (ev) {
      var chip = ev.target.closest("[data-bank-attr]");
      if (!chip) return;
      state.dragAttrId = chip.getAttribute("data-bank-attr");
      if (ev.dataTransfer) {
        ev.dataTransfer.setData("text/plain", state.dragAttrId);
        ev.dataTransfer.effectAllowed = "move";
      }
    });

    elBankList.addEventListener("dragend", function () {
      state.dragAttrId = null;
      document.querySelectorAll(".dbm-table-card.is-drop-target").forEach(function (el) {
        el.classList.remove("is-drop-target");
      });
    });
  }

  // Canvas delegated interactions (card selection, rename, delete, PK toggle, drag-drop, rel click)
  if (elCanvasInner) {
    elCanvasInner.addEventListener("click", function (ev) {
      var relEl = ev.target.closest("[data-rel-click]");
      if (relEl) {
        ev.stopPropagation();
        openRelEditPopover(relEl.getAttribute("data-rel-click"), ev.clientX, ev.clientY);
        return;
      }

      var delTbl = ev.target.closest("[data-del-table]");
      if (delTbl) {
        ev.stopPropagation();
        deleteTable(delTbl.getAttribute("data-del-table"));
        return;
      }

      var rmAttr = ev.target.closest("[data-rm-attr]");
      if (rmAttr) {
        ev.stopPropagation();
        var parts = rmAttr.getAttribute("data-rm-attr").split("|");
        removeAttrFromTable(parts[0], parts[1]);
        return;
      }

      var tPk = ev.target.closest("[data-toggle-pk]");
      if (tPk) {
        ev.stopPropagation();
        var p = tPk.getAttribute("data-toggle-pk").split("|");
        toggleAttrPk(p[0], p[1]);
        return;
      }

      var tSur = ev.target.closest("[data-toggle-surrogate]");
      if (tSur) {
        ev.stopPropagation();
        toggleSurrogatePk(tSur.getAttribute("data-toggle-surrogate"));
        return;
      }

      var tFkPk = ev.target.closest("[data-toggle-fk-pk]");
      if (tFkPk) {
        ev.stopPropagation();
        toggleFkPk(tFkPk.getAttribute("data-toggle-fk-pk"));
        return;
      }

      var card = ev.target.closest(".dbm-table-card[data-table-id]");
      if (card) {
        var tid = card.getAttribute("data-table-id");
        if (state.activeTableId !== tid) {
          state.activeTableId = tid;
          renderSidebar();
          renderCanvas();
        }
      }
    });

    elCanvasInner.addEventListener("input", function (ev) {
      var inp = ev.target.closest("[data-rename-table]");
      if (!inp) return;
      var tbl = getTableById(inp.getAttribute("data-rename-table"));
      if (tbl) {
        tbl.name = inp.value.trim() || tbl.name;
        renderSidebar();
        renderDdl();
      }
    });

    elCanvasInner.addEventListener("dragover", function (ev) {
      var card = ev.target.closest(".dbm-table-card[data-table-id]");
      if (!card) return;
      ev.preventDefault();
      card.classList.add("is-drop-target");
    });

    elCanvasInner.addEventListener("dragleave", function (ev) {
      var card = ev.target.closest(".dbm-table-card[data-table-id]");
      if (card) card.classList.remove("is-drop-target");
    });

    elCanvasInner.addEventListener("drop", function (ev) {
      var card = ev.target.closest(".dbm-table-card[data-table-id]");
      if (!card) return;
      ev.preventDefault();
      card.classList.remove("is-drop-target");
      var attrId = state.dragAttrId || (ev.dataTransfer && ev.dataTransfer.getData("text/plain"));
      if (attrId) {
        addAttrToTable(attrId, card.getAttribute("data-table-id"));
      }
    });

    // Pointer-based table card dragging on header
    var draggingCard = null;
    elCanvasInner.addEventListener("pointerdown", function (ev) {
      var head = ev.target.closest("[data-drag-table]");
      if (!head) return;
      if (ev.target.closest("input, button")) return;
      var tid = head.getAttribute("data-drag-table");
      var tbl = getTableById(tid);
      if (!tbl) return;
      state.activeTableId = tid;
      draggingCard = {
        tbl: tbl,
        cardEl: head.closest(".dbm-table-card"),
        startX: ev.clientX,
        startY: ev.clientY,
        origX: tbl.x,
        origY: tbl.y,
      };
      ev.preventDefault();
    });

    window.addEventListener("pointermove", function (ev) {
      if (!draggingCard) return;
      var nx = Math.max(12, Math.round(draggingCard.origX + (ev.clientX - draggingCard.startX)));
      var ny = Math.max(12, Math.round(draggingCard.origY + (ev.clientY - draggingCard.startY)));
      draggingCard.tbl.x = nx;
      draggingCard.tbl.y = ny;
      draggingCard.cardEl.style.left = nx + "px";
      draggingCard.cardEl.style.top = ny + "px";
      renderRelationshipLines();
    });

    window.addEventListener("pointerup", function () {
      if (!draggingCard) return;
      draggingCard = null;
      renderCanvas();
    });
  }

  function openRelEditPopover(relId, clientX, clientY) {
    if (!elRelEditPopover) return;
    var rel = null;
    for (var i = 0; i < state.rels.length; i++) {
      if (state.rels[i].id === relId) { rel = state.rels[i]; break; }
    }
    if (!rel) return;
    var pTbl = getTableById(rel.parentId);
    var cTbl = getTableById(rel.childId);
    state.selectedRelId = relId;
    renderRelationshipLines();

    elRelEditPopover.innerHTML =
      '<div class="dbm-rel-popover-desc">' +
        escHtml((pTbl ? pTbl.name : "") + " (1) → " + (cTbl ? cTbl.name : "") + " (∞)") +
      "</div>" +
      '<div class="dbm-rel-popover-btns">' +
        '<button type="button" class="dbm-rel-popover-btn" data-rel-flip="' + escHtml(relId) + '">⇄ Поміняти напрямок (1 ↔ ∞)</button>' +
        '<button type="button" class="dbm-rel-popover-btn is-danger" data-rel-del="' + escHtml(relId) + '">Видалити зв\'язок</button>' +
      "</div>";
    elRelEditPopover.hidden = false;

    var popW = elRelEditPopover.offsetWidth || 236;
    var popH = elRelEditPopover.offsetHeight || 116;
    var vw = window.innerWidth || 1200;
    var vh = window.innerHeight || 800;
    var left = Math.max(12, Math.min(vw - popW - 12, clientX - popW / 2));
    var top = clientY + 12;
    if (top + popH > vh - 12) top = Math.max(12, clientY - popH - 12);
    elRelEditPopover.style.left = left + "px";
    elRelEditPopover.style.top = top + "px";
  }

  if (elRelEditPopover) {
    elRelEditPopover.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var fl = ev.target.closest("[data-rel-flip]");
      if (fl) { flipRelationship(fl.getAttribute("data-rel-flip")); return; }
      var dl = ev.target.closest("[data-rel-del]");
      if (dl) { deleteRelationship(dl.getAttribute("data-rel-del")); return; }
    });
  }

  document.addEventListener("click", function (ev) {
    if (elRelPopover && !elRelPopover.hidden && !elRelPopover.contains(ev.target) && ev.target !== elBtnAddRel) {
      elRelPopover.hidden = true;
      if (elBtnAddRel) elBtnAddRel.setAttribute("aria-expanded", "false");
    }
    if (elRelEditPopover && !elRelEditPopover.hidden && !elRelEditPopover.contains(ev.target)) {
      elRelEditPopover.hidden = true;
      state.selectedRelId = null;
      renderRelationshipLines();
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape") {
      closePopovers();
      renderRelationshipLines();
    }
  });

  window.addEventListener("resize", function () {
    renderRelationshipLines();
  });

  // Expose pure grader for automated verification tests
  root.__DBM_DEBUG__ = {
    evaluateSchema: evaluateSchema,
    getState: function () { return state; },
    getScenario: currentScenario,
    addTable: addTable,
    addAttrToTable: addAttrToTable,
    addRelationship: addRelationship,
    initScenario: initScenario,
  };

  initScenario(0);
})(window);
