(function () {
    'use strict';

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    /* ============================================================
       1. SQL LIVE RUNNER (lazy-loads sql.js WASM on first Run)
       ============================================================ */
    var sqlPromise = null;
    function loadSqlJs() {
        if (sqlPromise) return sqlPromise;
        sqlPromise = new Promise(function (resolve, reject) {
            if (typeof window.initSqlJs === 'function') {
                window.initSqlJs({
                    locateFile: function (f) { return 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/' + f; }
                }).then(resolve, reject);
                return;
            }
            var sc = document.createElement('script');
            sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js';
            sc.async = true;
            sc.onload = function () {
                if (typeof window.initSqlJs !== 'function') {
                    reject(new Error('SQL рушій не завантажився'));
                    return;
                }
                window.initSqlJs({
                    locateFile: function (f) { return 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/' + f; }
                }).then(resolve, reject);
            };
            sc.onerror = function () { reject(new Error('Не вдалося завантажити SQL рушій (перевір інтернет)')); };
            document.head.appendChild(sc);
        });
        return sqlPromise;
    }

    function buildErHtml(er) {
        if (!er || !er.tables || !er.tables.length) return '';
        var layout = er.layout || 'pair';
        var hasPreview = er.preview && Object.keys(er.preview).length > 0;
        var cards = er.tables.map(function (tbl, idx) {
            var cols = (tbl.cols || []).map(function (col) {
                var key = col.key || '';
                var badge = key === 'PK'
                    ? '<span class="gsb-er-key is-pk" title="Первинний ключ — унікальний ID рядка">PK</span>'
                    : (key === 'FK' ? '<span class="gsb-er-key is-fk" title="Зовнішній ключ — зв’язок з іншою таблицею">FK</span>' : '');
                return '<button type="button" class="gsb-er-col' + (key ? ' has-' + key.toLowerCase() : '') + '" data-er-col="' + esc(col.name) + '" data-er-insert="' + esc(col.name) + '" title="Вставити ' + esc(col.name) + ' у запит">' +
                    '<span class="gsb-er-col-left">' + badge + '<span class="gsb-er-col-name">' + esc(col.name) + '</span></span>' +
                    (col.type ? '<span class="gsb-er-col-type">' + esc(col.type) + '</span>' : '') +
                '</button>';
            }).join('');
            return '<div class="gsb-er-table" data-er-table="' + esc(tbl.name) + '" data-er-slot="' + idx + '">' +
                '<button type="button" class="gsb-er-head" data-er-insert="' + esc(tbl.name) + '" title="Вставити ' + esc(tbl.name) + ' у запит">' + esc(tbl.name) + '</button>' +
                '<div class="gsb-er-cols">' + cols + '</div>' +
            '</div>';
        }).join('');

        var previewBtn = hasPreview
            ? '<button type="button" class="gsb-er-data-btn" data-er-data-toggle aria-expanded="false">Дані таблиць ▾</button>'
            : '';

        var previewBox = '';
        if (hasPreview) {
            var tabNames = er.tables.map(function (t) { return t.name; }).filter(function (n) { return er.preview[n]; });
            var tabsHtml = tabNames.map(function (tname, i) {
                var count = er.preview[tname].rows.length;
                return '<button type="button" class="gsb-er-tab' + (i === 0 ? ' is-active' : '') + '" data-er-tab="' + esc(tname) + '" aria-pressed="' + (i === 0 ? 'true' : 'false') + '">' + esc(tname) + ' <span>(' + count + ')</span></button>';
            }).join('');
            previewBox =
                '<div class="gsb-er-data" data-er-data-box hidden>' +
                    '<div class="gsb-er-tabs" role="group" aria-label="Таблиці бази даних">' + tabsHtml + '</div>' +
                    '<div class="gsb-er-data-table" data-er-data-table></div>' +
                '</div>';
        }

        return '<div class="gsb-er" data-gsb-er>' +
            '<div class="gsb-er-bar">' +
                '<span class="gsb-er-title">Схема даних</span>' +
                '<span class="gsb-er-legend">' +
                    '<span><i class="gsb-er-dot is-pk"></i>PK — унікальний ID</span>' +
                    '<span><i class="gsb-er-dot is-fk"></i>FK — зв’язок</span>' +
                    '<span class="gsb-er-tip">· натисни поле, щоб вставити</span>' +
                    previewBtn +
                '</span>' +
            '</div>' +
            '<div class="gsb-er-canvas layout-' + esc(layout) + '" data-gsb-er-canvas>' +
                '<svg class="gsb-er-svg" data-gsb-er-svg aria-hidden="true"></svg>' +
                '<div class="gsb-er-grid layout-' + esc(layout) + '">' + cards + '</div>' +
            '</div>' +
            previewBox +
        '</div>';
    }

    function wireErDiagram(root, er, ta, autoResize) {
        var canvas = root.querySelector('[data-gsb-er-canvas]');
        var svg = root.querySelector('[data-gsb-er-svg]');
        if (!canvas || !svg) return;
        var relations = (er && er.relations) || [];
        var hoveredTable = null;

        // Wire collapsible preview data drawer
        var dataToggle = root.querySelector('[data-er-data-toggle]');
        var dataBox = root.querySelector('[data-er-data-box]');
        var dataTableWrap = root.querySelector('[data-er-data-table]');
        if (dataToggle && dataBox && dataTableWrap && er && er.preview) {
            var tabBtns = Array.prototype.slice.call(root.querySelectorAll('[data-er-tab]'));
            function renderPreviewTable(tname) {
                var info = er.preview[tname];
                if (!info) return;
                tabBtns.forEach(function (b) {
                    var on = b.dataset.erTab === tname;
                    b.classList.toggle('is-active', on);
                    b.setAttribute('aria-pressed', on ? 'true' : 'false');
                });
                var ths = info.cols.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('');
                var trs = info.rows.map(function (row) {
                    return '<tr>' + row.map(function (v) {
                        if (v === null || v === undefined) return '<td><span class="gsb-null">NULL</span></td>';
                        return '<td>' + esc(v) + '</td>';
                    }).join('') + '</tr>';
                }).join('');
                dataTableWrap.innerHTML = '<div class="guide-table-wrap"><table class="guide-table"><thead><tr>' + ths + '</tr></thead><tbody>' + trs + '</tbody></table></div>';
            }
            dataToggle.addEventListener('click', function () {
                var open = dataBox.hidden;
                dataBox.hidden = !open;
                dataToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
                dataToggle.textContent = open ? 'Сховати дані ▴' : 'Дані таблиць ▾';
                if (open && !dataTableWrap.innerHTML && tabBtns[0]) {
                    renderPreviewTable(tabBtns[0].dataset.erTab);
                }
            });
            tabBtns.forEach(function (b) {
                b.addEventListener('click', function () { renderPreviewTable(b.dataset.erTab); });
            });
        }

        function fmt(n) { return Math.round(n * 10) / 10; }

        function drawLines() {
            var cr = canvas.getBoundingClientRect();
            if (!cr.width || !cr.height) return;
            svg.setAttribute('viewBox', '0 0 ' + fmt(cr.width) + ' ' + fmt(cr.height));
            svg.setAttribute('width', fmt(cr.width));
            svg.setAttribute('height', fmt(cr.height));

            var parts = [];
            relations.forEach(function (rel) {
                var fromCard = canvas.querySelector('[data-er-table="' + rel.fromTable + '"]');
                var toCard = canvas.querySelector('[data-er-table="' + rel.toTable + '"]');
                if (!fromCard || !toCard) return;
                var fromRow = fromCard.querySelector('[data-er-col="' + rel.fromCol + '"]') || fromCard;
                var toRow = toCard.querySelector('[data-er-col="' + rel.toCol + '"]') || toCard;

                var fc = fromCard.getBoundingClientRect();
                var tc = toCard.getBoundingClientRect();
                var fr = fromRow.getBoundingClientRect();
                var tr = toRow.getBoundingClientRect();

                var fLeft = fc.left - cr.left, fRight = fc.right - cr.left, fTop = fc.top - cr.top, fBot = fc.bottom - cr.top;
                var tLeft = tc.left - cr.left, tRight = tc.right - cr.left, tTop = tc.top - cr.top, tBot = tc.bottom - cr.top;
                var fy = (fr.top + fr.bottom) / 2 - cr.top;
                var ty = (tr.top + tr.bottom) / 2 - cr.top;
                var fMidY = (fTop + fBot) / 2, tMidY = (tTop + tBot) / 2;
                var sameRow = Math.abs(fMidY - tMidY) < Math.max(fc.height, tc.height) * 0.72;

                var d = '', x1, y1, x2, y2, oneX, oneY, manyX, manyY;
                if (sameRow) {
                    var fromIsLeft = (fLeft + fRight) < (tLeft + tRight);
                    if (fromIsLeft) {
                        x1 = fRight; y1 = fy;
                        x2 = tLeft; y2 = ty;
                        var cx = (x1 + x2) / 2;
                        d = 'M ' + fmt(x1) + ' ' + fmt(y1) + ' C ' + fmt(cx) + ' ' + fmt(y1) + ', ' + fmt(cx) + ' ' + fmt(y2) + ', ' + fmt(x2) + ' ' + fmt(y2);
                        oneX = x1 + 9; oneY = y1 - 8;
                        manyX = x2 - 10; manyY = y2 - 8;
                    } else {
                        x1 = fLeft; y1 = fy;
                        x2 = tRight; y2 = ty;
                        var cxR = (x1 + x2) / 2;
                        d = 'M ' + fmt(x1) + ' ' + fmt(y1) + ' C ' + fmt(cxR) + ' ' + fmt(y1) + ', ' + fmt(cxR) + ' ' + fmt(y2) + ', ' + fmt(x2) + ' ' + fmt(y2);
                        oneX = x1 - 9; oneY = y1 - 8;
                        manyX = x2 + 10; manyY = y2 - 8;
                    }
                } else {
                    // Upper table connecting down into lower centered bridge table
                    var fromCenterX = (fLeft + fRight) / 2;
                    var toCenterX = (tLeft + tRight) / 2;
                    var rad = 10;
                    if (fromCenterX < toCenterX) {
                        x1 = Math.max(fLeft + 18, Math.min(fLeft + fc.width * 0.35, tLeft - 20));
                        y1 = fBot;
                        x2 = tLeft;
                        y2 = ty;
                        var rL = Math.min(rad, Math.max(4, (x2 - x1) / 2), Math.max(4, (y2 - y1) / 2));
                        d = 'M ' + fmt(x1) + ' ' + fmt(y1) + ' L ' + fmt(x1) + ' ' + fmt(y2 - rL) + ' Q ' + fmt(x1) + ' ' + fmt(y2) + ' ' + fmt(x1 + rL) + ' ' + fmt(y2) + ' L ' + fmt(x2) + ' ' + fmt(y2);
                        oneX = x1 + 10; oneY = y1 + 11;
                        manyX = x2 - 11; manyY = y2 - 9;
                    } else {
                        x1 = Math.min(fRight - 18, Math.max(fRight - fc.width * 0.35, tRight + 20));
                        y1 = fBot;
                        x2 = tRight;
                        y2 = ty;
                        var rR = Math.min(rad, Math.max(4, (x1 - x2) / 2), Math.max(4, (y2 - y1) / 2));
                        d = 'M ' + fmt(x1) + ' ' + fmt(y1) + ' L ' + fmt(x1) + ' ' + fmt(y2 - rR) + ' Q ' + fmt(x1) + ' ' + fmt(y2) + ' ' + fmt(x1 - rR) + ' ' + fmt(y2) + ' L ' + fmt(x2) + ' ' + fmt(y2);
                        oneX = x1 - 10; oneY = y1 + 11;
                        manyX = x2 + 11; manyY = y2 - 9;
                    }
                }

                var isHi = hoveredTable && (hoveredTable === rel.fromTable || hoveredTable === rel.toTable);
                var cls = 'gsb-er-edge' + (isHi ? ' is-hi' : '');
                parts.push(
                    '<g class="' + cls + '">' +
                        '<path class="gsb-er-path" d="' + d + '"/>' +
                        '<circle class="gsb-er-node" cx="' + fmt(x1) + '" cy="' + fmt(y1) + '" r="3"/>' +
                        '<circle class="gsb-er-node" cx="' + fmt(x2) + '" cy="' + fmt(y2) + '" r="3"/>' +
                        '<text class="gsb-er-card-mark" x="' + fmt(oneX) + '" y="' + fmt(oneY) + '" text-anchor="middle" dominant-baseline="central">1</text>' +
                        '<text class="gsb-er-card-mark is-many" x="' + fmt(manyX) + '" y="' + fmt(manyY) + '" text-anchor="middle" dominant-baseline="central">∞</text>' +
                    '</g>'
                );
            });
            svg.innerHTML = parts.join('');
        }

        canvas.querySelectorAll('[data-er-table]').forEach(function (card) {
            card.addEventListener('mouseenter', function () {
                hoveredTable = card.dataset.erTable;
                drawLines();
            });
            card.addEventListener('mouseleave', function () {
                hoveredTable = null;
                drawLines();
            });
        });

        canvas.querySelectorAll('[data-er-insert]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var tok = btn.dataset.erInsert || '';
                if (!tok || !ta) return;
                var start = ta.selectionStart || 0;
                var end = ta.selectionEnd || 0;
                var val = ta.value || '';
                var needsSpaceBefore = start > 0 && /[A-Za-z0-9_]$/.test(val.slice(0, start));
                var ins = (needsSpaceBefore ? ' ' : '') + tok;
                ta.value = val.slice(0, start) + ins + val.slice(end);
                var caret = start + ins.length;
                ta.focus();
                try { ta.setSelectionRange(caret, caret); } catch (e) {}
                if (autoResize) autoResize();
                btn.classList.add('is-flashed');
                setTimeout(function () { btn.classList.remove('is-flashed'); }, 350);
            });
        });

        if (typeof ResizeObserver === 'function') {
            var ro = new ResizeObserver(drawLines);
            ro.observe(canvas);
        }
        window.addEventListener('resize', drawLines);
        if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(drawLines);
        }
        requestAnimationFrame(drawLines);
        drawLines();
    }

    function initSqlSandbox(root, cfg) {
        var presets = cfg.presets || [];
        var schemaSql = cfg.schema || '';
        var initialSql = (presets[0] && presets[0].sql) || cfg.default_sql || 'SELECT 1;';

        var presetBtns = presets.map(function (p, idx) {
            return '<button type="button" class="gsb-chip' + (idx === 0 ? ' is-active' : '') + '" data-sql-preset="' + idx + '" aria-pressed="' + (idx === 0 ? 'true' : 'false') + '">' + esc(p.label) + '</button>';
        }).join('');

        var erHtml = cfg.er
            ? buildErHtml(cfg.er)
            : (cfg.tables_hint ? '<div class="gsb-schema-hint">' + esc(cfg.tables_hint) + '</div>' : '');

        root.innerHTML =
            erHtml +
            (presetBtns ? '<div class="gsb-chips" role="group" aria-label="Готові приклади запитів">' + presetBtns + '</div>' : '') +
            '<div class="gsb-sql-editor-wrap">' +
                '<label class="sr-only" for="gsb-sql-ta">SQL-запит</label>' +
                '<textarea id="gsb-sql-ta" class="gsb-sql-textarea" rows="5" spellcheck="false">' + esc(initialSql) + '</textarea>' +
            '</div>' +
            '<div class="gsb-actions">' +
                '<button type="button" class="gsb-btn-primary" data-sql-run>▶ Запустити</button>' +
                '<button type="button" class="gsb-btn-ghost" data-sql-reset>Скинути</button>' +
                '<span class="gsb-hint gsb-hint-kbd">Ctrl+Enter для запуску</span>' +
            '</div>' +
            '<div class="gsb-output" data-sql-out aria-live="polite">' +
                '<p class="gsb-placeholder">Натисни <strong>▶ Запустити</strong>, щоб виконати запит на вбудованій базі SQLite прямо в браузері.</p>' +
            '</div>';

        var ta = root.querySelector('.gsb-sql-textarea');
        var runBtn = root.querySelector('[data-sql-run]');
        var resetBtn = root.querySelector('[data-sql-reset]');
        var outEl = root.querySelector('[data-sql-out]');
        var chipEls = Array.prototype.slice.call(root.querySelectorAll('[data-sql-preset]'));
        var activeIdx = 0;

        function autoResize() {
            ta.style.height = 'auto';
            ta.style.height = Math.max(ta.scrollHeight + 8, 128) + 'px';
        }

        function setPreset(idx) {
            activeIdx = idx;
            chipEls.forEach(function (c, i) {
                var on = i === idx;
                c.classList.toggle('is-active', on);
                c.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            if (presets[idx]) ta.value = presets[idx].sql;
            autoResize();
        }

        function runQuery() {
            var q = (ta.value || '').trim();
            if (!q) {
                outEl.innerHTML = '<div class="gsb-error">Введи SQL-запит перед запуском.</div>';
                return;
            }
            runBtn.disabled = true;
            runBtn.textContent = 'Виконання…';
            loadSqlJs().then(function (SQL) {
                var db = new SQL.Database();
                try {
                    db.run(schemaSql);
                    var results = db.exec(q);
                    if (!results || !results.length) {
                        outEl.innerHTML = '<div class="gsb-meta-line">Запит виконано успішно · 0 рядків</div>';
                    } else {
                        var res = results[results.length - 1];
                        var ths = res.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('');
                        var trs = res.values.map(function (row) {
                            return '<tr>' + row.map(function (val) {
                                if (val === null || val === undefined) return '<td><span class="gsb-null">NULL</span></td>';
                                return '<td>' + esc(val) + '</td>';
                            }).join('') + '</tr>';
                        }).join('');
                        outEl.innerHTML =
                            '<div class="gsb-meta-line">Результат · ' + res.values.length + ' рядк.</div>' +
                            '<div class="guide-table-wrap"><table class="guide-table"><thead><tr>' + ths + '</tr></thead><tbody>' + trs + '</tbody></table></div>';
                    }
                } catch (err) {
                    outEl.innerHTML = '<div class="gsb-error">Помилка SQL: ' + esc(err.message || err) + '</div>';
                } finally {
                    db.close();
                }
            }).catch(function (err) {
                outEl.innerHTML = '<div class="gsb-error">' + esc(err.message || err) + '</div>';
            }).finally(function () {
                runBtn.disabled = false;
                runBtn.textContent = '▶ Запустити';
            });
        }

        chipEls.forEach(function (c) {
            c.addEventListener('click', function () {
                setPreset(Number(c.dataset.sqlPreset) || 0);
                runQuery();
            });
        });
        runBtn.addEventListener('click', runQuery);
        resetBtn.addEventListener('click', function () {
            setPreset(activeIdx);
            outEl.innerHTML = '<p class="gsb-placeholder">Запит скинуто. Натисни <strong>▶ Запустити</strong>.</p>';
        });
        ta.addEventListener('input', autoResize);
        ta.addEventListener('keydown', function (e) {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                runQuery();
            }
        });
        window.addEventListener('resize', autoResize);
        autoResize();
        if (cfg.er) wireErDiagram(root, cfg.er, ta, autoResize);
    }

    /* ============================================================
       2. EXCEL MINI-SANDBOXES (Lookup, SUMIFS, CF, Formulas)
       ============================================================ */
    function initExcelLookup(root) {
        var rows = [
            { code: 'P-101', name: 'Клавіатура', price: 1250 },
            { code: 'P-102', name: 'Миша бездротова', price: 890 },
            { code: 'P-103', name: 'Навушники', price: 2100 },
            { code: 'P-104', name: 'Килимок XL', price: 420 }
        ];
        var state = { code: 'P-102', mode: 'xlookup' };

        function render() {
            var idx = -1;
            for (var i = 0; i < rows.length; i++) {
                if (rows[i].code === state.code) { idx = i; break; }
            }
            var found = idx !== -1 ? rows[idx] : null;
            var formula = '';
            var result = '';
            var isErr = false;

            if (state.mode === 'xlookup') {
                formula = '=XLOOKUP(E2; $A$2:$A$5; $C$2:$C$5; "Не знайдено")';
                result = found ? String(found.price) : 'Не знайдено';
            } else if (state.mode === 'vlookup') {
                formula = '=VLOOKUP(E2; $A$2:$C$5; 3; 0)';
                result = found ? String(found.price) : '#N/A';
                isErr = !found;
            } else {
                formula = '=INDEX($C$2:$C$5; MATCH(E2; $A$2:$A$5; 0))';
                result = found ? String(found.price) : '#N/A';
                isErr = !found;
            }

            var trs = rows.map(function (r, i) {
                var isMatch = i === idx;
                return '<tr class="' + (isMatch ? 'gsb-row-hit' : '') + '">' +
                    '<td class="sheet-row-num">' + (i + 2) + '</td>' +
                    '<td class="' + (isMatch ? 'gsb-cell-key' : '') + '">' + esc(r.code) + '</td>' +
                    '<td>' + esc(r.name) + '</td>' +
                    '<td class="' + (isMatch ? 'gsb-cell-val' : '') + '">' + esc(r.price) + '</td>' +
                '</tr>';
            }).join('');

            var opts = ['P-101', 'P-102', 'P-103', 'P-104', 'P-999'].map(function (c) {
                return '<option value="' + c + '"' + (c === state.code ? ' selected' : '') + '>' + c + (c === 'P-999' ? ' (немає в таблиці)' : '') + '</option>';
            }).join('');

            root.innerHTML =
                '<p class="gsb-subhint">Спробуй вибрати <code>P-999</code> у списку і перемкнути між <code>XLOOKUP</code> та <code>VLOOKUP</code>, щоб побачити різницю з помилкою <code>#N/A</code>:</p>' +
                '<div class="gsb-controls">' +
                    '<label class="gsb-field"><span>Клітинка E2 (код):</span><select class="gsb-select" data-el-code>' + opts + '</select></label>' +
                    '<div class="gsb-chips" role="group" aria-label="Функція пошуку">' +
                        '<button type="button" class="gsb-chip' + (state.mode === 'xlookup' ? ' is-active' : '') + '" data-el-mode="xlookup">XLOOKUP</button>' +
                        '<button type="button" class="gsb-chip' + (state.mode === 'vlookup' ? ' is-active' : '') + '" data-el-mode="vlookup">VLOOKUP</button>' +
                        '<button type="button" class="gsb-chip' + (state.mode === 'index' ? ' is-active' : '') + '" data-el-mode="index">INDEX + MATCH</button>' +
                    '</div>' +
                '</div>' +
                '<div class="guide-table-wrap"><table class="guide-table is-spreadsheet">' +
                    '<thead><tr><th class="sheet-row-num">#</th><th>A · Код</th><th>B · Товар</th><th>C · Ціна, грн</th></tr></thead>' +
                    '<tbody>' + trs + '</tbody>' +
                '</table></div>' +
                '<div class="gsb-formula-bar">' +
                    '<span class="gsb-fx">fx</span>' +
                    '<code class="gsb-formula-code">' + esc(formula) + '</code>' +
                    '<span class="gsb-result-badge' + (isErr ? ' is-err' : '') + '">= ' + esc(result) + '</span>' +
                '</div>' +
                (isErr
                    ? '<p class="gsb-note is-warn">Коду <code>P-999</code> немає в діапазоні — <code>' + (state.mode === 'vlookup' ? 'VLOOKUP' : 'MATCH') + '</code> повертає <code>#N/A</code>. Обгорни у <code>IFERROR(...; "Не знайдено")</code> або використай <code>XLOOKUP</code>.</p>'
                    : (!found ? '<p class="gsb-note is-ok">Коду <code>P-999</code> немає в таблиці, але <code>XLOOKUP</code> завдяки 4-му параметру акуратно повертає <code>"Не знайдено"</code> замість <code>#N/A</code>!</p>' : ''));

            root.querySelectorAll('.gsb-formula-code').forEach(enhanceExcelCodeEl);
            root.querySelector('[data-el-code]').addEventListener('change', function (e) {
                state.code = e.target.value;
                render();
            });
            root.querySelectorAll('[data-el-mode]').forEach(function (b) {
                b.addEventListener('click', function () {
                    state.mode = b.dataset.elMode;
                    render();
                });
            });
        }
        render();
    }

    function initExcelSumifs(root) {
        var rows = [
            { city: 'Київ', cat: 'Ноутбуки', sum: 32000 },
            { city: 'Львів', cat: 'Аксесуари', sum: 1400 },
            { city: 'Київ', cat: 'Аксесуари', sum: 2600 },
            { city: 'Київ', cat: 'Ноутбуки', sum: 28500 },
            { city: 'Львів', cat: 'Ноутбуки', sum: 24000 }
        ];
        var state = { city: 'Київ', minSum: 5000 };

        function render() {
            var total = 0;
            var cnt = 0;
            var trs = rows.map(function (r, i) {
                var okCity = state.city === '*' || r.city === state.city;
                var okSum = r.sum > state.minSum;
                var ok = okCity && okSum;
                if (ok) { total += r.sum; cnt++; }
                return '<tr class="' + (ok ? 'gsb-row-hit' : '') + '">' +
                    '<td class="sheet-row-num">' + (i + 2) + '</td>' +
                    '<td>' + esc(r.city) + '</td>' +
                    '<td>' + esc(r.cat) + '</td>' +
                    '<td class="' + (ok ? 'gsb-cell-val' : '') + '">' + esc(r.sum) + '</td>' +
                '</tr>';
            }).join('');

            var fSum = '=SUMIFS(C2:C6; A2:A6; "' + state.city + '"; C2:C6; ">"&F1)';
            var fCnt = '=COUNTIFS(A2:A6; "' + state.city + '"; C2:C6; ">"&F1)';
            var summaryNote = state.city === '*'
                ? 'Зірочка <code>*</code> означає <strong>будь-яке місто</strong> — зараз умові <code>&gt; ' + state.minSum.toLocaleString('uk-UA') + '</code> відповідають ' + cnt + ' рядк. (підсвічені зеленим).'
                : (cnt > 0
                    ? 'Під обидві умови (<code>' + esc(state.city) + '</code> і <code>&gt; ' + state.minSum.toLocaleString('uk-UA') + '</code>) підходять ' + cnt + ' рядк. — зверни увагу на <code>"&gt;"&amp;F1</code> у формулі.'
                    : 'Жоден рядок не відповідає обом умовам одночасно — спробуй зменшити поріг <code>F1</code> або обрати <code>*</code>.');

            root.innerHTML =
                '<div class="gsb-controls">' +
                    '<label class="gsb-field"><span>Місто (A2:A6):</span><select class="gsb-select" data-es-city>' +
                        '<option value="Київ"' + (state.city === 'Київ' ? ' selected' : '') + '>Київ</option>' +
                        '<option value="Львів"' + (state.city === 'Львів' ? ' selected' : '') + '>Львів</option>' +
                        '<option value="*"' + (state.city === '*' ? ' selected' : '') + '>* (будь-яке)</option>' +
                    '</select></label>' +
                    '<label class="gsb-field"><span>Поріг F1 (&gt; грн):</span><select class="gsb-select" data-es-min>' +
                        '<option value="0"' + (state.minSum === 0 ? ' selected' : '') + '>0</option>' +
                        '<option value="2000"' + (state.minSum === 2000 ? ' selected' : '') + '>2 000</option>' +
                        '<option value="5000"' + (state.minSum === 5000 ? ' selected' : '') + '>5 000</option>' +
                        '<option value="30000"' + (state.minSum === 30000 ? ' selected' : '') + '>30 000</option>' +
                    '</select></label>' +
                '</div>' +
                '<div class="guide-table-wrap"><table class="guide-table is-spreadsheet">' +
                    '<thead><tr><th class="sheet-row-num">#</th><th>A · Місто</th><th>B · Категорія</th><th>C · Сума, грн</th></tr></thead>' +
                    '<tbody>' + trs + '</tbody>' +
                '</table></div>' +
                '<div class="gsb-formula-stack">' +
                    '<div class="gsb-formula-bar"><span class="gsb-fx">fx</span><code class="gsb-formula-code">' + esc(fSum) + '</code><span class="gsb-result-badge">= ' + total.toLocaleString('uk-UA') + '</span></div>' +
                    '<div class="gsb-formula-bar"><span class="gsb-fx">fx</span><code class="gsb-formula-code">' + esc(fCnt) + '</code><span class="gsb-result-badge">= ' + cnt + '</span></div>' +
                '</div>' +
                '<p class="gsb-note">' + summaryNote + '</p>';

            root.querySelectorAll('.gsb-formula-code').forEach(enhanceExcelCodeEl);
            root.querySelector('[data-es-city]').addEventListener('change', function (e) { state.city = e.target.value; render(); });
            root.querySelector('[data-es-min]').addEventListener('change', function (e) { state.minSum = Number(e.target.value); render(); });
        }
        render();
    }

    function initExcelCf(root) {
        var rows = [
            ['Оновити звіт', 'Олена', '18.12', 'Терміново'],
            ['Перевірити БД', 'Андрій', '24.12', 'У роботі'],
            ['Підготувати слайди', 'Максим', '19.12', 'Терміново'],
            ['Надіслати лист', 'Ірина', '28.12', 'У роботі']
        ];
        var mode = 'col-lock';

        var explains = {
            'col-lock': '<strong>Правильно (<code>=$D2="Терміново"</code>):</strong> знак <code>$</code> фіксує стовпець D, а номер рядка змінюється (2, 3, 4, 5) — підсвічуються рівно 2 термінові рядки повністю.',
            'both-lock': '<strong>Часта помилка (<code>=$D$2="Терміново"</code>):</strong> зафіксовано і стовпець, і рядок 2 — оскільки D2 = «Терміново», Excel помилково фарбує <strong>усі 4 рядки</strong>!',
            'no-lock': '<strong>Без фіксації (<code>=D2="Терміново"</code>):</strong> при переході до стовпців B, C, D посилання зсувається вправо (E2, F2, G2 — порожні), тому підсвічується лише перший стовпець A!'
        };

        function render() {
            var trs = rows.map(function (r, rIdx) {
                var tds = r.map(function (cell, cIdx) {
                    var lit = false;
                    if (mode === 'col-lock') lit = r[3] === 'Терміново';
                    else if (mode === 'both-lock') lit = rows[0][3] === 'Терміново';
                    else if (mode === 'no-lock') lit = cIdx === 0 && r[3] === 'Терміново';
                    return '<td class="' + (lit ? 'gsb-cf-lit' : '') + '">' + esc(cell) + '</td>';
                }).join('');
                return '<tr><td class="sheet-row-num">' + (rIdx + 2) + '</td>' + tds + '</tr>';
            }).join('');

            root.innerHTML =
                '<div class="gsb-chips" role="group" aria-label="Формула умовного форматування для A2:D5">' +
                    '<button type="button" class="gsb-chip' + (mode === 'col-lock' ? ' is-active' : '') + '" data-cf="col-lock">=$D2="Терміново" ✓</button>' +
                    '<button type="button" class="gsb-chip' + (mode === 'both-lock' ? ' is-active' : '') + '" data-cf="both-lock">=$D$2="Терміново" ✗</button>' +
                    '<button type="button" class="gsb-chip' + (mode === 'no-lock' ? ' is-active' : '') + '" data-cf="no-lock">=D2="Терміново" ✗</button>' +
                '</div>' +
                '<div class="guide-table-wrap"><table class="guide-table is-spreadsheet">' +
                    '<thead><tr><th class="sheet-row-num">#</th><th>A · Задача</th><th>B · Хто</th><th>C · Дата</th><th>D · Статус</th></tr></thead>' +
                    '<tbody>' + trs + '</tbody>' +
                '</table></div>' +
                '<p class="gsb-note">' + explains[mode] + '</p>';

            root.querySelectorAll('[data-cf]').forEach(function (b) {
                b.addEventListener('click', function () { mode = b.dataset.cf; render(); });
            });
        }
        render();
    }

    function initExcelFormulas(root) {
        var rows = [
            { name: 'Андрій', val: '92' },
            { name: 'Олена', val: '85' },
            { name: 'Максим', val: 'н/а' },
            { name: 'Ірина', val: '100' },
            { name: 'Тарас', val: '' }
        ];

        function calc() {
            var nums = [];
            var nonEmpty = 0;
            rows.forEach(function (r) {
                var raw = String(r.val).trim().replace(',', '.');
                if (raw !== '') nonEmpty++;
                if (raw !== '' && !isNaN(Number(raw))) nums.push(Number(raw));
            });
            var sum = nums.reduce(function (a, b) { return a + b; }, 0);
            var avg = nums.length ? (sum / nums.length) : 0;
            var mx = nums.length ? Math.max.apply(null, nums) : 0;
            var resEl = root.querySelector('[data-ef-stats]');
            var noteEl = root.querySelector('[data-ef-note]');
            if (!resEl) return;
            resEl.innerHTML =
                '<div class="gsb-stat"><span>SUM(B2:B6)</span><strong>' + sum + '</strong></div>' +
                '<div class="gsb-stat"><span>AVERAGE(B2:B6)</span><strong>' + avg.toFixed(1).replace('.', ',') + '</strong></div>' +
                '<div class="gsb-stat"><span>COUNT(B2:B6)</span><strong>' + nums.length + '</strong></div>' +
                '<div class="gsb-stat"><span>COUNTA(B2:B6)</span><strong>' + nonEmpty + '</strong></div>' +
                '<div class="gsb-stat"><span>MAX(B2:B6)</span><strong>' + mx + '</strong></div>';
            if (noteEl) {
                var hasZero = nums.some(function (n) { return n === 0; });
                var textCnt = nonEmpty - nums.length;
                if (hasZero) {
                    noteEl.className = 'gsb-note is-warn';
                    noteEl.innerHTML = 'Зверни увагу: <code>0</code> — це <strong>число</strong>, тому воно увійшло в <code>COUNT</code> (' + nums.length + ') і помітно знизило середнє <code>AVERAGE</code>! Порожню клітинку Excel ігнорує, а нуль — ні.';
                } else if (textCnt > 0) {
                    noteEl.className = 'gsb-note';
                    noteEl.innerHTML = 'Зараз у стовпці B є текст (<code>н/а</code>), тому <code>COUNT</code> = ' + nums.length + ' (лише числа), а <code>COUNTA</code> = ' + nonEmpty + ' (усі непорожні). Спробуй вписати Тарасу <code>0</code> і подивись на <code>AVERAGE</code>!';
                } else {
                    noteEl.className = 'gsb-note is-ok';
                    noteEl.innerHTML = 'Тексту немає — усі заповнені клітинки є числами, тому <code>COUNT</code> і <code>COUNTA</code> збігаються (' + nums.length + ').';
                }
            }
        }

        var trs = rows.map(function (r, i) {
            return '<tr>' +
                '<td class="sheet-row-num">' + (i + 2) + '</td>' +
                '<td>' + esc(r.name) + '</td>' +
                '<td><input type="text" class="gsb-cell-input" data-ef-idx="' + i + '" value="' + esc(r.val) + '" aria-label="Бал для ' + esc(r.name) + '"></td>' +
            '</tr>';
        }).join('');

        root.innerHTML =
            '<p class="gsb-subhint">Зміни числа, впиши текст (<code>н/а</code>) або постав Тарасу <code>0</code> замість порожньої клітинки — і подивись, як реагують <code>COUNT</code>, <code>COUNTA</code> та <code>AVERAGE</code>:</p>' +
            '<div class="guide-table-wrap"><table class="guide-table is-spreadsheet gsb-formulas-table">' +
                '<thead><tr><th class="sheet-row-num">#</th><th>A · Учасник</th><th class="gsb-col-edit">B · Бал (редагується)</th></tr></thead>' +
                '<tbody>' + trs + '</tbody>' +
            '</table></div>' +
            '<div class="gsb-stats-row" data-ef-stats></div>' +
            '<p class="gsb-note" data-ef-note></p>';

        root.querySelectorAll('[data-ef-idx]').forEach(function (inp) {
            inp.addEventListener('input', function () {
                rows[Number(inp.dataset.efIdx)].val = inp.value;
                calc();
            });
        });
        calc();
    }

    function initExcelShortcuts(root) {
        var tasks = [
            {
                id: 'f4',
                prompt: 'Зафіксуй посилання C2 (зроби абсолютним $C$2), щоб формула не зсунулась при протягуванні:',
                answer: 'F4',
                options: ['F4', 'F2', 'Ctrl + D', 'Ctrl + 1'],
                explain: 'F4 циклічно перемикає C2 → $C$2 → C$2 → $C2 (на ноутбуках інколи Fn+F4). Натисни F4 ще раз, щоб побачити цикл!'
            },
            {
                id: 'autosum',
                prompt: 'Курсор стоїть у порожній клітинці B5 під числами. Встав миттєву автосуму =SUM(B2:B4):',
                answer: 'Alt + =',
                options: ['Ctrl + S', 'Alt + =', 'Ctrl + Shift + %', 'Ctrl + Enter'],
                explain: 'Alt + = автоматично вставляє =SUM(...) для всіх чисел над клітинкою!'
            },
            {
                id: 'formulas',
                prompt: 'Перед здачею роботи швидко покажи ВСІ формули на аркуші замість результатів:',
                answer: 'Ctrl + ` (~)',
                options: ['Ctrl + ` (~)', 'Ctrl + F', 'F2', 'Alt + Enter'],
                explain: 'Ctrl + ` (~ під Esc) перемикає весь аркуш у режим показу формул — одразу видно, де формула, а де вписано вручну!'
            },
            {
                id: 'jump',
                prompt: 'Курсор стоїть на B2. Миттєво перестрибни в останній заповнений рядок стовпця (B4):',
                answer: 'Ctrl + ↓',
                options: ['Ctrl + Home', 'Ctrl + ↓', 'Shift + Space', 'Ctrl + Backspace'],
                explain: 'Ctrl + стрілка миттєво стрибає до краю таблиці, навіть якщо в ній 10 000 рядків.'
            },
            {
                id: 'selectall',
                prompt: 'Виділи всю таблицю A1:C4 одним натисканням без миші:',
                answer: 'Ctrl + A',
                options: ['Ctrl + Space', 'Ctrl + T', 'Ctrl + A', 'Ctrl + D'],
                explain: 'Перше натискання Ctrl + A виділяє поточну таблицю, а повторне — весь аркуш.'
            },
            {
                id: 'filter',
                prompt: 'Увімкни стрілочки автофільтра в шапці таблиці:',
                answer: 'Ctrl + Shift + L',
                options: ['Ctrl + Shift + L', 'Ctrl + 1', 'Ctrl + Alt + V', 'Ctrl + ;'],
                explain: 'Ctrl + Shift + L миттєво вмикає або вимикає фільтри в заголовку таблиці.'
            }
        ];

        var step = 0;
        var solved = false;
        var wrongChoice = '';
        var f4Cycle = 0;
        var f4States = ['C2', '$C$2', 'C$2', '$C2'];

        function matchKeyEvent(e, id) {
            if (id === 'f4') return e.key === 'F4';
            if (id === 'autosum') return e.altKey && (e.key === '=' || e.code === 'Equal');
            if (id === 'formulas') return (e.ctrlKey || e.metaKey) && (e.key === '`' || e.key === '~' || e.code === 'Backquote');
            if (id === 'jump') return (e.ctrlKey || e.metaKey) && e.key === 'ArrowDown';
            if (id === 'selectall') return (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'a';
            if (id === 'filter') return (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l';
            return false;
        }

        function choose(opt) {
            var cur = tasks[step];
            if (opt === cur.answer) {
                if (cur.id === 'f4') {
                    f4Cycle = solved ? ((f4Cycle + 1) % 4) : 1;
                }
                solved = true;
                wrongChoice = '';
            } else {
                wrongChoice = opt;
            }
            render();
        }

        function render() {
            var cur = tasks[step];
            var showFormulas = cur.id === 'formulas' && solved;
            var hasFilter = cur.id === 'filter' && solved;
            var selAll = cur.id === 'selectall' && solved;
            var activeRow = (cur.id === 'jump' && solved) ? 2 : (cur.id === 'autosum' ? 3 : 0);
            var f4Ref = f4States[cur.id === 'f4' && solved ? f4Cycle : 0];

            var dataRows = [
                { name: 'Андрій', val: '92', res: showFormulas ? '=B2/$C$1' : '92%' },
                { name: 'Олена', val: '85', res: showFormulas ? '=B3/$C$1' : '85%' },
                { name: 'Ірина', val: '100', res: showFormulas ? '=B4/$C$1' : '100%' }
            ];

            var fxText = '=B2/' + f4Ref;
            if (cur.id === 'autosum') fxText = solved ? '=SUM(B2:B4)' : '(порожня клітинка B5)';
            else if (cur.id === 'formulas') fxText = solved ? 'Режим перегляду формул увімкнено!' : '=B2/$C$1';
            else if (cur.id === 'jump') fxText = solved ? 'Активна клітинка: B4 (100)' : 'Активна клітинка: B2 (92)';
            else if (cur.id === 'selectall') fxText = solved ? 'Виділено діапазон A1:C4' : 'Активна клітинка: B2';
            else if (cur.id === 'filter') fxText = solved ? 'Автофільтр увімкнено в шапці A1:C1' : 'Активна клітинка: A1';

            var trs = dataRows.map(function (r, idx) {
                var isCellHit = (cur.id === 'jump' && activeRow === idx) || (cur.id === 'f4' && idx === 0);
                return '<tr class="' + (selAll ? 'gsb-row-hit' : '') + '">' +
                    '<td class="sheet-row-num">' + (idx + 2) + '</td>' +
                    '<td>' + esc(r.name) + '</td>' +
                    '<td class="' + (isCellHit && cur.id === 'jump' ? 'gsb-cell-key' : '') + '">' + esc(r.val) + '</td>' +
                    '<td class="' + (isCellHit && cur.id === 'f4' ? 'gsb-cell-key' : (showFormulas ? 'gsb-cell-val' : '')) + '">' + esc(cur.id === 'f4' && idx === 0 ? '=B2/' + f4Ref : r.res) + '</td>' +
                '</tr>';
            }).join('');

            if (cur.id === 'autosum') {
                trs += '<tr class="' + (solved ? 'gsb-row-hit' : '') + '">' +
                    '<td class="sheet-row-num">5</td>' +
                    '<td><strong>Разом</strong></td>' +
                    '<td class="' + (solved ? 'gsb-cell-val' : 'gsb-cell-key') + '">' + (solved ? '277' : '…') + '</td>' +
                    '<td></td>' +
                '</tr>';
            }

            var filterArrow = hasFilter ? ' <span class="gsb-sc-filter">▾</span>' : '';
            var optsHtml = cur.options.map(function (opt) {
                var cls = 'gsb-sc-keybtn';
                if (solved && opt === cur.answer) cls += ' is-ok';
                else if (wrongChoice === opt) cls += ' is-wrong';
                return '<button type="button" class="' + cls + '" data-sc-opt="' + esc(opt) + '">' + esc(opt) + '</button>';
            }).join('');

            var noteHtml = '';
            if (solved) {
                noteHtml = '<p class="gsb-note is-ok"><strong>Правильно (' + esc(cur.answer) + ')!</strong> ' + esc(cur.explain) + '</p>';
            } else if (wrongChoice) {
                noteHtml = '<p class="gsb-note is-warn"><strong>' + esc(wrongChoice) + '</strong> робить іншу дію — спробуй іншу комбінацію!</p>';
            }

            root.innerHTML =
                '<div class="gsb-sc-top">' +
                    '<span class="gsb-sc-badge">Завдання ' + (step + 1) + ' з ' + tasks.length + '</span>' +
                    '<span class="gsb-hint gsb-hint-kbd">Можна тиснути прямо на клавіатурі</span>' +
                    '<div class="gsb-sc-nav">' +
                        '<button type="button" class="gsb-btn-ghost gsb-btn-sm" data-sc-prev' + (step === 0 ? ' disabled' : '') + '>← Назад</button>' +
                        '<button type="button" class="gsb-btn-ghost gsb-btn-sm" data-sc-next>' + (step === tasks.length - 1 ? 'Спочатку ↻' : 'Далі →') + '</button>' +
                    '</div>' +
                '</div>' +
                '<p class="gsb-sc-prompt">' + esc(cur.prompt) + '</p>' +
                '<div class="gsb-formula-bar"><span class="gsb-fx">fx</span><code class="gsb-formula-code">' + esc(fxText) + '</code></div>' +
                '<div class="guide-table-wrap"><table class="guide-table is-spreadsheet">' +
                    '<thead><tr class="' + (selAll ? 'gsb-row-hit' : '') + '"><th class="sheet-row-num">#</th><th>A · Учень' + filterArrow + '</th><th>B · Бал' + filterArrow + '</th><th>C · Результат' + filterArrow + '</th></tr></thead>' +
                    '<tbody>' + trs + '</tbody>' +
                '</table></div>' +
                '<div class="gsb-sc-keys" role="group" aria-label="Вибери гарячу клавішу">' + optsHtml + '</div>' +
                noteHtml;

            root.querySelectorAll('[data-sc-opt]').forEach(function (b) {
                b.addEventListener('click', function () { choose(b.dataset.scOpt); });
            });
            root.querySelector('[data-sc-prev]').addEventListener('click', function () {
                if (step > 0) { step--; solved = false; wrongChoice = ''; f4Cycle = 0; render(); }
            });
            root.querySelector('[data-sc-next]').addEventListener('click', function () {
                step = (step + 1) % tasks.length;
                solved = false; wrongChoice = ''; f4Cycle = 0; render();
            });
        }

        document.addEventListener('keydown', function (e) {
            if (!root.isConnected) return;
            var tag = (e.target && e.target.tagName) || '';
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            var rect = root.getBoundingClientRect();
            if (rect.bottom < 0 || rect.top > window.innerHeight) return;
            var cur = tasks[step];
            if (matchKeyEvent(e, cur.id)) {
                e.preventDefault();
                choose(cur.answer);
            }
        });

        render();
    }

    /* ============================================================
       3. WORD INTERACTIVE MICRO-SANDBOXES
       ============================================================ */
    function initWordReplace(root) {
        var initialText = 'Олімпіада   з   ІТ   2026\n\n\nКиївський   етап\u21B5відбудеться  навесні.\n\nПідготовка   триває   щодня.';
        var text = initialText;
        var showMarks = true;
        var lastMsg = '';

        function renderDoc(str) {
            var s = esc(str);
            if (showMarks) {
                s = s
                    .replace(/ /g, '<span class="gsb-ws">·</span>')
                    .replace(/\u21B5/g, '<span class="gsb-mark">↵</span><br>')
                    .replace(/\n/g, '<span class="gsb-mark">¶</span><br>');
            } else {
                s = s.replace(/\u21B5/g, '<br>').replace(/\n/g, '<br>');
            }
            return s;
        }

        function wordTokenToRegex(pat) {
            var out = '';
            for (var i = 0; i < pat.length; i++) {
                if (pat[i] === '^' && i + 1 < pat.length) {
                    var n = pat[i + 1];
                    if (n === 'p') { out += '\\n'; i++; continue; }
                    if (n === 'l') { out += '\\u21B5'; i++; continue; }
                    if (n === 'w') { out += '[ \\t]+'; i++; continue; }
                    if (n === 't') { out += '\\t'; i++; continue; }
                }
                out += pat[i].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            }
            return new RegExp(out, 'g');
        }

        function wordRepl(rep) {
            return rep.replace(/\^p/g, '\n').replace(/\^l/g, '\u21B5').replace(/\^t/g, '\t');
        }

        root.innerHTML =
            '<p class="gsb-subhint">Натисни готовий рецепт або кнопку «Замінити все», щоб почистити текст нижче від зайвих пробілів, порожніх рядків і розривів:</p>' +
            '<div class="gsb-chips" role="group" aria-label="Готові рецепти заміни">' +
                '<button type="button" class="gsb-chip is-active" data-wr-preset="^w| " aria-pressed="true">Зайві пробіли (<code class="gsb-tok">^w</code> → пробіл)</button>' +
                '<button type="button" class="gsb-chip" data-wr-preset="^p^p|^p" aria-pressed="false">Порожні абзаци (<code class="gsb-tok">^p^p</code> → <code class="gsb-tok">^p</code>)</button>' +
                '<button type="button" class="gsb-chip" data-wr-preset="^l|^p" aria-pressed="false">Розриви рядка (<code class="gsb-tok">^l</code> → <code class="gsb-tok">^p</code>)</button>' +
            '</div>' +
            '<div class="gsb-word-form">' +
                '<label class="gsb-field"><span>Знайти:</span><input type="text" class="gsb-input" data-wr-find value="^w"></label>' +
                '<label class="gsb-field"><span>Замінити на:</span><span class="gsb-input-wrap"><input type="text" class="gsb-input" data-wr-rep value=" "><span class="gsb-ws-badge" data-wr-ws-badge aria-hidden="true"></span></span></label>' +
            '</div>' +
            '<div class="gsb-actions gsb-actions-word">' +
                '<button type="button" class="gsb-btn-primary" data-wr-run>Замінити все</button>' +
                '<button type="button" class="gsb-btn-ghost" data-wr-marks aria-pressed="true">¶ Знаки: так</button>' +
                '<button type="button" class="gsb-btn-ghost" data-wr-reset>Скинути</button>' +
                '<span class="gsb-hint" data-wr-msg></span>' +
            '</div>' +
            '<div class="gsb-word-doc" data-wr-doc></div>';

        var findInp = root.querySelector('[data-wr-find]');
        var repInp = root.querySelector('[data-wr-rep]');
        var wsBadge = root.querySelector('[data-wr-ws-badge]');
        var docEl = root.querySelector('[data-wr-doc]');
        var msgEl = root.querySelector('[data-wr-msg]');
        var marksBtn = root.querySelector('[data-wr-marks]');
        var presetBtns = Array.prototype.slice.call(root.querySelectorAll('[data-wr-preset]'));

        function syncWsBadge() {
            var v = repInp.value;
            if (v.length > 0 && /^ +$/.test(v)) {
                wsBadge.textContent = v.length === 1 ? '· 1 пробіл' : ('· ' + v.length + ' пробіли');
                wsBadge.hidden = false;
            } else {
                wsBadge.textContent = '';
                wsBadge.hidden = true;
            }
        }

        function setActivePreset(btn) {
            presetBtns.forEach(function (b) {
                var on = b === btn;
                b.classList.toggle('is-active', on);
                b.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
        }

        function paint() {
            docEl.innerHTML = renderDoc(text);
            msgEl.textContent = lastMsg;
            marksBtn.textContent = showMarks ? '¶ Знаки: так' : '¶ Знаки: ні';
            marksBtn.setAttribute('aria-pressed', showMarks ? 'true' : 'false');
            syncWsBadge();
        }

        function runReplace() {
            var f = findInp.value;
            if (!f) { lastMsg = 'Введи шаблон пошуку'; paint(); return; }
            var re = wordTokenToRegex(f);
            var matches = text.match(re);
            var count = matches ? matches.length : 0;
            var repStr = wordRepl(repInp.value);
            text = text.replace(re, function (m) {
                return repStr.replace(/\^&/g, m);
            });
            if (count && f === '^p^p' && /\n\n/.test(text)) {
                lastMsg = 'Замін: ' + count + ' · залишився ще порожній абзац — натисни ще раз!';
            } else {
                lastMsg = count ? ('Виконано замін: ' + count) : 'Збігів не знайдено';
            }
            paint();
        }

        presetBtns.forEach(function (b) {
            b.addEventListener('click', function () {
                var parts = b.dataset.wrPreset.split('|');
                findInp.value = parts[0];
                repInp.value = parts[1];
                setActivePreset(b);
                runReplace();
            });
        });
        repInp.addEventListener('input', function () { syncWsBadge(); setActivePreset(null); });
        findInp.addEventListener('input', function () { setActivePreset(null); });
        root.querySelector('[data-wr-run]').addEventListener('click', runReplace);
        marksBtn.addEventListener('click', function () { showMarks = !showMarks; paint(); });
        root.querySelector('[data-wr-reset]').addEventListener('click', function () {
            text = initialText;
            lastMsg = 'Текст відновлено';
            paint();
        });
        paint();
    }

    function initWordSections(root) {
        var state = { hasBreak: true, linkPrev: true, startAt: 3 };

        function render() {
            var p1, p2, p3, statusText, isOk;
            if (!state.hasBreak) {
                p1 = '1'; p2 = '2'; p3 = '3';
                statusText = 'Без розриву розділу після 2-ї сторінки всі сторінки мають спільний колонтитул — номери стоять усюди. Увімкни розрив розділу!';
                isOk = false;
            } else if (state.linkPrev) {
                p1 = '1';
                p2 = '2';
                p3 = String(state.startAt);
                statusText = 'Зараз кнопка «Як у попередньому» ще увімкнена — тому номери стоять і на титульній сторінці, і на змісті. Зніми цю галочку, щоб від’єднати Розділ 2!';
                isOk = false;
            } else {
                p1 = '—'; p2 = '—'; p3 = String(state.startAt);
                statusText = 'Ідеально! Титульна сторінка й зміст без номерів, а основний текст (Розділ 2) починається з номера ' + state.startAt + '.';
                isOk = true;
            }

            root.innerHTML =
                '<div class="gsb-toggles">' +
                    '<label class="gsb-check"><input type="checkbox" data-ws-break' + (state.hasBreak ? ' checked' : '') + '> <span>Розрив розділу після стор. 2</span></label>' +
                    '<label class="gsb-check"><input type="checkbox" data-ws-link' + (state.linkPrev ? ' checked' : '') + (state.hasBreak ? '' : ' disabled') + '> <span>«Як у попередньому» (Розділ 2)</span></label>' +
                    '<div class="gsb-labeled-chips">' +
                        '<span class="gsb-group-label">Нумерація:</span>' +
                        '<div class="gsb-chips" role="group" aria-label="Почати нумерацію з">' +
                            '<button type="button" class="gsb-chip' + (state.startAt === 3 ? ' is-active' : '') + '" data-ws-start="3"' + (state.hasBreak ? '' : ' disabled') + '>Продовжити (3)</button>' +
                            '<button type="button" class="gsb-chip' + (state.startAt === 1 ? ' is-active' : '') + '" data-ws-start="1"' + (state.hasBreak ? '' : ' disabled') + '>Почати з 1</button>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div class="gsb-pages-row">' +
                    '<div class="gsb-mini-page"><div class="gsb-mini-sec">Розділ 1</div><div class="gsb-mini-name">Титульна сторінка</div><div class="gsb-mini-foot' + (p1 === '—' ? ' is-empty' : '') + '">' + p1 + '</div></div>' +
                    '<div class="gsb-mini-page"><div class="gsb-mini-sec">Розділ 1</div><div class="gsb-mini-name">Зміст</div><div class="gsb-mini-foot' + (p2 === '—' ? ' is-empty' : '') + '">' + p2 + '</div></div>' +
                    '<div class="gsb-mini-page' + (state.hasBreak ? ' is-sec2' : '') + '"><div class="gsb-mini-sec">' + (state.hasBreak ? 'Розділ 2' : 'Розділ 1') + '</div><div class="gsb-mini-name">Вступ</div><div class="gsb-mini-foot">' + p3 + '</div></div>' +
                '</div>' +
                '<p class="gsb-note' + (isOk ? ' is-ok' : ' is-warn') + '">' + esc(statusText) + '</p>';

            root.querySelector('[data-ws-break]').addEventListener('change', function (e) { state.hasBreak = e.target.checked; render(); });
            root.querySelector('[data-ws-link]').addEventListener('change', function (e) { state.linkPrev = e.target.checked; render(); });
            root.querySelectorAll('[data-ws-start]').forEach(function (b) {
                b.addEventListener('click', function () { state.startAt = Number(b.dataset.wsStart); render(); });
            });
        }
        render();
    }

    function initWordToc(root) {
        var lines = [
            { text: '1. Вступ', style: 'h1', page: 3 },
            { text: '1.1. Мета та завдання роботи', style: 'h2', page: 4 },
            { text: 'Основний текст абзацу реферату…', style: 'normal', page: 4, isBody: true },
            { text: '2. Висновки', style: 'manual', page: 8 }
        ];
        var styles = [
            { id: 'h1', label: 'Заголовок 1' },
            { id: 'h2', label: 'Заголовок 2' },
            { id: 'normal', label: 'Звичайний' },
            { id: 'manual', label: 'Вручну жирний 16pt' }
        ];

        function render() {
            var leftHtml = lines.map(function (ln, i) {
                var opts = styles.map(function (st) {
                    return '<option value="' + st.id + '"' + (st.id === ln.style ? ' selected' : '') + '>' + st.label + '</option>';
                }).join('');
                return '<div class="gsb-toc-line">' +
                    '<span class="gsb-toc-sample style-' + ln.style + '">' + esc(ln.text) + '</span>' +
                    '<select class="gsb-select gsb-select-sm" data-wt-idx="' + i + '" aria-label="Стиль для ' + esc(ln.text) + '">' + opts + '</select>' +
                '</div>';
            }).join('');

            var tocEntries = lines.filter(function (ln) { return ln.style === 'h1' || ln.style === 'h2'; });
            var rightHtml = tocEntries.length
                ? tocEntries.map(function (ln) {
                    return '<div class="gsb-toc-entry lvl-' + ln.style + '"><span>' + esc(ln.text) + '</span><span class="gsb-toc-dots"></span><span>' + ln.page + '</span></div>';
                }).join('')
                : '<p class="gsb-placeholder">Жодного заголовка зі стилем Заголовок 1/2 — зміст порожній.</p>';

            var hasManual = lines.some(function (ln) { return ln.style === 'manual'; });
            var bodyInToc = lines.some(function (ln) { return ln.isBody && (ln.style === 'h1' || ln.style === 'h2'); });
            var noteHtml = '';
            if (bodyInToc) {
                noteHtml = '<p class="gsb-note is-warn">Ой! Звичайний абзац тексту потрапив у зміст, бо отримав стиль заголовка. Поверни йому стиль <code>Звичайний</code>!</p>';
            } else if (hasManual) {
                noteHtml = '<p class="gsb-note is-warn">Зверни увагу: «2. Висновки» оформлено <strong>вручну жирним 16pt</strong>, тому Word не бачить його у змісті. Зміни стиль на <code>Заголовок 1</code>!</p>';
            } else if (!tocEntries.length) {
                noteHtml = '<p class="gsb-note is-warn">Зміст порожній — признач розділам стиль <code>Заголовок 1</code> або <code>Заголовок 2</code>.</p>';
            } else {
                noteHtml = '<p class="gsb-note is-ok">Усі потрібні розділи мають правильні стилі й автоматично з’явилися у змісті.</p>';
            }

            root.innerHTML =
                '<div class="gsb-toc-split">' +
                    '<div class="gsb-toc-col"><div class="gsb-col-head">Абзаци документа (зміни стиль)</div>' + leftHtml + '</div>' +
                    '<div class="gsb-toc-col gsb-toc-preview"><div class="gsb-col-head">Автоматичний зміст Word</div>' + rightHtml + '</div>' +
                '</div>' +
                noteHtml;

            root.querySelectorAll('[data-wt-idx]').forEach(function (sel) {
                sel.addEventListener('change', function () {
                    lines[Number(sel.dataset.wtIdx)].style = sel.value;
                    render();
                });
            });
        }
        render();
    }

    /* ============================================================
       4. EXCEL FORMULA PARAMETER TOOLTIPS (hover / tap / focus)
       ============================================================ */
    var EXCEL_FN_DOCS = {
        SUM: { repeat: function (i) { return { name: 'number' + (i + 1), desc: 'Діапазон клітинок або число, значення яких потрібно додати (текст і порожні клітинки ігноруються).' }; } },
        AVERAGE: { repeat: function (i) { return { name: 'number' + (i + 1), desc: 'Діапазон клітинок або число для обчислення середнього арифметичного (порожні та текст не враховуються).' }; } },
        COUNT: { repeat: function (i) { return { name: 'value' + (i + 1), desc: 'Діапазон, у якому підраховуються лише клітинки з числами (текст і порожні пропускаються).' }; } },
        COUNTA: { repeat: function (i) { return { name: 'value' + (i + 1), desc: 'Діапазон, у якому підраховуються всі непорожні клітинки — і числа, і текст.' }; } },
        MAX: { repeat: function (i) { return { name: 'number' + (i + 1), desc: 'Діапазон або значення, серед яких шукається найбільше число.' }; } },
        MIN: { repeat: function (i) { return { name: 'number' + (i + 1), desc: 'Діапазон або значення, серед яких шукається найменше число.' }; } },
        AND: { repeat: function (i) { return { name: 'logical' + (i + 1), desc: 'Логічна умова №' + (i + 1) + ': AND поверне TRUE лише тоді, коли виконуються ВСІ перелічені умови.' }; } },
        OR: { repeat: function (i) { return { name: 'logical' + (i + 1), desc: 'Логічна умова №' + (i + 1) + ': OR поверне TRUE, якщо виконується хоча б одна з умов.' }; } },
        NOT: { params: [
            { name: 'logical', desc: 'Умова, результат якої інвертується (TRUE стає FALSE і навпаки).' }
        ] },
        IF: { params: [
            { name: 'logical_test', desc: 'Логічна умова, яка перевіряється і дає TRUE (істина) або FALSE (хиба).' },
            { name: 'value_if_true', desc: 'Значення або формула, яке повернеться, якщо умова виконується (TRUE).' },
            { name: 'value_if_false', opt: true, desc: 'Значення або формула, яке повернеться, якщо умова НЕ виконується (FALSE).' }
        ] },
        IFS: { repeat: function (i) {
            var k = Math.floor(i / 2) + 1;
            if (i % 2 === 0) return { name: 'logical_test' + k, desc: 'Умова №' + k + ': перевіряється по черзі; спрацьовує перша істинна. TRUE в кінці працює як «інакше».' };
            return { name: 'value_if_true' + k, desc: 'Результат, який поверне IFS, якщо спрацювала умова №' + k + '.' };
        } },
        IFERROR: { params: [
            { name: 'value', desc: 'Формула або вираз, результат якого перевіряється на помилку (#N/A, #DIV/0!, #VALUE! тощо).' },
            { name: 'value_if_error', desc: 'Запасне значення, яке підставиться замість помилки (наприклад, 0 або "Не знайдено").' }
        ] },
        VLOOKUP: { params: [
            { name: 'lookup_value', desc: 'Значення, яке шукаємо (наприклад, код товару з клітинки E2).' },
            { name: 'table_array', desc: 'Таблиця пошуку (фіксуй із $). Шукане значення обов’язково має бути в її ПЕРШОМУ стовпці.' },
            { name: 'col_index_num', desc: 'Номер стовпця в таблиці (починаючи з 1), із якого потрібно взяти результат.' },
            { name: 'range_lookup', opt: true, desc: 'Режим збігу: 0 або FALSE — точний пошук (потрібен у 99% задач); 1 або TRUE — приблизний.' }
        ] },
        XLOOKUP: { params: [
            { name: 'lookup_value', desc: 'Значення, яке шукаємо (код, ім’я або ID).' },
            { name: 'lookup_array', desc: 'Стовпець або рядок, у якому Excel шукатиме збіг.' },
            { name: 'return_array', desc: 'Стовпець або рядок такої ж довжини, звідки взяти результат (може бути навіть ліворуч!).' },
            { name: 'if_not_found', opt: true, desc: 'Текст або число, яке повернеться замість #N/A, якщо збіг не знайдено.' },
            { name: 'match_mode', opt: true, desc: 'Тип збігу: 0 — точний (за замовчуванням), -1 — найближчий менший, 2 — із масками * та ?.' },
            { name: 'search_mode', opt: true, desc: 'Напрямок пошуку: 1 — зверху вниз (за замовчуванням), -1 — знизу вгору (останній збіг).' }
        ] },
        INDEX: { params: [
            { name: 'array', desc: 'Діапазон клітинок, із якого потрібно витягнути значення.' },
            { name: 'row_num', desc: 'Номер рядка в діапазоні (часто обчислюється через MATCH).' },
            { name: 'column_num', opt: true, desc: 'Номер стовпця в діапазоні (потрібен, якщо діапазон має кілька стовпців).' }
        ] },
        MATCH: { params: [
            { name: 'lookup_value', desc: 'Значення, позицію якого шукаємо.' },
            { name: 'lookup_array', desc: 'Один стовпець або один рядок, у якому шукаємо значення.' },
            { name: 'match_type', opt: true, desc: 'Тип збігу: 0 — точний пошук (повертає порядковий номер рядка або стовпця).' }
        ] },
        SUMIFS: { repeat: function (i) {
            if (i === 0) return { name: 'sum_range', desc: 'Діапазон чисел, які потрібно підсумувати (у SUMIFS він завжди стоїть ПЕРШИМ!).' };
            var k = Math.floor((i - 1) / 2) + 1;
            if ((i - 1) % 2 === 0) return { name: 'criteria_range' + k, desc: 'Діапазон для перевірки умови №' + k + ' (має збігатися за розміром із діапазоном суми).' };
            return { name: 'criteria' + k, desc: 'Критерій №' + k + ': текст ("Київ"), порівняння (">100") або вираз із клітинкою (">"&F1).' };
        } },
        COUNTIFS: { repeat: function (i) {
            var k = Math.floor(i / 2) + 1;
            if (i % 2 === 0) return { name: 'criteria_range' + k, desc: 'Діапазон клітинок для перевірки умови №' + k + '.' };
            return { name: 'criteria' + k, desc: 'Критерій №' + k + ': значення, маска ("Ноут*") або порівняння ("<>Львів", ">=10").' };
        } },
        AVERAGEIFS: { repeat: function (i) {
            if (i === 0) return { name: 'average_range', desc: 'Діапазон чисел, середнє яких обчислюємо (стоїть першим).' };
            var k = Math.floor((i - 1) / 2) + 1;
            if ((i - 1) % 2 === 0) return { name: 'criteria_range' + k, desc: 'Діапазон для перевірки умови №' + k + '.' };
            return { name: 'criteria' + k, desc: 'Критерій №' + k + ', за яким відбираються рядки для обчислення середнього.' };
        } },
        COUNTIF: { params: [
            { name: 'range', desc: 'Діапазон клітинок, у якому перевіряється умова.' },
            { name: 'criteria', desc: 'Умова або значення, кількість збігів якого підраховуємо.' }
        ] },
        SUMIF: { params: [
            { name: 'range', desc: 'Діапазон, у якому перевіряється критерій.' },
            { name: 'criteria', desc: 'Умова відбору клітинок.' },
            { name: 'sum_range', opt: true, desc: 'Діапазон чисел для підсумовування (якщо відрізняється від першого).' }
        ] },
        TEXT: { params: [
            { name: 'value', desc: 'Число або дата, яку потрібно перетворити на відформатований текст.' },
            { name: 'format_text', desc: 'Шаблон формату в лапках, наприклад "dd.mm.yyyy" або "0.00".' }
        ] },
        LEFT: { params: [
            { name: 'text', desc: 'Текстовий рядок або клітинка, з початку якої беремо символи.' },
            { name: 'num_chars', opt: true, desc: 'Скільки перших символів зліва повернути (за замовчуванням 1).' }
        ] },
        RIGHT: { params: [
            { name: 'text', desc: 'Текстовий рядок або клітинка, з кінця якої беремо символи.' },
            { name: 'num_chars', opt: true, desc: 'Скільки останніх символів справа повернути.' }
        ] },
        MID: { params: [
            { name: 'text', desc: 'Початковий текст або клітинка.' },
            { name: 'start_num', desc: 'Позиція першого символу (нумерація починається з 1).' },
            { name: 'num_chars', desc: 'Кількість символів, які потрібно вирізати.' }
        ] },
        MOD: { params: [
            { name: 'number', desc: 'Ділене число (наприклад, номер поточного рядка ROW()).' },
            { name: 'divisor', desc: 'Дільник — функція поверне остачу від ділення на це число.' }
        ] },
        ROUND: { params: [
            { name: 'number', desc: 'Число або формула для округлення.' },
            { name: 'num_digits', desc: 'Кількість знаків після коми (0 — округлення до цілого).' }
        ] },
        ROW: { params: [
            { name: 'reference', opt: true, desc: 'Необов’язкове посилання на клітинку; без аргументів повертає номер поточного рядка.' }
        ] }
    };

    function getExcelParamDoc(fnName, argIdx) {
        var entry = EXCEL_FN_DOCS[fnName];
        if (!entry) return null;
        if (entry.repeat) return entry.repeat(argIdx);
        if (entry.params && entry.params[argIdx]) return entry.params[argIdx];
        return null;
    }

    function annotateExcelExpr(src, stats) {
        var out = '';
        var i = 0;
        var n = src.length;
        while (i < n) {
            // Preserve string literals untouched
            if (src[i] === '"') {
                var j = i + 1;
                while (j < n) {
                    if (src[j] === '"') {
                        if (j + 1 < n && src[j + 1] === '"') { j += 2; continue; }
                        j++;
                        break;
                    }
                    j++;
                }
                out += esc(src.slice(i, j));
                i = j;
                continue;
            }
            // Match uppercase Excel function call NAME(
            if (/[A-Z]/.test(src[i]) && (i === 0 || !/[A-Za-z0-9_.]/.test(src[i - 1]))) {
                var endName = i;
                while (endName < n && /[A-Z0-9.]/.test(src[endName])) endName++;
                var fnName = src.slice(i, endName);
                if (endName < n && src[endName] === '(' && EXCEL_FN_DOCS[fnName]) {
                    // Find matching closing parenthesis
                    var depth = 0;
                    var inStr = false;
                    var closeIdx = -1;
                    var argSplits = [];
                    for (var k = endName; k < n; k++) {
                        var ch = src[k];
                        if (ch === '"') {
                            if (inStr && k + 1 < n && src[k + 1] === '"') { k++; continue; }
                            inStr = !inStr;
                            continue;
                        }
                        if (inStr) continue;
                        if (ch === '(') depth++;
                        else if (ch === ')') {
                            depth--;
                            if (depth === 0) { closeIdx = k; break; }
                        } else if (ch === ';' && depth === 1) {
                            argSplits.push(k);
                        }
                    }
                    if (closeIdx !== -1) {
                        var innerStart = endName + 1;
                        var innerRaw = src.slice(innerStart, closeIdx);
                        if (!innerRaw.trim()) {
                            out += esc(src.slice(i, closeIdx + 1));
                            i = closeIdx + 1;
                            continue;
                        }
                        out += esc(fnName + '(');
                        var segStart = innerStart;
                        argSplits.push(closeIdx);
                        for (var aIdx = 0; aIdx < argSplits.length; aIdx++) {
                            var segEnd = argSplits[aIdx];
                            var rawArg = src.slice(segStart, segEnd);
                            var m = rawArg.match(/^(\s*)([\s\S]*?)(\s*)$/);
                            var lead = m ? m[1] : '';
                            var core = m ? m[2] : rawArg;
                            var trail = m ? m[3] : '';
                            var doc = core ? getExcelParamDoc(fnName, aIdx) : null;
                            var innerHtml = annotateExcelExpr(core, stats);
                            if (doc) {
                                stats.count++;
                                var hasNested = innerHtml.indexOf('class="xf-arg') !== -1;
                                out += esc(lead) +
                                    '<span class="xf-arg' + (hasNested ? ' has-nested' : '') + '" tabindex="0" ' +
                                        'data-xf-fn="' + esc(fnName) + '" ' +
                                        'data-xf-idx="' + (aIdx + 1) + '" ' +
                                        'data-xf-name="' + esc(doc.name) + '" ' +
                                        'data-xf-opt="' + (doc.opt ? '1' : '0') + '" ' +
                                        'data-xf-desc="' + esc(doc.desc) + '">' +
                                        innerHtml +
                                    '</span>' + esc(trail);
                            } else {
                                out += esc(lead) + innerHtml + esc(trail);
                            }
                            if (aIdx < argSplits.length - 1) out += ';';
                            segStart = segEnd + 1;
                        }
                        out += ')';
                        i = closeIdx + 1;
                        continue;
                    }
                }
            }
            out += esc(src[i]);
            i++;
        }
        return out;
    }

    function enhanceExcelCodeEl(el) {
        if (!el || el.dataset.xfDone === '1') return false;
        var text = el.textContent || '';
        if (text.indexOf('=') === -1 || text.indexOf('(') === -1) return false;
        var stats = { count: 0 };
        var lines = text.split('\n');
        var rendered = lines.map(function (ln) {
            if (ln.trim().charAt(0) === '=' && ln.indexOf('(') !== -1) {
                return annotateExcelExpr(ln, stats);
            }
            return esc(ln);
        }).join('\n');
        if (!stats.count) return false;
        el.innerHTML = rendered;
        el.dataset.xfDone = '1';
        el.classList.add('has-xf-args');
        return true;
    }

    var xfTipEl = null;
    var xfActiveArg = null;
    var xfPinned = false;

    function ensureXfTooltip() {
        if (xfTipEl) return xfTipEl;
        xfTipEl = document.createElement('div');
        xfTipEl.className = 'xf-tooltip';
        xfTipEl.setAttribute('role', 'tooltip');
        xfTipEl.hidden = true;
        document.body.appendChild(xfTipEl);
        return xfTipEl;
    }

    function hideXfTooltip() {
        if (xfActiveArg) {
            xfActiveArg.classList.remove('is-active');
            xfActiveArg = null;
        }
        xfPinned = false;
        if (xfTipEl) {
            xfTipEl.hidden = true;
            xfTipEl.classList.remove('is-visible');
        }
    }

    function showXfTooltip(argEl, pin) {
        var tip = ensureXfTooltip();
        if (xfActiveArg && xfActiveArg !== argEl) {
            xfActiveArg.classList.remove('is-active');
        }
        xfActiveArg = argEl;
        xfPinned = !!pin;
        argEl.classList.add('is-active');

        var fn = argEl.dataset.xfFn || '';
        var idx = argEl.dataset.xfIdx || '';
        var name = argEl.dataset.xfName || '';
        var isOpt = argEl.dataset.xfOpt === '1';
        var desc = argEl.dataset.xfDesc || '';

        tip.innerHTML =
            '<div class="xf-tip-head">' +
                '<span class="xf-tip-fn">' + esc(fn) + '</span>' +
                '<span class="xf-tip-sep">·</span>' +
                '<span class="xf-tip-param">параметр ' + esc(idx) + ' — <code>' + esc(name) + '</code></span>' +
                (isOpt ? '<span class="xf-tip-opt">необов’язковий</span>' : '') +
            '</div>' +
            '<div class="xf-tip-desc">' + esc(desc) + '</div>';

        tip.hidden = false;
        tip.classList.remove('is-below');

        var rect = argEl.getBoundingClientRect();
        var tipRect = tip.getBoundingClientRect();
        var vw = window.innerWidth;
        var margin = 12;
        var gap = 10;

        var left = rect.left + rect.width / 2 - tipRect.width / 2;
        if (left < margin) left = margin;
        if (left + tipRect.width > vw - margin) left = vw - margin - tipRect.width;

        var top = rect.top - tipRect.height - gap;
        var below = false;
        if (top < 64) {
            top = rect.bottom + gap;
            below = true;
        }

        var arrowX = Math.max(16, Math.min(tipRect.width - 16, rect.left + rect.width / 2 - left));
        tip.style.left = Math.round(left) + 'px';
        tip.style.top = Math.round(top) + 'px';
        tip.style.setProperty('--xf-arrow-x', Math.round(arrowX) + 'px');
        tip.classList.toggle('is-below', below);
        tip.classList.add('is-visible');
    }

    function initExcelFormulaTooltips() {
        var isExcelGuide = document.body && document.body.classList.contains('course-theme-excel');
        if (!isExcelGuide) return;

        var article = document.querySelector('.guide-article');
        if (!article) return;

        var addedCodeHint = false;
        article.querySelectorAll('pre.guide-pre.lang-excel code').forEach(function (codeEl) {
            if (enhanceExcelCodeEl(codeEl) && !addedCodeHint) {
                var block = codeEl.closest('.guide-code-block');
                if (block && !block.querySelector('.xf-code-hint')) {
                    var hint = document.createElement('div');
                    hint.className = 'xf-code-hint';
                    hint.textContent = 'Наведи або натисни на підкреслений параметр, щоб побачити його опис';
                    block.appendChild(hint);
                    addedCodeHint = true;
                }
            }
        });

        var addedTableHint = false;
        article.querySelectorAll('.guide-table td code, .guide-p code, .guide-callout code, .guide-faq-item code, .guide-list code').forEach(function (codeEl) {
            if (enhanceExcelCodeEl(codeEl) && !addedTableHint) {
                var tblWrap = codeEl.closest('.guide-table-wrap');
                if (tblWrap && !(tblWrap.nextElementSibling && tblWrap.nextElementSibling.classList.contains('xf-table-hint'))) {
                    var thint = document.createElement('div');
                    thint.className = 'xf-table-hint';
                    thint.textContent = 'Наведи або натисни на підкреслений параметр у формулі, щоб побачити його опис';
                    tblWrap.insertAdjacentElement('afterend', thint);
                    addedTableHint = true;
                }
            }
        });

        document.addEventListener('mouseover', function (e) {
            var arg = e.target && e.target.closest ? e.target.closest('.xf-arg') : null;
            if (arg) {
                if (xfActiveArg !== arg) showXfTooltip(arg, false);
            } else if (xfActiveArg && !xfPinned && (!e.target.closest || !e.target.closest('.xf-tooltip'))) {
                hideXfTooltip();
            }
        });

        document.addEventListener('mouseout', function (e) {
            if (!xfActiveArg || xfPinned) return;
            var rel = e.relatedTarget;
            if (rel && rel.closest && (rel.closest('.xf-arg') || rel.closest('.xf-tooltip'))) return;
            hideXfTooltip();
        });

        document.addEventListener('click', function (e) {
            var arg = e.target && e.target.closest ? e.target.closest('.xf-arg') : null;
            if (arg) {
                e.stopPropagation();
                if (xfActiveArg === arg && xfPinned) hideXfTooltip();
                else showXfTooltip(arg, true);
                return;
            }
            if (xfActiveArg && (!e.target.closest || !e.target.closest('.xf-tooltip'))) {
                hideXfTooltip();
            }
        });

        document.addEventListener('focusin', function (e) {
            var arg = e.target && e.target.closest ? e.target.closest('.xf-arg') : null;
            if (arg) showXfTooltip(arg, false);
        });

        document.addEventListener('focusout', function (e) {
            if (!xfActiveArg || xfPinned) return;
            var rel = e.relatedTarget;
            if (rel && rel.closest && rel.closest('.xf-arg')) return;
            hideXfTooltip();
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && xfActiveArg) hideXfTooltip();
        });

        window.addEventListener('scroll', function () {
            if (xfActiveArg) hideXfTooltip();
        }, { passive: true });
        window.addEventListener('resize', function () {
            if (xfActiveArg) hideXfTooltip();
        });
    }

    /* ============================================================
       BOOTSTRAP ALL SANDBOXES ON PAGE
       ============================================================ */
    document.querySelectorAll('[data-guide-sandbox]').forEach(function (el) {
        var cfg = {};
        try { cfg = JSON.parse(el.dataset.guideSandbox || '{}'); } catch (e) {}
        var kind = cfg.kind || '';
        if (kind === 'sql') initSqlSandbox(el, cfg);
        else if (kind === 'excel-lookup') initExcelLookup(el);
        else if (kind === 'excel-sumifs') initExcelSumifs(el);
        else if (kind === 'excel-cf') initExcelCf(el);
        else if (kind === 'excel-formulas') initExcelFormulas(el);
        else if (kind === 'excel-shortcuts') initExcelShortcuts(el);
        else if (kind === 'word-replace') initWordReplace(el);
        else if (kind === 'word-sections') initWordSections(el);
        else if (kind === 'word-toc') initWordToc(el);
    });

    initExcelFormulaTooltips();
})();
