(function (root) {
    'use strict';

    var ER_HEADER_H = 34;
    var ER_ROW_H = 26;
    var ER_PAD_B = 8;
    var ER_CARD_RADIUS = 10;

    var ER_RELATION_LABELS = {
        'MechanismEvolution.idPreviousMechanism': 'попередник',
        'MechanismEvolution.idNextMechanism': 'наступник',
    };

    var ER_LAYOUTS = {
        mechanisms: {
            width: 1278,
            height: 410,
            tables: {
                Age: { x: 24, y: 24, w: 224 },
                MechanismType: { x: 24, y: 158, w: 224 },
                DifficultyLevel: { x: 24, y: 292, w: 224 },
                Mechanism: { x: 324, y: 119, w: 228 },
                MechanismInventor: { x: 682, y: 44, w: 266 },
                MechanismEvolution: { x: 682, y: 230, w: 266 },
                Inventor: { x: 1024, y: 70, w: 230 },
                RelationshipType: { x: 1024, y: 282, w: 230 },
            },
            edgeTweaks: {
                'MechanismInventor.idMechanism->Mechanism.idMechanism': {
                    toYOffset: -8,
                    c1Ratio: 0.48,
                    c2Ratio: 0.48,
                    oneOffset: { dx: 12, dy: -10 },
                    manyOffset: { dx: -13, dy: -8 },
                },
                'MechanismEvolution.idPreviousMechanism->Mechanism.idMechanism': {
                    toYOffset: 1,
                    c1Ratio: 0.68,
                    c2Ratio: 0.28,
                    labelT: 0.42,
                    oneOffset: { dx: 22, dy: -5 },
                    manyOffset: { dx: -13, dy: -8 },
                },
                'MechanismEvolution.idNextMechanism->Mechanism.idMechanism': {
                    toYOffset: 10,
                    c1Ratio: 0.24,
                    c2Ratio: 0.72,
                    labelT: 0.60,
                    oneOffset: { dx: 11, dy: 15 },
                    manyOffset: { dx: -13, dy: 14 },
                },
            },
        },
        apple_sales: {
            width: 876,
            height: 384,
            tables: {
                Sales: { x: 28, y: 96, w: 214 },
                Stores: { x: 336, y: 26, w: 216 },
                Products: { x: 336, y: 186, w: 216 },
                Countries: { x: 646, y: 78, w: 202 },
                Category: { x: 646, y: 238, w: 202 },
            },
            edgeTweaks: {},
        },
        video_game_films: {
            width: 1124,
            height: 328,
            tables: {
                Distributors: { x: 24, y: 92, w: 204 },
                GamePublishers: { x: 24, y: 210, w: 204 },
                Films: { x: 316, y: 38, w: 236 },
                FilmRating: { x: 640, y: 38, w: 200 },
                Ratings: { x: 924, y: 64, w: 176 },
            },
            edgeTweaks: {},
        },
    };

    function escXml(val) {
        return String(val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatShortColType(typeStr) {
        var map = {
            'INTEGER': 'INT',
            'TEXT': 'TEXT',
            'TEXT (YYYY-MM-DD)': 'DATE',
            'TEXT (nullable)': 'TEXT?',
            'INTEGER (nullable)': 'INT?',
        };
        return map[typeStr] || String(typeStr || '');
    }

    function extractSchemaRelations(db) {
        var relations = [];
        var seen = {};
        var schemaMap = {};
        var schema = (db && db.schema) || [];
        for (var s = 0; s < schema.length; s++) {
            schemaMap[schema[s].table] = schema[s];
        }

        var seedSql = (db && db.seed_sql) || '';
        if (seedSql) {
            var tblRe = /CREATE\s+TABLE\s+(\w+)\s*\(([\s\S]*?)\);/gi;
            var tblMatch;
            while ((tblMatch = tblRe.exec(seedSql)) !== null) {
                var fromTable = tblMatch[1];
                var body = tblMatch[2];
                var colRe = /^\s*(\w+)\s+[^\n,]*?REFERENCES\s+(\w+)\s*\((\w+)\)/gm;
                var colMatch;
                while ((colMatch = colRe.exec(body)) !== null) {
                    var fromCol = colMatch[1];
                    var toTable = colMatch[2];
                    var toCol = colMatch[3];
                    var key = fromTable + '.' + fromCol + '->' + toTable + '.' + toCol;
                    if (seen[key]) continue;
                    seen[key] = true;
                    relations.push({
                        id: key,
                        fromTable: fromTable,
                        fromCol: fromCol,
                        toTable: toTable,
                        toCol: toCol,
                        label: ER_RELATION_LABELS[fromTable + '.' + fromCol] || '',
                    });
                }
            }
        }

        // Fallback from schema column annotations if seed_sql had no inline REFERENCES
        if (!relations.length) {
            for (var i = 0; i < schema.length; i++) {
                var tbl = schema[i];
                for (var j = 0; j < tbl.columns.length; j++) {
                    var col = tbl.columns[j];
                    var fkMatch = String(col.key || '').match(/FK\s*→\s*(\w+)/);
                    if (!fkMatch) continue;
                    var targetName = fkMatch[1];
                    var targetTbl = schemaMap[targetName];
                    var targetCol = col.name;
                    if (targetTbl && targetTbl.columns.length) {
                        for (var k = 0; k < targetTbl.columns.length; k++) {
                            if (String(targetTbl.columns[k].key || '').indexOf('PK') !== -1) {
                                targetCol = targetTbl.columns[k].name;
                                break;
                            }
                        }
                    }
                    var fallbackKey = tbl.table + '.' + col.name + '->' + targetName + '.' + targetCol;
                    if (seen[fallbackKey]) continue;
                    seen[fallbackKey] = true;
                    relations.push({
                        id: fallbackKey,
                        fromTable: tbl.table,
                        fromCol: col.name,
                        toTable: targetName,
                        toCol: targetCol,
                        label: ER_RELATION_LABELS[tbl.table + '.' + col.name] || '',
                    });
                }
            }
        }

        return relations;
    }

    function cubicBezierPoint(t, p0, p1, p2, p3) {
        var mt = 1 - t;
        var mt2 = mt * mt;
        var t2 = t * t;
        return {
            x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
            y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
        };
    }

    function computeErLayout(db) {
        var schema = (db && db.schema) || [];
        var preset = ER_LAYOUTS[db && db.id];
        var boxes = {};
        var maxX = 0;
        var maxY = 0;

        for (var i = 0; i < schema.length; i++) {
            var tbl = schema[i];
            var h = ER_HEADER_H + tbl.columns.length * ER_ROW_H + ER_PAD_B;
            var pos = preset && preset.tables && preset.tables[tbl.table];
            var x, y, w;
            if (pos) {
                x = pos.x;
                y = pos.y;
                w = pos.w;
            } else {
                // Fallback 3-column grid layout for any future database
                var colIdx = i % 3;
                var rowIdx = Math.floor(i / 3);
                w = 240;
                x = 24 + colIdx * 320;
                y = 24 + rowIdx * 210;
            }
            var colY = {};
            for (var j = 0; j < tbl.columns.length; j++) {
                colY[tbl.columns[j].name] = y + ER_HEADER_H + j * ER_ROW_H + ER_ROW_H / 2;
            }
            boxes[tbl.table] = {
                table: tbl.table,
                schema: tbl,
                x: x,
                y: y,
                w: w,
                h: h,
                colY: colY,
            };
            if (x + w > maxX) maxX = x + w;
            if (y + h > maxY) maxY = y + h;
        }

        var width = preset ? preset.width : Math.max(820, maxX + 24);
        var height = preset ? preset.height : Math.max(300, maxY + 24);
        var relations = extractSchemaRelations(db);
        var tweaks = (preset && preset.edgeTweaks) || {};
        var edges = [];

        for (var r = 0; r < relations.length; r++) {
            var rel = relations[r];
            var toBox = boxes[rel.toTable];
            var fromBox = boxes[rel.fromTable];
            if (!toBox || !fromBox) continue;

            var tweak = tweaks[rel.id] || {};
            var toYBase = toBox.colY[rel.toCol];
            var fromYBase = fromBox.colY[rel.fromCol];
            if (typeof toYBase !== 'number') toYBase = toBox.y + ER_HEADER_H + ER_ROW_H / 2;
            if (typeof fromYBase !== 'number') fromYBase = fromBox.y + ER_HEADER_H + ER_ROW_H / 2;

            var y1 = toYBase + (tweak.toYOffset || 0);
            var y2 = fromYBase + (tweak.fromYOffset || 0);

            var toCenter = toBox.x + toBox.w / 2;
            var fromCenter = fromBox.x + fromBox.w / 2;
            var dir = fromCenter >= toCenter ? 1 : -1;
            var x1 = dir === 1 ? (toBox.x + toBox.w) : toBox.x;
            var x2 = dir === 1 ? fromBox.x : (fromBox.x + fromBox.w);

            var span = Math.abs(x2 - x1);
            var c1Ratio = typeof tweak.c1Ratio === 'number' ? tweak.c1Ratio : 0.48;
            var c2Ratio = typeof tweak.c2Ratio === 'number' ? tweak.c2Ratio : 0.48;
            var cx1 = x1 + dir * span * c1Ratio;
            var cy1 = y1;
            var cx2 = x2 - dir * span * c2Ratio;
            var cy2 = y2;

            var oneDx = tweak.oneOffset ? tweak.oneOffset.dx : (dir * 12);
            var oneDy = tweak.oneOffset ? tweak.oneOffset.dy : (y2 > y1 + 14 ? 13 : -7);
            var manyDx = tweak.manyOffset ? tweak.manyOffset.dx : (-dir * 13);
            var manyDy = tweak.manyOffset ? tweak.manyOffset.dy : (y1 > y2 + 14 ? 13 : -7);

            var labelPos = null;
            if (rel.label) {
                var lt = typeof tweak.labelT === 'number' ? tweak.labelT : 0.5;
                labelPos = cubicBezierPoint(lt, { x: x1, y: y1 }, { x: cx1, y: cy1 }, { x: cx2, y: cy2 }, { x: x2, y: y2 });
            }

            edges.push({
                rel: rel,
                x1: x1,
                y1: y1,
                cx1: cx1,
                cy1: cy1,
                cx2: cx2,
                cy2: cy2,
                x2: x2,
                y2: y2,
                dir: dir,
                onePos: { x: x1 + oneDx, y: y1 + oneDy },
                manyPos: { x: x2 + manyDx, y: y2 + manyDy },
                labelPos: labelPos,
            });
        }

        return {
            width: width,
            height: height,
            boxes: boxes,
            edges: edges,
            relations: relations,
        };
    }

    function fmtNum(n) {
        return String(Math.round(n * 10) / 10);
    }

    function buildErDiagramSvg(db, prefix) {
        var idPrefix = prefix || 'er';
        var layout = computeErLayout(db);
        var gradId = idPrefix + '-hdr-grad';
        var shadowId = idPrefix + '-card-shadow';
        var activeShadowId = idPrefix + '-card-shadow-active';
        var parts = [];

        parts.push(
            '<svg class="sql-er-svg" viewBox="0 0 ' + layout.width + ' ' + layout.height + '" ' +
            'width="' + layout.width + '" height="' + layout.height + '" ' +
            'xmlns="http://www.w3.org/2000/svg" role="img" ' +
            'aria-label="ER-діаграма бази даних ' + escXml(db.title || '') + '">'
        );

        parts.push(
            '<defs>' +
            '<linearGradient id="' + gradId + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#005ad5"/>' +
            '<stop offset="100%" stop-color="#0067f4"/>' +
            '</linearGradient>' +
            '<filter id="' + shadowId + '" x="-8%" y="-10%" width="116%" height="128%">' +
            '<feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#0f172a" flood-opacity="0.08"/>' +
            '</filter>' +
            '<filter id="' + activeShadowId + '" x="-10%" y="-12%" width="120%" height="132%">' +
            '<feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="#005ad5" flood-opacity="0.24"/>' +
            '</filter>' +
            '</defs>'
        );

        // 1. Relationship edges layer (rendered underneath cards so anchors sit cleanly on card edges)
        parts.push('<g class="er-edges">');
        for (var eIdx = 0; eIdx < layout.edges.length; eIdx++) {
            var edge = layout.edges[eIdx];
            var rel = edge.rel;
            var d = 'M ' + fmtNum(edge.x1) + ' ' + fmtNum(edge.y1) +
                ' C ' + fmtNum(edge.cx1) + ' ' + fmtNum(edge.cy1) + ', ' +
                fmtNum(edge.cx2) + ' ' + fmtNum(edge.cy2) + ', ' +
                fmtNum(edge.x2) + ' ' + fmtNum(edge.y2);
            var tipText = rel.toTable + '.' + rel.toCol + ' (1) ← (∞) ' + rel.fromTable + '.' + rel.fromCol +
                (rel.label ? ' [' + rel.label + ']' : '');

            parts.push(
                '<g class="er-edge" data-edge-id="' + escXml(rel.id) + '" ' +
                'data-from-table="' + escXml(rel.fromTable) + '" ' +
                'data-from-col="' + escXml(rel.fromCol) + '" ' +
                'data-to-table="' + escXml(rel.toTable) + '" ' +
                'data-to-col="' + escXml(rel.toCol) + '" ' +
                'data-label="' + escXml(rel.label || '') + '">' +
                '<title>' + escXml(tipText) + '</title>' +
                '<path class="er-edge-hit" d="' + d + '"/>' +
                '<path class="er-edge-line" d="' + d + '"/>' +
                '<circle class="er-port er-port-one" cx="' + fmtNum(edge.x1) + '" cy="' + fmtNum(edge.y1) + '" r="3.4"/>' +
                '<circle class="er-port er-port-many" cx="' + fmtNum(edge.x2) + '" cy="' + fmtNum(edge.y2) + '" r="3.4"/>' +
                '<text class="er-card-mark er-card-one" x="' + fmtNum(edge.onePos.x) + '" y="' + fmtNum(edge.onePos.y) + '" text-anchor="middle" dominant-baseline="central">1</text>' +
                '<text class="er-card-mark er-card-many" x="' + fmtNum(edge.manyPos.x) + '" y="' + fmtNum(edge.manyPos.y) + '" text-anchor="middle" dominant-baseline="central">∞</text>'
            );

            if (edge.labelPos && rel.label) {
                var pillW = Math.max(66, rel.label.length * 6.3 + 14);
                var pillH = 17;
                parts.push(
                    '<g class="er-edge-pill-group">' +
                    '<rect class="er-edge-pill" x="' + fmtNum(edge.labelPos.x - pillW / 2) + '" y="' + fmtNum(edge.labelPos.y - pillH / 2) + '" width="' + fmtNum(pillW) + '" height="' + pillH + '" rx="8.5"/>' +
                    '<text class="er-edge-pill-text" x="' + fmtNum(edge.labelPos.x) + '" y="' + fmtNum(edge.labelPos.y + 0.5) + '" text-anchor="middle" dominant-baseline="central">' + escXml(rel.label) + '</text>' +
                    '</g>'
                );
            }
            parts.push('</g>');
        }
        parts.push('</g>');

        // 2. Table cards layer
        parts.push('<g class="er-tables">');
        var schema = (db && db.schema) || [];
        for (var tIdx = 0; tIdx < schema.length; tIdx++) {
            var tbl = schema[tIdx];
            var box = layout.boxes[tbl.table];
            if (!box) continue;
            var r = ER_CARD_RADIUS;
            var x = box.x;
            var y = box.y;
            var w = box.w;
            var h = box.h;
            var hh = ER_HEADER_H;

            var hdrPath = 'M ' + (x + r) + ' ' + y +
                ' H ' + (x + w - r) +
                ' Q ' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) +
                ' V ' + (y + hh) +
                ' H ' + x +
                ' V ' + (y + r) +
                ' Q ' + x + ' ' + y + ' ' + (x + r) + ' ' + y + ' Z';

            var rowsLabel = String(tbl.rows);
            var countPillW = Math.max(26, rowsLabel.length * 6.5 + 12);

            parts.push(
                '<g class="er-table" data-table="' + escXml(tbl.table) + '" tabindex="0" role="button" ' +
                'aria-label="Таблиця ' + escXml(tbl.table) + ' (' + tbl.rows + ' рядків). Натисніть для перегляду 5 рядків">' +
                '<title>' + escXml(tbl.table + ' — ' + tbl.description + ' (' + tbl.rows + ' рядків). Клікніть, щоб переглянути 5 рядків.') + '</title>' +
                '<rect class="er-table-bg" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" filter="url(#' + shadowId + ')"/>' +
                '<path class="er-table-head" d="' + hdrPath + '" fill="url(#' + gradId + ')"/>' +
                '<text class="er-table-name" x="' + (x + 11) + '" y="' + (y + hh / 2 + 0.5) + '" dominant-baseline="central">' + escXml(tbl.table) + '</text>' +
                '<rect class="er-table-count-bg" x="' + (x + w - countPillW - 8) + '" y="' + (y + 8) + '" width="' + countPillW + '" height="18" rx="9"/>' +
                '<text class="er-table-count" x="' + (x + w - countPillW / 2 - 8) + '" y="' + (y + 17.5) + '" text-anchor="middle" dominant-baseline="central">' + escXml(rowsLabel) + '</text>'
            );

            for (var cIdx = 0; cIdx < tbl.columns.length; cIdx++) {
                var col = tbl.columns[cIdx];
                var rowTop = y + hh + cIdx * ER_ROW_H;
                var rowMid = rowTop + ER_ROW_H / 2;
                var keyStr = String(col.key || '');
                var isPk = keyStr.indexOf('PK') !== -1;
                var isFk = keyStr.indexOf('FK') !== -1;
                var shortType = formatShortColType(col.type);

                if (cIdx > 0) {
                    parts.push(
                        '<line class="er-col-sep" x1="' + (x + 8) + '" y1="' + rowTop + '" x2="' + (x + w - 8) + '" y2="' + rowTop + '"/>'
                    );
                }

                var cursorX = x + 10;
                if (isPk) {
                    parts.push(
                        '<rect class="er-badge-pk-bg" x="' + cursorX + '" y="' + (rowMid - 7.5) + '" width="22" height="15" rx="3.5"/>' +
                        '<text class="er-badge-pk-text" x="' + (cursorX + 11) + '" y="' + (rowMid + 0.5) + '" text-anchor="middle" dominant-baseline="central">PK</text>'
                    );
                    cursorX += 25;
                }
                if (isFk) {
                    parts.push(
                        '<rect class="er-badge-fk-bg" x="' + cursorX + '" y="' + (rowMid - 7.5) + '" width="22" height="15" rx="3.5"/>' +
                        '<text class="er-badge-fk-text" x="' + (cursorX + 11) + '" y="' + (rowMid + 0.5) + '" text-anchor="middle" dominant-baseline="central">FK</text>'
                    );
                    cursorX += 25;
                }
                if (isPk || isFk) {
                    cursorX += 3;
                }

                var colClass = 'er-col-name' + (isPk ? ' is-pk' : '') + (isFk ? ' is-fk' : '');
                parts.push(
                    '<g class="er-col-row">' +
                    '<title>' + escXml(col.name + ' : ' + col.type + (keyStr ? ' [' + keyStr + ']' : '')) + '</title>' +
                    '<text class="' + colClass + '" x="' + cursorX + '" y="' + (rowMid + 0.5) + '" dominant-baseline="central">' + escXml(col.name) + '</text>' +
                    '<text class="er-col-type" x="' + (x + w - 10) + '" y="' + (rowMid + 0.5) + '" text-anchor="end" dominant-baseline="central">' + escXml(shortType) + '</text>' +
                    '</g>'
                );
            }

            parts.push(
                '<rect class="er-table-border" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="none"/>' +
                '</g>'
            );
        }
        parts.push('</g>');
        parts.push('</svg>');

        return {
            svg: parts.join(''),
            layout: layout,
        };
    }

    var erApi = {
        ER_LAYOUTS: ER_LAYOUTS,
        extractSchemaRelations: extractSchemaRelations,
        computeErLayout: computeErLayout,
        buildErDiagramSvg: buildErDiagramSvg,
        cubicBezierPoint: cubicBezierPoint,
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = erApi;
    }
    if (root) {
        root.ItolympSqlEr = erApi;
    }

    if (typeof document === 'undefined') return;

    var STORAGE_SOLVED_KEY = 'itolymp_sql_trainer_solved_v1';
    var STORAGE_DRAFTS_KEY = 'itolymp_sql_trainer_drafts_v1';
    var SQL_WASM_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';
    var DEFAULT_ER_HINT = 'Клік по таблиці — прев\'ю даних';
    var AI_URL_MAX_ENCODED_LEN = 5500;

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
    var activeSchemaView = 'diagram';
    var isSchemaCollapsed = typeof window !== 'undefined' && window.innerWidth < 768;
    var selectedErTable = null;
    var isErModalOpen = false;
    var currentErRelations = [];
    var currentAiContext = null;
    var isAiMenuOpen = false;
    var aiStatusTimer = null;

    // DOM elements
    var elDbTabs = document.getElementById('sql-db-tabs');
    var elProgressText = document.getElementById('sql-progress-text');
    var elProgressBar = document.getElementById('sql-progress-bar');
    var elResetProgress = document.getElementById('sql-reset-progress');
    var elDbOrigin = document.getElementById('sql-db-origin');
    var elDbLinks = document.getElementById('sql-db-links');
    var elEngineStatus = document.getElementById('sql-engine-status');
    var elTaskList = document.getElementById('sql-task-list');
    var elSchemaList = document.getElementById('sql-schema-list');

    var elSchemaPanel = document.getElementById('sql-schema-panel');
    var elSchemaCount = document.getElementById('sql-schema-count');
    var elSchemaTabs = document.getElementById('sql-schema-tabs');
    var elSchemaPanelBody = document.getElementById('sql-schema-panel-body');
    var elSchemaCollapseBtn = document.getElementById('sql-schema-collapse-btn');
    var elSchemaViewDiagram = document.getElementById('sql-schema-view-diagram');
    var elSchemaViewTables = document.getElementById('sql-schema-view-tables');
    var elErViewport = document.getElementById('sql-er-viewport');
    var elErHint = document.getElementById('sql-er-hint');
    var elErPreview = document.getElementById('sql-er-preview');
    var elErFullscreenBtn = document.getElementById('sql-er-fullscreen-btn');

    var elErModal = document.getElementById('sql-er-modal');
    var elErModalTitle = document.getElementById('sql-er-modal-title');
    var elErModalCount = document.getElementById('sql-er-modal-count');
    var elErModalHint = document.getElementById('sql-er-modal-hint');
    var elErModalViewport = document.getElementById('sql-er-modal-viewport');
    var elErModalPreview = document.getElementById('sql-er-modal-preview');
    var elErModalClose = document.getElementById('sql-er-modal-close');

    var elTaskMetaText = document.getElementById('sql-task-meta-text');
    var elTaskSolvedBadge = document.getElementById('sql-task-solved-badge');
    var elTaskTitle = document.getElementById('sql-task-title');
    var elTaskPrompt = document.getElementById('sql-task-prompt');
    var elTaskNote = document.getElementById('sql-task-note');
    var elTaskExpectedMeta = document.getElementById('sql-task-expected-meta');

    var elEditor = document.getElementById('sql-editor');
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
        if (!elEngineStatus) return;
        if (state === 'ready') {
            elEngineStatus.hidden = true;
            elEngineStatus.textContent = '';
            elEngineStatus.className = 'sql-engine-pill is-ready';
            return;
        }
        elEngineStatus.hidden = false;
        elEngineStatus.textContent = text;
        elEngineStatus.className = 'sql-engine-pill is-' + state;
    }

    function setControlsEnabled(enabled) {
        elBtnRun.disabled = !enabled;
        elBtnCheck.disabled = !enabled;
        if (elBtnResetDb) elBtnResetDb.disabled = !enabled;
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

            if (elBtnResetDb) elBtnResetDb.hidden = true;
            setEngineStatus('', 'ready');
            setControlsEnabled(true);
            if (selectedErTable) {
                renderErTablePreviews();
            }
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
        elProgressText.textContent = solved + ' / ' + total;
        elProgressBar.style.width = pct + '%';
        elProgressBar.setAttribute('aria-valuenow', String(pct));
        if (elResetProgress) {
            elResetProgress.hidden = solved === 0;
        }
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
        if (elDbOrigin) {
            elDbOrigin.textContent = String(db.origin || '').replace(/\s*·\s*Єдині завдання$/i, '');
        }
        var linksHtml = [];
        for (var i = 0; i < db.links.length; i++) {
            var lnk = db.links[i];
            var isVideo = lnk.kind === 'video';
            var cls = isVideo ? 'sql-origin-link video' : 'sql-origin-link';
            var label = String(lnk.label || '')
                .replace(/^Умови олімпіади$/i, 'Умови')
                .replace(/^Файл Access \(розбір\)$/i, 'Файл Access')
                .replace(/^Відеорозбір Access$/i, 'Відеорозбір');
            linksHtml.push(
                '<a class="' + cls + '" href="' + escHtml(lnk.url) + '" target="_blank" rel="noopener">' +
                escHtml(label) +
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
                '<span class="sql-diff-dot ' + difficultyClass(t.difficulty) + '">' + escHtml(t.difficulty) + '</span>' +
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

        var shortRef = String(task.olympiad_ref || '').replace(/^Олімпіадний\s+/i, '');
        var metaParts = ['Завдання ' + task.number + ' з ' + db.tasks.length, task.difficulty];
        if (shortRef) metaParts.push(shortRef);
        elTaskMetaText.textContent = metaParts.join(' · ');
        elTaskSolvedBadge.hidden = !isSolved;

        elTaskTitle.textContent = task.title;
        elTaskPrompt.textContent = task.prompt;
        if (task.note) {
            elTaskNote.textContent = task.note;
            elTaskNote.hidden = false;
        } else {
            elTaskNote.hidden = true;
        }

        var colsList = task.expected_columns.map(function (c) {
            return '<code>' + escHtml(c) + '</code>';
        }).join(', ');
        var orderText = task.order_sensitive ? 'порядок важливий' : 'порядок довільний';
        elTaskExpectedMeta.innerHTML = 'Стовпці: ' + colsList + ' · ' + orderText;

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
        clearFeedback();
    }

    function formatValPlain(val) {
        if (val === null || val === undefined) return 'NULL';
        return String(val);
    }

    function formatRowPlain(row) {
        return '(' + row.map(formatValPlain).join(', ') + ')';
    }

    function formatCompactSchema(db, omitFkTargets) {
        var schema = (db && db.schema) || [];
        return schema.map(function (tbl) {
            var cols = tbl.columns.map(function (c) {
                if (!c.key) return c.name;
                var keyStr = String(c.key).replace(/\s*,\s*/g, '/');
                if (omitFkTargets) {
                    keyStr = keyStr.replace(/\s*→\s*\S+/g, '');
                }
                return c.name + ' ' + keyStr;
            }).join(', ');
            return '- ' + tbl.table + '(' + cols + ')';
        }).join('\n');
    }

    function composeAiPrompt(db, task, sql, errorText, options) {
        var opts = options || {};
        var schemaText = formatCompactSchema(db, !!opts.omitFkTargets);
        var expectedCols = (task && task.expected_columns && task.expected_columns.length)
            ? task.expected_columns.join(', ')
            : '—';
        var orderNote = task && task.order_sensitive ? 'важливий' : 'не важливий';
        var sqlBlock = String(sql || '').trim();
        if (opts.maxSqlChars && sqlBlock.length > opts.maxSqlChars) {
            sqlBlock = sqlBlock.slice(0, opts.maxSqlChars) + '\n-- ... (запит скорочено для URL)';
        }
        var errBlock = String(errorText || '').trim();
        if (opts.maxErrChars && errBlock.length > opts.maxErrChars) {
            errBlock = errBlock.slice(0, opts.maxErrChars) + '…';
        }

        return [
            'Ти — ментор з SQL (SQLite) для підготовки до олімпіади з ІТ.',
            '',
            'База даних: ' + (db ? db.title : ''),
            'Схема таблиць:',
            schemaText,
            '',
            'Завдання: ' + (task ? task.title : ''),
            'Умова: ' + (task ? task.prompt : ''),
            'Очікувані стовпці: ' + expectedCols + ' (порядок рядків: ' + orderNote + ')',
            '',
            'Мій SQL-запит:',
            '```sql',
            sqlBlock,
            '```',
            '',
            'Помилка / результат перевірки:',
            errBlock,
            '',
            'Поясни українською причину помилки в моєму SQL-запиті та дай коротку підказку, як її виправити. Не пиши одразу повний готовий запит — спочатку поясни помилку, а готове рішення дай лише якщо я попрошу.',
        ].join('\n');
    }

    function truncateToMaxEncodedLength(text, maxEncodedLen) {
        if (encodeURIComponent(text).length <= maxEncodedLen) return text;
        var suffix = '…';
        var budget = Math.max(0, maxEncodedLen - encodeURIComponent(suffix).length);
        var lo = 0;
        var hi = text.length;
        while (lo < hi) {
            var mid = Math.ceil((lo + hi) / 2);
            if (encodeURIComponent(text.slice(0, mid)).length <= budget) {
                lo = mid;
            } else {
                hi = mid - 1;
            }
        }
        return text.slice(0, lo) + suffix;
    }

    function buildAiPromptForContext(ctx, maxEncodedLen) {
        var db = getActiveDb();
        var task = getActiveTask();
        var fullPrompt = composeAiPrompt(db, task, ctx.sql, ctx.errorText);
        if (!maxEncodedLen || encodeURIComponent(fullPrompt).length <= maxEncodedLen) {
            return fullPrompt;
        }
        var compact = composeAiPrompt(db, task, ctx.sql, ctx.errorText, { omitFkTargets: true });
        if (encodeURIComponent(compact).length <= maxEncodedLen) {
            return compact;
        }
        var trimmed = composeAiPrompt(db, task, ctx.sql, ctx.errorText, {
            omitFkTargets: true,
            maxSqlChars: 600,
            maxErrChars: 300,
        });
        if (encodeURIComponent(trimmed).length <= maxEncodedLen) {
            return trimmed;
        }
        return truncateToMaxEncodedLength(trimmed, maxEncodedLen);
    }

    function fallbackCopyText(text) {
        try {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-9999px';
            ta.style.left = '-9999px';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            try {
                document.execCommand('copy');
            } catch (err) {
                // ignore copy error
            }
            document.body.removeChild(ta);
        } catch (e) {
            // ignore fallback error
        }
    }

    function copyTextToClipboard(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            try {
                var p = navigator.clipboard.writeText(text);
                if (p && typeof p.catch === 'function') {
                    p.catch(function () {
                        fallbackCopyText(text);
                    });
                }
                return;
            } catch (e) {
                // fall through to textarea fallback
            }
        }
        fallbackCopyText(text);
    }

    function buildAiDropdownHtml() {
        var sparkleIcon =
            '<svg class="sql-ai-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
            '<path d="M8 1.25L9.55 5.45L13.75 7L9.55 8.55L8 12.75L6.45 8.55L2.25 7L6.45 5.45L8 1.25Z" fill="currentColor"/>' +
            '<path d="M12.75 10.5L13.4 12.25L15.15 12.9L13.4 13.55L12.75 15.3L12.1 13.55L10.35 12.9L12.1 12.25L12.75 10.5Z" fill="currentColor" opacity="0.72"/>' +
            '</svg>';

        return (
            '<div class="sql-feedback-actions">' +
            '<div class="sql-ai-dropdown" data-ai-dropdown>' +
            '<button type="button" class="sql-ai-trigger" id="sql-ai-trigger" aria-haspopup="menu" aria-expanded="false" aria-controls="sql-ai-menu">' +
            sparkleIcon +
            '<span>Розібрати помилку з ШІ</span> ' +
            '<span class="sql-ai-caret" aria-hidden="true">▾</span>' +
            '</button>' +
            '<div class="sql-ai-menu" id="sql-ai-menu" role="menu" hidden>' +
            '<button type="button" class="sql-ai-item" role="menuitem" data-ai-provider="chatgpt">' +
            '<span class="sql-ai-item-name">ChatGPT</span>' +
            '<span class="sql-ai-item-hint">відкриє і відправить</span>' +
            '</button>' +
            '<button type="button" class="sql-ai-item" role="menuitem" data-ai-provider="claude">' +
            '<span class="sql-ai-item-name">Claude</span>' +
            '<span class="sql-ai-item-hint">заповнить поле чату</span>' +
            '</button>' +
            '<button type="button" class="sql-ai-item" role="menuitem" data-ai-provider="gemini">' +
            '<span class="sql-ai-item-name">Gemini</span>' +
            '<span class="sql-ai-item-hint">скопіює промпт + відкриє чат</span>' +
            '</button>' +
            '<div class="sql-ai-divider" role="separator"></div>' +
            '<button type="button" class="sql-ai-item sql-ai-item-copy" role="menuitem" data-ai-provider="copy">' +
            '<span class="sql-ai-item-name">Скопіювати промпт</span>' +
            '</button>' +
            '</div>' +
            '</div>' +
            '<span class="sql-ai-status" id="sql-ai-status" role="status" aria-live="polite" hidden></span>' +
            '</div>'
        );
    }

    function closeAiMenu(restoreFocus) {
        isAiMenuOpen = false;
        var trigger = document.getElementById('sql-ai-trigger');
        var menu = document.getElementById('sql-ai-menu');
        if (trigger) {
            trigger.setAttribute('aria-expanded', 'false');
        }
        if (menu) {
            menu.hidden = true;
        }
        if (restoreFocus && trigger) {
            trigger.focus();
        }
    }

    function toggleAiMenu() {
        var trigger = document.getElementById('sql-ai-trigger');
        var menu = document.getElementById('sql-ai-menu');
        if (!trigger || !menu) return;
        if (isAiMenuOpen) {
            closeAiMenu(false);
        } else {
            isAiMenuOpen = true;
            trigger.setAttribute('aria-expanded', 'true');
            menu.hidden = false;
        }
    }

    function showAiStatus(message) {
        var statusEl = document.getElementById('sql-ai-status');
        if (!statusEl) return;
        if (aiStatusTimer) {
            clearTimeout(aiStatusTimer);
            aiStatusTimer = null;
        }
        statusEl.textContent = message;
        statusEl.hidden = false;
        aiStatusTimer = setTimeout(function () {
            statusEl.hidden = true;
            statusEl.textContent = '';
            aiStatusTimer = null;
        }, 6000);
    }

    function handleAiProviderSelect(provider) {
        if (!currentAiContext) return;
        var fullPrompt = buildAiPromptForContext(currentAiContext);
        closeAiMenu(false);
        copyTextToClipboard(fullPrompt);

        if (provider === 'chatgpt') {
            var chatgptPrompt = buildAiPromptForContext(currentAiContext, AI_URL_MAX_ENCODED_LEN);
            window.open('https://chatgpt.com/?q=' + encodeURIComponent(chatgptPrompt), '_blank', 'noopener');
            showAiStatus('Відкрито ChatGPT із промптом');
        } else if (provider === 'claude') {
            var claudePrompt = buildAiPromptForContext(currentAiContext, AI_URL_MAX_ENCODED_LEN);
            window.open('https://claude.ai/new?q=' + encodeURIComponent(claudePrompt), '_blank', 'noopener');
            showAiStatus('Відкрито Claude — натисніть Enter');
        } else if (provider === 'gemini') {
            window.open('https://gemini.google.com/app', '_blank', 'noopener');
            showAiStatus('Промпт скопійовано — вставте в Gemini (Ctrl+V / ⌘V)');
        } else if (provider === 'copy') {
            showAiStatus('Промпт скопійовано');
        }
    }

    function clearFeedback() {
        if (aiStatusTimer) {
            clearTimeout(aiStatusTimer);
            aiStatusTimer = null;
        }
        isAiMenuOpen = false;
        currentAiContext = null;
        elFeedback.hidden = true;
        elFeedback.className = 'sql-feedback';
        elFeedback.innerHTML = '';
    }

    function showFeedback(type, heading, bodyHtml, aiContext) {
        if (aiStatusTimer) {
            clearTimeout(aiStatusTimer);
            aiStatusTimer = null;
        }
        isAiMenuOpen = false;
        currentAiContext = aiContext || null;
        elFeedback.hidden = false;
        elFeedback.className = 'sql-feedback is-' + type;
        elFeedback.innerHTML =
            '<div class="sql-feedback-title">' + escHtml(heading) + '</div>' +
            (bodyHtml ? '<div class="sql-feedback-body">' + bodyHtml + '</div>' : '') +
            (currentAiContext ? buildAiDropdownHtml() : '');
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
                aiSummary: 'Запит не повернув таблицю результатів (очікується коректний SELECT із рядками).',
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
                aiSummary:
                    'Невідповідна кількість стовпців: очікується ' + expected.columns.length +
                    ' (' + expected.columns.join(', ') + '), а запит повернув ' + actual.columns.length +
                    ' (' + actual.columns.join(', ') + ').',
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
                aiSummary:
                    'Невідповідна кількість рядків: очікується ' + expected.values.length +
                    ', а запит повернув ' + actual.values.length + '.',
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
                            aiSummary:
                                'Набір рядків правильний (' + expected.values.length +
                                ' рядків), але порядок не відповідає умові ORDER BY.',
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
                        aiSummary:
                            'Значення відрізняються у рядку #' + (i + 1) + ' (стовпець ' + expected.columns[colIdx] +
                            '): очікувалося ' + formatValPlain(expected.values[i][colIdx]) +
                            ', а отримано ' + formatValPlain(actual.values[i][colIdx]) +
                            '. Очікуваний рядок: ' + formatRowPlain(expected.values[i]) +
                            '; ваш рядок: ' + formatRowPlain(actual.values[i]) + '.',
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
                var plainParts = [];
                if (missingRow) {
                    parts.push('Бракує очікуваного рядка: ' + formatRowBrief(missingRow));
                    plainParts.push('Бракує очікуваного рядка: ' + formatRowPlain(missingRow));
                }
                if (extraRow) {
                    parts.push('Знайдено зайвий рядок: ' + formatRowBrief(extraRow));
                    plainParts.push('Знайдено зайвий рядок: ' + formatRowPlain(extraRow));
                }
                return {
                    ok: false,
                    heading: 'Результат не збігається з еталонним набором рядків',
                    body: parts.join('<br>'),
                    aiSummary: 'Результат не збігається з еталонним набором рядків. ' + plainParts.join('; ') + '.',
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
            var errMsg = err.message || String(err);
            showFeedback(
                'error',
                'Помилка SQLite у вашому запиті',
                '<code>' + escHtml(errMsg) + '</code>',
                {
                    kind: 'sqlite_error',
                    sql: sql,
                    errorText: 'Помилка SQLite: ' + errMsg,
                }
            );
            return;
        }
        var elapsed = performance.now() - t0;
        if (elBtnResetDb && /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|TRUNCATE)\b/i.test(sql)) {
            elBtnResetDb.hidden = false;
        }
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
            showFeedback('warn', verdict.heading, verdict.body, {
                kind: 'check_mismatch',
                sql: sql,
                errorText: verdict.aiSummary || verdict.heading,
            });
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

    function formatRelationPairHtml(rel) {
        var labelHtml = rel.label
            ? ' <span class="sql-er-rel-role">(' + escHtml(rel.label) + ')</span>'
            : '';
        return (
            '<span class="sql-er-rel-chip">' +
            '<code>' + escHtml(rel.toTable + '.' + rel.toCol) + '</code>' +
            '<span class="sql-er-rel-arrow">←</span>' +
            '<code>' + escHtml(rel.fromTable + '.' + rel.fromCol) + '</code>' +
            labelHtml +
            '</span>'
        );
    }

    function buildTableHintHtml(tableName) {
        var rels = [];
        for (var i = 0; i < currentErRelations.length; i++) {
            var r = currentErRelations[i];
            if (r.fromTable === tableName || r.toTable === tableName) {
                rels.push(r);
            }
        }
        if (!rels.length) {
            return '<strong>' + escHtml(tableName) + '</strong> · зовнішніх зв\'язків немає. Клікніть для перегляду 5 рядків.';
        }
        return (
            '<strong>' + escHtml(tableName) + '</strong> · зв\'язки (' + rels.length + '): ' +
            '<span class="sql-er-rel-list">' + rels.map(formatRelationPairHtml).join('') + '</span>'
        );
    }

    function buildEdgeHintHtml(edgeEl) {
        var rel = {
            toTable: edgeEl.getAttribute('data-to-table') || '',
            toCol: edgeEl.getAttribute('data-to-col') || '',
            fromTable: edgeEl.getAttribute('data-from-table') || '',
            fromCol: edgeEl.getAttribute('data-from-col') || '',
            label: edgeEl.getAttribute('data-label') || '',
        };
        return '<strong>Зв\'язок (1 — ∞):</strong> ' + formatRelationPairHtml(rel);
    }

    function setHintHtml(hintEl, html) {
        if (!hintEl) return;
        hintEl.innerHTML = html;
    }

    function restoreDefaultHint(hintEl) {
        if (!hintEl) return;
        if (selectedErTable) {
            hintEl.innerHTML = buildTableHintHtml(selectedErTable);
        } else {
            hintEl.textContent = DEFAULT_ER_HINT;
        }
    }

    function clearSvgHoverState(svgEl, hintEl) {
        if (!svgEl) return;
        svgEl.classList.remove('has-hover');
        var actives = svgEl.querySelectorAll('.is-hovered, .is-related, .is-highlighted');
        for (var i = 0; i < actives.length; i++) {
            actives[i].classList.remove('is-hovered', 'is-related', 'is-highlighted');
        }
        restoreDefaultHint(hintEl);
    }

    function highlightTableInSvg(svgEl, tableName, hintEl) {
        if (!svgEl || !tableName) return;
        clearSvgHoverState(svgEl, null);
        svgEl.classList.add('has-hover');

        var relatedTables = {};
        relatedTables[tableName] = true;

        var edges = svgEl.querySelectorAll('.er-edge');
        for (var i = 0; i < edges.length; i++) {
            var edge = edges[i];
            var fromT = edge.getAttribute('data-from-table');
            var toT = edge.getAttribute('data-to-table');
            if (fromT === tableName || toT === tableName) {
                edge.classList.add('is-highlighted');
                relatedTables[fromT] = true;
                relatedTables[toT] = true;
            }
        }

        var tables = svgEl.querySelectorAll('.er-table');
        for (var j = 0; j < tables.length; j++) {
            var tblEl = tables[j];
            var tName = tblEl.getAttribute('data-table');
            if (tName === tableName) {
                tblEl.classList.add('is-hovered');
            } else if (relatedTables[tName]) {
                tblEl.classList.add('is-related');
            }
        }

        setHintHtml(hintEl, buildTableHintHtml(tableName));
    }

    function highlightEdgeInSvg(svgEl, edgeEl, hintEl) {
        if (!svgEl || !edgeEl) return;
        clearSvgHoverState(svgEl, null);
        svgEl.classList.add('has-hover');
        edgeEl.classList.add('is-highlighted');

        var fromT = edgeEl.getAttribute('data-from-table');
        var toT = edgeEl.getAttribute('data-to-table');
        var tables = svgEl.querySelectorAll('.er-table');
        for (var j = 0; j < tables.length; j++) {
            var tblEl = tables[j];
            var tName = tblEl.getAttribute('data-table');
            if (tName === fromT || tName === toT) {
                tblEl.classList.add('is-related');
            }
        }

        setHintHtml(hintEl, buildEdgeHintHtml(edgeEl));
    }

    function syncSelectedTableMarks() {
        var viewports = [elErViewport, elErModalViewport];
        for (var v = 0; v < viewports.length; v++) {
            var vp = viewports[v];
            if (!vp) continue;
            var nodes = vp.querySelectorAll('.er-table');
            for (var i = 0; i < nodes.length; i++) {
                var isSel = selectedErTable && nodes[i].getAttribute('data-table') === selectedErTable;
                nodes[i].classList.toggle('is-selected', !!isSel);
                nodes[i].setAttribute('aria-pressed', isSel ? 'true' : 'false');
            }
        }
    }

    function buildErPreviewInnerHtml(tableName) {
        var db = getActiveDb();
        var tblMeta = null;
        for (var i = 0; i < db.schema.length; i++) {
            if (db.schema[i].table === tableName) {
                tblMeta = db.schema[i];
                break;
            }
        }
        if (!tblMeta) return '';

        var colChips = tblMeta.columns.map(function (c) {
            return (
                '<button type="button" class="sql-col-insert" data-er-insert="' + escHtml(c.name) + '" title="Вставити стовпець ' + escHtml(c.name) + ' в SQL-редактор">' +
                escHtml(c.name) +
                '</button>'
            );
        }).join('');

        var bodyHtml;
        if (!dbInstance) {
            bodyHtml = '<div class="sql-empty-result">Завантаження SQLite (WASM)… Прев\'ю з\'явиться автоматично.</div>';
        } else {
            try {
                var safeIdent = '"' + tableName.replace(/"/g, '""') + '"';
                var res = dbInstance.exec('SELECT * FROM ' + safeIdent + ' LIMIT 5;');
                if (res.length) {
                    bodyHtml = renderTableHtml(res[0].columns, res[0].values, 5);
                } else {
                    bodyHtml = '<div class="sql-empty-result">Таблиця порожня.</div>';
                }
            } catch (err) {
                bodyHtml = '<div class="text-danger small p-2">' + escHtml(err.message || String(err)) + '</div>';
            }
        }

        return (
            '<div class="sql-er-preview-head">' +
            '<div class="sql-er-preview-title-wrap">' +
            '<span class="sql-er-preview-badge">Прев\'ю · 5 рядків</span>' +
            '<code class="sql-er-preview-name">' + escHtml(tblMeta.table) + '</code>' +
            '<span class="sql-table-rows">усього ' + tblMeta.rows + ' рядк.</span>' +
            '<span class="sql-er-preview-desc">' + escHtml(tblMeta.description) + '</span>' +
            '</div>' +
            '<div class="sql-er-preview-actions">' +
            '<button type="button" class="sql-preview-btn" data-er-insert="' + escHtml(tblMeta.table) + '" title="Вставити назву таблиці в редактор">+ Вставити назву</button>' +
            '<button type="button" class="sql-er-preview-close" data-er-preview-close aria-label="Закрити прев\'ю таблиці">× Закрити</button>' +
            '</div>' +
            '</div>' +
            '<div class="sql-er-preview-cols">' +
            '<span class="sql-er-preview-cols-label">Стовпці (клік вставляє):</span>' +
            colChips +
            '</div>' +
            '<div class="sql-er-preview-table">' + bodyHtml + '</div>'
        );
    }

    function renderErTablePreviews() {
        syncSelectedTableMarks();
        var targets = [elErPreview, elErModalPreview];
        if (!selectedErTable) {
            for (var i = 0; i < targets.length; i++) {
                if (targets[i]) {
                    targets[i].hidden = true;
                    targets[i].innerHTML = '';
                }
            }
            restoreDefaultHint(elErHint);
            restoreDefaultHint(elErModalHint);
            return;
        }

        var html = buildErPreviewInnerHtml(selectedErTable);
        if (elErPreview) {
            elErPreview.innerHTML = html;
            elErPreview.hidden = false;
        }
        if (elErModalPreview && isErModalOpen) {
            elErModalPreview.innerHTML = html;
            elErModalPreview.hidden = false;
        }
        restoreDefaultHint(elErHint);
        restoreDefaultHint(elErModalHint);
    }

    function selectErTable(tableName) {
        if (!tableName) return;
        selectedErTable = selectedErTable === tableName ? null : tableName;
        renderErTablePreviews();
    }

    function bindErViewportInteractions(viewportEl, hintEl) {
        if (!viewportEl || viewportEl.getAttribute('data-er-bound') === '1') return;
        viewportEl.setAttribute('data-er-bound', '1');

        viewportEl.addEventListener('mouseover', function (e) {
            var svgEl = viewportEl.querySelector('.sql-er-svg');
            if (!svgEl) return;
            var tblEl = e.target.closest('.er-table');
            if (tblEl) {
                highlightTableInSvg(svgEl, tblEl.getAttribute('data-table'), hintEl);
                return;
            }
            var edgeEl = e.target.closest('.er-edge');
            if (edgeEl) {
                highlightEdgeInSvg(svgEl, edgeEl, hintEl);
                return;
            }
            if (e.target === svgEl || e.target === viewportEl) {
                clearSvgHoverState(svgEl, hintEl);
            }
        });

        viewportEl.addEventListener('mouseleave', function () {
            var svgEl = viewportEl.querySelector('.sql-er-svg');
            clearSvgHoverState(svgEl, hintEl);
        });

        viewportEl.addEventListener('focusin', function (e) {
            var svgEl = viewportEl.querySelector('.sql-er-svg');
            var tblEl = e.target.closest('.er-table');
            if (svgEl && tblEl) {
                highlightTableInSvg(svgEl, tblEl.getAttribute('data-table'), hintEl);
            }
        });

        viewportEl.addEventListener('focusout', function (e) {
            if (!viewportEl.contains(e.relatedTarget)) {
                var svgEl = viewportEl.querySelector('.sql-er-svg');
                clearSvgHoverState(svgEl, hintEl);
            }
        });

        viewportEl.addEventListener('click', function (e) {
            var tblEl = e.target.closest('.er-table');
            if (!tblEl) return;
            selectErTable(tblEl.getAttribute('data-table'));
        });

        viewportEl.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            var tblEl = e.target.closest('.er-table');
            if (!tblEl) return;
            e.preventDefault();
            selectErTable(tblEl.getAttribute('data-table'));
        });
    }

    function bindErPreviewInteractions(previewEl, closeModalOnInsert) {
        if (!previewEl || previewEl.getAttribute('data-er-preview-bound') === '1') return;
        previewEl.setAttribute('data-er-preview-bound', '1');

        previewEl.addEventListener('click', function (e) {
            if (e.target.closest('[data-er-preview-close]')) {
                selectedErTable = null;
                renderErTablePreviews();
                return;
            }
            var insertBtn = e.target.closest('[data-er-insert]');
            if (insertBtn) {
                var text = insertBtn.getAttribute('data-er-insert');
                if (closeModalOnInsert && isErModalOpen) {
                    closeErModal();
                }
                insertTextAtCursor(text);
            }
        });
    }

    function renderErDiagram() {
        var db = getActiveDb();
        var built = buildErDiagramSvg(db, 'inline');
        currentErRelations = built.layout.relations || [];

        if (elSchemaCount) {
            elSchemaCount.textContent = '(' + db.schema.length + ' табл.)';
        }
        if (elErViewport) {
            elErViewport.innerHTML = built.svg;
        }
        restoreDefaultHint(elErHint);

        if (isErModalOpen) {
            renderErModalContent();
        }
        renderErTablePreviews();
    }

    function renderErModalContent() {
        if (!elErModalViewport) return;
        var db = getActiveDb();
        var built = buildErDiagramSvg(db, 'modal');
        elErModalViewport.innerHTML = built.svg;
        if (elErModalTitle) {
            elErModalTitle.textContent = 'Схема бази даних: ' + db.title;
        }
        if (elErModalCount) {
            elErModalCount.textContent = db.schema.length + ' табл. · ' + (built.layout.relations || []).length + ' зв\'язк.';
        }
        syncSelectedTableMarks();
        restoreDefaultHint(elErModalHint);
        if (selectedErTable && elErModalPreview) {
            elErModalPreview.innerHTML = buildErPreviewInnerHtml(selectedErTable);
            elErModalPreview.hidden = false;
        } else if (elErModalPreview) {
            elErModalPreview.hidden = true;
            elErModalPreview.innerHTML = '';
        }
    }

    function openErModal() {
        if (!elErModal) return;
        isErModalOpen = true;
        elErModal.hidden = false;
        document.body.classList.add('sql-er-modal-open');
        renderErModalContent();
        if (elErModalClose) {
            elErModalClose.focus();
        }
    }

    function closeErModal() {
        if (!elErModal || !isErModalOpen) return;
        isErModalOpen = false;
        elErModal.hidden = true;
        document.body.classList.remove('sql-er-modal-open');
        if (elErFullscreenBtn) {
            elErFullscreenBtn.focus();
        }
    }

    function setSchemaView(view) {
        activeSchemaView = view === 'tables' ? 'tables' : 'diagram';
        if (isSchemaCollapsed) {
            setSchemaCollapsed(false);
        }
        if (elSchemaTabs) {
            var btns = elSchemaTabs.querySelectorAll('[data-schema-view]');
            for (var i = 0; i < btns.length; i++) {
                var isAct = btns[i].getAttribute('data-schema-view') === activeSchemaView;
                btns[i].classList.toggle('active', isAct);
                btns[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
            }
        }
        if (elSchemaViewDiagram) {
            elSchemaViewDiagram.hidden = activeSchemaView !== 'diagram';
        }
        if (elSchemaViewTables) {
            elSchemaViewTables.hidden = activeSchemaView !== 'tables';
        }
    }

    function setSchemaCollapsed(collapsed) {
        isSchemaCollapsed = !!collapsed;
        if (elSchemaPanel) {
            elSchemaPanel.classList.toggle('is-collapsed', isSchemaCollapsed);
        }
        if (elSchemaPanelBody) {
            elSchemaPanelBody.hidden = isSchemaCollapsed;
        }
        if (elSchemaCollapseBtn) {
            elSchemaCollapseBtn.setAttribute('aria-expanded', isSchemaCollapsed ? 'false' : 'true');
            elSchemaCollapseBtn.textContent = isSchemaCollapsed ? 'Розгорнути ▾' : 'Згорнути ▴';
        }
    }

    function selectDatabase(idx) {
        if (idx < 0 || idx >= databases.length) return;
        activeDbIndex = idx;
        activeTaskIndex = 0;
        openSchemaPreviews = {};
        selectedErTable = null;
        elResultsCard.hidden = true;
        renderDbTabs();
        renderDbMeta();
        renderTaskList();
        renderSchemaExplorer();
        renderErDiagram();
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

    if (elSchemaTabs) {
        elSchemaTabs.addEventListener('click', function (e) {
            var tab = e.target.closest('[data-schema-view]');
            if (!tab) return;
            setSchemaView(tab.getAttribute('data-schema-view'));
        });
    }

    if (elSchemaCollapseBtn) {
        elSchemaCollapseBtn.addEventListener('click', function () {
            setSchemaCollapsed(!isSchemaCollapsed);
        });
    }

    if (elSchemaPanel) {
        var elSchemaHeadLeft = elSchemaPanel.querySelector('.sql-schema-head-left');
        if (elSchemaHeadLeft) {
            elSchemaHeadLeft.addEventListener('click', function () {
                if (isSchemaCollapsed) {
                    setSchemaCollapsed(false);
                }
            });
        }
    }

    if (elErFullscreenBtn) {
        elErFullscreenBtn.addEventListener('click', function () {
            openErModal();
        });
    }

    if (elErModal) {
        elErModal.addEventListener('click', function (e) {
            if (e.target.closest('[data-er-modal-close]')) {
                closeErModal();
            }
        });
    }

    if (elFeedback) {
        elFeedback.addEventListener('click', function (e) {
            var triggerBtn = e.target.closest('#sql-ai-trigger');
            if (triggerBtn) {
                e.stopPropagation();
                toggleAiMenu();
                return;
            }
            var providerBtn = e.target.closest('[data-ai-provider]');
            if (providerBtn) {
                e.stopPropagation();
                handleAiProviderSelect(providerBtn.getAttribute('data-ai-provider'));
            }
        });
    }

    document.addEventListener('click', function (e) {
        if (isAiMenuOpen && !e.target.closest('[data-ai-dropdown]')) {
            closeAiMenu(false);
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            if (isAiMenuOpen) {
                e.preventDefault();
                closeAiMenu(true);
                return;
            }
            if (isErModalOpen) {
                e.preventDefault();
                closeErModal();
            }
        }
    });

    bindErViewportInteractions(elErViewport, elErHint);
    bindErViewportInteractions(elErModalViewport, elErModalHint);
    bindErPreviewInteractions(elErPreview, false);
    bindErPreviewInteractions(elErModalPreview, true);

    elBtnRun.addEventListener('click', function () {
        executeUserSql(false);
    });

    elBtnCheck.addEventListener('click', function () {
        executeUserSql(true);
    });

    if (elBtnResetDb) {
        elBtnResetDb.addEventListener('click', function () {
            openSchemaPreviews = {};
            initDatabaseInstance();
            renderSchemaExplorer();
            renderErTablePreviews();
            showFeedback('info', 'Базу даних скинуто до початкового стану', 'Усі таблиці та записи відновлено з оригінального олімпіадного набору даних.');
        });
    }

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
    var initialCollapsed = isSchemaCollapsed;
    setControlsEnabled(false);
    renderProgress();
    renderDbTabs();
    renderDbMeta();
    renderTaskList();
    renderSchemaExplorer();
    renderErDiagram();
    setSchemaView('diagram');
    setSchemaCollapsed(initialCollapsed);
    renderActiveTask();

    if (typeof window.initSqlJs !== 'function') {
        setEngineStatus('Не вдалося завантажити sql.js', 'error');
        showFeedback('error', 'Не вдалося завантажити рушій SQLite (sql.js)', 'Перевірте підключення до інтернету та оновіть сторінку.');
        return;
    }

    setEngineStatus('Завантаження SQLite…', 'loading');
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
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
