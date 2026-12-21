(function (root) {
    'use strict';

    /* =============================================
       1. Interactive ER Diagram Engine (Pure)
       ============================================= */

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
        famous_people: {
            width: 1144,
            height: 276,
            tables: {
                Century: { x: 24, y: 66, w: 196 },
                Countries: { x: 24, y: 158, w: 196 },
                People: { x: 308, y: 42, w: 214 },
                PersonSphere: { x: 610, y: 42, w: 204 },
                SphereOfActivity: { x: 902, y: 68, w: 218 },
            },
            edgeTweaks: {},
        },
        michelin_stars: {
            width: 864,
            height: 324,
            tables: {
                Location: { x: 28, y: 102, w: 198 },
                Restaurant: { x: 322, y: 24, w: 216 },
                Currency: { x: 634, y: 92, w: 206 },
                Cuisine: { x: 634, y: 206, w: 206 },
            },
            edgeTweaks: {},
        },
        lego_sport: {
            width: 852,
            height: 246,
            tables: {
                Series: { x: 28, y: 128, w: 196 },
                LegoSets: { x: 320, y: 24, w: 216 },
                Sports: { x: 632, y: 128, w: 196 },
            },
            edgeTweaks: {},
        },
        motogp: {
            width: 1156,
            height: 468,
            tables: {
                Country: { x: 16, y: 148, w: 170 },
                Track: { x: 238, y: 16, w: 194 },
                Rider: { x: 238, y: 152, w: 204 },
                GrandPrixRaceWinner: { x: 496, y: 126, w: 228 },
                ConstructorWorldChampionship: { x: 778, y: 18, w: 298 },
                Class: { x: 778, y: 184, w: 178 },
                Constructor: { x: 778, y: 322, w: 194 },
            },
            edgeTweaks: {
                'Track.IDCountry->Country.IDCountry': {
                    toYOffset: -5,
                    oneOffset: { dx: 12, dy: -11 },
                },
                'Rider.IDCountry->Country.IDCountry': {
                    toYOffset: 5,
                    oneOffset: { dx: 12, dy: 12 },
                },
                'ConstructorWorldChampionship.IDClass->Class.IDClass': {
                    sameSide: 'right',
                    loopX: 1112,
                    oneOffset: { dx: 12, dy: -9 },
                    manyOffset: { dx: 12, dy: 10 },
                },
                'ConstructorWorldChampionship.IDConstructor->Constructor.IDConstructor': {
                    sameSide: 'right',
                    loopX: 1146,
                    oneOffset: { dx: 12, dy: -9 },
                    manyOffset: { dx: 12, dy: -10 },
                },
            },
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

    function escHtml(val) {
        return escXml(val);
    }

    function formatShortColType(typeStr) {
        var map = {
            'INTEGER': 'INT',
            'REAL': 'REAL',
            'TEXT': 'TEXT',
            'TEXT (YYYY-MM-DD)': 'DATE',
            'TEXT (nullable)': 'TEXT?',
            'INTEGER (nullable)': 'INT?',
        };
        return map[typeStr] || String(typeStr || '');
    }

    function formatRowsWord(n) {
        var num = Math.abs(Number(n) || 0);
        var mod100 = num % 100;
        var mod10 = num % 10;
        if (mod100 >= 11 && mod100 <= 14) return 'рядків';
        if (mod10 === 1) return 'рядок';
        if (mod10 >= 2 && mod10 <= 4) return 'рядки';
        return 'рядків';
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

            var dir, x1, x2, cx1, cy1, cx2, cy2, oneDx, oneDy, manyDx, manyDy;
            if (tweak.sameSide === 'right' || tweak.sameSide === 'left') {
                dir = tweak.sameSide === 'right' ? 1 : -1;
                x1 = dir === 1 ? (toBox.x + toBox.w) : toBox.x;
                x2 = dir === 1 ? (fromBox.x + fromBox.w) : fromBox.x;
                var loopX = typeof tweak.loopX === 'number'
                    ? tweak.loopX
                    : (dir === 1 ? (Math.max(x1, x2) + 46) : (Math.min(x1, x2) - 46));
                cx1 = loopX;
                cy1 = y1;
                cx2 = loopX;
                cy2 = y2;
                oneDx = tweak.oneOffset ? tweak.oneOffset.dx : (dir * 12);
                oneDy = tweak.oneOffset ? tweak.oneOffset.dy : (y2 > y1 + 14 ? 12 : -8);
                manyDx = tweak.manyOffset ? tweak.manyOffset.dx : (dir * 12);
                manyDy = tweak.manyOffset ? tweak.manyOffset.dy : (y1 > y2 + 14 ? 12 : -8);
            } else {
                var toCenter = toBox.x + toBox.w / 2;
                var fromCenter = fromBox.x + fromBox.w / 2;
                dir = fromCenter >= toCenter ? 1 : -1;
                x1 = dir === 1 ? (toBox.x + toBox.w) : toBox.x;
                x2 = dir === 1 ? fromBox.x : (fromBox.x + fromBox.w);

                var span = Math.abs(x2 - x1);
                var c1Ratio = typeof tweak.c1Ratio === 'number' ? tweak.c1Ratio : 0.48;
                var c2Ratio = typeof tweak.c2Ratio === 'number' ? tweak.c2Ratio : 0.48;
                cx1 = x1 + dir * span * c1Ratio;
                cy1 = y1;
                cx2 = x2 - dir * span * c2Ratio;
                cy2 = y2;

                oneDx = tweak.oneOffset ? tweak.oneOffset.dx : (dir * 12);
                oneDy = tweak.oneOffset ? tweak.oneOffset.dy : (y2 > y1 + 14 ? 13 : -7);
                manyDx = tweak.manyOffset ? tweak.manyOffset.dx : (-dir * 13);
                manyDy = tweak.manyOffset ? tweak.manyOffset.dy : (y1 > y2 + 14 ? 13 : -7);
            }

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

        var minBoxY = Infinity;
        var maxBoxY = 0;
        var boxKeys = Object.keys(layout.boxes);
        for (var bk = 0; bk < boxKeys.length; bk++) {
            var bx = layout.boxes[boxKeys[bk]];
            if (bx.y < minBoxY) minBoxY = bx.y;
            if (bx.y + bx.h > maxBoxY) maxBoxY = bx.y + bx.h;
        }
        var viewMinY = isFinite(minBoxY) ? Math.max(0, Math.floor(minBoxY - 10)) : 0;
        var viewMaxY = maxBoxY > 0 ? Math.min(layout.height, Math.ceil(maxBoxY + 12)) : layout.height;
        var viewH = Math.max(100, viewMaxY - viewMinY);

        parts.push(
            '<svg class="sql-er-svg" viewBox="0 ' + viewMinY + ' ' + layout.width + ' ' + viewH + '" ' +
            'width="' + layout.width + '" height="' + viewH + '" ' +
            'data-natural-w="' + layout.width + '" data-natural-h="' + viewH + '" ' +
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
                '<title>' + escXml(tbl.table + ' — ' + tbl.rows + ' ' + formatRowsWord(tbl.rows) + ' · клік для перегляду даних') + '</title>' +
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

    /* =============================================
       2. Pure MS Access QBE Compiler & Helpers
       ============================================= */

    function escapeSqlString(s) {
        return "'" + String(s).replace(/'/g, "''") + "'";
    }

    function normalizeAccessLiteral(raw) {
        var s = String(raw || '').trim();
        if (!s) return s;
        if (/^#[^#]+#$/.test(s)) {
            return escapeSqlString(s.slice(1, -1));
        }
        if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') {
            return escapeSqlString(s.slice(1, -1).replace(/""/g, '"'));
        }
        return s;
    }

    function convertAccessLikePattern(lit) {
        var s = String(lit || '').trim();
        var inner = s;
        if (s.length >= 2 && ((s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') || (s.charAt(0) === "'" && s.charAt(s.length - 1) === "'"))) {
            var q = s.charAt(0);
            inner = s.slice(1, -1);
            if (q === '"') inner = inner.replace(/""/g, '"');
            else inner = inner.replace(/''/g, "'");
        }
        inner = inner.replace(/\*/g, '%').replace(/\?/g, '_');
        return escapeSqlString(inner);
    }

    function normalizeDoubleQuotesInList(str) {
        return str.replace(/"((?:[^"]|"")*)"/g, function (_, body) {
            return escapeSqlString(body.replace(/""/g, '"'));
        });
    }

    function splitTopLevelLogical(input) {
        var tokens = [];
        var buf = '';
        var depth = 0;
        var inSingle = false;
        var inDouble = false;
        var expectBetweenAnd = false;
        var i = 0;
        var len = input.length;

        function isWordChar(ch) {
            return /[A-Za-z0-9_]/.test(ch);
        }

        while (i < len) {
            var ch = input.charAt(i);
            if (inSingle) {
                buf += ch;
                if (ch === "'") {
                    if (input.charAt(i + 1) === "'") {
                        buf += "'";
                        i += 2;
                        continue;
                    }
                    inSingle = false;
                }
                i++;
                continue;
            }
            if (inDouble) {
                buf += ch;
                if (ch === '"') {
                    if (input.charAt(i + 1) === '"') {
                        buf += '"';
                        i += 2;
                        continue;
                    }
                    inDouble = false;
                }
                i++;
                continue;
            }
            if (ch === "'") {
                inSingle = true;
                buf += ch;
                i++;
                continue;
            }
            if (ch === '"') {
                inDouble = true;
                buf += ch;
                i++;
                continue;
            }
            if (ch === '(') {
                depth++;
                buf += ch;
                i++;
                continue;
            }
            if (ch === ')') {
                if (depth > 0) depth--;
                buf += ch;
                i++;
                continue;
            }

            if (depth === 0) {
                var prevOk = i === 0 || !isWordChar(input.charAt(i - 1));
                if (prevOk) {
                    var rest = input.slice(i);
                    var mBetween = rest.match(/^(BETWEEN)\b/i);
                    if (mBetween) {
                        expectBetweenAnd = true;
                        buf += mBetween[0];
                        i += mBetween[0].length;
                        continue;
                    }
                    var mAnd = rest.match(/^(AND)\b/i);
                    if (mAnd) {
                        if (expectBetweenAnd) {
                            expectBetweenAnd = false;
                            buf += mAnd[0];
                            i += mAnd[0].length;
                            continue;
                        }
                        if (buf.trim()) {
                            tokens.push({ kind: 'atom', text: buf.trim() });
                            tokens.push({ kind: 'op', op: 'AND' });
                            buf = '';
                            i += mAnd[0].length;
                            continue;
                        }
                    }
                    var mOr = rest.match(/^(OR)\b/i);
                    if (mOr && buf.trim()) {
                        expectBetweenAnd = false;
                        tokens.push({ kind: 'atom', text: buf.trim() });
                        tokens.push({ kind: 'op', op: 'OR' });
                        buf = '';
                        i += mOr[0].length;
                        continue;
                    }
                }
            }

            buf += ch;
            i++;
        }

        if (buf.trim()) {
            tokens.push({ kind: 'atom', text: buf.trim() });
        }
        return tokens;
    }

    function translateSingleCriterion(expr, atom) {
        var raw = String(atom || '').trim();
        if (!raw) return '';

        if (/^IS\s+NOT\s+NULL$/i.test(raw)) {
            return expr + ' IS NOT NULL';
        }
        if (/^IS\s+NULL$/i.test(raw)) {
            return expr + ' IS NULL';
        }

        var likeMatch = raw.match(/^(NOT\s+)?LIKE\s+([\s\S]+)$/i);
        if (likeMatch) {
            var neg = likeMatch[1] ? 'NOT ' : '';
            return expr + ' ' + neg + 'LIKE ' + convertAccessLikePattern(likeMatch[2]);
        }

        var betweenMatch = raw.match(/^(NOT\s+)?BETWEEN\s+([\s\S]+?)\s+AND\s+([\s\S]+)$/i);
        if (betweenMatch) {
            var negB = betweenMatch[1] ? 'NOT ' : '';
            var aVal = normalizeAccessLiteral(betweenMatch[2]);
            var bVal = normalizeAccessLiteral(betweenMatch[3]);
            return expr + ' ' + negB + 'BETWEEN ' + aVal + ' AND ' + bVal;
        }

        var inMatch = raw.match(/^(NOT\s+)?IN\s*(\([\s\S]+\))$/i);
        if (inMatch) {
            var negI = inMatch[1] ? 'NOT ' : '';
            return expr + ' ' + negI + 'IN ' + normalizeDoubleQuotesInList(inMatch[2]);
        }

        var cmpMatch = raw.match(/^(>=|<=|<>|!=|=|>|<)\s*([\s\S]+)$/);
        if (cmpMatch) {
            var op = cmpMatch[1] === '<>' ? '!=' : cmpMatch[1];
            var rhs = cmpMatch[2].trim();
            if (/^\(\s*SELECT\b/i.test(rhs)) {
                return expr + ' ' + op + ' ' + rhs;
            }
            if (/^"[^"]*"$/.test(rhs) || /^#[^#]+#$/.test(rhs)) {
                return expr + ' ' + op + ' ' + normalizeAccessLiteral(rhs);
            }
            if (/^'[^']*'$/.test(rhs) || /^-?\d+(\.\d+)?$/.test(rhs)) {
                return expr + ' ' + op + ' ' + rhs;
            }
            if (/[().+\-*/]/.test(rhs)) {
                return expr + ' ' + op + ' ' + rhs;
            }
            return expr + ' ' + op + ' ' + escapeSqlString(rhs);
        }

        if ((raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') ||
            (raw.charAt(0) === "'" && raw.charAt(raw.length - 1) === "'")) {
            return expr + ' = ' + normalizeAccessLiteral(raw);
        }

        if (/^#[^#]+#$/.test(raw)) {
            return expr + ' = ' + normalizeAccessLiteral(raw);
        }

        if (/^-?\d+(\.\d+)?$/.test(raw)) {
            return expr + ' = ' + raw;
        }

        return expr + ' = ' + escapeSqlString(raw);
    }

    function translateCriteria(expr, rawCriteria) {
        var raw = String(rawCriteria || '').trim();
        if (!raw) return '';
        var tokens = splitTopLevelLogical(raw);
        if (!tokens.length) return '';
        if (tokens.length === 1) {
            return translateSingleCriterion(expr, tokens[0].text);
        }
        var parts = [];
        for (var i = 0; i < tokens.length; i++) {
            if (tokens[i].kind === 'op') {
                parts.push(tokens[i].op);
            } else {
                parts.push(translateSingleCriterion(expr, tokens[i].text));
            }
        }
        return '(' + parts.join(' ') + ')';
    }

    function translateAccessFunctions(expr) {
        var out = '';
        var i = 0;
        var len = expr.length;
        var inSingle = false;
        var inDouble = false;

        function findCloseParen(str, openIdx) {
            var depth = 0;
            var s = false;
            var d = false;
            for (var k = openIdx; k < str.length; k++) {
                var c = str.charAt(k);
                if (s) {
                    if (c === "'") s = false;
                    continue;
                }
                if (d) {
                    if (c === '"') d = false;
                    continue;
                }
                if (c === "'") s = true;
                else if (c === '"') d = true;
                else if (c === '(') depth++;
                else if (c === ')') {
                    depth--;
                    if (depth === 0) return k;
                }
            }
            return -1;
        }

        while (i < len) {
            var ch = expr.charAt(i);
            if (inSingle) {
                out += ch;
                if (ch === "'") inSingle = false;
                i++;
                continue;
            }
            if (inDouble) {
                out += ch;
                if (ch === '"') inDouble = false;
                i++;
                continue;
            }
            if (ch === "'") {
                inSingle = true;
                out += ch;
                i++;
                continue;
            }
            if (ch === '"') {
                inDouble = true;
                out += ch;
                i++;
                continue;
            }

            var prevOk = i === 0 || !/[A-Za-z0-9_.]/.test(expr.charAt(i - 1));
            if (prevOk) {
                var rest = expr.slice(i);
                var fnMatch = rest.match(/^(Year|Month)\s*\(/i);
                if (fnMatch) {
                    var openPos = i + fnMatch[0].length - 1;
                    var closePos = findCloseParen(expr, openPos);
                    if (closePos !== -1) {
                        var innerArg = expr.slice(openPos + 1, closePos).trim();
                        var fmt = fnMatch[1].toLowerCase() === 'year' ? '%Y' : '%m';
                        out += "CAST(strftime('" + fmt + "', " + translateAccessFunctions(innerArg) + ') AS INTEGER)';
                        i = closePos + 1;
                        continue;
                    }
                }
            }

            out += ch;
            i++;
        }
        return out;
    }

    function parseFieldSpec(col) {
        var tbl = String(col.table || '').trim();
        var rawField = String(col.field || '').trim();
        var explicitAlias = String(col.alias || '').trim();

        if (!rawField) return null;

        if (tbl && !col.isCustom) {
            return {
                isStar: rawField === '*',
                baseExpr: tbl + '.' + rawField,
                alias: explicitAlias,
                table: tbl,
            };
        }

        var alias = explicitAlias;
        var expr = rawField;
        if (!alias) {
            var colonMatch = rawField.match(/^([A-Za-zА-Яа-яІіЇїЄєҐґ_][A-Za-zА-Яа-яІіЇїЄєҐґ0-9_]*)\s*:\s*([\s\S]+)$/);
            if (colonMatch) {
                alias = colonMatch[1].trim();
                expr = colonMatch[2].trim();
            }
        }
        expr = translateAccessFunctions(expr);
        return {
            isStar: expr === '*',
            baseExpr: expr,
            alias: alias,
            table: '',
        };
    }

    function formatTableRef(tblObj) {
        if (!tblObj) return '';
        if (tblObj.alias && tblObj.alias !== tblObj.table) {
            return tblObj.table + ' AS ' + tblObj.alias;
        }
        return tblObj.table;
    }

    function buildFromJoinClause(tables, joins) {
        if (!tables || !tables.length) {
            return { error: 'Додайте хоча б одну таблицю на схему запиту.' };
        }

        var tableMap = {};
        var aliasList = [];
        for (var i = 0; i < tables.length; i++) {
            var alias = tables[i].alias || tables[i].table;
            tableMap[alias] = tables[i];
            aliasList.push(alias);
        }

        var validJoins = [];
        for (var j = 0; j < (joins || []).length; j++) {
            var jn = joins[j];
            if (tableMap[jn.leftTable] && tableMap[jn.rightTable] && jn.leftTable !== jn.rightTable) {
                validJoins.push(jn);
            }
        }

        var nullableSet = {};
        for (var k = 0; k < validJoins.length; k++) {
            var jt = String(validJoins[k].type || 'INNER').toUpperCase();
            if (jt === 'LEFT') {
                nullableSet[validJoins[k].rightTable] = true;
            } else if (jt === 'RIGHT') {
                nullableSet[validJoins[k].leftTable] = true;
            }
        }

        var visited = {};
        var usedJoin = {};
        var clauses = [];

        function pickNextRoot() {
            for (var r = 0; r < aliasList.length; r++) {
                if (!visited[aliasList[r]] && !nullableSet[aliasList[r]]) {
                    return aliasList[r];
                }
            }
            for (var r2 = 0; r2 < aliasList.length; r2++) {
                if (!visited[aliasList[r2]]) return aliasList[r2];
            }
            return null;
        }

        var firstComponent = true;
        var rootAlias;
        while ((rootAlias = pickNextRoot()) !== null) {
            visited[rootAlias] = true;
            if (firstComponent) {
                clauses.push('FROM ' + formatTableRef(tableMap[rootAlias]));
                firstComponent = false;
            } else {
                clauses.push('CROSS JOIN ' + formatTableRef(tableMap[rootAlias]));
            }

            var progressed = true;
            while (progressed) {
                progressed = false;
                for (var pass = 0; pass < 2; pass++) {
                    for (var idx = 0; idx < validJoins.length; idx++) {
                        if (usedJoin[idx]) continue;
                        var edge = validJoins[idx];
                        var eType = String(edge.type || 'INNER').toUpperCase();
                        var isInner = eType === 'INNER';
                        if ((pass === 0 && !isInner) || (pass === 1 && isInner)) continue;

                        var leftVis = !!visited[edge.leftTable];
                        var rightVis = !!visited[edge.rightTable];
                        if (leftVis === rightVis) continue;

                        var nextAlias = leftVis ? edge.rightTable : edge.leftTable;
                        var sqlJoinType = 'INNER JOIN';
                        if (eType === 'LEFT') {
                            sqlJoinType = leftVis ? 'LEFT JOIN' : 'RIGHT JOIN';
                        } else if (eType === 'RIGHT') {
                            sqlJoinType = rightVis ? 'LEFT JOIN' : 'RIGHT JOIN';
                        }

                        var onParts = [
                            edge.leftTable + '.' + edge.leftCol + ' = ' + edge.rightTable + '.' + edge.rightCol,
                        ];
                        usedJoin[idx] = true;
                        for (var idx2 = 0; idx2 < validJoins.length; idx2++) {
                            if (usedJoin[idx2]) continue;
                            var e2 = validJoins[idx2];
                            if ((e2.leftTable === nextAlias && visited[e2.rightTable]) ||
                                (e2.rightTable === nextAlias && visited[e2.leftTable])) {
                                onParts.push(e2.leftTable + '.' + e2.leftCol + ' = ' + e2.rightTable + '.' + e2.rightCol);
                                usedJoin[idx2] = true;
                            }
                        }

                        visited[nextAlias] = true;
                        clauses.push(sqlJoinType + ' ' + formatTableRef(tableMap[nextAlias]) + ' ON ' + onParts.join(' AND '));
                        progressed = true;
                    }
                }
            }
        }

        var extraWhere = [];
        for (var rem = 0; rem < validJoins.length; rem++) {
            if (!usedJoin[rem]) {
                var re = validJoins[rem];
                extraWhere.push(re.leftTable + '.' + re.leftCol + ' = ' + re.rightTable + '.' + re.rightCol);
            }
        }

        return {
            sql: clauses.join('\n'),
            extraWhere: extraWhere,
        };
    }

    function compileQbeToSql(state) {
        if (!state || !state.tables || !state.tables.length) {
            return { sql: '', error: 'Додайте хоча б одну таблицю на схему запиту.' };
        }

        var fromRes = buildFromJoinClause(state.tables, state.joins || []);
        if (fromRes.error) {
            return { sql: '', error: fromRes.error };
        }

        var totalsEnabled = !!state.totalsEnabled;
        var cols = state.columns || [];

        var selectParts = [];
        var groupByParts = [];
        var groupBySeen = {};
        var orderByParts = [];

        var whereRow1 = [];
        var whereRow2 = [];
        var havingRow1 = [];
        var havingRow2 = [];

        for (var i = 0; i < cols.length; i++) {
            var col = cols[i];
            var spec = parseFieldSpec(col);
            if (!spec) continue;

            var totalOp = totalsEnabled ? String(col.total || 'GROUP BY').toUpperCase() : '';
            var isWhereCol = totalsEnabled && totalOp === 'WHERE';
            var isShow = !isWhereCol && col.show !== false;
            var sortDir = String(col.sort || '').toUpperCase();

            var valueExpr = spec.baseExpr;
            var isAgg = false;
            if (totalsEnabled) {
                if (totalOp === 'COUNT' || totalOp === 'SUM' || totalOp === 'AVG' || totalOp === 'MIN' || totalOp === 'MAX') {
                    if (totalOp === 'COUNT' && spec.isStar) {
                        valueExpr = 'COUNT(*)';
                    } else {
                        valueExpr = totalOp + '(' + spec.baseExpr + ')';
                    }
                    isAgg = true;
                } else if (totalOp === 'EXPRESSION') {
                    valueExpr = spec.baseExpr;
                    isAgg = true;
                } else if (totalOp === 'GROUP BY') {
                    valueExpr = spec.baseExpr;
                    if (!spec.isStar && !groupBySeen[valueExpr]) {
                        groupBySeen[valueExpr] = true;
                        groupByParts.push(valueExpr);
                    }
                } else if (totalOp === 'WHERE') {
                    valueExpr = spec.baseExpr;
                }
            }

            if (isShow) {
                if (spec.alias && !spec.isStar) {
                    selectParts.push(valueExpr + ' AS ' + spec.alias);
                } else {
                    selectParts.push(valueExpr);
                }
            }

            if (sortDir === 'ASC' || sortDir === 'DESC') {
                var sortTarget = (isShow && spec.alias && !spec.isStar) ? spec.alias : valueExpr;
                orderByParts.push(sortTarget + ' ' + sortDir);
            }

            var crit1 = String(col.criteria || '').trim();
            var crit2 = String(col.orCriteria || '').trim();

            var goToHaving = totalsEnabled && !isWhereCol && (isAgg || totalOp === 'GROUP BY');
            if (crit1) {
                var c1Sql = translateCriteria(valueExpr, crit1);
                if (c1Sql) {
                    if (goToHaving) havingRow1.push(c1Sql);
                    else whereRow1.push(c1Sql);
                }
            }
            if (crit2) {
                var c2Sql = translateCriteria(valueExpr, crit2);
                if (c2Sql) {
                    if (goToHaving) havingRow2.push(c2Sql);
                    else whereRow2.push(c2Sql);
                }
            }
        }

        if (!selectParts.length) {
            return { sql: '', error: 'Додайте хоча б одне поле з увімкненим прапорцем «Вивід» у бланку QBE.' };
        }

        function combineCriterionRows(r1, r2, extra) {
            var branches = [];
            if (r1.length) {
                branches.push(r1.length > 1 ? '(' + r1.join(' AND ') + ')' : r1[0]);
            }
            if (r2.length) {
                branches.push(r2.length > 1 ? '(' + r2.join(' AND ') + ')' : r2[0]);
            }
            var mainCond = '';
            if (branches.length === 1) {
                mainCond = branches[0];
            } else if (branches.length === 2) {
                mainCond = '(' + branches.join('\n   OR ') + ')';
            }
            var all = [];
            if (extra && extra.length) {
                all = all.concat(extra);
            }
            if (mainCond) {
                all.push(mainCond);
            }
            return all.join('\n  AND ');
        }

        var lines = [];
        lines.push('SELECT ' + (state.distinct ? 'DISTINCT ' : '') + selectParts.join(', '));
        lines.push(fromRes.sql);

        var whereClause = combineCriterionRows(whereRow1, whereRow2, fromRes.extraWhere);
        if (whereClause) {
            lines.push('WHERE ' + whereClause);
        }

        if (totalsEnabled && groupByParts.length) {
            lines.push('GROUP BY ' + groupByParts.join(', '));
        }

        var havingClause = combineCriterionRows(havingRow1, havingRow2, []);
        if (totalsEnabled && havingClause) {
            lines.push('HAVING ' + havingClause);
        }

        if (orderByParts.length) {
            lines.push('ORDER BY ' + orderByParts.join(', '));
        }

        var limitStr = String(state.limit || '').trim();
        if (limitStr) {
            var limNum = parseInt(limitStr, 10);
            if (!isNaN(limNum) && limNum > 0) {
                lines.push('LIMIT ' + limNum);
            }
        }

        return {
            sql: lines.join('\n') + ';',
            error: '',
        };
    }

    /* =============================================
       3. Shared Result Grader & AI Prompt Builders
       ============================================= */

    var AI_TOTAL_LABELS = {
        'GROUP BY': 'Групування',
        'COUNT': 'Count',
        'SUM': 'Sum',
        'AVG': 'Avg',
        'MIN': 'Min',
        'MAX': 'Max',
        'EXPRESSION': 'Вираз',
        'WHERE': 'Умова',
    };

    var AI_SORT_LABELS = {
        'ASC': 'За зростанням',
        'DESC': 'За спаданням',
    };

    function formatValPlain(val) {
        if (val === null || val === undefined) return 'NULL';
        return String(val);
    }

    function formatRowPlain(row) {
        return '(' + row.map(formatValPlain).join(', ') + ')';
    }

    function formatVal(val) {
        if (val === null || val === undefined) return '<code>NULL</code>';
        return '<code>' + escHtml(String(val)) + '</code>';
    }

    function formatRowBrief(row) {
        return '(' + row.map(formatVal).join(', ') + ')';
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

    function renderTableHtml(columns, values, maxRows) {
        if (!columns || !columns.length) {
            return '<div class="sql-empty-result">Запит виконано успішно (без повернення таблиці).</div>';
        }
        if (!values || !values.length) {
            var emptyHeads = columns.map(function (c) { return '<th>' + escHtml(c) + '</th>'; }).join('');
            return (
                '<div class="table-responsive"><table class="table sql-result-table"><thead><tr><th class="sql-row-num">#</th>' +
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

    function compareResults(actual, expected, orderSensitive, mode) {
        var isQbe = mode === 'qbe';
        if (!actual) {
            return {
                ok: false,
                heading: 'Запит не повернув таблицю результатів',
                body: isQbe
                    ? 'Переконайтеся, що на схемі є таблиці та хоча б одне поле у бланку QBE має прапорець «Вивід».'
                    : 'Переконайтеся, що ваш запит є коректним запитом <code>SELECT</code> і повертає рядки.',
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
                            body: isQbe
                                ? 'Усі ' + expected.values.length + ' рядків знайдено правильно, однак їхній порядок відрізняється. Перевірте рядок «Сортування» у бланку QBE (сортування виконується зліва направо).'
                                : 'Усі ' + expected.values.length + ' рядків знайдено правильно, однак їхній порядок відрізняється. Перевірте умову сортування <code>ORDER BY</code> (включно з додатковим сортуванням при однакових значеннях).',
                            aiSummary:
                                'Набір рядків правильний (' + expected.values.length +
                                ' рядків), але порядок не відповідає умові сортування.',
                        };
                    }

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

    function extractPlainFeedbackText(bodyHtml) {
        if (!bodyHtml) return '';
        var cleaned = String(bodyHtml)
            .replace(/<details\b[^>]*>[\s\S]*?<\/details>/gi, '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<\/(p|div|li|tr)>/gi, '\n');
        var text;
        if (typeof document !== 'undefined') {
            var tmp = document.createElement('div');
            tmp.innerHTML = cleaned;
            text = tmp.textContent || tmp.innerText || '';
        } else {
            text = cleaned.replace(/<[^>]+>/g, '');
        }
        return text
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    }

    function formatCompactSchema(db) {
        var schema = (db && db.schema) || [];
        return schema.map(function (tbl) {
            var cols = (tbl.columns || []).map(function (c) {
                var key = String(c.key || '').trim();
                if (!key) return c.name;
                var compactKey = key.replace(/,\s*/g, '/').replace(/\s*→\s*/g, '→');
                return c.name + ' ' + compactKey;
            }).join(', ');
            return '- ' + tbl.table + '(' + cols + ')';
        }).join('\n');
    }

    function formatQbeSetup(state) {
        var st = state || {};
        var sep = ' | ';
        var lines = [];

        var tables = Array.isArray(st.tables) ? st.tables : [];
        if (!tables.length) {
            lines.push('- Таблиці на схемі: (немає)');
        } else {
            var tblList = tables.map(function (t) {
                return (t.alias && t.alias !== t.table) ? (t.table + ' (' + t.alias + ')') : t.table;
            });
            lines.push('- Таблиці на схемі: ' + tblList.join(', '));
        }

        var joins = Array.isArray(st.joins) ? st.joins : [];
        if (!joins.length) {
            lines.push('- Зв\'язки: (немає)');
        } else {
            var joinList = joins.map(function (j) {
                var jType = String(j.type || 'INNER').toUpperCase();
                return j.leftTable + '.' + j.leftCol + '=' + j.rightTable + '.' + j.rightCol + ' [' + jType + ' JOIN]';
            });
            lines.push('- Зв\'язки: ' + joinList.join('; '));
        }

        lines.push('- Налаштування: ' + [
            'Σ Підсумки: ' + (st.totalsEnabled ? 'увімк.' : 'вимк.'),
            'Унікальні: ' + (st.distinct ? 'так' : 'ні'),
            'Перші N: ' + (st.limit ? st.limit : '—'),
        ].join(sep));

        var cols = Array.isArray(st.columns) ? st.columns : [];
        var hasAnyFilledCol = cols.some(function (c) {
            return !!(c && (c.field || c.table || c.criteria || c.orCriteria || c.sort));
        });
        if (!hasAnyFilledCol) {
            lines.push('- Стовпці бланка QBE: (порожній бланк)');
        } else {
            var showTotals = !!st.totalsEnabled;
            var showOr = !!st.showOrRow || cols.some(function (c) { return !!(c && c.orCriteria); });
            var headers = ['Поле', 'Таблиця'];
            if (showTotals) headers.push('Групова операція');
            headers.push('Сортування', 'Вивід', 'Умова');
            if (showOr) headers.push('Або');

            lines.push('- Стовпці бланка QBE (' + headers.join(sep) + '):');
            var colNum = 0;
            for (var i = 0; i < cols.length; i++) {
                var c = cols[i];
                if (!c || (!c.field && !c.table && !c.criteria && !c.orCriteria && !c.sort)) continue;
                colNum++;
                var fieldText;
                if (c.isCustom) {
                    fieldText = c.alias && String(c.field || '').indexOf(':') === -1
                        ? (c.alias + ': ' + c.field)
                        : (c.field || '—');
                } else {
                    fieldText = c.field || '—';
                }
                var tblText = c.isCustom ? '—' : (c.table || '—');
                var totalKey = String(c.total || 'GROUP BY').toUpperCase();
                var isWhereLocked = showTotals && totalKey === 'WHERE';
                var showFlag = (!isWhereLocked && c.show !== false) ? 'так' : 'ні';
                var sortKey = String(c.sort || '').toUpperCase();
                var sortText = AI_SORT_LABELS[sortKey] || '—';

                var row = [fieldText, tblText];
                if (showTotals) row.push(AI_TOTAL_LABELS[totalKey] || totalKey);
                row.push(sortText, showFlag, c.criteria || '—');
                if (showOr) row.push(c.orCriteria || '—');
                lines.push('  ' + colNum + '. ' + row.join(sep));
            }
        }

        return lines.join('\n');
    }

    function composeQbeAiPrompt(ctx) {
        var db = ctx && ctx.db ? ctx.db : {};
        var task = ctx && ctx.task ? ctx.task : {};
        var state = ctx && ctx.state ? ctx.state : {};
        var sql = ctx && ctx.sql ? String(ctx.sql).trim() : '';
        var errorHeading = ctx && ctx.errorHeading ? String(ctx.errorHeading).trim() : '';
        var errorDetail = ctx && ctx.errorDetail ? String(ctx.errorDetail).trim() : '';

        var sections = [];
        sections.push('Ти — ментор із візуального конструктора запитів (QBE) для підготовки до олімпіади з ІТ.');
        sections.push('БД: ' + (db.title || '—') + '\nСхема:\n' + formatCompactSchema(db));

        var expectedCols = Array.isArray(task.expected_columns) && task.expected_columns.length
            ? task.expected_columns.join(', ')
            : '—';
        var orderText = task.order_sensitive ? 'важливий' : 'довільний';
        var taskNote = task.qbe_note || task.note || '';
        var taskLines = [
            'Завдання: ' + (task.title || '—'),
            'Умова: ' + String(task.prompt || '—'),
        ];
        if (taskNote) taskLines.push('Примітка: ' + taskNote);
        taskLines.push('Очікувані стовпці: ' + expectedCols + ' (порядок: ' + orderText + ')');
        sections.push(taskLines.join('\n'));

        sections.push('Поточний бланк QBE:\n' + formatQbeSetup(state));

        if (sql) {
            sections.push('SQL (SQLite):\n```sql\n' + sql + '\n```');
        }

        var errLines = ['Помилка:'];
        if (errorHeading) errLines.push(errorHeading);
        if (errorDetail) errLines.push(errorDetail);
        sections.push(errLines.join('\n'));

        sections.push(
            'Поясни українською, що саме налаштовано неправильно в моєму візуальному конструкторі запитів (таблиці, зв\'язки, Σ Підсумки, умови відбору чи сортування), і підкажи, що змінити в бланку QBE. Не давай одразу повне готове рішення — спочатку поясни помилку і дай підказку саме для візуального конструктора запитів.'
        );

        return sections.join('\n\n');
    }

    function composeSqlAiPrompt(db, task, sql, errorText) {
        var schemaText = formatCompactSchema(db);
        var expectedCols = (task && task.expected_columns && task.expected_columns.length)
            ? task.expected_columns.join(', ')
            : '—';
        var orderNote = task && task.order_sensitive ? 'важливий' : 'не важливий';
        var sqlBlock = String(sql || '').trim();
        var errBlock = String(errorText || '').trim();

        var lines = [
            'Ти — ментор з SQL (SQLite) для підготовки до олімпіади з ІТ.',
            '',
            'База даних: ' + (db ? db.title : ''),
            'Схема таблиць:',
            schemaText,
            '',
            'Завдання: ' + (task ? task.title : ''),
            'Умова: ' + (task ? task.prompt : ''),
        ];
        if (task && task.note) {
            lines.push('Примітка: ' + task.note);
        }
        lines.push(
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
            'Поясни українською причину помилки в моєму SQL-запиті та дай коротку підказку, як її виправити. Не пиши одразу повний готовий запит — спочатку поясни помилку, а готове рішення дай лише якщо я попрошу.'
        );
        return lines.join('\n');
    }

    // Export pure APIs for unit/E2E inspection
    var erApi = {
        ER_LAYOUTS: ER_LAYOUTS,
        extractSchemaRelations: extractSchemaRelations,
        computeErLayout: computeErLayout,
        buildErDiagramSvg: buildErDiagramSvg,
        cubicBezierPoint: cubicBezierPoint,
    };

    var qbeApi = {
        extractSchemaRelations: extractSchemaRelations,
        translateCriteria: translateCriteria,
        compileQbeToSql: compileQbeToSql,
        compareResults: compareResults,
        buildAiErrorPrompt: composeQbeAiPrompt,
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { er: erApi, qbe: qbeApi };
    }
    if (root) {
        root.ItolympSqlEr = erApi;
        root.ItolympQbe = qbeApi;
    }

    if (typeof document === 'undefined') return;

    /* =============================================
       4. Unified SQL + Query Builder UI Controller
       ============================================= */

    var STORAGE_SOLVED_KEY = 'itolymp_sql_trainer_solved_v1';
    var STORAGE_SQL_DRAFTS_KEY = 'itolymp_sql_trainer_drafts_v1';
    var STORAGE_QBE_DRAFTS_KEY = 'itolymp_qbe_trainer_drafts_v1';
    var STORAGE_MODE_KEY = 'itolymp_query_trainer_mode_v2';
    var STORAGE_SOURCE_KEY = 'itolymp_sql_trainer_source_v1';
    var STORAGE_TOUR_DONE_KEY = 'itolymp_sql_tour_done_v1';
    var STORAGE_QBE_TOUR_DONE_KEY = 'itolymp_qbe_tour_done_v1';
    var SQL_WASM_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';
    var DEFAULT_SQL_STARTER = '-- Напишіть ваш SQL-запит тут\nSELECT ';

    var DB_STAGE_GROUPS = [
        { key: 'local', label: 'Міський / районний етап' },
        { key: 'regional', label: 'Обласний етап' },
        { key: 'national', label: 'Всеукраїнський етап' },
    ];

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
            // ignore storage errors
        }
    }

    function loadString(key, fallback) {
        try {
            var raw = localStorage.getItem(key);
            return raw !== null ? raw : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function saveString(key, val) {
        try {
            localStorage.setItem(key, String(val));
        } catch (e) {
            // ignore storage errors
        }
    }

    function getInitialMode() {
        try {
            var params = new URLSearchParams(window.location.search || '');
            var urlMode = String(params.get('mode') || '').toLowerCase();
            if (urlMode === 'sql' || urlMode === 'qbe') return urlMode;
        } catch (e) {
            // ignore URLSearchParams errors
        }
        var savedMode = loadString(STORAGE_MODE_KEY, '');
        if (savedMode === 'sql' || savedMode === 'qbe') return savedMode;
        return 'sql';
    }

    function cloneState(st) {
        return JSON.parse(JSON.stringify(st));
    }

    function createEmptyColumn() {
        return {
            table: '',
            field: '',
            alias: '',
            isCustom: false,
            total: 'GROUP BY',
            sort: '',
            show: true,
            criteria: '',
            orCriteria: '',
        };
    }

    function createEmptyState() {
        return {
            tables: [],
            joins: [],
            totalsEnabled: false,
            distinct: false,
            limit: '',
            showOrRow: false,
            columns: [createEmptyColumn()],
        };
    }

    function normalizeState(raw) {
        if (!raw || typeof raw !== 'object') return createEmptyState();
        var st = {
            tables: Array.isArray(raw.tables) ? raw.tables.map(function (t) {
                return { table: String(t.table || ''), alias: String(t.alias || t.table || '') };
            }).filter(function (t) { return !!t.table; }) : [],
            joins: Array.isArray(raw.joins) ? raw.joins.map(function (j) {
                return {
                    leftTable: String(j.leftTable || ''),
                    leftCol: String(j.leftCol || ''),
                    rightTable: String(j.rightTable || ''),
                    rightCol: String(j.rightCol || ''),
                    type: String(j.type || 'INNER').toUpperCase(),
                };
            }) : [],
            totalsEnabled: !!raw.totalsEnabled,
            distinct: !!raw.distinct,
            limit: raw.limit !== undefined && raw.limit !== null ? String(raw.limit) : '',
            showOrRow: !!raw.showOrRow,
            columns: [],
        };

        var srcCols = Array.isArray(raw.columns) ? raw.columns : [];
        for (var i = 0; i < srcCols.length; i++) {
            var c = srcCols[i] || {};
            var isCustom = !!c.isCustom || (!c.table && !!c.field);
            var cObj = {
                table: String(c.table || ''),
                field: String(c.field || ''),
                alias: String(c.alias || ''),
                isCustom: isCustom,
                total: String(c.total || 'GROUP BY').toUpperCase(),
                sort: String(c.sort || '').toUpperCase(),
                show: c.show !== false,
                criteria: String(c.criteria || ''),
                orCriteria: String(c.orCriteria || ''),
            };
            if (cObj.orCriteria) st.showOrRow = true;
            st.columns.push(cObj);
        }
        if (!st.columns.length) {
            st.columns.push(createEmptyColumn());
        }
        return st;
    }

    function isDefaultOrEmptySql(val) {
        var s = String(val || '').trim();
        return !s || s === DEFAULT_SQL_STARTER.trim();
    }

    function normalizeSqlCompare(sql) {
        return String(sql || '').replace(/\s+/g, ' ').trim();
    }

    // Shared App State
    var SQL = null;
    var activeMode = getInitialMode();
    var activeDbIndex = 0;
    var activeTaskIndex = 0;
    var dbInstance = null;
    var refDbInstance = null;
    var solvedMap = loadJson(STORAGE_SOLVED_KEY, {});
    var sqlDraftsMap = loadJson(STORAGE_SQL_DRAFTS_KEY, {});
    var qbeDraftsMap = loadJson(STORAGE_QBE_DRAFTS_KEY, {});
    var lastEditedSourceMap = loadJson(STORAGE_SOURCE_KEY, {});

    function isMobileViewport() {
        return typeof window !== 'undefined' && window.innerWidth < 768;
    }

    // ER Schema State
    var openSchemaPreviews = {};
    var activeSchemaView = isMobileViewport() ? 'tables' : 'diagram';
    var isSchemaCollapsed = isMobileViewport();
    var selectedErTable = null;
    var isErModalOpen = false;
    var currentErRelations = [];
    var ER_ZOOM_MIN = 0.5;
    var ER_ZOOM_MAX = 1.8;
    var ER_ZOOM_STEP = 0.15;
    var inlineErZoom = 1;
    var inlineErManualZoom = false;
    var modalErZoom = 1;
    var modalErManualZoom = false;

    // QBE Designer State
    var qbeState = createEmptyState();
    var isTableMenuOpen = false;
    var isJoinPopoverOpen = false;
    var redrawRaf = null;

    // Shared AI Handoff Context
    var currentAiContext = null;

    // DOM Elements — Shared Shell
    var elDbSelect = document.getElementById('sql-db-select');
    var elProgressText = document.getElementById('sql-progress-text');
    var elProgressBar = document.getElementById('sql-progress-bar');
    var elResetProgress = document.getElementById('sql-reset-progress');
    var elDbOrigin = document.getElementById('sql-db-origin');
    var elDbLinks = document.getElementById('sql-db-links');
    var elEngineStatus = document.getElementById('sql-engine-status');

    // DOM Elements — Tasks & Mobile Taskbar
    var elTasksPanel = document.getElementById('sql-tasks-panel');
    var elTaskList = document.getElementById('sql-task-list');
    var elMobileTaskToggle = document.getElementById('sql-mobile-task-toggle');
    var elMobileTaskLabel = document.getElementById('sql-mobile-task-label');
    var elMobilePrevTask = document.getElementById('sql-mobile-prev-task');
    var elMobileNextTask = document.getElementById('sql-mobile-next-task');
    var elWorkspacePanel = document.getElementById('sql-workspace-panel');

    // DOM Elements — ER Schema Panel & Modal
    var elSchemaPanel = document.getElementById('sql-schema-panel');
    var elSchemaCount = document.getElementById('sql-schema-count');
    var elSchemaTabs = document.getElementById('sql-schema-tabs');
    var elSchemaPanelBody = document.getElementById('sql-schema-panel-body');
    var elSchemaCollapseBtn = document.getElementById('sql-schema-collapse-btn');
    var elSchemaViewDiagram = document.getElementById('sql-schema-view-diagram');
    var elSchemaViewTables = document.getElementById('sql-schema-view-tables');
    var elTablesTip = document.getElementById('sql-tables-tip');
    var elSchemaList = document.getElementById('sql-schema-list');
    var elErViewport = document.getElementById('sql-er-viewport');
    var elErHint = document.getElementById('sql-er-hint');
    var elErPreview = document.getElementById('sql-er-preview');
    var elSchemaDiagramTools = document.getElementById('sql-schema-diagram-tools');
    var elErFullscreenBtn = document.getElementById('sql-er-fullscreen-btn');
    var elBtnResetDb = document.getElementById('sql-btn-reset-db');
    var elErZoomControls = document.getElementById('sql-er-zoom-controls');
    var elErZoomOut = document.getElementById('sql-er-zoom-out');
    var elErZoomReset = document.getElementById('sql-er-zoom-reset');
    var elErZoomIn = document.getElementById('sql-er-zoom-in');

    var elErModal = document.getElementById('sql-er-modal');
    var elErModalTitle = document.getElementById('sql-er-modal-title');
    var elErModalCount = document.getElementById('sql-er-modal-count');
    var elErModalHint = document.getElementById('sql-er-modal-hint');
    var elErModalViewport = document.getElementById('sql-er-modal-viewport');
    var elErModalPreview = document.getElementById('sql-er-modal-preview');
    var elErModalClose = document.getElementById('sql-er-modal-close');
    var elErModalZoomOut = document.getElementById('sql-er-modal-zoom-out');
    var elErModalZoomReset = document.getElementById('sql-er-modal-zoom-reset');
    var elErModalZoomIn = document.getElementById('sql-er-modal-zoom-in');

    // DOM Elements — Task Header & Mode Switcher
    var elTaskMetaText = document.getElementById('sql-task-meta-text');
    var elTaskSolvedBadge = document.getElementById('sql-task-solved-badge');
    var elModeSwitcher = document.getElementById('sql-mode-switcher');
    var elTaskTitle = document.getElementById('sql-task-title');
    var elTaskPrompt = document.getElementById('sql-task-prompt');
    var elTaskNote = document.getElementById('sql-task-note');
    var elTaskExpectedMeta = document.getElementById('sql-task-expected-meta');

    // DOM Elements — Mode Panes
    var elPaneQbe = document.getElementById('sql-pane-qbe');
    var elPaneSql = document.getElementById('sql-pane-sql');
    var elSyntaxTip = document.getElementById('sql-syntax-tip');

    // DOM Elements — QBE Designer
    var elManualSqlNotice = document.getElementById('qbe-manual-sql-notice');
    var elNoticeGotoSql = document.getElementById('qbe-notice-goto-sql');
    var elBtnAddTable = document.getElementById('qbe-btn-add-table');
    var elTablePopover = document.getElementById('qbe-table-popover');
    var elTableMenuList = document.getElementById('qbe-table-menu-list');
    var elJoinDropdownWrap = document.getElementById('qbe-join-dropdown-wrap');
    var elBtnAddJoin = document.getElementById('qbe-btn-add-join');
    var elJoinPopover = document.getElementById('qbe-join-popover');
    var elJoinPopoverBody = document.getElementById('qbe-join-popover-body');
    var elBtnTotals = document.getElementById('qbe-btn-totals');
    var elBtnDistinct = document.getElementById('qbe-btn-distinct');
    var elLimitInput = document.getElementById('qbe-limit-input');
    var elBtnClear = document.getElementById('qbe-btn-clear');

    var elCanvasShell = document.getElementById('qbe-canvas-shell');
    var elCanvasPane = document.getElementById('qbe-canvas-pane');
    var elCanvasScrollHint = document.getElementById('qbe-canvas-scroll-hint');
    var elGridScroll = document.getElementById('qbe-grid-scroll');
    var elBtnAddCol = document.getElementById('qbe-btn-add-col');
    var elBtnToggleOr = document.getElementById('qbe-btn-toggle-or');
    var elGridTip = document.getElementById('qbe-grid-tip');
    var elJoinEditPopover = document.getElementById('qbe-join-edit-popover');
    var activeJoinEditIdx = -1;

    var elQbeBtnCheck = document.getElementById('qbe-btn-check');
    var elQbeBtnRun = document.getElementById('qbe-btn-run');
    var elQbeBtnHint = document.getElementById('qbe-btn-hint');
    var elQbeBtnSql = document.getElementById('qbe-btn-sql');
    var elQbeHintBox = document.getElementById('qbe-hint-box');
    var elQbeHintText = document.getElementById('qbe-hint-text');
    var elQbeSqlPreview = document.getElementById('qbe-sql-preview');
    var elQbeSqlPreviewCode = document.getElementById('qbe-sql-preview-code');

    // DOM Elements — SQL Editor
    var elMobileKbdBar = document.getElementById('sql-mobile-kbd-bar');
    var elEditor = document.getElementById('sql-editor');
    var elSqlBtnCheck = document.getElementById('sql-btn-check');
    var elSqlBtnRun = document.getElementById('sql-btn-run');
    var elSqlBtnHint = document.getElementById('sql-btn-hint');
    var elSqlHintBox = document.getElementById('sql-hint-box');
    var elSqlHintText = document.getElementById('sql-hint-text');

    // DOM Elements — Shared Feedback & Results
    var elFeedback = document.getElementById('sql-feedback');
    var elResultsCard = document.getElementById('sql-results-card');
    var elResultsMeta = document.getElementById('sql-results-meta');
    var elResultsWrap = document.getElementById('sql-results-wrap');

    // DOM Elements — Guided Tour
    var elTourBtn = document.getElementById('sql-tour-btn');
    var elTourRoot = document.getElementById('sql-tour-root');
    var elTourClickShield = document.getElementById('sql-tour-click-shield');
    var elTourSpotlight = document.getElementById('sql-tour-spotlight');
    var elTourCard = document.getElementById('sql-tour-card');
    var elTourStepPill = document.getElementById('sql-tour-step-pill');
    var elTourClose = document.getElementById('sql-tour-close');
    var elTourTitle = document.getElementById('sql-tour-title');
    var elTourDesc = document.getElementById('sql-tour-desc');
    var elTourSkip = document.getElementById('sql-tour-skip');
    var elTourPrev = document.getElementById('sql-tour-prev');
    var elTourNext = document.getElementById('sql-tour-next');

    function getActiveDb() {
        return databases[activeDbIndex];
    }

    function getActiveTask() {
        return getActiveDb().tasks[activeTaskIndex];
    }

    function getTableSchema(tableName) {
        var db = getActiveDb();
        for (var i = 0; i < db.schema.length; i++) {
            if (db.schema[i].table === tableName) return db.schema[i];
        }
        return null;
    }

    function getTotalTasksCount() {
        var total = 0;
        for (var i = 0; i < databases.length; i++) total += databases[i].tasks.length;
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
        for (var i = 0; i < databases.length; i++) total += getSolvedCountForDb(databases[i]);
        return total;
    }

    function saveQbeDraft(markEdited) {
        var task = getActiveTask();
        if (!task) return;
        qbeDraftsMap[task.id] = cloneState(qbeState);
        saveJson(STORAGE_QBE_DRAFTS_KEY, qbeDraftsMap);
        if (markEdited !== false) {
            lastEditedSourceMap[task.id] = 'qbe';
            saveJson(STORAGE_SOURCE_KEY, lastEditedSourceMap);
            updateManualSqlNotice();
        }
    }

    function saveSqlDraft(markEdited) {
        var task = getActiveTask();
        if (!task) return;
        sqlDraftsMap[task.id] = elEditor.value;
        saveJson(STORAGE_SQL_DRAFTS_KEY, sqlDraftsMap);
        if (markEdited !== false) {
            lastEditedSourceMap[task.id] = 'sql';
            saveJson(STORAGE_SOURCE_KEY, lastEditedSourceMap);
        }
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
        if (elQbeBtnRun) elQbeBtnRun.disabled = !enabled;
        if (elQbeBtnCheck) elQbeBtnCheck.disabled = !enabled;
        if (elSqlBtnRun) elSqlBtnRun.disabled = !enabled;
        if (elSqlBtnCheck) elSqlBtnCheck.disabled = !enabled;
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
            showFeedback('error', 'Не вдалося ініціалізувати базу даних', escHtml(err.message || String(err)));
        }
    }

    /* =============================================
       5. Top Bar, Meta, Task List & Mobile Taskbar
       ============================================= */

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

    function formatDbOptionLabel(db, solved, total) {
        var origin = String(db.origin || '');
        var parts = origin.split(/\s*·\s*/).filter(Boolean);
        var yearMatch = origin.match(/(\d{4})\/(\d{4})/);
        var shortYear = yearMatch ? (yearMatch[1] + '/' + yearMatch[2].slice(2)) : '';
        var detail = parts.length >= 3 ? parts[2] : '';
        var regionText = '';
        if (db.stage_group === 'national') {
            regionText = detail ? ('всеукраїнський, ' + detail) : 'всеукраїнський';
        } else if (detail) {
            regionText = detail
                .replace(/\s*\(дніпровський колектив\)/gi, '')
                .trim();
        }
        var metaParts = [];
        if (shortYear) metaParts.push(shortYear);
        if (regionText) metaParts.push(regionText);
        var metaStr = metaParts.join(' · ');
        var donePrefix = (solved === total && total > 0) ? '✓ ' : '';
        return donePrefix + db.title + (metaStr ? (' — ' + metaStr) : '') + ' (' + solved + '/' + total + ')';
    }

    function renderDbTabs() {
        if (!elDbSelect) return;
        var grouped = {};
        var ungrouped = [];
        for (var i = 0; i < databases.length; i++) {
            var db = databases[i];
            var grp = db.stage_group || '';
            var matched = false;
            for (var g = 0; g < DB_STAGE_GROUPS.length; g++) {
                if (DB_STAGE_GROUPS[g].key === grp) {
                    if (!grouped[grp]) grouped[grp] = [];
                    grouped[grp].push(i);
                    matched = true;
                    break;
                }
            }
            if (!matched) ungrouped.push(i);
        }

        var html = [];
        for (var k = 0; k < DB_STAGE_GROUPS.length; k++) {
            var groupDef = DB_STAGE_GROUPS[k];
            var indices = grouped[groupDef.key] || [];
            if (!indices.length) continue;
            html.push('<optgroup label="' + escHtml(groupDef.label) + '">');
            for (var m = 0; m < indices.length; m++) {
                var idx = indices[m];
                var d = databases[idx];
                var solved = getSolvedCountForDb(d);
                var total = d.tasks.length;
                html.push(
                    '<option value="' + idx + '"' + (idx === activeDbIndex ? ' selected' : '') + '>' +
                    escHtml(formatDbOptionLabel(d, solved, total)) +
                    '</option>'
                );
            }
            html.push('</optgroup>');
        }
        for (var u = 0; u < ungrouped.length; u++) {
            var uIdx = ungrouped[u];
            var uDb = databases[uIdx];
            var uSolved = getSolvedCountForDb(uDb);
            var uTotal = uDb.tasks.length;
            html.push(
                '<option value="' + uIdx + '"' + (uIdx === activeDbIndex ? ' selected' : '') + '>' +
                escHtml(formatDbOptionLabel(uDb, uSolved, uTotal)) +
                '</option>'
            );
        }
        elDbSelect.innerHTML = html.join('');
        elDbSelect.value = String(activeDbIndex);
    }

    function renderDbMeta() {
        var db = getActiveDb();
        if (elDbOrigin) {
            elDbOrigin.textContent = String(db.origin || '');
        }
        var linksHtml = [];
        for (var i = 0; i < db.links.length; i++) {
            var lnk = db.links[i];
            var isVideo = lnk.kind === 'video';
            var cls = isVideo ? 'sql-origin-link video' : 'sql-origin-link';
            var label = String(lnk.label || '')
                .replace(/^Умови олімпіади\b/i, 'Умови')
                .replace(/^Файл Access \(розбір\)$/i, 'Файл БД (розбір)')
                .replace(/^Відеорозбір Access$/i, 'Відеорозбір БД');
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

    function setMobileTaskListOpen(isOpen) {
        if (!elTasksPanel || !elMobileTaskToggle) return;
        elTasksPanel.classList.toggle('is-mobile-open', !!isOpen);
        elMobileTaskToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }

    function renderMobileTaskbar() {
        var db = getActiveDb();
        var task = getActiveTask();
        if (!db || !task) return;
        if (elMobileTaskLabel) {
            elMobileTaskLabel.textContent = 'Завдання ' + task.number + '/' + db.tasks.length + ': ' + task.title;
        }
        if (elMobilePrevTask) {
            elMobilePrevTask.disabled = activeTaskIndex <= 0;
        }
        if (elMobileNextTask) {
            elMobileNextTask.disabled = activeTaskIndex >= db.tasks.length - 1;
        }
    }

    function renderTaskNoteForMode() {
        var task = getActiveTask();
        if (!task || !elTaskNote) return;
        var noteText = activeMode === 'qbe'
            ? (task.qbe_note || task.note || '')
            : (task.note || '');
        if (noteText) {
            elTaskNote.textContent = noteText;
            elTaskNote.hidden = false;
        } else {
            elTaskNote.hidden = true;
        }
    }

    function updateTablesTip() {
        if (!elTablesTip) return;
        elTablesTip.textContent = activeMode === 'qbe'
            ? 'Натисніть на таблицю або стовпець, щоб додати у конструктор запитів.'
            : 'Натисніть на таблицю або стовпець, щоб вставити в редактор.';
    }

    function updateManualSqlNotice() {
        if (!elManualSqlNotice) return;
        var task = getActiveTask();
        if (!task || activeMode !== 'qbe') {
            elManualSqlNotice.hidden = true;
            return;
        }
        var source = lastEditedSourceMap[task.id];
        if (source !== 'sql' || isDefaultOrEmptySql(elEditor.value)) {
            elManualSqlNotice.hidden = true;
            return;
        }
        var compiled = compileQbeToSql(qbeState);
        var compiledSql = (!compiled.error && compiled.sql) ? compiled.sql : '';
        var differs = normalizeSqlCompare(elEditor.value) !== normalizeSqlCompare(compiledSql);
        elManualSqlNotice.hidden = !differs;
    }

    function setQbeSqlPreviewOpen(isOpen) {
        if (!elQbeSqlPreview || !elQbeBtnSql) return;
        elQbeSqlPreview.hidden = !isOpen;
        elQbeBtnSql.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        elQbeBtnSql.classList.toggle('is-active', !!isOpen);
        elQbeBtnSql.textContent = isOpen ? 'SQL ▴' : 'SQL ▾';
    }

    function setMode(nextMode, options) {
        var opts = options || {};
        var targetMode = nextMode === 'qbe' ? 'qbe' : 'sql';
        var prevMode = activeMode;
        var task = getActiveTask();

        // Sync QBE -> SQL when transitioning to SQL if QBE was last edited (or SQL is empty/starter)
        if (targetMode === 'sql' && task && qbeState.tables.length > 0) {
            var compiled = compileQbeToSql(qbeState);
            if (!compiled.error && compiled.sql) {
                var source = lastEditedSourceMap[task.id];
                if (source === 'qbe' || !source || isDefaultOrEmptySql(elEditor.value)) {
                    elEditor.value = compiled.sql;
                    sqlDraftsMap[task.id] = compiled.sql;
                    saveJson(STORAGE_SQL_DRAFTS_KEY, sqlDraftsMap);
                    if (!source) {
                        lastEditedSourceMap[task.id] = 'qbe';
                        saveJson(STORAGE_SOURCE_KEY, lastEditedSourceMap);
                    }
                }
            }
        }

        activeMode = targetMode;
        saveString(STORAGE_MODE_KEY, activeMode);

        // If URL already uses ?mode=, keep it synced on mode switch
        try {
            var url = new URL(window.location.href);
            if (url.searchParams.has('mode')) {
                url.searchParams.set('mode', activeMode);
                window.history.replaceState(null, '', url.toString());
            }
        } catch (e) {
            // ignore history API issues
        }

        if (elModeSwitcher) {
            var modeBtns = elModeSwitcher.querySelectorAll('[data-mode]');
            for (var i = 0; i < modeBtns.length; i++) {
                var isAct = modeBtns[i].getAttribute('data-mode') === activeMode;
                modeBtns[i].classList.toggle('active', isAct);
                modeBtns[i].setAttribute('aria-selected', isAct ? 'true' : 'false');
            }
        }

        if (elPaneQbe) elPaneQbe.hidden = activeMode !== 'qbe';
        if (elPaneSql) elPaneSql.hidden = activeMode !== 'sql';
        if (elSyntaxTip) elSyntaxTip.hidden = activeMode !== 'sql';

        if (!opts.isInit && prevMode !== activeMode) {
            closeAllPopovers();
            clearFeedback();
            if (elQbeHintBox) elQbeHintBox.hidden = true;
            if (elSqlHintBox) elSqlHintBox.hidden = true;
        }

        renderTaskNoteForMode();
        updateTablesTip();
        updateManualSqlNotice();
        if (selectedErTable) {
            renderErTablePreviews();
        }

        if (elTourBtn) {
            var tourLabel = activeMode === 'qbe'
                ? 'Показати гід по конструктору запитів'
                : 'Показати гід по тренажеру';
            elTourBtn.setAttribute('title', tourLabel);
            elTourBtn.setAttribute('aria-label', tourLabel);
        }

        if (activeMode === 'qbe') {
            scheduleRedrawJoins();
            if (!opts.isInit && !opts.skipQbeTourAuto && prevMode !== activeMode && shouldAutoLaunchQbeTour(true)) {
                setTimeout(function () {
                    if (activeMode === 'qbe' && !isTourOpen && !isErModalOpen) {
                        openTour(0, 'qbe');
                    }
                }, 220);
            }
        }
    }

    function renderActiveTask() {
        var db = getActiveDb();
        var task = getActiveTask();
        var isSolved = !!solvedMap[task.id];

        renderMobileTaskbar();

        var shortRef = String(task.olympiad_ref || '').replace(/^Олімпіадний\s+/i, '');
        var tailParts = [task.difficulty];
        if (shortRef) tailParts.push(shortRef);
        elTaskMetaText.innerHTML =
            '<span class="sql-task-meta-prefix">Завдання ' + task.number + ' з ' + db.tasks.length + ' ·\u00A0</span>' +
            escHtml(tailParts.join(' · '));
        elTaskSolvedBadge.hidden = !isSolved;

        elTaskTitle.textContent = task.title;
        elTaskPrompt.textContent = task.prompt;
        renderTaskNoteForMode();

        var colsList = task.expected_columns.map(function (c) {
            return '<code>' + escHtml(c) + '</code>';
        }).join(', ');
        var orderText = task.order_sensitive ? 'порядок важливий' : 'порядок довільний';
        elTaskExpectedMeta.innerHTML = 'Стовпці: ' + colsList + ' · ' + orderText;

        // Restore QBE state for task
        var savedQbe = qbeDraftsMap[task.id];
        qbeState = savedQbe ? normalizeState(savedQbe) : createEmptyState();

        // Restore SQL draft for task
        var savedSql = sqlDraftsMap[task.id];
        if (typeof savedSql === 'string' && savedSql.length > 0) {
            elEditor.value = savedSql;
        } else {
            elEditor.value = DEFAULT_SQL_STARTER;
        }

        // Hints
        if (elQbeHintText) elQbeHintText.textContent = task.qbe_hint || task.hint || '';
        if (elQbeHintBox) elQbeHintBox.hidden = true;
        if (elSqlHintText) elSqlHintText.textContent = task.hint || '';
        if (elSqlHintBox) elSqlHintBox.hidden = true;

        setQbeSqlPreviewOpen(false);
        clearFeedback();
        elResultsCard.hidden = true;
        closeAllPopovers();
        renderDesignerAll();
        updateManualSqlNotice();
    }

    /* =============================================
       6. QBE Designer Mutations & Rendering
       ============================================= */

    function nextAliasForTable(tableName) {
        var existing = {};
        for (var i = 0; i < qbeState.tables.length; i++) {
            existing[qbeState.tables[i].alias] = true;
        }
        if (!existing[tableName]) return tableName;
        var n = 1;
        while (existing[tableName + '_' + n]) n++;
        return tableName + '_' + n;
    }

    function hasJoinMatching(a1, c1, a2, c2) {
        for (var i = 0; i < qbeState.joins.length; i++) {
            var j = qbeState.joins[i];
            if ((j.leftTable === a1 && j.leftCol === c1 && j.rightTable === a2 && j.rightCol === c2) ||
                (j.leftTable === a2 && j.leftCol === c2 && j.rightTable === a1 && j.rightCol === c1)) {
                return true;
            }
        }
        return false;
    }

    function isFkEndpointUsed(childAlias, fkCol) {
        for (var i = 0; i < qbeState.joins.length; i++) {
            var j = qbeState.joins[i];
            if ((j.rightTable === childAlias && j.rightCol === fkCol) ||
                (j.leftTable === childAlias && j.leftCol === fkCol)) {
                return true;
            }
        }
        return false;
    }

    function addTableToCanvas(tableName) {
        if (!getTableSchema(tableName)) return null;
        var newAlias = nextAliasForTable(tableName);
        var existingTables = qbeState.tables.slice();
        qbeState.tables.push({ table: tableName, alias: newAlias });

        // Case 1: newAlias is child (FK) referencing existing parent (PK)
        var outgoingRels = currentErRelations.filter(function (r) { return r.fromTable === tableName; });
        for (var r = 0; r < outgoingRels.length; r++) {
            var rel = outgoingRels[r];
            var parentCandidates = existingTables.filter(function (t) { return t.table === rel.toTable; });
            if (!parentCandidates.length) continue;
            var chosenParent = parentCandidates[0];
            for (var p = 0; p < parentCandidates.length; p++) {
                var pAlias = parentCandidates[p].alias;
                var alreadyConnected = qbeState.joins.some(function (j) {
                    return (j.leftTable === pAlias && j.rightTable === newAlias) ||
                        (j.rightTable === pAlias && j.leftTable === newAlias);
                });
                if (!alreadyConnected) {
                    chosenParent = parentCandidates[p];
                    break;
                }
            }
            if (!hasJoinMatching(chosenParent.alias, rel.toCol, newAlias, rel.fromCol)) {
                qbeState.joins.push({
                    leftTable: chosenParent.alias,
                    leftCol: rel.toCol,
                    rightTable: newAlias,
                    rightCol: rel.fromCol,
                    type: 'INNER',
                });
            }
        }

        // Case 2: existing table is child (FK) referencing newAlias (PK parent)
        for (var e = 0; e < existingTables.length; e++) {
            var ex = existingTables[e];
            var incomingRels = currentErRelations.filter(function (rel2) {
                return rel2.fromTable === ex.table && rel2.toTable === tableName;
            });
            if (!incomingRels.length) continue;
            var pickedRel = null;
            for (var k = 0; k < incomingRels.length; k++) {
                if (!isFkEndpointUsed(ex.alias, incomingRels[k].fromCol)) {
                    pickedRel = incomingRels[k];
                    break;
                }
            }
            if (!pickedRel && incomingRels.length === 1) {
                pickedRel = incomingRels[0];
            }
            if (pickedRel && !hasJoinMatching(newAlias, pickedRel.toCol, ex.alias, pickedRel.fromCol)) {
                qbeState.joins.push({
                    leftTable: newAlias,
                    leftCol: pickedRel.toCol,
                    rightTable: ex.alias,
                    rightCol: pickedRel.fromCol,
                    type: 'INNER',
                });
            }
        }

        saveQbeDraft(true);
        renderDesignerAll();
        return newAlias;
    }

    function removeTableFromCanvas(alias) {
        qbeState.tables = qbeState.tables.filter(function (t) { return t.alias !== alias; });
        qbeState.joins = qbeState.joins.filter(function (j) {
            return j.leftTable !== alias && j.rightTable !== alias;
        });
        qbeState.columns = qbeState.columns.filter(function (c) {
            return c.table !== alias;
        });
        if (!qbeState.columns.length) {
            qbeState.columns.push(createEmptyColumn());
        }
        saveQbeDraft(true);
        renderDesignerAll();
    }

    function getJoinTypeHint(jn) {
        var t = String(jn.type || 'INNER').toUpperCase();
        if (t === 'LEFT') {
            return 'Усі рядки з «' + jn.leftTable + '» + збіги з «' + jn.rightTable + '»';
        }
        if (t === 'RIGHT') {
            return 'Усі рядки з «' + jn.rightTable + '» + збіги з «' + jn.leftTable + '»';
        }
        return 'Лише рядки зі збігами в обох таблицях';
    }

    function setJoinType(joinIdx, nextType) {
        var jn = qbeState.joins[joinIdx];
        if (!jn) return;
        jn.type = String(nextType || 'INNER').toUpperCase();
        saveQbeDraft(true);
        renderCanvasAndSql();
        if (isJoinPopoverOpen) renderJoinPopover();
        if (activeJoinEditIdx === joinIdx) {
            renderJoinEditPopover();
        }
    }

    function deleteJoinAt(joinIdx) {
        if (joinIdx < 0 || joinIdx >= qbeState.joins.length) return;
        qbeState.joins.splice(joinIdx, 1);
        closeJoinEditPopover();
        saveQbeDraft(true);
        renderCanvasAndSql();
        if (isJoinPopoverOpen) renderJoinPopover();
    }

    function closeJoinEditPopover() {
        var prevIdx = activeJoinEditIdx;
        activeJoinEditIdx = -1;
        if (elJoinEditPopover) elJoinEditPopover.hidden = true;
        if (prevIdx !== -1 && elCanvasPane) {
            var prevGrp = elCanvasPane.querySelector('[data-join-idx="' + prevIdx + '"]');
            if (prevGrp) prevGrp.classList.remove('is-selected');
        }
    }

    function renderJoinEditPopover() {
        if (!elJoinEditPopover) return;
        var jn = qbeState.joins[activeJoinEditIdx];
        if (!jn) {
            closeJoinEditPopover();
            return;
        }
        var cur = String(jn.type || 'INNER').toUpperCase();
        var leftExpr = jn.leftTable + '.' + jn.leftCol;
        var rightExpr = jn.rightTable + '.' + jn.rightCol;
        var expr = leftExpr + ' = ' + rightExpr;
        elJoinEditPopover.innerHTML =
            '<div class="qbe-join-edit-head">' +
            '<span class="qbe-join-edit-expr" title="' + escHtml(expr) + '">' +
            '<span>' + escHtml(leftExpr) + '</span> ' +
            '<span class="qbe-join-edit-eq">=</span> ' +
            '<span>' + escHtml(rightExpr) + '</span>' +
            '</span>' +
            '<button type="button" class="qbe-join-edit-close" data-close-join-edit aria-label="Закрити">×</button>' +
            '</div>' +
            '<div class="qbe-join-edit-types" role="group" aria-label="Тип з\'єднання">' +
            '<button type="button" class="qbe-join-type-btn' + (cur === 'INNER' ? ' is-active' : '') + '" data-set-join-type="INNER">INNER</button>' +
            '<button type="button" class="qbe-join-type-btn' + (cur === 'LEFT' ? ' is-active' : '') + '" data-set-join-type="LEFT">LEFT</button>' +
            '<button type="button" class="qbe-join-type-btn' + (cur === 'RIGHT' ? ' is-active' : '') + '" data-set-join-type="RIGHT">RIGHT</button>' +
            '</div>' +
            '<div class="qbe-join-edit-hint">' + escHtml(getJoinTypeHint(jn)) + '</div>' +
            '<div class="qbe-join-edit-foot">' +
            '<button type="button" class="qbe-join-delete-action" data-delete-active-join>' +
            '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4.5h10M6.2 4.5V3.2c0-.4.3-.7.7-.7h2.2c.4 0 .7.3.7.7v1.3M5 4.5l.6 8.2c0 .4.4.8.8.8h3.2c.4 0 .8-.4.8-.8L11 4.5" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '<span>Видалити зв\'язок</span>' +
            '</button>' +
            '</div>';
    }

    function positionJoinEditPopover(anchorEl) {
        if (!elJoinEditPopover || elJoinEditPopover.hidden) return;
        var target = anchorEl;
        if (!target && elCanvasPane && activeJoinEditIdx !== -1) {
            var grp = elCanvasPane.querySelector('[data-join-idx="' + activeJoinEditIdx + '"]');
            target = grp ? (grp.querySelector('.qbe-join-pill-rect') || grp) : null;
        }
        if (!target) return;

        var r = target.getBoundingClientRect();
        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var margin = 12;
        var gap = 8;
        var popW = elJoinEditPopover.offsetWidth || 272;
        var popH = elJoinEditPopover.offsetHeight || 152;

        var left = Math.max(margin, Math.min(vw - popW - margin, r.left + r.width / 2 - popW / 2));
        var top = r.bottom + gap;
        if (top + popH > vh - margin && r.top - gap - popH >= margin) {
            top = r.top - gap - popH;
        } else {
            top = Math.max(margin, Math.min(vh - popH - margin, top));
        }

        elJoinEditPopover.style.left = Math.round(left) + 'px';
        elJoinEditPopover.style.top = Math.round(top) + 'px';
    }

    function openJoinEditPopover(joinIdx, joinGrp) {
        if (!elJoinEditPopover) return;
        if (joinIdx < 0 || joinIdx >= qbeState.joins.length) return;
        if (activeJoinEditIdx === joinIdx && !elJoinEditPopover.hidden) {
            closeJoinEditPopover();
            return;
        }
        closeAllPopovers();
        activeJoinEditIdx = joinIdx;
        renderJoinEditPopover();
        elJoinEditPopover.hidden = false;
        if (elCanvasPane) {
            var grp = joinGrp || elCanvasPane.querySelector('[data-join-idx="' + joinIdx + '"]');
            if (grp) grp.classList.add('is-selected');
            var pill = grp ? (grp.querySelector('.qbe-join-pill-rect') || grp) : null;
            positionJoinEditPopover(pill);
        }
    }

    function addFieldFromCard(alias, fieldName) {
        var targetIdx = -1;
        for (var i = 0; i < qbeState.columns.length; i++) {
            var c = qbeState.columns[i];
            if (!c.table && !c.field && !c.criteria && !c.orCriteria) {
                targetIdx = i;
                break;
            }
        }
        var newCol = createEmptyColumn();
        newCol.table = alias;
        newCol.field = fieldName;
        if (targetIdx !== -1) {
            qbeState.columns[targetIdx] = newCol;
        } else {
            qbeState.columns.push(newCol);
        }
        saveQbeDraft(true);
        renderGridAndSql();
    }

    function closeAllPopovers() {
        isTableMenuOpen = false;
        isJoinPopoverOpen = false;
        closeJoinEditPopover();
        if (elTablePopover) elTablePopover.hidden = true;
        if (elJoinPopover) elJoinPopover.hidden = true;
        if (elBtnAddTable) elBtnAddTable.setAttribute('aria-expanded', 'false');
        if (elBtnAddJoin) elBtnAddJoin.setAttribute('aria-expanded', 'false');
        if (window.ItolympAiHandoff && typeof window.ItolympAiHandoff.closeAll === 'function') {
            window.ItolympAiHandoff.closeAll();
        }
    }

    function renderQbeToolbar() {
        if (!elBtnTotals) return;
        elBtnTotals.classList.toggle('is-active', !!qbeState.totalsEnabled);
        elBtnTotals.setAttribute('aria-pressed', qbeState.totalsEnabled ? 'true' : 'false');

        elBtnDistinct.classList.toggle('is-active', !!qbeState.distinct);
        elBtnDistinct.setAttribute('aria-pressed', qbeState.distinct ? 'true' : 'false');

        if (document.activeElement !== elLimitInput) {
            elLimitInput.value = qbeState.limit || '';
        }

        var hideJoinBtn = qbeState.tables.length < 2;
        elBtnAddJoin.hidden = hideJoinBtn;
        if (elJoinDropdownWrap) elJoinDropdownWrap.hidden = hideJoinBtn;
        renderTableMenu();
        if (isJoinPopoverOpen) {
            renderJoinPopover();
        }
    }

    function renderTableMenu() {
        if (!elTableMenuList) return;
        var db = getActiveDb();
        var counts = {};
        for (var i = 0; i < qbeState.tables.length; i++) {
            var tn = qbeState.tables[i].table;
            counts[tn] = (counts[tn] || 0) + 1;
        }

        var html = [];
        for (var j = 0; j < db.schema.length; j++) {
            var tbl = db.schema[j];
            var cnt = counts[tbl.table] || 0;
            var badge = cnt > 0 ? ('копія _' + cnt) : (tbl.rows + ' рядк.');
            html.push(
                '<button type="button" class="qbe-table-menu-item" data-add-table="' + escHtml(tbl.table) + '">' +
                '<span>' + escHtml(tbl.table) + '</span>' +
                '<span class="qbe-table-menu-meta">' + escHtml(badge) + '</span>' +
                '</button>'
            );
        }
        elTableMenuList.innerHTML = html.join('');
    }

    function renderJoinPopover() {
        if (!elJoinPopoverBody) return;
        if (qbeState.tables.length < 2) {
            elJoinPopoverBody.innerHTML = '<div class="small text-muted">Додайте щонайменше 2 таблиці.</div>';
            return;
        }

        var fieldOptions = [];
        for (var i = 0; i < qbeState.tables.length; i++) {
            var t = qbeState.tables[i];
            var sc = getTableSchema(t.table);
            if (!sc) continue;
            for (var c = 0; c < sc.columns.length; c++) {
                var val = t.alias + '.' + sc.columns[c].name;
                fieldOptions.push('<option value="' + escHtml(val) + '">' + escHtml(val) + '</option>');
            }
        }
        var optsHtml = fieldOptions.join('');

        var existingHtml = '';
        if (qbeState.joins.length) {
            var rows = qbeState.joins.map(function (jn, idx) {
                return (
                    '<div class="qbe-join-existing-row">' +
                    '<span><code>' + escHtml(jn.leftTable + '.' + jn.leftCol) + '</code> ' +
                    '<strong>' + escHtml(jn.type) + '</strong> ' +
                    '<code>' + escHtml(jn.rightTable + '.' + jn.rightCol) + '</code></span>' +
                    '<button type="button" class="qbe-join-del-btn" data-del-join="' + idx + '" title="Видалити зв\'язок">×</button>' +
                    '</div>'
                );
            }).join('');
            existingHtml = '<div class="qbe-join-list-existing"><div class="qbe-popover-title" style="padding:0 0 2px">Наявні зв\'язки</div>' + rows + '</div>';
        }

        elJoinPopoverBody.innerHTML =
            '<div class="qbe-popover-title" style="padding:0 0 6px">Новий зв\'язок</div>' +
            '<div class="qbe-join-form">' +
            '<div class="qbe-join-form-row"><label for="qbe-new-join-left">Ліве поле</label><select id="qbe-new-join-left" class="qbe-join-select">' + optsHtml + '</select></div>' +
            '<div class="qbe-join-form-row"><label for="qbe-new-join-right">Праве поле</label><select id="qbe-new-join-right" class="qbe-join-select">' + optsHtml + '</select></div>' +
            '<div class="qbe-join-form-row"><label for="qbe-new-join-type">Тип з\'єднання</label>' +
            '<select id="qbe-new-join-type" class="qbe-join-select">' +
            '<option value="INNER">INNER JOIN (лише збіги)</option>' +
            '<option value="LEFT">LEFT JOIN (усі з лівої)</option>' +
            '<option value="RIGHT">RIGHT JOIN (усі з правої)</option>' +
            '</select></div>' +
            '<button type="button" class="sql-btn sql-btn-check" style="padding:5px 10px;font-size:12px;justify-content:center" data-create-join>+ Додати зв\'язок</button>' +
            '</div>' +
            existingHtml;
    }

    function renderCanvas() {
        if (!elCanvasPane) return;
        var db = getActiveDb();
        if (!qbeState.tables.length) {
            var pills = db.schema.map(function (tbl) {
                return (
                    '<button type="button" class="qbe-quick-pill" data-quick-table="' + escHtml(tbl.table) + '" title="' + escHtml(tbl.description) + '">' +
                    '+ ' + escHtml(tbl.table) +
                    '</button>'
                );
            }).join('');
            elCanvasPane.innerHTML =
                '<div class="qbe-canvas-empty">' +
                '<p class="qbe-canvas-empty-text">Додайте таблиці на схему запиту, щоб почати будувати запит:</p>' +
                '<div class="qbe-quick-pills">' + pills + '</div>' +
                '</div>';
            if (elGridTip) elGridTip.hidden = true;
            updateCanvasScrollHint();
            return;
        }

        var cardsHtml = [];
        for (var i = 0; i < qbeState.tables.length; i++) {
            var tObj = qbeState.tables[i];
            var sc = getTableSchema(tObj.table);
            if (!sc) continue;

            var fieldsHtml = [
                '<li><button type="button" class="qbe-field-row-btn" data-card-alias="' + escHtml(tObj.alias) + '" data-card-field="*" title="Додати всі поля (*)">' +
                '<span class="qbe-field-row-name">*</span></button></li>',
            ];

            for (var c = 0; c < sc.columns.length; c++) {
                var col = sc.columns[c];
                var keyStr = String(col.key || '');
                var isPk = keyStr.indexOf('PK') !== -1;
                var isFk = keyStr.indexOf('FK') !== -1;
                var badges = '';
                if (isPk || isFk) {
                    badges = '<span class="qbe-field-badges">' +
                        (isPk ? '<span class="qbe-mini-key pk">PK</span>' : '') +
                        (isFk ? '<span class="qbe-mini-key fk">FK</span>' : '') +
                        '</span>';
                }
                fieldsHtml.push(
                    '<li><button type="button" class="qbe-field-row-btn' + (isPk ? ' is-pk' : '') + '" ' +
                    'data-card-alias="' + escHtml(tObj.alias) + '" data-card-field="' + escHtml(col.name) + '" ' +
                    'title="Клік — додати ' + escHtml(tObj.alias + '.' + col.name) + ' у бланк; перетягування на поле іншої таблиці — створити зв\'язок">' +
                    '<span class="qbe-field-row-name">' + escHtml(col.name) + '</span>' +
                    badges +
                    '</button></li>'
                );
            }

            var displayTitle = tObj.alias !== tObj.table ? (tObj.alias + ' (' + tObj.table + ')') : tObj.alias;
            cardsHtml.push(
                '<div class="qbe-table-card" data-table-alias="' + escHtml(tObj.alias) + '" data-card-idx="' + i + '">' +
                '<div class="qbe-table-card-head">' +
                '<span class="qbe-table-card-title" title="' + escHtml(displayTitle) + '">' + escHtml(tObj.alias) + '</span>' +
                '<button type="button" class="qbe-table-card-remove" data-remove-table="' + escHtml(tObj.alias) + '" aria-label="Прибрати таблицю ' + escHtml(tObj.alias) + '" title="Прибрати зі схеми">×</button>' +
                '</div>' +
                '<ul class="qbe-table-card-fields">' + fieldsHtml.join('') + '</ul>' +
                '</div>'
            );
        }

        var cardsCls = 'qbe-canvas-cards' + (qbeState.tables.length >= 4 ? ' is-multi-row' : '');
        elCanvasPane.innerHTML =
            '<div class="qbe-canvas-stage" id="qbe-canvas-stage">' +
            '<svg class="qbe-canvas-svg qbe-join-svg" id="qbe-canvas-svg" xmlns="http://www.w3.org/2000/svg"></svg>' +
            '<div class="' + cardsCls + '" id="qbe-canvas-cards">' + cardsHtml.join('') + '</div>' +
            '</div>';

        var lists = elCanvasPane.querySelectorAll('.qbe-table-card-fields');
        for (var l = 0; l < lists.length; l++) {
            lists[l].addEventListener('scroll', scheduleRedrawJoins);
        }

        if (elGridTip) {
            elGridTip.hidden = qbeState.tables.length === 0;
        }

        scheduleRedrawJoins();
    }

    function updateCanvasScrollHint() {
        if (!elCanvasScrollHint || !elCanvasPane) return;
        if (activeMode !== 'qbe' || !isMobileViewport() || !qbeState.tables.length) {
            elCanvasScrollHint.hidden = true;
            elCanvasPane.classList.remove('has-scroll-hint');
            if (elCanvasShell) elCanvasShell.classList.remove('has-scroll-right');
            return;
        }
        var hasOverflow = elCanvasPane.scrollWidth > elCanvasPane.clientWidth + 2;
        elCanvasScrollHint.hidden = !hasOverflow;
        elCanvasPane.classList.toggle('has-scroll-hint', hasOverflow);
        if (elCanvasShell) {
            var canScrollRight = hasOverflow && (elCanvasPane.scrollLeft + elCanvasPane.clientWidth < elCanvasPane.scrollWidth - 2);
            elCanvasShell.classList.toggle('has-scroll-right', canScrollRight);
        }
    }

    if (elCanvasPane) {
        elCanvasPane.addEventListener('scroll', function () {
            updateCanvasScrollHint();
            if (activeJoinEditIdx !== -1) positionJoinEditPopover();
        }, { passive: true });
    }

    function scheduleRedrawJoins() {
        if (redrawRaf) cancelAnimationFrame(redrawRaf);
        redrawRaf = requestAnimationFrame(function () {
            redrawRaf = null;
            drawJoinSvgLines();
        });
    }

    function drawJoinSvgLines() {
        if (activeMode !== 'qbe') return;
        var stage = document.getElementById('qbe-canvas-stage');
        var svg = document.getElementById('qbe-canvas-svg');
        var cardsEl = document.getElementById('qbe-canvas-cards');
        if (!stage || !svg) {
            updateCanvasScrollHint();
            return;
        }

        var cards = stage.querySelectorAll('.qbe-table-card');
        if (!qbeState.joins.length) {
            stage.style.paddingTop = '';
            var emptyW = Math.max(stage.scrollWidth, stage.clientWidth);
            var emptyH = Math.max(stage.scrollHeight, stage.clientHeight);
            svg.setAttribute('width', String(emptyW));
            svg.setAttribute('height', String(emptyH));
            svg.setAttribute('viewBox', '0 0 ' + emptyW + ' ' + emptyH);
            svg.innerHTML = '';
            updateCanvasScrollHint();
            return;
        }

        var isMultiRow = !!(cardsEl && cardsEl.classList.contains('is-multi-row'));
        var idxByAlias = {};
        for (var ci = 0; ci < cards.length; ci++) {
            idxByAlias[cards[ci].getAttribute('data-table-alias')] = parseInt(cards[ci].getAttribute('data-card-idx'), 10);
        }

        var nonAdjSameRowTotal = 0;
        if (!isMultiRow) {
            for (var nj = 0; nj < qbeState.joins.length; nj++) {
                var jn0 = qbeState.joins[nj];
                if (idxByAlias[jn0.leftTable] !== undefined && idxByAlias[jn0.rightTable] !== undefined) {
                    if (Math.abs(idxByAlias[jn0.leftTable] - idxByAlias[jn0.rightTable]) > 1) {
                        nonAdjSameRowTotal++;
                    }
                }
            }
        }
        stage.style.paddingTop = nonAdjSameRowTotal > 0 ? ((20 + nonAdjSameRowTotal * 24) + 'px') : '';

        var stageW = Math.max(stage.scrollWidth, stage.clientWidth);
        var stageH = Math.max(stage.scrollHeight, stage.clientHeight);
        svg.setAttribute('width', String(stageW));
        svg.setAttribute('height', String(stageH));
        svg.setAttribute('viewBox', '0 0 ' + stageW + ' ' + stageH);

        var stageRect = stage.getBoundingClientRect();
        if (stageRect.width === 0) return;

        var cardMap = {};
        var cardRects = [];
        var col0RightMax = 0;
        var col1LeftMin = Infinity;
        var rowBottomMax = {};
        var rowTopMin = {};

        for (var i = 0; i < cards.length; i++) {
            var al = cards[i].getAttribute('data-table-alias');
            var cIdx = parseInt(cards[i].getAttribute('data-card-idx'), 10);
            var r = cards[i].getBoundingClientRect();
            var cRow = isMultiRow ? Math.floor(cIdx / 2) : 0;
            var cCol = isMultiRow ? (cIdx % 2) : cIdx;
            var info = {
                el: cards[i],
                idx: cIdx,
                row: cRow,
                col: cCol,
                left: r.left - stageRect.left,
                right: r.right - stageRect.left,
                top: r.top - stageRect.top,
                bottom: r.bottom - stageRect.top,
            };
            cardMap[al] = info;
            cardRects.push({
                x1: info.left - 3,
                y1: info.top - 3,
                x2: info.right + 3,
                y2: info.bottom + 3,
            });
            if (isMultiRow) {
                if (cCol === 0 && info.right > col0RightMax) col0RightMax = info.right;
                if (cCol === 1 && info.left < col1LeftMin) col1LeftMin = info.left;
                if (rowBottomMax[cRow] === undefined || info.bottom > rowBottomMax[cRow]) {
                    rowBottomMax[cRow] = info.bottom;
                }
                if (rowTopMin[cRow] === undefined || info.top < rowTopMin[cRow]) {
                    rowTopMin[cRow] = info.top;
                }
            }
        }

        var gutterX = (isMultiRow && isFinite(col1LeftMin) && col1LeftMin > col0RightMax)
            ? ((col0RightMax + col1LeftMin) / 2)
            : (stageW / 2);

        function getRowGutterY(upperRow) {
            if (rowBottomMax[upperRow] !== undefined && rowTopMin[upperRow + 1] !== undefined) {
                return (rowBottomMax[upperRow] + rowTopMin[upperRow + 1]) / 2;
            }
            return null;
        }

        function getFieldAnchorY(cardInfo, fieldName) {
            var btn = cardInfo.el.querySelector('[data-card-field="' + CSS.escape(fieldName) + '"]');
            var minY = cardInfo.top + 30;
            var maxY = cardInfo.bottom - 10;
            if (!btn) return (minY + maxY) / 2;
            var br = btn.getBoundingClientRect();
            var cy = (br.top + br.height / 2) - stageRect.top;
            return Math.max(minY, Math.min(maxY, cy));
        }

        function rectsOverlap(a, b) {
            return !(a.x2 <= b.x1 || a.x1 >= b.x2 || a.y2 <= b.y1 || a.y1 >= b.y2);
        }

        var placedPills = [];
        function pillHitsObstacle(mx, my, pw, ph) {
            var box = {
                x1: mx - pw / 2 - 2,
                y1: my - ph / 2 - 2,
                x2: mx + pw / 2 + 2,
                y2: my + ph / 2 + 2,
            };
            for (var p = 0; p < placedPills.length; p++) {
                if (rectsOverlap(box, placedPills[p])) return true;
            }
            for (var c = 0; c < cardRects.length; c++) {
                if (rectsOverlap(box, cardRects[c])) return true;
            }
            return false;
        }

        var diagParts = [];
        var directParts = [];
        var archIdx = 0;
        var diagIdx = 0;

        for (var j = 0; j < qbeState.joins.length; j++) {
            var jn = qbeState.joins[j];
            var leftCard = cardMap[jn.leftTable];
            var rightCard = cardMap[jn.rightTable];
            if (!leftCard || !rightCard) continue;

            var jType = String(jn.type || 'INNER').toUpperCase();
            var tooltip = '';
            if (jType === 'INNER') {
                tooltip = 'INNER JOIN: ' + jn.leftTable + '.' + jn.leftCol + ' = ' + jn.rightTable + '.' + jn.rightCol + ' (клікніть, щоб змінити тип або видалити)';
            } else if (jType === 'LEFT') {
                tooltip = 'LEFT JOIN: усі рядки з ' + jn.leftTable + ' + збіги з ' + jn.rightTable + ' (клікніть, щоб змінити тип або видалити)';
            } else {
                tooltip = 'RIGHT JOIN: усі рядки з ' + jn.rightTable + ' + збіги з ' + jn.leftTable + ' (клікніть, щоб змінити тип або видалити)';
            }

            var sameRow = leftCard.row === rightCard.row;
            var sameCol = leftCard.col === rightCard.col;
            var isDiagonal = !sameRow && !sameCol;
            var x1, y1, x2, y2, pathD, midX, midY, pillLabel;
            var nudgeAxis = 'y';

            if (sameRow) {
                var leftIsLeft = leftCard.left <= rightCard.left;
                var aCard = leftIsLeft ? leftCard : rightCard;
                var bCard = leftIsLeft ? rightCard : leftCard;
                var aCol = leftIsLeft ? jn.leftCol : jn.rightCol;
                var bCol = leftIsLeft ? jn.rightCol : jn.leftCol;

                if (jType === 'INNER') {
                    pillLabel = 'INNER';
                } else if (jType === 'LEFT') {
                    pillLabel = leftIsLeft ? 'LEFT →' : '← LEFT';
                } else {
                    pillLabel = leftIsLeft ? '← RIGHT' : 'RIGHT →';
                }

                if (Math.abs(bCard.col - aCard.col) <= 1) {
                    x1 = aCard.right;
                    y1 = getFieldAnchorY(aCard, aCol);
                    x2 = bCard.left;
                    y2 = getFieldAnchorY(bCard, bCol);
                    var dx = Math.max(16, (x2 - x1) * 0.45);
                    pathD = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
                        ' C ' + (x1 + dx).toFixed(1) + ' ' + y1.toFixed(1) + ', ' +
                        (x2 - dx).toFixed(1) + ' ' + y2.toFixed(1) + ', ' +
                        x2.toFixed(1) + ' ' + y2.toFixed(1);
                    midX = (x1 + x2) / 2;
                    midY = (y1 + y2) / 2;
                } else {
                    var archY = 12 + archIdx * 24;
                    archIdx++;
                    x1 = (aCard.left + aCard.right) / 2;
                    y1 = aCard.top;
                    x2 = (bCard.left + bCard.right) / 2;
                    y2 = bCard.top;
                    pathD = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
                        ' L ' + x1.toFixed(1) + ' ' + archY.toFixed(1) +
                        ' L ' + x2.toFixed(1) + ' ' + archY.toFixed(1) +
                        ' L ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
                    midX = (x1 + x2) / 2;
                    midY = archY;
                    nudgeAxis = 'x';
                }
            } else if (sameCol) {
                var leftIsUpper = leftCard.row < rightCard.row;
                var upperCard = leftIsUpper ? leftCard : rightCard;
                var lowerCard = leftIsUpper ? rightCard : leftCard;
                var upperCol = leftIsUpper ? jn.leftCol : jn.rightCol;
                var lowerCol = leftIsUpper ? jn.rightCol : jn.leftCol;

                if (jType === 'INNER') {
                    pillLabel = 'INNER';
                } else if (jType === 'LEFT') {
                    pillLabel = leftIsUpper ? 'LEFT ↓' : 'LEFT ↑';
                } else {
                    pillLabel = leftIsUpper ? 'RIGHT ↑' : 'RIGHT ↓';
                }

                if (lowerCard.row - upperCard.row === 1) {
                    x1 = (upperCard.left + upperCard.right) / 2;
                    y1 = upperCard.bottom;
                    x2 = (lowerCard.left + lowerCard.right) / 2;
                    y2 = lowerCard.top;
                    var dy = Math.max(14, (y2 - y1) * 0.45);
                    pathD = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
                        ' C ' + x1.toFixed(1) + ' ' + (y1 + dy).toFixed(1) + ', ' +
                        x2.toFixed(1) + ' ' + (y2 - dy).toFixed(1) + ', ' +
                        x2.toFixed(1) + ' ' + y2.toFixed(1);
                    midX = (x1 + x2) / 2;
                    midY = (y1 + y2) / 2;
                    nudgeAxis = 'x';
                } else {
                    var isCol0 = upperCard.col === 0;
                    x1 = isCol0 ? upperCard.right : upperCard.left;
                    y1 = getFieldAnchorY(upperCard, upperCol);
                    x2 = isCol0 ? lowerCard.right : lowerCard.left;
                    y2 = getFieldAnchorY(lowerCard, lowerCol);
                    var chanX = gutterX;
                    var stepIn = isCol0 ? 1 : -1;
                    var rr = Math.min(12, Math.max(4, Math.abs(chanX - x1) - 4), Math.max(4, Math.abs(chanX - x2) - 4));
                    pathD = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
                        ' L ' + (chanX - stepIn * rr).toFixed(1) + ' ' + y1.toFixed(1) +
                        ' Q ' + chanX.toFixed(1) + ' ' + y1.toFixed(1) + ', ' + chanX.toFixed(1) + ' ' + (y1 + rr).toFixed(1) +
                        ' L ' + chanX.toFixed(1) + ' ' + (y2 - rr).toFixed(1) +
                        ' Q ' + chanX.toFixed(1) + ' ' + y2.toFixed(1) + ', ' + (chanX - stepIn * rr).toFixed(1) + ' ' + y2.toFixed(1) +
                        ' L ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
                    var rgY = getRowGutterY(upperCard.row);
                    midX = chanX;
                    midY = rgY !== null ? rgY : ((y1 + y2) / 2);
                }
            } else {
                // Cross-row diagonal join: route cleanly through the central vertical & horizontal gutters
                var diagLeftIsLeft = leftCard.col < rightCard.col;
                var dLeftCard = diagLeftIsLeft ? leftCard : rightCard;
                var dRightCard = diagLeftIsLeft ? rightCard : leftCard;
                var dLeftCol = diagLeftIsLeft ? jn.leftCol : jn.rightCol;
                var dRightCol = diagLeftIsLeft ? jn.rightCol : jn.leftCol;

                if (jType === 'INNER') {
                    pillLabel = 'INNER';
                } else if (jType === 'LEFT') {
                    pillLabel = diagLeftIsLeft ? 'LEFT →' : '← LEFT';
                } else {
                    pillLabel = diagLeftIsLeft ? '← RIGHT' : 'RIGHT →';
                }

                x1 = dLeftCard.right;
                y1 = getFieldAnchorY(dLeftCard, dLeftCol);
                x2 = dRightCard.left;
                y2 = getFieldAnchorY(dRightCard, dRightCol);

                var cx = gutterX;
                if (diagIdx > 0 && isFinite(col1LeftMin) && col1LeftMin - col0RightMax > 56) {
                    var offsetStep = (diagIdx % 2 === 1 ? 1 : -1) * Math.ceil(diagIdx / 2) * 8;
                    cx = Math.max(col0RightMax + 24, Math.min(col1LeftMin - 24, gutterX + offsetStep));
                }
                diagIdx++;

                var dirY = y2 >= y1 ? 1 : -1;
                var rad = Math.min(
                    12,
                    Math.max(4, cx - x1 - 4),
                    Math.max(4, x2 - cx - 4),
                    Math.max(4, Math.abs(y2 - y1) / 2)
                );
                pathD = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
                    ' L ' + (cx - rad).toFixed(1) + ' ' + y1.toFixed(1) +
                    ' Q ' + cx.toFixed(1) + ' ' + y1.toFixed(1) + ', ' + cx.toFixed(1) + ' ' + (y1 + dirY * rad).toFixed(1) +
                    ' L ' + cx.toFixed(1) + ' ' + (y2 - dirY * rad).toFixed(1) +
                    ' Q ' + cx.toFixed(1) + ' ' + y2.toFixed(1) + ', ' + (cx + rad).toFixed(1) + ' ' + y2.toFixed(1) +
                    ' L ' + x2.toFixed(1) + ' ' + y2.toFixed(1);

                var topRowIdx = Math.min(dLeftCard.row, dRightCard.row);
                var horizGutterY = getRowGutterY(topRowIdx);
                var segMinY = Math.min(y1, y2) + rad + 10;
                var segMaxY = Math.max(y1, y2) - rad - 10;
                midX = cx;
                if (horizGutterY !== null && segMaxY >= segMinY) {
                    midY = Math.max(segMinY, Math.min(segMaxY, horizGutterY));
                } else {
                    midY = (y1 + y2) / 2;
                }
            }

            var isMob = isMobileViewport();
            var pillH = isMob ? 20 : 16;
            var pillW = isMob
                ? Math.max(46, pillLabel.length * 6.5 + 14)
                : Math.max(38, pillLabel.length * 5.8 + 10);
            var pillRx = isMob ? 10 : 8;

            if (pillHitsObstacle(midX, midY, pillW, pillH)) {
                var offsets = [20, -20, 38, -38, 56, -56];
                for (var oi = 0; oi < offsets.length; oi++) {
                    var candX = nudgeAxis === 'x' ? (midX + offsets[oi]) : midX;
                    var candY = nudgeAxis === 'y' ? (midY + offsets[oi]) : midY;
                    if (!pillHitsObstacle(candX, candY, pillW, pillH)) {
                        midX = candX;
                        midY = candY;
                        break;
                    }
                }
            }

            placedPills.push({
                x1: midX - pillW / 2 - 2,
                y1: midY - pillH / 2 - 2,
                x2: midX + pillW / 2 + 2,
                y2: midY + pillH / 2 + 2,
            });

            var hitPadW = isMob ? Math.min(pillW + 8, 52) : pillW;
            var hitPadH = isMob ? 34 : pillH;
            var cls = 'qbe-join-group is-' + jType.toLowerCase() + (j === activeJoinEditIdx ? ' is-selected' : '');
            var groupMarkup =
                '<g class="' + cls + '" data-join-idx="' + j + '" tabindex="0" role="button" aria-label="' + escHtml(tooltip) + '">' +
                '<title>' + escHtml(tooltip) + '</title>' +
                '<path class="qbe-join-hit" d="' + pathD + '"/>' +
                '<path class="qbe-join-path" d="' + pathD + '"/>' +
                '<circle class="qbe-join-dot" cx="' + x1.toFixed(1) + '" cy="' + y1.toFixed(1) + '" r="3"/>' +
                '<circle class="qbe-join-dot" cx="' + x2.toFixed(1) + '" cy="' + y2.toFixed(1) + '" r="3"/>' +
                '<rect class="qbe-join-pill-hit" x="' + (midX - hitPadW / 2).toFixed(1) + '" y="' + (midY - hitPadH / 2).toFixed(1) + '" width="' + hitPadW.toFixed(1) + '" height="' + hitPadH + '" rx="10" fill="transparent"/>' +
                '<rect class="qbe-join-pill-rect" x="' + (midX - pillW / 2).toFixed(1) + '" y="' + (midY - pillH / 2).toFixed(1) + '" width="' + pillW.toFixed(1) + '" height="' + pillH + '" rx="' + pillRx + '"/>' +
                '<text class="qbe-join-pill-text" x="' + midX.toFixed(1) + '" y="' + (midY + 0.5).toFixed(1) + '" text-anchor="middle" dominant-baseline="central">' + escHtml(pillLabel) + '</text>' +
                '</g>';

            if (isDiagonal) {
                diagParts.push(groupMarkup);
            } else {
                directParts.push(groupMarkup);
            }
        }

        svg.innerHTML = diagParts.concat(directParts).join('');
        updateCanvasScrollHint();
    }

    function buildFieldSelectHtml(col, colIdx) {
        var currentVal = col.table && col.field ? (col.table + '.' + col.field) : '';
        var parts = ['<option value="">— оберіть поле —</option>'];

        for (var i = 0; i < qbeState.tables.length; i++) {
            var t = qbeState.tables[i];
            var sc = getTableSchema(t.table);
            if (!sc) continue;
            parts.push('<optgroup label="' + escHtml(t.alias) + '">');
            var starVal = t.alias + '.*';
            parts.push('<option value="' + escHtml(starVal) + '"' + (currentVal === starVal ? ' selected' : '') + '>' + escHtml(t.alias + '.*') + '</option>');
            for (var c = 0; c < sc.columns.length; c++) {
                var val = t.alias + '.' + sc.columns[c].name;
                parts.push('<option value="' + escHtml(val) + '"' + (currentVal === val ? ' selected' : '') + '>' + escHtml(sc.columns[c].name) + '</option>');
            }
            parts.push('</optgroup>');
        }

        parts.push('<option value="__custom__">Власний вираз…</option>');
        return '<select class="qbe-grid-select" data-col-idx="' + colIdx + '" data-col-prop="fieldSelect" aria-label="Поле стовпця ' + (colIdx + 1) + '">' + parts.join('') + '</select>';
    }

    function renderGrid() {
        if (!elGridScroll) return;
        var cols = qbeState.columns;
        var showTotals = !!qbeState.totalsEnabled;
        var showOr = !!qbeState.showOrRow || cols.some(function (c) { return !!c.orCriteria; });

        var totalOptions = [
            { val: 'GROUP BY', label: 'Групування' },
            { val: 'COUNT', label: 'Count' },
            { val: 'SUM', label: 'Sum' },
            { val: 'AVG', label: 'Avg' },
            { val: 'MIN', label: 'Min' },
            { val: 'MAX', label: 'Max' },
            { val: 'EXPRESSION', label: 'Вираз' },
            { val: 'WHERE', label: 'Умова' },
        ];

        if (isMobileViewport()) {
            var cards = [];
            for (var m = 0; m < cols.length; m++) {
                var mc = cols[m];
                var mReorder = cols.length > 1
                    ? ('<button type="button" class="qbe-col-act-btn" data-col-move="' + m + '" data-dir="-1" title="Перемістити вище" aria-label="Перемістити поле #' + (m + 1) + ' вище"' + (m === 0 ? ' disabled' : '') + '>↑</button>' +
                       '<button type="button" class="qbe-col-act-btn" data-col-move="' + m + '" data-dir="1" title="Перемістити нижче" aria-label="Перемістити поле #' + (m + 1) + ' нижче"' + (m === cols.length - 1 ? ' disabled' : '') + '>↓</button>')
                    : '';

                var mFieldCtrl;
                if (mc.isCustom) {
                    var mDispVal = mc.alias && mc.field.indexOf(':') === -1 ? (mc.alias + ': ' + mc.field) : mc.field;
                    mFieldCtrl =
                        '<div class="qbe-custom-field-wrap">' +
                        '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + m + '" data-col-prop="customField" value="' + escHtml(mDispVal) + '" placeholder="назва: вираз" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Власний вираз стовпця ' + (m + 1) + '">' +
                        '<button type="button" class="qbe-custom-back-btn" data-col-uncustom="' + m + '" title="Повернутися до списку полів">↩</button>' +
                        '</div>';
                } else {
                    mFieldCtrl = buildFieldSelectHtml(mc, m);
                }

                var mTablePill = (!mc.isCustom && mc.table)
                    ? '<span class="qbe-mobile-table-pill" title="' + escHtml(mc.table) + '">' + escHtml(mc.table) + '</span>'
                    : '';
                var mCurSort = String(mc.sort || '').toUpperCase();
                var mSortFieldHtml =
                    '<div class="qbe-mobile-field-row">' +
                    '<span class="qbe-mobile-field-label">Сортування</span>' +
                    '<select class="qbe-grid-select" data-col-idx="' + m + '" data-col-prop="sort" aria-label="Сортування стовпця ' + (m + 1) + '">' +
                    '<option value=""' + (mCurSort === '' ? ' selected' : '') + '>—</option>' +
                    '<option value="ASC"' + (mCurSort === 'ASC' ? ' selected' : '') + '>За зростанням</option>' +
                    '<option value="DESC"' + (mCurSort === 'DESC' ? ' selected' : '') + '>За спаданням</option>' +
                    '</select>' +
                    '</div>';

                var mRow2Html;
                if (showTotals) {
                    var mCurTot = String(mc.total || 'GROUP BY').toUpperCase();
                    var mTotOpts = totalOptions.map(function (o) {
                        return '<option value="' + o.val + '"' + (mCurTot === o.val ? ' selected' : '') + '>' + o.label + '</option>';
                    }).join('');
                    mRow2Html =
                        '<div class="qbe-mobile-field-grid-2">' +
                        '<div class="qbe-mobile-field-row">' +
                        '<span class="qbe-mobile-field-label">Групова операція</span>' +
                        '<select class="qbe-grid-select" data-col-idx="' + m + '" data-col-prop="total" aria-label="Групова операція стовпця ' + (m + 1) + '">' + mTotOpts + '</select>' +
                        '</div>' +
                        mSortFieldHtml +
                        '</div>';
                } else {
                    mRow2Html = mSortFieldHtml;
                }

                var mWhereLocked = showTotals && String(mc.total || '').toUpperCase() === 'WHERE';
                var mChecked = !mWhereLocked && mc.show !== false;
                var mOrRow = '';
                if (showOr) {
                    mOrRow =
                        '<div class="qbe-mobile-field-row">' +
                        '<span class="qbe-mobile-field-label">Або</span>' +
                        '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + m + '" data-col-prop="orCriteria" value="' + escHtml(mc.orCriteria || '') + '" placeholder="Альтернативна умова" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Умова Або стовпця ' + (m + 1) + '">' +
                        '</div>';
                }

                cards.push(
                    '<div class="qbe-mobile-field-card" data-mobile-col-idx="' + m + '">' +
                    '<div class="qbe-mobile-field-head">' +
                    '<span class="qbe-mobile-field-head-left">' +
                    '<span class="qbe-mobile-field-title">Поле #' + (m + 1) + '</span>' +
                    mTablePill +
                    '</span>' +
                    '<span class="qbe-mobile-field-head-right">' +
                    '<label class="qbe-mobile-show-toggle' + (mWhereLocked ? ' is-disabled' : '') + '">' +
                    '<input type="checkbox" class="qbe-show-checkbox" data-col-idx="' + m + '" data-col-prop="show"' + (mChecked ? ' checked' : '') + (mWhereLocked ? ' disabled' : '') + ' aria-label="Вивід стовпця ' + (m + 1) + '">' +
                    '<span>Вивід</span>' +
                    '</label>' +
                    '<span class="qbe-col-actions">' +
                    mReorder +
                    '<button type="button" class="qbe-col-act-btn is-del" data-col-del="' + m + '" title="Видалити поле" aria-label="Видалити поле #' + (m + 1) + '">×</button>' +
                    '</span>' +
                    '</span>' +
                    '</div>' +
                    '<div class="qbe-mobile-field-body">' +
                    '<div class="qbe-mobile-field-row">' +
                    '<span class="qbe-mobile-field-label">Поле</span>' +
                    mFieldCtrl +
                    '</div>' +
                    mRow2Html +
                    '<div class="qbe-mobile-field-row">' +
                    '<span class="qbe-mobile-field-label">Умова відбору</span>' +
                    '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + m + '" data-col-prop="criteria" value="' + escHtml(mc.criteria || '') + '" placeholder="' + escHtml('> 10 або "текст"') + '" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Умова відбору стовпця ' + (m + 1) + '">' +
                    '</div>' +
                    mOrRow +
                    '</div>' +
                    '</div>'
                );
            }

            elGridScroll.innerHTML = '<div class="qbe-mobile-cards">' + cards.join('') + '</div>';
            if (elBtnToggleOr) {
                elBtnToggleOr.textContent = showOr ? '− Сховати «Або»' : '+ Або';
            }
            if (elGridTip) {
                elGridTip.hidden = true;
            }
            return;
        }

        var headCells = ['<th class="qbe-grid-label-col qbe-col-head">Бланк QBE</th>'];
        for (var i = 0; i < cols.length; i++) {
            var reorderHtml = cols.length > 1
                ? ('<button type="button" class="qbe-col-act-btn" data-col-move="' + i + '" data-dir="-1" title="Перемістити ліворуч"' + (i === 0 ? ' disabled' : '') + '>←</button>' +
                   '<button type="button" class="qbe-col-act-btn" data-col-move="' + i + '" data-dir="1" title="Перемістити праворуч"' + (i === cols.length - 1 ? ' disabled' : '') + '>→</button>')
                : '';
            headCells.push(
                '<th class="qbe-grid-col qbe-col-head">' +
                '<div class="qbe-col-head-inner">' +
                '<span class="qbe-col-num">#' + (i + 1) + '</span>' +
                '<span class="qbe-col-actions">' +
                reorderHtml +
                '<button type="button" class="qbe-col-act-btn is-del" data-col-del="' + i + '" title="Видалити стовпець">×</button>' +
                '</span>' +
                '</div>' +
                '</th>'
            );
        }

        var fieldCells = ['<th class="qbe-grid-label-col">Поле</th>'];
        for (var f = 0; f < cols.length; f++) {
            var fc = cols[f];
            if (fc.isCustom) {
                var displayVal = fc.alias && fc.field.indexOf(':') === -1 ? (fc.alias + ': ' + fc.field) : fc.field;
                fieldCells.push(
                    '<td class="qbe-grid-col">' +
                    '<div class="qbe-custom-field-wrap">' +
                    '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + f + '" data-col-prop="customField" value="' + escHtml(displayVal) + '" placeholder="назва: вираз" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Власний вираз стовпця ' + (f + 1) + '">' +
                    '<button type="button" class="qbe-custom-back-btn" data-col-uncustom="' + f + '" title="Повернутися до списку полів">↩</button>' +
                    '</div>' +
                    '</td>'
                );
            } else {
                fieldCells.push('<td class="qbe-grid-col">' + buildFieldSelectHtml(fc, f) + '</td>');
            }
        }

        var tableCells = ['<th class="qbe-grid-label-col">Таблиця</th>'];
        for (var t = 0; t < cols.length; t++) {
            var tblText = cols[t].isCustom ? '—' : (cols[t].table || '—');
            tableCells.push('<td class="qbe-grid-col qbe-grid-table-cell" title="' + escHtml(tblText) + '">' + escHtml(tblText) + '</td>');
        }

        var totalRowHtml = '';
        if (showTotals) {
            var totCells = ['<th class="qbe-grid-label-col">Групова операція</th>'];
            for (var g = 0; g < cols.length; g++) {
                var curTot = String(cols[g].total || 'GROUP BY').toUpperCase();
                var opts = totalOptions.map(function (o) {
                    return '<option value="' + o.val + '"' + (curTot === o.val ? ' selected' : '') + '>' + o.label + '</option>';
                }).join('');
                totCells.push(
                    '<td class="qbe-grid-col">' +
                    '<select class="qbe-grid-select" data-col-idx="' + g + '" data-col-prop="total" aria-label="Групова операція стовпця ' + (g + 1) + '">' + opts + '</select>' +
                    '</td>'
                );
            }
            totalRowHtml = '<tr>' + totCells.join('') + '</tr>';
        }

        var sortCells = ['<th class="qbe-grid-label-col">Сортування</th>'];
        for (var s = 0; s < cols.length; s++) {
            var curSort = String(cols[s].sort || '').toUpperCase();
            sortCells.push(
                '<td class="qbe-grid-col">' +
                '<select class="qbe-grid-select" data-col-idx="' + s + '" data-col-prop="sort" aria-label="Сортування стовпця ' + (s + 1) + '">' +
                '<option value=""' + (curSort === '' ? ' selected' : '') + '>—</option>' +
                '<option value="ASC"' + (curSort === 'ASC' ? ' selected' : '') + '>За зростанням</option>' +
                '<option value="DESC"' + (curSort === 'DESC' ? ' selected' : '') + '>За спаданням</option>' +
                '</select>' +
                '</td>'
            );
        }

        var showCells = ['<th class="qbe-grid-label-col">Вивід</th>'];
        for (var v = 0; v < cols.length; v++) {
            var isWhereLocked = showTotals && String(cols[v].total || '').toUpperCase() === 'WHERE';
            var checked = !isWhereLocked && cols[v].show !== false;
            showCells.push(
                '<td class="qbe-grid-col qbe-grid-show-cell">' +
                '<input type="checkbox" class="qbe-show-checkbox" data-col-idx="' + v + '" data-col-prop="show"' +
                (checked ? ' checked' : '') + (isWhereLocked ? ' disabled' : '') +
                ' aria-label="Вивід стовпця ' + (v + 1) + '">' +
                '</td>'
            );
        }

        var critCells = ['<th class="qbe-grid-label-col">Умова відбору</th>'];
        for (var k = 0; k < cols.length; k++) {
            var critPh = k === 0 ? ' placeholder="' + escHtml('> 10 або "текст"') + '"' : '';
            critCells.push(
                '<td class="qbe-grid-col">' +
                '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + k + '" data-col-prop="criteria" value="' + escHtml(cols[k].criteria || '') + '"' + critPh + ' autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Умова відбору стовпця ' + (k + 1) + '">' +
                '</td>'
            );
        }

        var orRowHtml = '';
        if (showOr) {
            var orCells = ['<th class="qbe-grid-label-col">Або</th>'];
            for (var o = 0; o < cols.length; o++) {
                var orPh = o === 0 ? ' placeholder="Альтернативна умова"' : '';
                orCells.push(
                    '<td class="qbe-grid-col">' +
                    '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + o + '" data-col-prop="orCriteria" value="' + escHtml(cols[o].orCriteria || '') + '"' + orPh + ' autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Умова Або стовпця ' + (o + 1) + '">' +
                    '</td>'
                );
            }
            orRowHtml = '<tr>' + orCells.join('') + '</tr>';
        }

        elGridScroll.innerHTML =
            '<table class="qbe-grid-table">' +
            '<thead><tr>' + headCells.join('') + '</tr></thead>' +
            '<tbody>' +
            '<tr>' + fieldCells.join('') + '</tr>' +
            '<tr>' + tableCells.join('') + '</tr>' +
            totalRowHtml +
            '<tr>' + sortCells.join('') + '</tr>' +
            '<tr>' + showCells.join('') + '</tr>' +
            '<tr>' + critCells.join('') + '</tr>' +
            orRowHtml +
            '</tbody>' +
            '</table>';

        if (elBtnToggleOr) {
            elBtnToggleOr.textContent = showOr ? '− Сховати рядок «Або»' : '+ Або';
        }
        if (elGridTip) {
            elGridTip.hidden = qbeState.tables.length === 0;
        }
    }

    function updateQbeSqlPreview() {
        if (!elQbeSqlPreviewCode) return;
        var compiled = compileQbeToSql(qbeState);
        if (compiled.error) {
            elQbeSqlPreviewCode.textContent = '-- ' + compiled.error;
        } else {
            elQbeSqlPreviewCode.textContent = compiled.sql;
        }
    }

    function renderCanvasAndSql() {
        renderQbeToolbar();
        renderCanvas();
        updateQbeSqlPreview();
    }

    function renderGridAndSql() {
        renderQbeToolbar();
        renderGrid();
        updateQbeSqlPreview();
    }

    function renderDesignerAll() {
        renderQbeToolbar();
        renderCanvas();
        renderGrid();
        updateQbeSqlPreview();
    }

    /* =============================================
       7. Shared Feedback, AI Handoff & Execution
       ============================================= */

    function buildCurrentAiPrompt() {
        if (!currentAiContext) return '';
        if (currentAiContext.mode === 'qbe') {
            return composeQbeAiPrompt(currentAiContext);
        }
        return composeSqlAiPrompt(
            currentAiContext.db || getActiveDb(),
            currentAiContext.task || getActiveTask(),
            currentAiContext.sql,
            currentAiContext.errorText
        );
    }

    function buildAiHandoffHtml() {
        if (!window.ItolympAiHandoff || typeof window.ItolympAiHandoff.renderHtml !== 'function') {
            return '';
        }
        return (
            '<div class="sql-feedback-actions">' +
            window.ItolympAiHandoff.renderHtml({
                id: 'sql-ai-dropdown',
                triggerId: 'sql-ai-trigger',
                label: 'Розібрати помилку з ШІ',
                align: 'left',
            }) +
            '</div>'
        );
    }

    function clearFeedback() {
        if (window.ItolympAiHandoff && typeof window.ItolympAiHandoff.closeAll === 'function') {
            window.ItolympAiHandoff.closeAll();
        }
        currentAiContext = null;
        elFeedback.hidden = true;
        elFeedback.className = 'sql-feedback';
        elFeedback.innerHTML = '';
    }

    function showFeedback(type, heading, bodyHtml, aiContext) {
        if (window.ItolympAiHandoff && typeof window.ItolympAiHandoff.closeAll === 'function') {
            window.ItolympAiHandoff.closeAll();
        }
        currentAiContext = aiContext || null;
        elFeedback.hidden = false;
        elFeedback.className = 'sql-feedback is-' + type;
        elFeedback.innerHTML =
            '<div class="sql-feedback-title">' + escHtml(heading) + '</div>' +
            (bodyHtml ? '<div class="sql-feedback-body">' + bodyHtml + '</div>' : '') +
            (currentAiContext ? buildAiHandoffHtml() : '');
    }

    function renderQueryResults(resultSets, elapsedMs) {
        elResultsCard.hidden = false;
        if (!resultSets || !resultSets.length) {
            elResultsMeta.textContent = 'Виконано за ' + elapsedMs.toFixed(1) + ' мс';
            elResultsWrap.innerHTML = '<div class="sql-empty-result">Запит виконано — 0 рядків.</div>';
            return;
        }
        var last = resultSets[resultSets.length - 1];
        elResultsMeta.textContent =
            'Рядків: ' + last.values.length + ' · Стовпців: ' + last.columns.length + ' · ' + elapsedMs.toFixed(1) + ' мс';
        elResultsWrap.innerHTML = renderTableHtml(last.columns, last.values, 200);
    }

    function trackSqlEvent(eventName, extra) {
        if (typeof window.itolympTrack !== 'function') return;
        var db = getActiveDb();
        var task = getActiveTask();
        var payload = {
            db_id: db ? String(db.id || '') : '',
            task_id: task ? String(task.id || '') : '',
            mode: activeMode || 'sql',
        };
        if (extra) {
            for (var k in extra) {
                if (Object.prototype.hasOwnProperty.call(extra, k)) {
                    payload[k] = extra[k];
                }
            }
        }
        window.itolympTrack(eventName, payload);
    }

    function handleTaskPassed(task, expectedRowCount, elapsedMs, mode) {
        var wasAlreadySolved = !!solvedMap[task.id];
        solvedMap[task.id] = true;
        saveJson(STORAGE_SOLVED_KEY, solvedMap);
        trackSqlEvent('sql_task_solved', {
            mode: mode || activeMode || 'sql',
            first_time: !wasAlreadySolved,
        });
        renderProgress();
        renderDbTabs();
        renderTaskList();
        renderMobileTaskbar();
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
            'Ваш запит повернув усі ' + expectedRowCount + ' очікуваних рядків за ' + elapsedMs.toFixed(1) + ' мс.' + nextBtnHtml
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
    }

    function executeQbeQuery(shouldCheck) {
        if (!dbInstance) return;
        var action = shouldCheck ? 'check' : 'run';
        var compiled = compileQbeToSql(qbeState);
        if (compiled.error) {
            trackSqlEvent('sql_query_run', { mode: 'qbe', action: action, status: 'error' });
            var compHeading = qbeState.tables.length === 0 ? 'Бланк запиту ще не заповнено' : 'Помилка налаштування бланка';
            var compAiCtx = qbeState.tables.length > 0
                ? {
                    mode: 'qbe',
                    db: getActiveDb(),
                    task: getActiveTask(),
                    state: cloneState(qbeState),
                    sql: '',
                    errorHeading: compHeading,
                    errorDetail: String(compiled.error),
                }
                : null;
            showFeedback('warn', compHeading, escHtml(compiled.error), compAiCtx);
            return;
        }

        saveQbeDraft(false);
        updateQbeSqlPreview();

        var t0 = performance.now();
        var userResults;
        try {
            userResults = dbInstance.exec(compiled.sql);
        } catch (err) {
            trackSqlEvent('sql_query_run', { mode: 'qbe', action: action, status: 'error' });
            var execHeading = 'Помилка виконання запиту';
            var execMsg = err && err.message ? String(err.message) : String(err);
            showFeedback('error', execHeading, '<code>' + escHtml(execMsg) + '</code>', {
                mode: 'qbe',
                db: getActiveDb(),
                task: getActiveTask(),
                state: cloneState(qbeState),
                sql: compiled.sql,
                errorHeading: execHeading,
                errorDetail: execMsg,
            });
            return;
        }
        var elapsed = performance.now() - t0;
        renderQueryResults(userResults, elapsed);

        if (!shouldCheck) {
            trackSqlEvent('sql_query_run', { mode: 'qbe', action: 'run', status: 'ok' });
            clearFeedback();
            return;
        }

        var task = getActiveTask();
        var refResults;
        try {
            refResults = refDbInstance.exec(task.solution_sql);
        } catch (refErr) {
            showFeedback('error', 'Помилка еталонного запиту', escHtml(refErr.message || String(refErr)));
            return;
        }

        var actual = userResults.length ? userResults[userResults.length - 1] : null;
        var expected = refResults[refResults.length - 1];
        var verdict = compareResults(actual, expected, !!task.order_sensitive, 'qbe');

        if (verdict.ok) {
            trackSqlEvent('sql_query_run', { mode: 'qbe', action: 'check', status: 'passed' });
            handleTaskPassed(task, expected.values.length, elapsed, 'qbe');
        } else {
            trackSqlEvent('sql_query_run', { mode: 'qbe', action: 'check', status: 'failed' });
            showFeedback('warn', verdict.heading, verdict.body, {
                mode: 'qbe',
                db: getActiveDb(),
                task: getActiveTask(),
                state: cloneState(qbeState),
                sql: compiled.sql,
                errorHeading: verdict.heading,
                errorDetail: extractPlainFeedbackText(verdict.body),
            });
        }
    }

    function executeUserSql(shouldCheck) {
        if (!dbInstance) return;
        var action = shouldCheck ? 'check' : 'run';
        var sql = elEditor.value.trim();
        if (!sql) {
            showFeedback('error', 'Редактор порожній', 'Введіть SQL-запит перед запуском.');
            return;
        }

        saveSqlDraft(false);

        var t0 = performance.now();
        var userResults;
        try {
            userResults = dbInstance.exec(sql);
        } catch (err) {
            trackSqlEvent('sql_query_run', { mode: 'sql', action: action, status: 'error' });
            var errMsg = err.message || String(err);
            showFeedback(
                'error',
                'Помилка SQLite у вашому запиті',
                '<code>' + escHtml(errMsg) + '</code>',
                {
                    mode: 'sql',
                    db: getActiveDb(),
                    task: getActiveTask(),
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
            trackSqlEvent('sql_query_run', { mode: 'sql', action: 'run', status: 'ok' });
            clearFeedback();
            return;
        }

        var task = getActiveTask();
        var refResults;
        try {
            refResults = refDbInstance.exec(task.solution_sql);
        } catch (refErr) {
            showFeedback('error', 'Помилка еталонного запиту', escHtml(refErr.message || String(refErr)));
            return;
        }

        var actual = userResults.length ? userResults[userResults.length - 1] : null;
        var expected = refResults[refResults.length - 1];
        var verdict = compareResults(actual, expected, !!task.order_sensitive, 'sql');

        if (verdict.ok) {
            trackSqlEvent('sql_query_run', { mode: 'sql', action: 'check', status: 'passed' });
            handleTaskPassed(task, expected.values.length, elapsed, 'sql');
        } else {
            trackSqlEvent('sql_query_run', { mode: 'sql', action: 'check', status: 'failed' });
            showFeedback('warn', verdict.heading, verdict.body, {
                mode: 'sql',
                db: getActiveDb(),
                task: getActiveTask(),
                sql: sql,
                errorText: verdict.aiSummary || verdict.heading,
            });
        }
    }

    function insertTextAtCursor(text, cursorBack, smartSpace) {
        var start = typeof elEditor.selectionStart === 'number' ? elEditor.selectionStart : elEditor.value.length;
        var end = typeof elEditor.selectionEnd === 'number' ? elEditor.selectionEnd : elEditor.value.length;
        var val = elEditor.value;
        var prefix = '';
        if (smartSpace && start > 0) {
            var prevChar = val.charAt(start - 1);
            if (prevChar && !/[\s(\n]/.test(prevChar) && text.charAt(0) !== ' ') {
                prefix = ' ';
            }
        }
        var inserted = prefix + text;
        elEditor.value = val.slice(0, start) + inserted + val.slice(end);
        var back = Math.max(0, parseInt(cursorBack, 10) || 0);
        var nextPos = Math.max(0, start + inserted.length - back);
        elEditor.selectionStart = elEditor.selectionEnd = nextPos;
        saveSqlDraft(true);
        elEditor.focus();
    }

    function handleSchemaInsert(text, kind, tableName) {
        if (activeMode === 'qbe') {
            if (kind === 'table') {
                addTableToCanvas(tableName || text);
                return;
            }
            if (kind === 'col' && tableName) {
                var existing = null;
                for (var i = 0; i < qbeState.tables.length; i++) {
                    if (qbeState.tables[i].table === tableName) {
                        existing = qbeState.tables[i].alias;
                        break;
                    }
                }
                var alias = existing || addTableToCanvas(tableName);
                if (alias) {
                    addFieldFromCard(alias, text);
                }
                return;
            }
        }
        insertTextAtCursor(text);
    }

    /* =============================================
       8. Shared Interactive ER Schema & Tables View
       ============================================= */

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
                    '<button type="button" class="sql-col-insert" data-insert="' + escHtml(c.name) + '" data-insert-kind="col" data-insert-table="' + escHtml(tbl.table) + '" title="Додати стовпець ' + escHtml(c.name) + '">' + escHtml(c.name) + '</button>' +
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
                '<button type="button" class="sql-table-insert" data-insert="' + escHtml(tbl.table) + '" data-insert-kind="table" data-insert-table="' + escHtml(tbl.table) + '" title="Додати таблицю ' + escHtml(tbl.table) + '">' + escHtml(tbl.table) + '</button>' +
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

    function clearSvgHoverState(svgEl) {
        if (!svgEl) return;
        svgEl.classList.remove('has-hover');
        var actives = svgEl.querySelectorAll('.is-hovered, .is-related, .is-highlighted');
        for (var i = 0; i < actives.length; i++) {
            actives[i].classList.remove('is-hovered', 'is-related', 'is-highlighted');
        }
    }

    function highlightTableInSvg(svgEl, tableName) {
        if (!svgEl || !tableName) return;
        clearSvgHoverState(svgEl);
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
    }

    function highlightEdgeInSvg(svgEl, edgeEl) {
        if (!svgEl || !edgeEl) return;
        clearSvgHoverState(svgEl);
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

        var isQbe = activeMode === 'qbe';
        var colChips = tblMeta.columns.map(function (c) {
            var title = isQbe
                ? ('Додати стовпець ' + tblMeta.table + '.' + c.name + ' у конструктор')
                : ('Вставити стовпець ' + c.name + ' в SQL-редактор');
            return (
                '<button type="button" class="sql-col-insert" data-er-insert="' + escHtml(c.name) + '" data-er-kind="col" data-er-table="' + escHtml(tblMeta.table) + '" title="' + escHtml(title) + '">' +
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

        var insertTableLabel = isQbe ? '+ Додати на схему' : '+ Вставити назву';
        var colsLabel = isQbe ? 'Стовпці (клік додає у бланк):' : 'Стовпці (клік вставляє):';

        return (
            '<div class="sql-er-preview-head">' +
            '<div class="sql-er-preview-title-wrap">' +
            '<span class="sql-er-preview-badge">Прев\'ю · 5 рядків</span>' +
            '<code class="sql-er-preview-name">' + escHtml(tblMeta.table) + '</code>' +
            '<span class="sql-table-rows">усього ' + tblMeta.rows + ' рядк.</span>' +
            '<span class="sql-er-preview-desc">' + escHtml(tblMeta.description) + '</span>' +
            '</div>' +
            '<div class="sql-er-preview-actions">' +
            '<button type="button" class="sql-preview-btn" data-er-insert="' + escHtml(tblMeta.table) + '" data-er-kind="table" data-er-table="' + escHtml(tblMeta.table) + '">' + insertTableLabel + '</button>' +
            '<button type="button" class="sql-er-preview-close" data-er-preview-close aria-label="Закрити прев\'ю таблиці">× Закрити</button>' +
            '</div>' +
            '</div>' +
            '<div class="sql-er-preview-cols">' +
            '<span class="sql-er-preview-cols-label">' + colsLabel + '</span>' +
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
    }

    function selectErTable(tableName) {
        if (!tableName) return;
        selectedErTable = selectedErTable === tableName ? null : tableName;
        renderErTablePreviews();
    }

    function bindErViewportInteractions(viewportEl) {
        if (!viewportEl || viewportEl.getAttribute('data-er-bound') === '1') return;
        viewportEl.setAttribute('data-er-bound', '1');

        var dragState = {
            active: false,
            moved: false,
            startX: 0,
            startY: 0,
            scrollLeft: 0,
            scrollTop: 0,
            suppressClickUntil: 0,
        };

        viewportEl.addEventListener('mousedown', function (e) {
            if (e.button !== 0) return;
            dragState.active = true;
            dragState.moved = false;
            dragState.startX = e.clientX;
            dragState.startY = e.clientY;
            dragState.scrollLeft = viewportEl.scrollLeft;
            dragState.scrollTop = viewportEl.scrollTop;
        });

        window.addEventListener('mousemove', function (e) {
            if (!dragState.active) return;
            var dx = e.clientX - dragState.startX;
            var dy = e.clientY - dragState.startY;
            if (!dragState.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
                dragState.moved = true;
                viewportEl.classList.add('is-dragging');
            }
            if (dragState.moved) {
                viewportEl.scrollLeft = dragState.scrollLeft - dx;
                viewportEl.scrollTop = dragState.scrollTop - dy;
            }
        });

        window.addEventListener('mouseup', function () {
            if (!dragState.active) return;
            dragState.active = false;
            viewportEl.classList.remove('is-dragging');
            if (dragState.moved) {
                dragState.suppressClickUntil = Date.now() + 180;
            }
            dragState.moved = false;
        });

        viewportEl.addEventListener('mouseover', function (e) {
            if (dragState.moved) return;
            var svgEl = viewportEl.querySelector('.sql-er-svg');
            if (!svgEl) return;
            var tblEl = e.target.closest('.er-table');
            if (tblEl) {
                highlightTableInSvg(svgEl, tblEl.getAttribute('data-table'));
                return;
            }
            var edgeEl = e.target.closest('.er-edge');
            if (edgeEl) {
                highlightEdgeInSvg(svgEl, edgeEl);
                return;
            }
            if (e.target === svgEl || e.target === viewportEl) {
                clearSvgHoverState(svgEl);
            }
        });

        viewportEl.addEventListener('mouseleave', function () {
            var svgEl = viewportEl.querySelector('.sql-er-svg');
            clearSvgHoverState(svgEl);
        });

        viewportEl.addEventListener('focusin', function (e) {
            var svgEl = viewportEl.querySelector('.sql-er-svg');
            var tblEl = e.target.closest('.er-table');
            if (svgEl && tblEl) {
                highlightTableInSvg(svgEl, tblEl.getAttribute('data-table'));
            }
        });

        viewportEl.addEventListener('focusout', function (e) {
            if (!viewportEl.contains(e.relatedTarget)) {
                var svgEl = viewportEl.querySelector('.sql-er-svg');
                clearSvgHoverState(svgEl);
            }
        });

        viewportEl.addEventListener('click', function (e) {
            if (Date.now() < dragState.suppressClickUntil) return;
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
                var kind = insertBtn.getAttribute('data-er-kind') || '';
                var tbl = insertBtn.getAttribute('data-er-table') || '';
                if (closeModalOnInsert && isErModalOpen) {
                    closeErModal();
                }
                handleSchemaInsert(text, kind, tbl);
            }
        });
    }

    function clampErZoom(z) {
        return Math.round(Math.max(ER_ZOOM_MIN, Math.min(ER_ZOOM_MAX, z)) * 100) / 100;
    }

    function computeErFitZoom(viewportEl, natW, natH, isModal) {
        if (!natW || !natH) return 1;
        var vpW = viewportEl ? Math.max(0, viewportEl.clientWidth - (isModal ? 36 : 22)) : 0;
        if (vpW <= 0) {
            var winW = typeof window !== 'undefined' ? window.innerWidth : 1140;
            vpW = isModal ? Math.min(1320, Math.max(300, winW - 64)) : Math.min(1088, Math.max(300, winW - 48));
        }
        var fitW = vpW / natW;
        if (isModal) {
            var vpH = viewportEl ? Math.max(0, viewportEl.clientHeight - 36) : 0;
            var fitH = vpH > 140 ? (vpH / natH) : 1;
            var modalFit = Math.min(1, fitW, fitH);
            return clampErZoom(Math.max(modalFit, 0.80));
        }
        var vpMaxH = isMobileViewport() ? 290 : 300;
        if (viewportEl && typeof window !== 'undefined' && window.getComputedStyle) {
            var parsedMaxH = parseFloat(window.getComputedStyle(viewportEl).maxHeight);
            if (!isNaN(parsedMaxH) && parsedMaxH > 100) {
                vpMaxH = parsedMaxH;
            }
        }
        var maxInlineH = Math.max(120, vpMaxH - 16);
        var fitHInline = maxInlineH / natH;
        var rawFit = Math.min(fitW, fitHInline, 1);
        var floored = Math.floor(rawFit * 100) / 100;
        return clampErZoom(floored);
    }

    function updateErZoomButtons(target) {
        var isModal = target === 'modal';
        var z = isModal ? modalErZoom : inlineErZoom;
        var btnOut = isModal ? elErModalZoomOut : elErZoomOut;
        var btnReset = isModal ? elErModalZoomReset : elErZoomReset;
        var btnIn = isModal ? elErModalZoomIn : elErZoomIn;
        if (btnReset) {
            btnReset.textContent = Math.round(z * 100) + '%';
        }
        if (btnOut) {
            btnOut.disabled = z <= ER_ZOOM_MIN + 0.005;
        }
        if (btnIn) {
            btnIn.disabled = z >= ER_ZOOM_MAX - 0.005;
        }
    }

    function applyErZoom(target, zoomOrMode) {
        var isModal = target === 'modal';
        var viewportEl = isModal ? elErModalViewport : elErViewport;
        if (!viewportEl) return;
        var svgEl = viewportEl.querySelector('.sql-er-svg');
        if (!svgEl) return;
        var natW = parseFloat(svgEl.getAttribute('data-natural-w')) || parseFloat(svgEl.getAttribute('width')) || 1000;
        var natH = parseFloat(svgEl.getAttribute('data-natural-h')) || parseFloat(svgEl.getAttribute('height')) || 360;

        var z;
        if (zoomOrMode === 'fit') {
            z = computeErFitZoom(viewportEl, natW, natH, isModal);
            if (isModal) modalErManualZoom = false;
            else inlineErManualZoom = false;
        } else {
            z = clampErZoom(zoomOrMode);
            if (isModal) modalErManualZoom = true;
            else inlineErManualZoom = true;
        }

        if (isModal) modalErZoom = z;
        else inlineErZoom = z;

        svgEl.style.width = Math.floor(natW * z) + 'px';
        svgEl.style.height = Math.floor(natH * z) + 'px';
        updateErZoomButtons(target);
    }

    function stepErZoom(target, delta) {
        var cur = target === 'modal' ? modalErZoom : inlineErZoom;
        applyErZoom(target, cur + delta);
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
            elErViewport.scrollLeft = 0;
            elErViewport.scrollTop = 0;
            applyErZoom('inline', 'fit');
        }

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
        elErModalViewport.scrollLeft = 0;
        elErModalViewport.scrollTop = 0;
        if (elErModalTitle) {
            elErModalTitle.textContent = 'Схема бази даних: ' + db.title;
        }
        if (elErModalCount) {
            elErModalCount.textContent = db.schema.length + ' табл. · ' + (built.layout.relations || []).length + ' зв\'язк.';
        }
        syncSelectedTableMarks();
        if (selectedErTable && elErModalPreview) {
            elErModalPreview.innerHTML = buildErPreviewInnerHtml(selectedErTable);
            elErModalPreview.hidden = false;
        } else if (elErModalPreview) {
            elErModalPreview.hidden = true;
            elErModalPreview.innerHTML = '';
        }
        applyErZoom('modal', 'fit');
        requestAnimationFrame(function () {
            if (isErModalOpen && !modalErManualZoom) {
                applyErZoom('modal', 'fit');
            }
        });
    }

    function openErModal() {
        if (!elErModal) return;
        isErModalOpen = true;
        modalErManualZoom = false;
        elErModal.hidden = false;
        document.body.classList.add('sql-er-modal-open');
        renderErModalContent();
        if (elErModalClose) elErModalClose.focus();
    }

    function closeErModal() {
        if (!elErModal || !isErModalOpen) return;
        isErModalOpen = false;
        elErModal.hidden = true;
        document.body.classList.remove('sql-er-modal-open');
        if (elErFullscreenBtn) elErFullscreenBtn.focus();
    }

    function setSchemaView(view, options) {
        var opts = options || {};
        activeSchemaView = view === 'tables' ? 'tables' : 'diagram';
        if (isSchemaCollapsed && !opts.keepCollapsed) {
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
        var isDiagram = activeSchemaView === 'diagram';
        if (elSchemaViewDiagram) elSchemaViewDiagram.hidden = !isDiagram;
        if (elSchemaViewTables) elSchemaViewTables.hidden = isDiagram;
        if (elErHint) elErHint.hidden = !isDiagram;
        if (elSchemaDiagramTools) elSchemaDiagramTools.hidden = !isDiagram;
        if (elErZoomControls) elErZoomControls.hidden = !isDiagram;
        if (elErFullscreenBtn) elErFullscreenBtn.hidden = !isDiagram;
        if (isDiagram && !isSchemaCollapsed && !inlineErManualZoom) {
            requestAnimationFrame(function () {
                applyErZoom('inline', 'fit');
            });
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
        if (!isSchemaCollapsed && activeSchemaView === 'diagram' && !inlineErManualZoom) {
            requestAnimationFrame(function () {
                applyErZoom('inline', 'fit');
            });
        }
    }

    /* =============================================
       9. Navigation & Event Bindings
       ============================================= */

    function selectDatabase(idx) {
        if (idx < 0 || idx >= databases.length) return;
        activeDbIndex = idx;
        activeTaskIndex = 0;
        openSchemaPreviews = {};
        selectedErTable = null;
        inlineErManualZoom = false;
        modalErManualZoom = false;
        setMobileTaskListOpen(false);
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
        setMobileTaskListOpen(false);
        renderTaskList();
        renderActiveTask();
    }

    // DB selector & Task list
    if (elDbSelect) {
        elDbSelect.addEventListener('change', function () {
            var idx = parseInt(elDbSelect.value, 10);
            if (!isNaN(idx)) {
                selectDatabase(idx);
            }
        });
    }

    elTaskList.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-task-idx]');
        if (!btn) return;
        selectTask(parseInt(btn.getAttribute('data-task-idx'), 10));
    });

    if (elMobileTaskToggle) {
        elMobileTaskToggle.addEventListener('click', function () {
            var currentlyOpen = elTasksPanel && elTasksPanel.classList.contains('is-mobile-open');
            setMobileTaskListOpen(!currentlyOpen);
        });
    }

    if (elMobilePrevTask) {
        elMobilePrevTask.addEventListener('click', function () {
            selectTask(activeTaskIndex - 1);
        });
    }

    if (elMobileNextTask) {
        elMobileNextTask.addEventListener('click', function () {
            selectTask(activeTaskIndex + 1);
        });
    }

    // Mode Switcher
    if (elModeSwitcher) {
        elModeSwitcher.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-mode]');
            if (!btn) return;
            var mode = btn.getAttribute('data-mode');
            if (mode && mode !== activeMode) {
                setMode(mode, { isInit: false });
                trackSqlEvent('sql_mode_switch', { mode: mode });
            }
        });
    }

    if (elNoticeGotoSql) {
        elNoticeGotoSql.addEventListener('click', function () {
            setMode('sql', { isInit: false });
        });
    }

    // Shared ER Schema Panel & Modal events
    elSchemaList.addEventListener('click', function (e) {
        var previewBtn = e.target.closest('[data-preview-table]');
        if (previewBtn) {
            toggleTablePreview(previewBtn.getAttribute('data-preview-table'));
            return;
        }
        var insertBtn = e.target.closest('[data-insert]');
        if (insertBtn) {
            handleSchemaInsert(
                insertBtn.getAttribute('data-insert'),
                insertBtn.getAttribute('data-insert-kind') || '',
                insertBtn.getAttribute('data-insert-table') || ''
            );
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

    if (elBtnResetDb) {
        elBtnResetDb.addEventListener('click', function () {
            openSchemaPreviews = {};
            initDatabaseInstance();
            renderSchemaExplorer();
            renderErTablePreviews();
            showFeedback('info', 'Базу даних скинуто до початкового стану', 'Усі таблиці та записи відновлено з оригінального олімпіадного набору даних.');
        });
    }

    if (elErZoomOut) {
        elErZoomOut.addEventListener('click', function () {
            stepErZoom('inline', -ER_ZOOM_STEP);
        });
    }
    if (elErZoomReset) {
        elErZoomReset.addEventListener('click', function () {
            applyErZoom('inline', 'fit');
        });
    }
    if (elErZoomIn) {
        elErZoomIn.addEventListener('click', function () {
            stepErZoom('inline', ER_ZOOM_STEP);
        });
    }
    if (elErModalZoomOut) {
        elErModalZoomOut.addEventListener('click', function () {
            stepErZoom('modal', -ER_ZOOM_STEP);
        });
    }
    if (elErModalZoomReset) {
        elErModalZoomReset.addEventListener('click', function () {
            applyErZoom('modal', 'fit');
        });
    }
    if (elErModalZoomIn) {
        elErModalZoomIn.addEventListener('click', function () {
            stepErZoom('modal', ER_ZOOM_STEP);
        });
    }

    bindErViewportInteractions(elErViewport);
    bindErViewportInteractions(elErModalViewport);
    bindErPreviewInteractions(elErPreview, false);
    bindErPreviewInteractions(elErModalPreview, true);

    // QBE Designer Toolbar events
    elBtnAddTable.addEventListener('click', function (e) {
        e.stopPropagation();
        var next = !isTableMenuOpen;
        closeAllPopovers();
        isTableMenuOpen = next;
        elTablePopover.hidden = !next;
        elBtnAddTable.setAttribute('aria-expanded', next ? 'true' : 'false');
    });

    elTableMenuList.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-add-table]');
        if (!btn) return;
        addTableToCanvas(btn.getAttribute('data-add-table'));
        closeAllPopovers();
    });

    elBtnAddJoin.addEventListener('click', function (e) {
        e.stopPropagation();
        var next = !isJoinPopoverOpen;
        closeAllPopovers();
        isJoinPopoverOpen = next;
        if (next) renderJoinPopover();
        elJoinPopover.hidden = !next;
        elBtnAddJoin.setAttribute('aria-expanded', next ? 'true' : 'false');
    });

    elJoinPopoverBody.addEventListener('click', function (e) {
        var delBtn = e.target.closest('[data-del-join]');
        if (delBtn) {
            var idx = parseInt(delBtn.getAttribute('data-del-join'), 10);
            if (!isNaN(idx)) {
                qbeState.joins.splice(idx, 1);
                saveQbeDraft(true);
                renderCanvasAndSql();
                renderJoinPopover();
            }
            return;
        }
        if (e.target.closest('[data-create-join]')) {
            var selL = document.getElementById('qbe-new-join-left');
            var selR = document.getElementById('qbe-new-join-right');
            var selT = document.getElementById('qbe-new-join-type');
            if (!selL || !selR || !selT) return;
            var pL = selL.value.split('.');
            var pR = selR.value.split('.');
            if (pL.length === 2 && pR.length === 2 && pL[0] !== pR[0]) {
                if (!hasJoinMatching(pL[0], pL[1], pR[0], pR[1])) {
                    qbeState.joins.push({
                        leftTable: pL[0],
                        leftCol: pL[1],
                        rightTable: pR[0],
                        rightCol: pR[1],
                        type: selT.value,
                    });
                    saveQbeDraft(true);
                    renderCanvasAndSql();
                    renderJoinPopover();
                }
            }
        }
    });

    elBtnTotals.addEventListener('click', function () {
        qbeState.totalsEnabled = !qbeState.totalsEnabled;
        saveQbeDraft(true);
        renderGridAndSql();
    });

    elBtnDistinct.addEventListener('click', function () {
        qbeState.distinct = !qbeState.distinct;
        saveQbeDraft(true);
        renderQbeToolbar();
        updateQbeSqlPreview();
    });

    elLimitInput.addEventListener('input', function () {
        var clean = elLimitInput.value.replace(/[^0-9]/g, '');
        if (elLimitInput.value !== clean) elLimitInput.value = clean;
        qbeState.limit = clean;
        saveQbeDraft(true);
        updateQbeSqlPreview();
    });

    elBtnClear.addEventListener('click', function () {
        qbeState = createEmptyState();
        saveQbeDraft(true);
        clearFeedback();
        elResultsCard.hidden = true;
        renderDesignerAll();
    });

    // QBE Canvas events (click + desktop field-to-field drag-to-join)
    var suppressNextCanvasClick = false;
    var activeJoinDrag = null;

    function getFieldAnchorY(fieldBtn, cardRect, stageRect) {
        var fRect = fieldBtn.getBoundingClientRect();
        var rawY = fRect.top + fRect.height / 2 - stageRect.top;
        var minY = cardRect.top - stageRect.top + 28;
        var maxY = cardRect.bottom - stageRect.top - 8;
        return Math.max(minY, Math.min(maxY, rawY));
    }

    function updateJoinDragPreview(clientX, clientY) {
        if (!activeJoinDrag || !activeJoinDrag.isDragging) return;
        var stage = document.getElementById('qbe-canvas-stage');
        var svg = document.getElementById('qbe-canvas-svg');
        if (!stage || !svg) return;

        var stageW = Math.max(stage.scrollWidth, stage.clientWidth);
        var stageH = Math.max(stage.scrollHeight, stage.clientHeight);
        svg.setAttribute('width', String(stageW));
        svg.setAttribute('height', String(stageH));
        svg.setAttribute('viewBox', '0 0 ' + stageW + ' ' + stageH);

        var stageRect = stage.getBoundingClientRect();
        var srcCard = activeJoinDrag.sourceBtn.closest('.qbe-table-card');
        if (!srcCard) return;
        var srcCardRect = srcCard.getBoundingClientRect();
        var srcCenterX = (srcCardRect.left + srcCardRect.right) / 2 - stageRect.left;

        var targetBtn = activeJoinDrag.hoveredBtn;
        var x2, y2, snapped = false;
        if (targetBtn) {
            var tgtCard = targetBtn.closest('.qbe-table-card');
            if (tgtCard) {
                var tgtCardRect = tgtCard.getBoundingClientRect();
                var tgtCenterX = (tgtCardRect.left + tgtCardRect.right) / 2 - stageRect.left;
                var targetOnRight = tgtCenterX >= srcCenterX;
                x2 = (targetOnRight ? tgtCardRect.left : tgtCardRect.right) - stageRect.left;
                y2 = getFieldAnchorY(targetBtn, tgtCardRect, stageRect);
                snapped = true;
            }
        }
        if (!snapped) {
            x2 = clientX - stageRect.left;
            y2 = clientY - stageRect.top;
        }

        var goRight = x2 >= srcCenterX;
        var x1 = (goRight ? srcCardRect.right : srcCardRect.left) - stageRect.left;
        var y1 = getFieldAnchorY(activeJoinDrag.sourceBtn, srcCardRect, stageRect);

        var dx = Math.abs(x2 - x1);
        var ctrl = Math.max(24, Math.min(84, dx * 0.45));
        var c1x = goRight ? (x1 + ctrl) : (x1 - ctrl);
        var c2x = snapped ? (goRight ? (x2 - ctrl) : (x2 + ctrl)) : (goRight ? (x2 - ctrl * 0.5) : (x2 + ctrl * 0.5));
        var d = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
            ' C ' + c1x.toFixed(1) + ' ' + y1.toFixed(1) + ', ' +
            c2x.toFixed(1) + ' ' + y2.toFixed(1) + ', ' +
            x2.toFixed(1) + ' ' + y2.toFixed(1);

        var prevG = svg.querySelector('#qbe-join-drag-preview');
        if (!prevG) {
            prevG = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            prevG.setAttribute('id', 'qbe-join-drag-preview');
            prevG.setAttribute('class', 'qbe-join-drag-preview');
            svg.appendChild(prevG);
        }
        prevG.innerHTML =
            '<path class="qbe-join-drag-line' + (snapped ? ' is-snapped' : '') + '" d="' + d + '"/>' +
            '<circle class="qbe-join-drag-dot" cx="' + x1.toFixed(1) + '" cy="' + y1.toFixed(1) + '" r="4"/>' +
            '<circle class="qbe-join-drag-dot" cx="' + x2.toFixed(1) + '" cy="' + y2.toFixed(1) + '" r="' + (snapped ? '4.5' : '3.5') + '"/>';
    }

    function pulseJoinIndex(joinIdx) {
        if (joinIdx < 0) return;
        requestAnimationFrame(function () {
            requestAnimationFrame(function () {
                var grp = elCanvasPane.querySelector('[data-join-idx="' + joinIdx + '"]');
                if (!grp) return;
                grp.classList.remove('is-just-created');
                // trigger reflow for repeated pulse
                void grp.getBoundingClientRect();
                grp.classList.add('is-just-created');
            });
        });
    }

    function findJoinIndexMatching(aTable, aCol, bTable, bCol) {
        for (var i = 0; i < qbeState.joins.length; i++) {
            var j = qbeState.joins[i];
            if (
                (j.leftTable === aTable && j.leftCol === aCol && j.rightTable === bTable && j.rightCol === bCol) ||
                (j.leftTable === bTable && j.leftCol === bCol && j.rightTable === aTable && j.rightCol === aCol)
            ) {
                return i;
            }
        }
        return -1;
    }

    function cleanupJoinDrag(wasDragging) {
        if (!activeJoinDrag) return;
        var st = activeJoinDrag;
        activeJoinDrag = null;

        window.removeEventListener('pointermove', onJoinDragMove);
        window.removeEventListener('pointerup', onJoinDragEnd);
        window.removeEventListener('pointercancel', onJoinDragCancel);
        window.removeEventListener('keydown', onJoinDragKeyDown);

        document.body.classList.remove('qbe-is-dragging-join');
        var stage = document.getElementById('qbe-canvas-stage');
        if (stage) stage.classList.remove('is-dragging-join');
        if (st.sourceBtn) st.sourceBtn.classList.remove('is-join-source');
        if (st.hoveredBtn) st.hoveredBtn.classList.remove('is-join-drop-target');

        var prevG = document.getElementById('qbe-join-drag-preview');
        if (prevG && prevG.parentNode) prevG.parentNode.removeChild(prevG);

        if (wasDragging) {
            suppressNextCanvasClick = true;
            setTimeout(function () {
                suppressNextCanvasClick = false;
            }, 0);
        }
    }

    function onJoinDragMove(e) {
        if (!activeJoinDrag) return;
        if (!activeJoinDrag.isDragging) {
            var dist = Math.hypot(e.clientX - activeJoinDrag.startX, e.clientY - activeJoinDrag.startY);
            if (dist < 6) return;
            activeJoinDrag.isDragging = true;
            document.body.classList.add('qbe-is-dragging-join');
            var stage = document.getElementById('qbe-canvas-stage');
            if (stage) stage.classList.add('is-dragging-join');
            activeJoinDrag.sourceBtn.classList.add('is-join-source');
        }
        e.preventDefault();

        var elUnder = document.elementFromPoint(e.clientX, e.clientY);
        var candBtn = elUnder ? elUnder.closest('.qbe-field-row-btn[data-card-field]') : null;
        var validTarget = null;
        if (candBtn) {
            var candAlias = candBtn.getAttribute('data-card-alias');
            var candField = candBtn.getAttribute('data-card-field');
            if (candAlias && candField && candField !== '*' && candAlias !== activeJoinDrag.sourceAlias) {
                validTarget = candBtn;
            }
        }
        if (activeJoinDrag.hoveredBtn !== validTarget) {
            if (activeJoinDrag.hoveredBtn) activeJoinDrag.hoveredBtn.classList.remove('is-join-drop-target');
            activeJoinDrag.hoveredBtn = validTarget;
            if (validTarget) validTarget.classList.add('is-join-drop-target');
        }
        updateJoinDragPreview(e.clientX, e.clientY);
    }

    function onJoinDragEnd() {
        if (!activeJoinDrag) return;
        var st = activeJoinDrag;
        var wasDragging = st.isDragging;
        var targetBtn = st.hoveredBtn;
        cleanupJoinDrag(wasDragging);

        if (!wasDragging || !targetBtn) return;
        var targetAlias = targetBtn.getAttribute('data-card-alias');
        var targetField = targetBtn.getAttribute('data-card-field');
        if (!targetAlias || !targetField || targetField === '*' || targetAlias === st.sourceAlias) return;

        var existingIdx = findJoinIndexMatching(st.sourceAlias, st.sourceField, targetAlias, targetField);
        if (existingIdx !== -1) {
            pulseJoinIndex(existingIdx);
            return;
        }
        qbeState.joins.push({
            leftTable: st.sourceAlias,
            leftCol: st.sourceField,
            rightTable: targetAlias,
            rightCol: targetField,
            type: 'INNER',
        });
        var newIdx = qbeState.joins.length - 1;
        saveQbeDraft(true);
        renderCanvasAndSql();
        if (isJoinPopoverOpen) renderJoinPopover();
        pulseJoinIndex(newIdx);
    }

    function onJoinDragCancel() {
        if (!activeJoinDrag) return;
        cleanupJoinDrag(activeJoinDrag.isDragging);
    }

    function onJoinDragKeyDown(e) {
        if (e.key === 'Escape' && activeJoinDrag) {
            e.preventDefault();
            cleanupJoinDrag(activeJoinDrag.isDragging);
        }
    }

    elCanvasPane.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'touch' || e.button !== 0) return;
        if (qbeState.tables.length < 2) return;
        var fieldBtn = e.target.closest('.qbe-field-row-btn[data-card-field]');
        if (!fieldBtn) return;
        var alias = fieldBtn.getAttribute('data-card-alias');
        var field = fieldBtn.getAttribute('data-card-field');
        if (!alias || !field || field === '*') return;

        activeJoinDrag = {
            sourceBtn: fieldBtn,
            sourceAlias: alias,
            sourceField: field,
            startX: e.clientX,
            startY: e.clientY,
            isDragging: false,
            hoveredBtn: null,
        };
        window.addEventListener('pointermove', onJoinDragMove);
        window.addEventListener('pointerup', onJoinDragEnd);
        window.addEventListener('pointercancel', onJoinDragCancel);
        window.addEventListener('keydown', onJoinDragKeyDown);
    });

    elCanvasPane.addEventListener('click', function (e) {
        if (suppressNextCanvasClick) return;
        var quickBtn = e.target.closest('[data-quick-table]');
        if (quickBtn) {
            addTableToCanvas(quickBtn.getAttribute('data-quick-table'));
            return;
        }
        var remBtn = e.target.closest('[data-remove-table]');
        if (remBtn) {
            removeTableFromCanvas(remBtn.getAttribute('data-remove-table'));
            return;
        }
        var fieldBtn = e.target.closest('[data-card-field]');
        if (fieldBtn) {
            addFieldFromCard(fieldBtn.getAttribute('data-card-alias'), fieldBtn.getAttribute('data-card-field'));
            return;
        }
        var joinGrp = e.target.closest('[data-join-idx]');
        if (joinGrp) {
            e.stopPropagation();
            openJoinEditPopover(parseInt(joinGrp.getAttribute('data-join-idx'), 10), joinGrp);
        }
    });

    elCanvasPane.addEventListener('keydown', function (e) {
        var joinGrp = e.target.closest('[data-join-idx]');
        if (!joinGrp) return;
        var joinIdx = parseInt(joinGrp.getAttribute('data-join-idx'), 10);
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openJoinEditPopover(joinIdx, joinGrp);
        } else if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault();
            deleteJoinAt(joinIdx);
        }
    });

    if (elJoinEditPopover) {
        elJoinEditPopover.addEventListener('click', function (e) {
            e.stopPropagation();
            var closeBtn = e.target.closest('[data-close-join-edit]');
            if (closeBtn) {
                closeJoinEditPopover();
                return;
            }
            var typeBtn = e.target.closest('[data-set-join-type]');
            if (typeBtn && activeJoinEditIdx !== -1) {
                setJoinType(activeJoinEditIdx, typeBtn.getAttribute('data-set-join-type'));
                return;
            }
            var delBtn = e.target.closest('[data-delete-active-join]');
            if (delBtn && activeJoinEditIdx !== -1) {
                deleteJoinAt(activeJoinEditIdx);
            }
        });
    }

    // QBE Grid events
    elGridScroll.addEventListener('click', function (e) {
        var moveBtn = e.target.closest('[data-col-move]');
        if (moveBtn) {
            var idx = parseInt(moveBtn.getAttribute('data-col-move'), 10);
            var dir = parseInt(moveBtn.getAttribute('data-dir'), 10);
            var target = idx + dir;
            if (target >= 0 && target < qbeState.columns.length) {
                var tmp = qbeState.columns[idx];
                qbeState.columns[idx] = qbeState.columns[target];
                qbeState.columns[target] = tmp;
                saveQbeDraft(true);
                renderGridAndSql();
            }
            return;
        }
        var delBtn = e.target.closest('[data-col-del]');
        if (delBtn) {
            var dIdx = parseInt(delBtn.getAttribute('data-col-del'), 10);
            if (!isNaN(dIdx)) {
                qbeState.columns.splice(dIdx, 1);
                if (!qbeState.columns.length) qbeState.columns.push(createEmptyColumn());
                saveQbeDraft(true);
                renderGridAndSql();
            }
            return;
        }
        var uncustomBtn = e.target.closest('[data-col-uncustom]');
        if (uncustomBtn) {
            var uIdx = parseInt(uncustomBtn.getAttribute('data-col-uncustom'), 10);
            if (!isNaN(uIdx) && qbeState.columns[uIdx]) {
                qbeState.columns[uIdx].isCustom = false;
                qbeState.columns[uIdx].table = '';
                qbeState.columns[uIdx].field = '';
                qbeState.columns[uIdx].alias = '';
                saveQbeDraft(true);
                renderGridAndSql();
            }
        }
    });

    if (elBtnAddCol) {
        elBtnAddCol.addEventListener('click', function () {
            qbeState.columns.push(createEmptyColumn());
            saveQbeDraft(true);
            renderGridAndSql();
        });
    }

    elGridScroll.addEventListener('change', function (e) {
        var el = e.target;
        var idxAttr = el.getAttribute('data-col-idx');
        var prop = el.getAttribute('data-col-prop');
        if (idxAttr === null || !prop) return;
        var idx = parseInt(idxAttr, 10);
        var col = qbeState.columns[idx];
        if (!col) return;

        if (prop === 'fieldSelect') {
            var val = el.value;
            if (val === '__custom__') {
                col.isCustom = true;
                col.table = '';
                col.field = '';
                col.alias = '';
                saveQbeDraft(true);
                renderGridAndSql();
                var inp = elGridScroll.querySelector('input[data-col-idx="' + idx + '"][data-col-prop="customField"]');
                if (inp) inp.focus();
                return;
            } else if (!val) {
                col.table = '';
                col.field = '';
                col.alias = '';
            } else {
                var dot = val.indexOf('.');
                col.isCustom = false;
                col.table = val.slice(0, dot);
                col.field = val.slice(dot + 1);
                col.alias = '';
            }
            saveQbeDraft(true);
            renderGridAndSql();
        } else if (prop === 'total') {
            col.total = el.value;
            if (col.total === 'WHERE') {
                col.show = false;
            }
            saveQbeDraft(true);
            renderGridAndSql();
        } else if (prop === 'sort') {
            col.sort = el.value;
            saveQbeDraft(true);
            updateQbeSqlPreview();
        } else if (prop === 'show') {
            col.show = !!el.checked;
            saveQbeDraft(true);
            updateQbeSqlPreview();
        }
    });

    elGridScroll.addEventListener('input', function (e) {
        var el = e.target;
        var idxAttr = el.getAttribute('data-col-idx');
        var prop = el.getAttribute('data-col-prop');
        if (idxAttr === null || !prop) return;
        var idx = parseInt(idxAttr, 10);
        var col = qbeState.columns[idx];
        if (!col) return;

        if (prop === 'customField') {
            col.isCustom = true;
            col.table = '';
            col.alias = '';
            col.field = el.value;
            saveQbeDraft(true);
            updateQbeSqlPreview();
        } else if (prop === 'criteria') {
            col.criteria = el.value;
            saveQbeDraft(true);
            updateQbeSqlPreview();
        } else if (prop === 'orCriteria') {
            col.orCriteria = el.value;
            saveQbeDraft(true);
            updateQbeSqlPreview();
        }
    });

    elBtnToggleOr.addEventListener('click', function () {
        var currentlyShown = !!qbeState.showOrRow || qbeState.columns.some(function (c) { return !!c.orCriteria; });
        if (currentlyShown) {
            qbeState.showOrRow = false;
            for (var i = 0; i < qbeState.columns.length; i++) {
                qbeState.columns[i].orCriteria = '';
            }
        } else {
            qbeState.showOrRow = true;
        }
        saveQbeDraft(true);
        renderGridAndSql();
    });

    // QBE Action buttons
    elQbeBtnCheck.addEventListener('click', function () {
        executeQbeQuery(true);
    });

    elQbeBtnRun.addEventListener('click', function () {
        executeQbeQuery(false);
    });

    elQbeBtnHint.addEventListener('click', function () {
        elQbeHintBox.hidden = !elQbeHintBox.hidden;
        if (!elQbeHintBox.hidden) {
            trackSqlEvent('sql_hint_open', { mode: 'qbe' });
        }
    });

    if (elQbeBtnSql && elQbeSqlPreview) {
        elQbeBtnSql.addEventListener('click', function () {
            setQbeSqlPreviewOpen(elQbeSqlPreview.hidden);
        });
    }

    // SQL Editor action buttons
    elSqlBtnRun.addEventListener('click', function () {
        executeUserSql(false);
    });

    elSqlBtnCheck.addEventListener('click', function () {
        executeUserSql(true);
    });

    elSqlBtnHint.addEventListener('click', function () {
        elSqlHintBox.hidden = !elSqlHintBox.hidden;
        if (!elSqlHintBox.hidden) {
            trackSqlEvent('sql_hint_open', { mode: 'sql' });
        }
    });

    if (elMobileKbdBar) {
        elMobileKbdBar.addEventListener('mousedown', function (e) {
            if (e.target.closest('[data-sql-token]')) {
                e.preventDefault();
            }
        });
        elMobileKbdBar.addEventListener('click', function (e) {
            var chip = e.target.closest('[data-sql-token]');
            if (!chip) return;
            var token = chip.getAttribute('data-sql-token');
            var back = parseInt(chip.getAttribute('data-cursor-back') || '0', 10) || 0;
            insertTextAtCursor(token, back, true);
        });
    }

    elEditor.addEventListener('keydown', function (e) {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            if (!elSqlBtnRun.disabled) executeUserSql(false);
            return;
        }
        if (e.key === 'Tab') {
            e.preventDefault();
            insertTextAtCursor('  ');
        }
    });

    elEditor.addEventListener('input', function () {
        saveSqlDraft(true);
    });

    // Shared Reset Progress
    if (elResetProgress) {
        elResetProgress.addEventListener('click', function () {
            if (!window.confirm('Скинути всі позначки розв\'язаних завдань у цьому браузері?')) return;
            solvedMap = {};
            saveJson(STORAGE_SOLVED_KEY, solvedMap);
            renderProgress();
            renderDbTabs();
            renderTaskList();
            renderMobileTaskbar();
            elTaskSolvedBadge.hidden = true;
        });
    }

    // Shared AI Handoff binding
    if (elFeedback && window.ItolympAiHandoff && typeof window.ItolympAiHandoff.bind === 'function') {
        window.ItolympAiHandoff.bind(elFeedback, function () {
            return buildCurrentAiPrompt();
        });
    }

    /* =============================================
       9b. Interactive Guided Tours (Main + Query Builder)
       ============================================= */

    var isTourOpen = false;
    var activeTourKind = 'main';
    var tourStepIndex = 0;
    var tourPosRaf = null;
    var tourPrevFocus = null;

    var TOUR_STEPS = [
        {
            title: 'Олімпіадна база даних',
            desc: 'Обирайте серед 7 реальних баз міського, обласного та всеукраїнського етапів. Ваш прогрес зберігається автоматично в браузері.',
            getTarget: function () {
                var picker = document.querySelector('.sql-db-picker');
                if (picker) {
                    var pr = picker.getBoundingClientRect();
                    if (pr.width > 0 && pr.height > 0) return picker;
                }
                return document.getElementById('sql-db-select');
            },
            preferPlacement: function () { return 'bottom'; },
        },
        {
            title: 'Схема бази даних',
            desc: 'Тут видно таблиці, ключі та зв\'язки. Натисніть на будь-яку таблицю, щоб переглянути перші рядки даних, або відкрийте схему на весь екран.',
            getTarget: function () {
                return document.getElementById('sql-schema-panel');
            },
            preferPlacement: function () { return 'bottom'; },
        },
        {
            title: 'Список завдань',
            desc: 'Починайте з базових запитів і рухайтеся до складніших групувань та об\'єднань кількох таблиць.',
            getTarget: function () {
                if (window.innerWidth >= 992) {
                    return document.getElementById('sql-task-list') || document.getElementById('sql-tasks-panel');
                }
                return document.getElementById('sql-mobile-taskbar') || document.getElementById('sql-tasks-panel');
            },
            preferPlacement: function () {
                return window.innerWidth >= 992 ? 'right' : 'bottom';
            },
        },
        {
            title: 'Два режими: SQL і Конструктор',
            desc: 'Пишіть SQL напряму або перейдіть у візуальний Конструктор запитів (подібно до MS Access) — таблиці, зв\'язки та бланк автоматично перетворюються на SQL.',
            getTarget: function () {
                return document.querySelector('.sql-mode-switcher');
            },
            preferPlacement: function () { return 'bottom'; },
        },
        {
            title: 'Запуск, перевірка та підказки',
            desc: '«Запустити» покаже таблицю результатів, а «✓ Перевірити» звірить відповідь з очікуваним результатом. Якщо застрягнете — скористайтеся «Підказкою» або розбором помилки з ШІ.',
            getTarget: function () {
                if (activeMode === 'qbe') {
                    return document.querySelector('#sql-pane-qbe .sql-actions-bar') || document.querySelector('.sql-actions-bar');
                }
                return document.querySelector('#sql-pane-sql .sql-actions-bar') || document.querySelector('.sql-actions-bar');
            },
            preferPlacement: function () { return 'top'; },
        },
    ];

    var QBE_TOUR_STEPS = [
        {
            title: 'Панель конструктора (як у MS Access)',
            desc: 'Зверху — головні кнопки: «+ Таблиця» додає таблиці на схему, «Σ Підсумки» вмикає групування (GROUP BY), «Унікальні» прибирає дублікати (DISTINCT), а «Перші» обмежує кількість рядків.',
            getTarget: function () {
                return document.querySelector('#sql-pane-qbe .qbe-designer-toolbar');
            },
            preferPlacement: function () { return 'bottom'; },
        },
        {
            title: 'Схема таблиць і зв\'язків',
            desc: 'Тут з\'являються додані таблиці та зв\'язки між ключами — подібно до MS Access. Клік по полю додає його в бланк, перетягування поля на поле створює зв\'язок, а клік по лінії змінює тип JOIN або видаляє зв\'язок.',
            getTarget: function () {
                return document.getElementById('qbe-canvas-shell') || document.getElementById('qbe-canvas-pane');
            },
            preferPlacement: function () { return 'bottom'; },
        },
        {
            title: 'Бланк запиту (поля, умови, сортування)',
            desc: 'Нижній бланк працює як у MS Access: обирайте «Поле», «Сортування», галочку «Вивід» і пишіть «Умову відбору» (наприклад, > 10 або "текст"). Кнопка «+ Або» додає альтернативну умову (OR).',
            getTarget: function () {
                return document.querySelector('#sql-pane-qbe .qbe-grid-pane');
            },
            preferPlacement: function () { return 'top'; },
        },
        {
            title: 'Миттєвий перегляд SQL',
            desc: 'Натисніть «SQL ▾», щоб у будь-який момент побачити точний SQL-код, який конструктор автоматично збирає з вашого бланка.',
            getTarget: function () {
                return document.getElementById('qbe-btn-sql') || document.querySelector('#sql-pane-qbe .sql-actions-bar');
            },
            preferPlacement: function () { return 'top'; },
        },
        {
            title: 'Запуск, перевірка та підказка',
            desc: '«Запустити» покаже таблицю результатів, «✓ Перевірити» звірить відповідь із завданням, а «Підказка» допоможе, якщо виникнуть труднощі.',
            getTarget: function () {
                return document.querySelector('#sql-pane-qbe .sql-actions-bar');
            },
            preferPlacement: function () { return 'top'; },
        },
    ];

    function getActiveTourSteps() {
        return activeTourKind === 'qbe' ? QBE_TOUR_STEPS : TOUR_STEPS;
    }

    function clampNum(val, minVal, maxVal) {
        if (maxVal < minVal) return minVal;
        return Math.max(minVal, Math.min(maxVal, val));
    }

    function positionTourStep() {
        if (!isTourOpen || !elTourRoot || !elTourSpotlight || !elTourCard) return;
        var steps = getActiveTourSteps();
        var step = steps[tourStepIndex];
        if (!step) return;
        var target = step.getTarget();
        if (!target) return;

        var vw = window.innerWidth;
        var vh = window.innerHeight;
        var margin = 12;
        var gap = 14;
        var pad = vw < 640 ? 3 : 5;

        var r = target.getBoundingClientRect();
        var sLeft = clampNum(r.left - pad, 4, vw - 28);
        var sTop = clampNum(r.top - pad, 4, vh - 28);
        var sRight = clampNum(r.right + pad, sLeft + 24, vw - 4);
        var sBottom = clampNum(r.bottom + pad, sTop + 24, vh - 4);
        var sWidth = Math.max(24, sRight - sLeft);
        var sHeight = Math.max(24, sBottom - sTop);

        elTourSpotlight.style.left = Math.round(sLeft) + 'px';
        elTourSpotlight.style.top = Math.round(sTop) + 'px';
        elTourSpotlight.style.width = Math.round(sWidth) + 'px';
        elTourSpotlight.style.height = Math.round(sHeight) + 'px';

        // Measure card after content update
        var cardW = elTourCard.offsetWidth || Math.min(340, vw - 24);
        var cardH = elTourCard.offsetHeight || 190;

        var cardLeft = margin;
        var cardTop = margin;

        if (vw < 640) {
            cardLeft = margin;
            var spaceBelow = vh - sBottom;
            var spaceAbove = sTop;
            var targetCenterY = (sTop + sBottom) / 2;
            if (targetCenterY > vh * 0.62 && spaceAbove >= cardH + 20) {
                cardTop = 14;
            } else if (spaceBelow >= cardH + 20) {
                cardTop = vh - cardH - 14;
            } else if (spaceAbove >= cardH + 20) {
                cardTop = 14;
            } else if (spaceBelow >= spaceAbove) {
                cardTop = clampNum(sBottom + 10, margin, vh - cardH - margin);
            } else {
                cardTop = clampNum(sTop - cardH - 10, margin, vh - cardH - margin);
            }
        } else {
            var pref = step.preferPlacement ? step.preferPlacement() : 'bottom';
            var order = pref === 'right'
                ? ['right', 'bottom', 'top', 'left']
                : (pref === 'top' ? ['top', 'bottom', 'right', 'left'] : ['bottom', 'top', 'right', 'left']);

            var placed = false;
            for (var i = 0; i < order.length; i++) {
                var dir = order[i];
                if (dir === 'bottom' && sBottom + gap + cardH <= vh - margin) {
                    cardTop = sBottom + gap;
                    cardLeft = clampNum(sLeft + (sWidth - cardW) / 2, margin, vw - cardW - margin);
                    placed = true;
                    break;
                }
                if (dir === 'top' && sTop - gap - cardH >= margin) {
                    cardTop = sTop - gap - cardH;
                    cardLeft = clampNum(sLeft + (sWidth - cardW) / 2, margin, vw - cardW - margin);
                    placed = true;
                    break;
                }
                if (dir === 'right' && sRight + gap + cardW <= vw - margin) {
                    cardLeft = sRight + gap;
                    cardTop = clampNum(sTop + Math.min(24, Math.max(0, (sHeight - cardH) / 2)), margin, vh - cardH - margin);
                    placed = true;
                    break;
                }
                if (dir === 'left' && sLeft - gap - cardW >= margin) {
                    cardLeft = sLeft - gap - cardW;
                    cardTop = clampNum(sTop + Math.min(24, Math.max(0, (sHeight - cardH) / 2)), margin, vh - cardH - margin);
                    placed = true;
                    break;
                }
            }

            if (!placed) {
                cardLeft = clampNum(vw - cardW - margin, margin, vw - cardW - margin);
                cardTop = clampNum(vh - cardH - margin, margin, vh - cardH - margin);
            }
        }

        elTourCard.style.left = Math.round(cardLeft) + 'px';
        elTourCard.style.top = Math.round(cardTop) + 'px';
    }

    function scheduleTourReposition() {
        if (!isTourOpen) return;
        if (tourPosRaf) cancelAnimationFrame(tourPosRaf);
        tourPosRaf = requestAnimationFrame(function () {
            tourPosRaf = null;
            positionTourStep();
        });
    }

    function goToTourStep(idx) {
        var steps = getActiveTourSteps();
        if (!elTourRoot || idx < 0 || idx >= steps.length) return;
        tourStepIndex = idx;
        var step = steps[idx];

        if (elTourStepPill) {
            elTourStepPill.textContent = activeTourKind === 'qbe'
                ? ('Конструктор · ' + (idx + 1) + ' з ' + steps.length)
                : ('Крок ' + (idx + 1) + ' з ' + steps.length);
        }
        if (elTourTitle) elTourTitle.textContent = step.title;
        if (elTourDesc) elTourDesc.textContent = step.desc;
        if (elTourPrev) elTourPrev.hidden = idx === 0;
        if (elTourNext) elTourNext.textContent = idx === steps.length - 1 ? 'Почати!' : 'Далі →';

        var target = step.getTarget();
        if (target && typeof target.scrollIntoView === 'function') {
            target.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });
            // Ensure target sits below fixed navbar (~64px) when possible
            var afterRect = target.getBoundingClientRect();
            if (afterRect.top < 72 && window.scrollY > 0) {
                window.scrollBy(0, afterRect.top - 78);
            }
        }

        requestAnimationFrame(function () {
            positionTourStep();
        });
    }

    function openTour(startIndex, kind) {
        if (!elTourRoot) return;
        var resolvedKind = kind === 'qbe' ? 'qbe' : 'main';
        if (resolvedKind === 'qbe' && activeMode !== 'qbe') {
            setMode('qbe', { skipQbeTourAuto: true });
        }
        activeTourKind = resolvedKind;
        closeAllPopovers();
        if (isErModalOpen) closeErModal();
        tourPrevFocus = document.activeElement;
        isTourOpen = true;
        elTourRoot.hidden = false;
        goToTourStep(typeof startIndex === 'number' ? startIndex : 0);
        if (elTourNext) {
            try { elTourNext.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        }
    }

    function closeTour(markDone) {
        if (!isTourOpen) return;
        isTourOpen = false;
        if (tourPosRaf) {
            cancelAnimationFrame(tourPosRaf);
            tourPosRaf = null;
        }
        if (elTourRoot) elTourRoot.hidden = true;
        if (markDone) {
            saveString(activeTourKind === 'qbe' ? STORAGE_QBE_TOUR_DONE_KEY : STORAGE_TOUR_DONE_KEY, '1');
        }
        if (tourPrevFocus && typeof tourPrevFocus.focus === 'function') {
            try { tourPrevFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
        }
        tourPrevFocus = null;
    }

    if (elTourBtn) {
        elTourBtn.addEventListener('click', function () {
            openTour(0, activeMode === 'qbe' ? 'qbe' : 'main');
        });
    }
    if (elTourClose) {
        elTourClose.addEventListener('click', function () {
            closeTour(true);
        });
    }
    if (elTourSkip) {
        elTourSkip.addEventListener('click', function () {
            closeTour(true);
        });
    }
    if (elTourClickShield) {
        elTourClickShield.addEventListener('click', function () {
            closeTour(true);
        });
    }
    if (elTourPrev) {
        elTourPrev.addEventListener('click', function () {
            if (tourStepIndex > 0) goToTourStep(tourStepIndex - 1);
        });
    }
    if (elTourNext) {
        elTourNext.addEventListener('click', function () {
            var steps = getActiveTourSteps();
            if (tourStepIndex < steps.length - 1) {
                goToTourStep(tourStepIndex + 1);
            } else {
                closeTour(true);
            }
        });
    }

    function getTourQueryParam() {
        try {
            var params = new URLSearchParams(window.location.search || '');
            return params.get('tour') || '';
        } catch (e) {
            return '';
        }
    }

    function shouldAutoLaunchTour() {
        var tourParam = getTourQueryParam();
        if (tourParam === '0') return false;
        if (tourParam === 'qbe') return false;
        if (tourParam === '1') return activeMode !== 'qbe';
        if (activeMode === 'qbe') return false;
        return !loadString(STORAGE_TOUR_DONE_KEY, '');
    }

    function shouldAutoLaunchQbeTour(isFromModeSwitch) {
        var tourParam = getTourQueryParam();
        if (tourParam === '0') return false;
        if (!isFromModeSwitch && (tourParam === 'qbe' || (tourParam === '1' && activeMode === 'qbe'))) {
            return true;
        }
        return !loadString(STORAGE_QBE_TOUR_DONE_KEY, '');
    }

    // Global outside-click & Escape handling
    document.addEventListener('click', function (e) {
        if ((isTableMenuOpen || isJoinPopoverOpen) && !e.target.closest('.qbe-dropdown-wrap')) {
            isTableMenuOpen = false;
            isJoinPopoverOpen = false;
            if (elTablePopover) elTablePopover.hidden = true;
            if (elJoinPopover) elJoinPopover.hidden = true;
            if (elBtnAddTable) elBtnAddTable.setAttribute('aria-expanded', 'false');
            if (elBtnAddJoin) elBtnAddJoin.setAttribute('aria-expanded', 'false');
        }
        if (activeJoinEditIdx !== -1 && !e.target.closest('#qbe-join-edit-popover') && !e.target.closest('[data-join-idx]')) {
            closeJoinEditPopover();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (isTourOpen) {
            var steps = getActiveTourSteps();
            if (e.key === 'Escape') {
                e.preventDefault();
                closeTour(true);
                return;
            }
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                if (tourStepIndex < steps.length - 1) {
                    goToTourStep(tourStepIndex + 1);
                }
                return;
            }
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                if (tourStepIndex > 0) {
                    goToTourStep(tourStepIndex - 1);
                }
                return;
            }
        }
        if (e.key === 'Escape') {
            if (isErModalOpen) {
                e.preventDefault();
                closeErModal();
            } else if (isTableMenuOpen || isJoinPopoverOpen || activeJoinEditIdx !== -1) {
                closeAllPopovers();
            }
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && activeJoinEditIdx !== -1) {
            var tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
            if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !(e.target && e.target.isContentEditable)) {
                e.preventDefault();
                deleteJoinAt(activeJoinEditIdx);
            }
        }
    });

    window.addEventListener('scroll', function () {
        if (isTourOpen) scheduleTourReposition();
        if (activeJoinEditIdx !== -1) positionJoinEditPopover();
    }, { passive: true });

    var lastViewportMobile = isMobileViewport();
    window.addEventListener('resize', function () {
        var nowMobile = isMobileViewport();
        if (nowMobile !== lastViewportMobile) {
            lastViewportMobile = nowMobile;
            renderGrid();
        }
        scheduleRedrawJoins();
        if (!isSchemaCollapsed && activeSchemaView === 'diagram' && !inlineErManualZoom) {
            applyErZoom('inline', 'fit');
        }
        if (isErModalOpen && !modalErManualZoom) {
            applyErZoom('modal', 'fit');
        }
        if (isTourOpen) {
            scheduleTourReposition();
        }
        if (activeJoinEditIdx !== -1) {
            positionJoinEditPopover();
        }
    });

    /* =============================================
       10. Bootstrap & Load sql.js WASM
       ============================================= */

    if (getTourQueryParam() === 'qbe') {
        activeMode = 'qbe';
    }

    setControlsEnabled(false);
    renderProgress();
    renderDbTabs();
    renderDbMeta();
    renderTaskList();
    renderSchemaExplorer();
    renderErDiagram();
    setSchemaView(activeSchemaView, { keepCollapsed: true });
    setSchemaCollapsed(isSchemaCollapsed);
    renderActiveTask();
    setMode(activeMode, { isInit: true });

    if (activeMode === 'qbe' && shouldAutoLaunchQbeTour(false)) {
        setTimeout(function () {
            if (activeMode === 'qbe' && !isTourOpen && !isErModalOpen) {
                openTour(0, 'qbe');
            }
        }, 400);
    } else if (shouldAutoLaunchTour()) {
        setTimeout(function () {
            if (!isTourOpen && !isErModalOpen) {
                openTour(0, 'main');
            }
        }, 400);
    }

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
