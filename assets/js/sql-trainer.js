(function () {
    'use strict';

    var STORAGE_SOLVED_KEY = 'itolymp_sql_trainer_solved_v1';
    var STORAGE_DRAFTS_KEY = 'itolymp_sql_trainer_drafts_v1';
    var SQL_WASM_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';

    var dataEl = document.getElementById('sql-trainer-data');
    if (!dataEl) return;

    var TRAINER_DATA;
    try {
        TRAINER_DATA = JSON.parse(dataEl.textContent);
    } catch (e) {
        console.error('Failed to parse SQL trainer payload:', e);
        return;
    }

    var databases = TRAINER_DATA.databases || [];
    if (!databases.length) return;

    // App state
    var SQL = null;
    var activeDbIndex = 0;
    var activeTaskIndex = 0;
    var dbInstance = null;
    var refDbInstance = null;
    var solvedMap = loadJson(STORAGE_SOLVED_KEY, {});
    var draftsMap = loadJson(STORAGE_DRAFTS_KEY, {});
    var openSchemaPreviews = {};

    // DOM elements
    var elDbTabs = document.getElementById('sql-db-tabs');
    var elProgressText = document.getElementById('sql-progress-text');
    var elProgressBar = document.getElementById('sql-progress-bar');
    var elResetProgress = document.getElementById('sql-reset-progress');
    var elDbOrigin = document.getElementById('sql-db-origin');
    var elDbTitle = document.getElementById('sql-db-title');
    var elDbSummary = document.getElementById('sql-db-summary');
    var elDbLinks = document.getElementById('sql-db-links');
    var elEngineStatus = document.getElementById('sql-engine-status');
    var elTaskList = document.getElementById('sql-task-list');
    var elSchemaList = document.getElementById('sql-schema-list');

    var elTaskNumber = document.getElementById('sql-task-number');
    var elTaskRef = document.getElementById('sql-task-ref');
    var elTaskDifficulty = document.getElementById('sql-task-difficulty');
    var elTaskSolvedBadge = document.getElementById('sql-task-solved-badge');
    var elTaskTitle = document.getElementById('sql-task-title');
    var elTaskPrompt = document.getElementById('sql-task-prompt');
    var elTaskNote = document.getElementById('sql-task-note');
    var elTaskTopics = document.getElementById('sql-task-topics');
    var elTaskExpectedMeta = document.getElementById('sql-task-expected-meta');

    var elEditor = document.getElementById('sql-editor');
    var elRunTime = document.getElementById('sql-run-time');
    var elBtnRun = document.getElementById('sql-btn-run');
    var elBtnCheck = document.getElementById('sql-btn-check');
    var elBtnResetDb = document.getElementById('sql-btn-reset-db');
    var elBtnHint = document.getElementById('sql-btn-hint');
    var elBtnSolution = document.getElementById('sql-btn-solution');

    var elHintBox = document.getElementById('sql-hint-box');
    var elHintText = document.getElementById('sql-hint-text');
    var elSolutionBox = document.getElementById('sql-solution-box');
    var elSolutionCode = document.getElementById('sql-solution-code');
    var elBtnUseSolution = document.getElementById('sql-btn-use-solution');

    var elFeedback = document.getElementById('sql-feedback');
    var elResultsCard = document.getElementById('sql-results-card');
    var elResultsMeta = document.getElementById('sql-results-meta');
    var elResultsWrap = document.getElementById('sql-results-wrap');

    function loadJson(key, fallback) {
        try {
            var raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function saveJson(key, obj) {
        try {
            localStorage.setItem(key, JSON.stringify(obj));
        } catch (e) {
            // ignore storage quota / privacy mode errors
        }
    }

    function escHtml(val) {
        return String(val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function getActiveDb() {
        return databases[activeDbIndex];
    }

    function getActiveTask() {
        return getActiveDb().tasks[activeTaskIndex];
    }

    function getTotalTasksCount() {
        var total = 0;
        for (var i = 0; i < databases.length; i++) {
            total += databases[i].tasks.length;
        }
        return total;
    }

    function getSolvedCountForDb(db) {
        var count = 0;
        for (var i = 0; i < db.tasks.length; i++) {
            if (solvedMap[db.tasks[i].id]) count++;
        }
        return count;
    }

    function getTotalSolvedCount() {
        var total = 0;
        for (var i = 0; i < databases.length; i++) {
            total += getSolvedCountForDb(databases[i]);
        }
        return total;
    }

    function setEngineStatus(text, state) {
        elEngineStatus.textContent = text;
        elEngineStatus.className = 'sql-engine-pill is-' + state;
    }

    function setControlsEnabled(enabled) {
        elBtnRun.disabled = !enabled;
        elBtnCheck.disabled = !enabled;
        elBtnResetDb.disabled = !enabled;
    }

    function initDatabaseInstance() {
        if (!SQL) return;
        var dbMeta = getActiveDb();
        try {
            if (dbInstance) {
                dbInstance.close();
                dbInstance = null;
            }
            if (refDbInstance) {
                refDbInstance.close();
                refDbInstance = null;
            }
            dbInstance = new SQL.Database();
            dbInstance.run(dbMeta.seed_sql);

            // Separate pristine database for reference solution evaluation
            refDbInstance = new SQL.Database();
            refDbInstance.run(dbMeta.seed_sql);

            setEngineStatus('SQLite готовий · ' + dbMeta.schema.length + ' табл.', 'ready');
            setControlsEnabled(true);
        } catch (err) {
            console.error('Seed SQL error:', err);
            setEngineStatus('Помилка ініціалізації БД', 'error');
            showFeedback('error', 'Не вдалося ініціалізувати базу даних', String(err.message || err));
        }
    }

    function renderProgress() {
        var solved = getTotalSolvedCount();
        var total = getTotalTasksCount();
        var pct = total ? Math.round((solved / total) * 100) : 0;
        elProgressText.textContent = 'Розв\'язано: ' + solved + ' / ' + total;
        elProgressBar.style.width = pct + '%';
        elProgressBar.setAttribute('aria-valuenow', String(pct));
    }

    function renderDbTabs() {
        var html = [];
        for (var i = 0; i < databases.length; i++) {
            var db = databases[i];
            var solved = getSolvedCountForDb(db);
            var total = db.tasks.length;
            var isActive = i === activeDbIndex;
            var allDone = solved === total && total > 0;
            html.push(
                '<button type="button" class="sql-db-tab' + (isActive ? ' active' : '') + '" data-db-idx="' + i + '" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '">' +
                '<span class="sql-db-tab-title">' + escHtml(db.title) + '</span>' +
                '<span class="sql-db-tab-count' + (allDone ? ' done' : '') + '">' + solved + '/' + total + '</span>' +
                '</button>'
            );
        }
        elDbTabs.innerHTML = html.join('');
    }

    function renderDbMeta() {
        var db = getActiveDb();
        elDbOrigin.textContent = db.origin;
        elDbTitle.textContent = db.title;
        elDbSummary.textContent = db.summary;
        var linksHtml = [];
        for (var i = 0; i < db.links.length; i++) {
            var lnk = db.links[i];
            var isVideo = lnk.kind === 'video';
            var cls = isVideo ? 'sql-origin-link video' : 'sql-origin-link';
            var icon = isVideo ? 'lni-youtube' : 'lni-files';
            linksHtml.push(
                '<a class="' + cls + '" href="' + escHtml(lnk.url) + '" target="_blank" rel="noopener">' +
                '<i class="' + icon + '"></i> ' + escHtml(lnk.label) +
                '</a>'
            );
        }
        elDbLinks.innerHTML = linksHtml.join('');
    }

    function difficultyClass(diff) {
        if (diff === 'Базовий') return 'easy';
        if (diff === 'Середній') return 'medium';
        return 'hard';
    }

    function renderTaskList() {
        var db = getActiveDb();
        var html = [];
        for (var i = 0; i < db.tasks.length; i++) {
            var t = db.tasks[i];
            var isSolved = !!solvedMap[t.id];
            var isActive = i === activeTaskIndex;
            html.push(
                '<button type="button" class="sql-task-item' + (isActive ? ' active' : '') + (isSolved ? ' solved' : '') + '" data-task-idx="' + i + '">' +
                '<span class="sql-task-check" aria-hidden="true">' + (isSolved ? '✓' : t.number) + '</span>' +
                '<span class="sql-task-item-body">' +
                '<span class="sql-task-item-title">' + escHtml(t.title) + '</span>' +
                '<span class="sql-task-item-meta">' +
                '<span class="sql-diff-dot ' + difficultyClass(t.difficulty) + '">' + escHtml(t.difficulty) + '</span>' +
                '<span class="sql-ref-mini">' + escHtml(t.olympiad_ref) + '</span>' +
                '</span>' +
                '</span>' +
                '</button>'
            );
        }
        elTaskList.innerHTML = html.join('');
    }

    function renderSchemaExplorer() {
        var db = getActiveDb();
        var html = [];
        for (var i = 0; i < db.schema.length; i++) {
            var tbl = db.schema[i];
            var colsHtml = [];
            for (var j = 0; j < tbl.columns.length; j++) {
                var c = tbl.columns[j];
                var keyBadge = '';
                if (c.key) {
                    var isPk = c.key.indexOf('PK') !== -1;
                    var isFk = c.key.indexOf('FK') !== -1;
                    var badgeCls = isPk && isFk ? 'pkfk' : (isPk ? 'pk' : 'fk');
                    keyBadge = '<span class="sql-key-badge ' + badgeCls + '">' + escHtml(c.key) + '</span>';
                }
                colsHtml.push(
                    '<li class="sql-schema-col">' +
                    '<button type="button" class="sql-col-insert" data-insert="' + escHtml(c.name) + '" title="Вставити назву стовпця в редактор">' + escHtml(c.name) + '</button>' +
                    '<span class="sql-col-type">' + escHtml(c.type) + '</span>' +
                    keyBadge +
                    '</li>'
                );
            }
            var isPreviewOpen = !!openSchemaPreviews[tbl.table];
            html.push(
                '<div class="sql-schema-table" data-table-name="' + escHtml(tbl.table) + '">' +
                '<div class="sql-schema-head">' +
                '<div>' +
                '<button type="button" class="sql-table-insert" data-insert="' + escHtml(tbl.table) + '" title="Вставити назву таблиці в редактор">' + escHtml(tbl.table) + '</button>' +
                '<span class="sql-table-rows">' + tbl.rows + ' рядк.</span>' +
                '</div>' +
                '<button type="button" class="sql-preview-btn' + (isPreviewOpen ? ' active' : '') + '" data-preview-table="' + escHtml(tbl.table) + '">' +
                (isPreviewOpen ? 'Сховати' : 'Показати 5 рядків') +
                '</button>' +
                '</div>' +
                '<p class="sql-schema-desc">' + escHtml(tbl.description) + '</p>' +
                '<ul class="sql-schema-cols">' + colsHtml.join('') + '</ul>' +
                '<div class="sql-schema-preview" data-preview-box="' + escHtml(tbl.table) + '"' + (isPreviewOpen ? '' : ' hidden') + '></div>' +
                '</div>'
            );
        }
        elSchemaList.innerHTML = html.join('');
    }

    function renderActiveTask() {
        var db = getActiveDb();
        var task = getActiveTask();
        var isSolved = !!solvedMap[task.id];

        elTaskNumber.textContent = 'Завдання ' + task.number + ' з ' + db.tasks.length;
        elTaskRef.textContent = task.olympiad_ref;
        elTaskDifficulty.textContent = task.difficulty;
        elTaskDifficulty.className = 'sql-badge sql-badge-' + difficultyClass(task.difficulty);
        elTaskSolvedBadge.hidden = !isSolved;

        elTaskTitle.textContent = task.title;
        elTaskPrompt.textContent = task.prompt;
        if (task.note) {
            elTaskNote.textContent = task.note;
            elTaskNote.hidden = false;
        } else {
            elTaskNote.hidden = true;
        }

        var topicsHtml = [];
        for (var i = 0; i < task.topics.length; i++) {
            topicsHtml.push('<span class="sql-topic-tag">' + escHtml(task.topics[i]) + '</span>');
        }
        elTaskTopics.innerHTML = topicsHtml.join('');

        var colsList = task.expected_columns.map(function (c) {
            return '<code>' + escHtml(c) + '</code>';
        }).join(', ');
        var orderLabel = task.order_sensitive
            ? '<span class="sql-order-tag sensitive">Порядок рядків важливий</span>'
            : '<span class="sql-order-tag flexible">Порядок рядків довільний</span>';
        elTaskExpectedMeta.innerHTML =
            '<span>Очікувані стовпці (' + task.expected_columns.length + '): ' + colsList + '</span>' +
            orderLabel;

        // Restore saved draft or starter template
        var savedDraft = draftsMap[task.id];
        if (typeof savedDraft === 'string' && savedDraft.length > 0) {
            elEditor.value = savedDraft;
        } else {
            elEditor.value = '-- Напишіть ваш SQL-запит тут\nSELECT ';
        }

        // Reset collapsible boxes and feedback
        elHintText.textContent = task.hint;
        elHintBox.hidden = true;
        elSolutionCode.textContent = task.solution_sql;
        elSolutionBox.hidden = true;
        elRunTime.textContent = '';
        clearFeedback();
    }

    function clearFeedback() {
        elFeedback.hidden = true;
        elFeedback.className = 'sql-feedback';
        elFeedback.innerHTML = '';
    }

    function showFeedback(type, heading, bodyHtml) {
        elFeedback.hidden = false;
        elFeedback.className = 'sql-feedback is-' + type;
        elFeedback.innerHTML =
            '<div class="sql-feedback-title">' + escHtml(heading) + '</div>' +
            (bodyHtml ? '<div class="sql-feedback-body">' + bodyHtml + '</div>' : '');
    }

    function renderTableHtml(columns, values, maxRows) {
        if (!columns || !columns.length) {
            return '<div class="sql-empty-result">Запит виконано успішно (без повернення таблиці).</div>';
        }
        if (!values || !values.length) {
            var emptyHeads = columns.map(function (c) { return '<th>' + escHtml(c) + '</th>'; }).join('');
            return (
                '<div class="table-responsive"><table class="table sql-result-table"><thead><tr><th>#</th>' +
                emptyHeads +
                '</tr></thead><tbody><tr><td colspan="' + (columns.length + 1) + '" class="text-center text-muted py-3">Запит повернув 0 рядків.</td></tr></tbody></table></div>'
            );
        }

        var limit = maxRows ? Math.min(values.length, maxRows) : values.length;
        var thead = '<tr><th class="sql-row-num">#</th>' +
            columns.map(function (c) { return '<th>' + escHtml(c) + '</th>'; }).join('') +
            '</tr>';

        var tbodyRows = [];
        for (var r = 0; r < limit; r++) {
            var row = values[r];
            var tds = ['<td class="sql-row-num">' + (r + 1) + '</td>'];
            for (var c = 0; c < row.length; c++) {
                var cell = row[c];
                if (cell === null || cell === undefined) {
                    tds.push('<td><span class="sql-null-val">NULL</span></td>');
                } else if (typeof cell === 'number') {
                    tds.push('<td class="sql-num-val">' + escHtml(cell) + '</td>');
                } else {
                    tds.push('<td>' + escHtml(cell) + '</td>');
                }
            }
            tbodyRows.push('<tr>' + tds.join('') + '</tr>');
        }

        var truncNote = '';
        if (maxRows && values.length > maxRows) {
            truncNote = '<div class="sql-trunc-note">Показано перші ' + maxRows + ' із ' + values.length + ' рядків.</div>';
        }

        return (
            '<div class="table-responsive"><table class="table sql-result-table"><thead>' +
            thead +
            '</thead><tbody>' +
            tbodyRows.join('') +
            '</tbody></table></div>' +
            truncNote
        );
    }

    function renderQueryResults(resultSets, elapsedMs) {
        elResultsCard.hidden = false;
        elRunTime.textContent = elapsedMs.toFixed(1) + ' мс';

        if (!resultSets || !resultSets.length) {
            elResultsMeta.textContent = 'Виконано за ' + elapsedMs.toFixed(1) + ' мс';
            elResultsWrap.innerHTML = '<div class="sql-empty-result">Запит виконано успішно (0 результуючих таблиць).</div>';
            return;
        }

        var last = resultSets[resultSets.length - 1];
        elResultsMeta.textContent =
            'Рядків: ' + last.values.length + ' · Стовпців: ' + last.columns.length + ' · ' + elapsedMs.toFixed(1) + ' мс';
        elResultsWrap.innerHTML = renderTableHtml(last.columns, last.values, 200);
    }

    function normalizeCell(val) {
        if (val === null || val === undefined) return { kind: 'null', v: null };
        if (typeof val === 'number') {
            return { kind: 'num', v: Math.round(val * 1e6) / 1e6 };
        }
        var s = String(val).trim();
        return { kind: 'str', v: s };
    }

    function cellsEqual(a, b) {
        var na = normalizeCell(a);
        var nb = normalizeCell(b);
        if (na.kind === 'null' && nb.kind === 'null') return true;
        if (na.kind === 'null' || nb.kind === 'null') return false;
        if (na.kind === 'num' && nb.kind === 'num') {
            return Math.abs(na.v - nb.v) < 1e-6;
        }
        if ((na.kind === 'num' && nb.kind === 'str') || (na.kind === 'str' && nb.kind === 'num')) {
            var numA = Number(a);
            var numB = Number(b);
            if (!isNaN(numA) && !isNaN(numB) && String(a).trim() !== '' && String(b).trim() !== '') {
                return Math.abs(numA - numB) < 1e-6;
            }
        }
        return String(na.v) === String(nb.v);
    }

    function rowSignature(row) {
        return JSON.stringify(row.map(function (cell) {
            var n = normalizeCell(cell);
            if (n.kind === 'null') return ['N'];
            if (n.kind === 'num') return ['D', n.v];
            return ['S', n.v];
        }));
    }

    function rowsEqual(r1, r2) {
        if (r1.length !== r2.length) return false;
        for (var i = 0; i < r1.length; i++) {
            if (!cellsEqual(r1[i], r2[i])) return false;
        }
        return true;
    }

    function formatVal(val) {
        if (val === null || val === undefined) return '<code>NULL</code>';
        return '<code>' + escHtml(String(val)) + '</code>';
    }

    function formatRowBrief(row) {
        return '(' + row.map(formatVal).join(', ') + ')';
    }

    function compareResults(actual, expected, orderSensitive) {
        if (!actual) {
            return {
                ok: false,
                heading: 'Запит не повернув таблицю результатів',
                body: 'Переконайтеся, що ваш запит є коректним запитом <code>SELECT</code> і повертає рядки.',
            };
        }

        if (actual.columns.length !== expected.columns.length) {
            return {
                ok: false,
                heading: 'Невідповідна кількість стовпців',
                body:
                    'Очікується <strong>' + expected.columns.length + '</strong> стовпц.: ' +
                    expected.columns.map(function (c) { return '<code>' + escHtml(c) + '</code>'; }).join(', ') +
                    '.<br>Ваш запит повернув <strong>' + actual.columns.length + '</strong> стовпц.: ' +
                    actual.columns.map(function (c) { return '<code>' + escHtml(c) + '</code>'; }).join(', ') + '.',
            };
        }

        if (actual.values.length !== expected.values.length) {
            var previewExpected = renderTableHtml(expected.columns, expected.values, 5);
            return {
                ok: false,
                heading: 'Невідповідна кількість рядків',
                body:
                    '<p class="mb-2">Очікується <strong>' + expected.values.length + '</strong> рядків, а ваш запит повернув <strong>' + actual.values.length + '</strong>.</p>' +
                    '<details class="sql-diff-details"><summary>Показати перші рядки очікуваного результату</summary>' + previewExpected + '</details>',
            };
        }

        if (orderSensitive) {
            for (var i = 0; i < expected.values.length; i++) {
                if (!rowsEqual(actual.values[i], expected.values[i])) {
                    // Check if multiset matches (only ORDER BY is wrong!)
                    var expSigs = expected.values.map(rowSignature).sort();
                    var actSigs = actual.values.map(rowSignature).sort();
                    var multisetMatches = true;
                    for (var k = 0; k < expSigs.length; k++) {
                        if (expSigs[k] !== actSigs[k]) {
                            multisetMatches = false;
                            break;
                        }
                    }
                    if (multisetMatches) {
                        return {
                            ok: false,
                            heading: 'Набір рядків правильний, але порядок не відповідає умові',
                            body:
                                'Усі ' + expected.values.length + ' рядків знайдено правильно, однак їхній порядок відрізняється. Перевірте умову сортування <code>ORDER BY</code> (включно з додатковим сортуванням при однакових значеннях).',
                        };
                    }

                    // Find first differing column in row i
                    var colIdx = 0;
                    for (var c = 0; c < expected.values[i].length; c++) {
                        if (!cellsEqual(actual.values[i][c], expected.values[i][c])) {
                            colIdx = c;
                            break;
                        }
                    }
                    return {
                        ok: false,
                        heading: 'Значення відрізняються у рядку #' + (i + 1),
                        body:
                            'У рядку <strong>#' + (i + 1) + '</strong> (стовпець <code>' + escHtml(expected.columns[colIdx]) + '</code>) очікувалося ' +
                            formatVal(expected.values[i][colIdx]) + ', а отримано ' + formatVal(actual.values[i][colIdx]) + '.' +
                            '<br><span class="text-muted">Очікуваний рядок:</span> ' + formatRowBrief(expected.values[i]) +
                            '<br><span class="text-muted">Ваш рядок:</span> ' + formatRowBrief(actual.values[i]),
                    };
                }
            }
            return { ok: true };
        } else {
            // Order-insensitive multiset comparison (preserves duplicates e.g. UNION ALL!)
            var expCounts = {};
            var actCounts = {};
            for (var eIdx = 0; eIdx < expected.values.length; eIdx++) {
                var eSig = rowSignature(expected.values[eIdx]);
                expCounts[eSig] = (expCounts[eSig] || 0) + 1;
            }
            for (var aIdx = 0; aIdx < actual.values.length; aIdx++) {
                var aSig = rowSignature(actual.values[aIdx]);
                actCounts[aSig] = (actCounts[aSig] || 0) + 1;
            }

            var missingRow = null;
            var extraRow = null;
            for (var e2 = 0; e2 < expected.values.length; e2++) {
                var s1 = rowSignature(expected.values[e2]);
                if ((actCounts[s1] || 0) < expCounts[s1]) {
                    missingRow = expected.values[e2];
                    break;
                }
            }
            for (var a2 = 0; a2 < actual.values.length; a2++) {
                var s2 = rowSignature(actual.values[a2]);
                if ((expCounts[s2] || 0) < actCounts[s2]) {
                    extraRow = actual.values[a2];
                    break;
                }
            }

            if (missingRow || extraRow) {
                var parts = [];
                if (missingRow) parts.push('Бракує очікуваного рядка: ' + formatRowBrief(missingRow));
                if (extraRow) parts.push('Знайдено зайвий рядок: ' + formatRowBrief(extraRow));
                return {
                    ok: false,
                    heading: 'Результат не збігається з еталонним набором рядків',
                    body: parts.join('<br>'),
                };
            }
            return { ok: true };
        }
    }

    function executeUserSql(shouldCheck) {
        if (!dbInstance) return;
        var sql = elEditor.value.trim();
        if (!sql) {
            showFeedback('error', 'Редактор порожній', 'Введіть SQL-запит перед запуском.');
            return;
        }

        // Save draft
        var task = getActiveTask();
        draftsMap[task.id] = elEditor.value;
        saveJson(STORAGE_DRAFTS_KEY, draftsMap);

        var t0 = performance.now();
        var userResults;
        try {
            userResults = dbInstance.exec(sql);
        } catch (err) {
            elRunTime.textContent = '';
            showFeedback('error', 'Помилка SQLite у вашому запиті', '<code>' + escHtml(err.message || String(err)) + '</code>');
            return;
        }
        var elapsed = performance.now() - t0;
        renderQueryResults(userResults, elapsed);

        if (!shouldCheck) {
            clearFeedback();
            return;
        }

        // Run reference solution on pristine DB
        var refResults;
        try {
            refResults = refDbInstance.exec(task.solution_sql);
        } catch (refErr) {
            showFeedback('error', 'Помилка еталонного запиту', escHtml(refErr.message || String(refErr)));
            return;
        }

        var actual = userResults.length ? userResults[userResults.length - 1] : null;
        var expected = refResults[refResults.length - 1];
        var verdict = compareResults(actual, expected, !!task.order_sensitive);

        if (verdict.ok) {
            solvedMap[task.id] = true;
            saveJson(STORAGE_SOLVED_KEY, solvedMap);
            renderProgress();
            renderDbTabs();
            renderTaskList();
            elTaskSolvedBadge.hidden = false;

            var db = getActiveDb();
            var nextBtnHtml = '';
            if (activeTaskIndex + 1 < db.tasks.length) {
                nextBtnHtml = ' <button type="button" class="sql-next-task-btn" id="sql-btn-next-task">Наступне завдання →</button>';
            } else if (activeDbIndex + 1 < databases.length) {
                nextBtnHtml = ' <button type="button" class="sql-next-task-btn" id="sql-btn-next-db">Наступна база даних →</button>';
            }

            showFeedback(
                'success',
                'Правильно! Завдання зараховано.',
                'Ваш запит повернув усі ' + expected.values.length + ' очікуваних рядків за ' + elapsed.toFixed(1) + ' мс.' + nextBtnHtml
            );

            var nextTaskBtn = document.getElementById('sql-btn-next-task');
            if (nextTaskBtn) {
                nextTaskBtn.addEventListener('click', function () {
                    selectTask(activeTaskIndex + 1);
                });
            }
            var nextDbBtn = document.getElementById('sql-btn-next-db');
            if (nextDbBtn) {
                nextDbBtn.addEventListener('click', function () {
                    selectDatabase(activeDbIndex + 1);
                });
            }
        } else {
            showFeedback('warn', verdict.heading, verdict.body);
        }
    }

    function insertTextAtCursor(text) {
        var start = elEditor.selectionStart;
        var end = elEditor.selectionEnd;
        var val = elEditor.value;
        elEditor.value = val.slice(0, start) + text + val.slice(end);
        elEditor.selectionStart = elEditor.selectionEnd = start + text.length;
        elEditor.focus();
    }

    function toggleTablePreview(tableName) {
        if (!dbInstance) return;
        var previewBox = elSchemaList.querySelector('[data-preview-box="' + CSS.escape(tableName) + '"]');
        var btn = elSchemaList.querySelector('[data-preview-table="' + CSS.escape(tableName) + '"]');
        if (!previewBox || !btn) return;

        if (openSchemaPreviews[tableName]) {
            delete openSchemaPreviews[tableName];
            previewBox.hidden = true;
            previewBox.innerHTML = '';
            btn.classList.remove('active');
            btn.textContent = 'Показати 5 рядків';
            return;
        }

        try {
            var safeIdent = '"' + tableName.replace(/"/g, '""') + '"';
            var res = dbInstance.exec('SELECT * FROM ' + safeIdent + ' LIMIT 5;');
            openSchemaPreviews[tableName] = true;
            btn.classList.add('active');
            btn.textContent = 'Сховати';
            previewBox.hidden = false;
            if (res.length) {
                previewBox.innerHTML = renderTableHtml(res[0].columns, res[0].values, 5);
            } else {
                previewBox.innerHTML = '<div class="sql-empty-result">Таблиця порожня.</div>';
            }
        } catch (err) {
            previewBox.hidden = false;
            previewBox.innerHTML = '<div class="text-danger small p-2">' + escHtml(err.message || String(err)) + '</div>';
        }
    }

    function selectDatabase(idx) {
        if (idx < 0 || idx >= databases.length) return;
        activeDbIndex = idx;
        activeTaskIndex = 0;
        openSchemaPreviews = {};
        elResultsCard.hidden = true;
        renderDbTabs();
        renderDbMeta();
        renderTaskList();
        renderSchemaExplorer();
        renderActiveTask();
        initDatabaseInstance();
    }

    function selectTask(idx) {
        var db = getActiveDb();
        if (idx < 0 || idx >= db.tasks.length) return;
        activeTaskIndex = idx;
        renderTaskList();
        renderActiveTask();
    }

    // Event listeners
    elDbTabs.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-db-idx]');
        if (!btn) return;
        selectDatabase(parseInt(btn.getAttribute('data-db-idx'), 10));
    });

    elTaskList.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-task-idx]');
        if (!btn) return;
        selectTask(parseInt(btn.getAttribute('data-task-idx'), 10));
    });

    elSchemaList.addEventListener('click', function (e) {
        var previewBtn = e.target.closest('[data-preview-table]');
        if (previewBtn) {
            toggleTablePreview(previewBtn.getAttribute('data-preview-table'));
            return;
        }
        var insertBtn = e.target.closest('[data-insert]');
        if (insertBtn) {
            insertTextAtCursor(insertBtn.getAttribute('data-insert'));
        }
    });

    elBtnRun.addEventListener('click', function () {
        executeUserSql(false);
    });

    elBtnCheck.addEventListener('click', function () {
        executeUserSql(true);
    });

    elBtnResetDb.addEventListener('click', function () {
        openSchemaPreviews = {};
        initDatabaseInstance();
        renderSchemaExplorer();
        showFeedback('info', 'Базу даних скинуто до початкового стану', 'Усі таблиці та записи відновлено з оригінального олімпіадного набору даних.');
    });

    elBtnHint.addEventListener('click', function () {
        elHintBox.hidden = !elHintBox.hidden;
    });

    elBtnSolution.addEventListener('click', function () {
        elSolutionBox.hidden = !elSolutionBox.hidden;
    });

    elBtnUseSolution.addEventListener('click', function () {
        var task = getActiveTask();
        elEditor.value = task.solution_sql;
        draftsMap[task.id] = task.solution_sql;
        saveJson(STORAGE_DRAFTS_KEY, draftsMap);
        elEditor.focus();
    });

    elEditor.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            if (!elBtnRun.disabled) executeUserSql(false);
            return;
        }
        if (e.key === 'Tab') {
            e.preventDefault();
            insertTextAtCursor('  ');
        }
    });

    elEditor.addEventListener('input', function () {
        var task = getActiveTask();
        draftsMap[task.id] = elEditor.value;
        saveJson(STORAGE_DRAFTS_KEY, draftsMap);
    });

    if (elResetProgress) {
        elResetProgress.addEventListener('click', function () {
            if (!window.confirm('Скинути всі позначки розв\'язаних завдань у цьому браузері?')) return;
            solvedMap = {};
            saveJson(STORAGE_SOLVED_KEY, solvedMap);
            renderProgress();
            renderDbTabs();
            renderTaskList();
            elTaskSolvedBadge.hidden = true;
        });
    }

    // Initial UI render while sql.js WASM loads
    setControlsEnabled(false);
    renderProgress();
    renderDbTabs();
    renderDbMeta();
    renderTaskList();
    renderSchemaExplorer();
    renderActiveTask();

    if (typeof window.initSqlJs !== 'function') {
        setEngineStatus('Не вдалося завантажити sql.js', 'error');
        showFeedback('error', 'Не вдалося завантажити рушій SQLite (sql.js)', 'Перевірте підключення до інтернету та оновіть сторінку.');
        return;
    }

    setEngineStatus('Завантаження SQLite (WASM)…', 'loading');
    window.initSqlJs({
        locateFile: function (file) {
            return SQL_WASM_CDN + file;
        },
    }).then(function (sqlModule) {
        SQL = sqlModule;
        initDatabaseInstance();
    }).catch(function (err) {
        console.error('sql.js init error:', err);
        setEngineStatus('Помилка завантаження WASM', 'error');
        showFeedback('error', 'Помилка завантаження SQLite WASM', escHtml(err.message || String(err)));
    });
})();
