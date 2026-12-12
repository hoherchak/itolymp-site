(function (root) {
    'use strict';

    /* =============================================
       1. Pure QBE Helpers, Relations & SQL Compiler
       ============================================= */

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
                    });
                }
            }
        }

        return relations;
    }

    function escapeSqlString(s) {
        return "'" + String(s).replace(/'/g, "''") + "'";
    }

    function normalizeAccessLiteral(raw) {
        var s = String(raw || '').trim();
        if (!s) return s;
        // #YYYY-MM-DD# -> 'YYYY-MM-DD'
        if (/^#[^#]+#$/.test(s)) {
            return escapeSqlString(s.slice(1, -1));
        }
        // "string" -> 'string'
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
        // Convert double-quoted strings inside IN (...) to single-quoted strings
        return str.replace(/"((?:[^"]|"")*)"/g, function (_, body) {
            return escapeSqlString(body.replace(/""/g, '"'));
        });
    }

    function splitTopLevelLogical(input) {
        // Splits criteria string on top-level AND / OR outside quotes, parens, and BETWEEN ... AND ...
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

        // IS NULL / IS NOT NULL
        if (/^IS\s+NOT\s+NULL$/i.test(raw)) {
            return expr + ' IS NOT NULL';
        }
        if (/^IS\s+NULL$/i.test(raw)) {
            return expr + ' IS NULL';
        }

        // NOT LIKE / LIKE
        var likeMatch = raw.match(/^(NOT\s+)?LIKE\s+([\s\S]+)$/i);
        if (likeMatch) {
            var neg = likeMatch[1] ? 'NOT ' : '';
            return expr + ' ' + neg + 'LIKE ' + convertAccessLikePattern(likeMatch[2]);
        }

        // NOT BETWEEN ... AND ... / BETWEEN ... AND ...
        var betweenMatch = raw.match(/^(NOT\s+)?BETWEEN\s+([\s\S]+?)\s+AND\s+([\s\S]+)$/i);
        if (betweenMatch) {
            var negB = betweenMatch[1] ? 'NOT ' : '';
            var aVal = normalizeAccessLiteral(betweenMatch[2]);
            var bVal = normalizeAccessLiteral(betweenMatch[3]);
            return expr + ' ' + negB + 'BETWEEN ' + aVal + ' AND ' + bVal;
        }

        // NOT IN (...) / IN (...)
        var inMatch = raw.match(/^(NOT\s+)?IN\s*(\([\s\S]+\))$/i);
        if (inMatch) {
            var negI = inMatch[1] ? 'NOT ' : '';
            return expr + ' ' + negI + 'IN ' + normalizeDoubleQuotesInList(inMatch[2]);
        }

        // Comparison operators (=, <>, !=, >=, <=, >, <)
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
            // If RHS looks like a SQL expression/column or function, keep as-is; otherwise quote plain text
            if (/[().+\-*/]/.test(rhs)) {
                return expr + ' ' + op + ' ' + rhs;
            }
            return expr + ' ' + op + ' ' + escapeSqlString(rhs);
        }

        // Quoted string literal ("..." or '...')
        if ((raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') ||
            (raw.charAt(0) === "'" && raw.charAt(raw.length - 1) === "'")) {
            return expr + ' = ' + normalizeAccessLiteral(raw);
        }

        // Date literal #YYYY-MM-DD#
        if (/^#[^#]+#$/.test(raw)) {
            return expr + ' = ' + normalizeAccessLiteral(raw);
        }

        // Pure numeric literal
        if (/^-?\d+(\.\d+)?$/.test(raw)) {
            return expr + ' = ' + raw;
        }

        // Bare plain text (just like MS Access auto-quoting)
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
        // Gentle Access function sugar outside string literals: Year(x), Month(x)
        // Preserve already-valid SQLite expressions intact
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

        if (!rawField) {
            return null;
        }

        // Standard table column or Table.*
        if (tbl && !col.isCustom) {
            return {
                isStar: rawField === '*',
                baseExpr: tbl + '.' + rawField,
                alias: explicitAlias,
                table: tbl,
            };
        }

        // Custom expression: may have "alias: expression" syntax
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

        // Filter joins to those whose endpoints exist on canvas
        var validJoins = [];
        for (var j = 0; j < (joins || []).length; j++) {
            var jn = joins[j];
            if (tableMap[jn.leftTable] && tableMap[jn.rightTable] && jn.leftTable !== jn.rightTable) {
                validJoins.push(jn);
            }
        }

        // Track which tables are on the nullable (outer) side of a LEFT/RIGHT join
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
            // Prefer an unvisited table that is NOT on the nullable side of any join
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

            // Expand component: prioritize INNER joins before outer joins for cleaner SQL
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

                        // Collect any additional joins between nextAlias and already-visited tables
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

        // Any remaining cycle join conditions go into extraWhere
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
       2. Grader Comparison (matching /sql/)
       ============================================= */

    function escHtml(val) {
        return String(val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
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

    function renderTableHtml(columns, values, maxRows) {
        if (!columns || !columns.length) {
            return '<div class="qbe-empty-result">Запит виконано успішно (без повернення таблиці).</div>';
        }
        if (!values || !values.length) {
            var emptyHeads = columns.map(function (c) { return '<th>' + escHtml(c) + '</th>'; }).join('');
            return (
                '<div class="table-responsive"><table class="table qbe-result-table"><thead><tr><th class="qbe-row-num">#</th>' +
                emptyHeads +
                '</tr></thead><tbody><tr><td colspan="' + (columns.length + 1) + '" class="text-center text-muted py-3">Запит повернув 0 рядків.</td></tr></tbody></table></div>'
            );
        }

        var limit = maxRows ? Math.min(values.length, maxRows) : values.length;
        var thead = '<tr><th class="qbe-row-num">#</th>' +
            columns.map(function (c) { return '<th>' + escHtml(c) + '</th>'; }).join('') +
            '</tr>';

        var tbodyRows = [];
        for (var r = 0; r < limit; r++) {
            var row = values[r];
            var tds = ['<td class="qbe-row-num">' + (r + 1) + '</td>'];
            for (var c = 0; c < row.length; c++) {
                var cell = row[c];
                if (cell === null || cell === undefined) {
                    tds.push('<td><span class="qbe-null-val">NULL</span></td>');
                } else if (typeof cell === 'number') {
                    tds.push('<td class="qbe-num-val">' + escHtml(cell) + '</td>');
                } else {
                    tds.push('<td>' + escHtml(cell) + '</td>');
                }
            }
            tbodyRows.push('<tr>' + tds.join('') + '</tr>');
        }

        var truncNote = '';
        if (maxRows && values.length > maxRows) {
            truncNote = '<div class="qbe-trunc-note">Показано перші ' + maxRows + ' із ' + values.length + ' рядків.</div>';
        }

        return (
            '<div class="table-responsive"><table class="table qbe-result-table"><thead>' +
            thead +
            '</thead><tbody>' +
            tbodyRows.join('') +
            '</tbody></table></div>' +
            truncNote
        );
    }

    function compareResults(actual, expected, orderSensitive) {
        if (!actual) {
            return {
                ok: false,
                heading: 'Запит не повернув таблицю результатів',
                body: 'Переконайтеся, що на схемі є таблиці та хоча б одне поле у бланку QBE має прапорець «Вивід».',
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
                    '<details class="qbe-diff-details"><summary>Показати перші рядки очікуваного результату</summary>' + previewExpected + '</details>',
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
                            body: 'Усі ' + expected.values.length + ' рядків знайдено правильно, однак їхній порядок відрізняється. Перевірте рядок «Сортування» у бланку QBE (сортування виконується зліва направо).',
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

    var AI_URL_MAX_ENCODED = 5500;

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

    function formatSchemaSummary(db, opts) {
        var schema = (db && db.schema) || [];
        var usedTables = opts && opts.usedTables ? opts.usedTables : null;
        var namesOnlyUnused = !!(opts && opts.namesOnlyUnused);
        var dropUnused = !!(opts && opts.dropUnused);
        var shortFk = !!(opts && opts.shortFk);
        var lines = [];
        var unusedNames = [];
        for (var i = 0; i < schema.length; i++) {
            var tbl = schema[i];
            if ((namesOnlyUnused || dropUnused) && usedTables && !usedTables[tbl.table]) {
                if (!dropUnused) unusedNames.push(tbl.table);
                continue;
            }
            var cols = (tbl.columns || []).map(function (c) {
                var key = String(c.key || '').trim();
                if (!key) return c.name;
                var compactKey = key.replace(/,\s*/g, '/').replace(/\s*→\s*/g, '→');
                if (shortFk) {
                    compactKey = compactKey.replace(/→[^\s/,)]+/g, '');
                }
                return c.name + ' ' + compactKey;
            });
            lines.push('- ' + tbl.table + '(' + cols.join(', ') + ')');
        }
        if (unusedNames.length) {
            lines.push('- Інші таблиці: ' + unusedNames.join(', '));
        }
        return lines.join('\n');
    }

    function formatQbeSetup(state, opts) {
        var st = state || {};
        var compact = !!(opts && opts.compact);
        var sep = compact ? '|' : ' | ';
        var lines = [];

        var tables = Array.isArray(st.tables) ? st.tables : [];
        if (!tables.length) {
            lines.push('- Таблиці на схемі: (немає)');
        } else {
            var tblList = tables.map(function (t) {
                if (t.alias && t.alias !== t.table) {
                    return t.table + ' (' + t.alias + ')';
                }
                return t.table;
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

        var settings = [
            'Σ Підсумки: ' + (st.totalsEnabled ? 'увімк.' : 'вимк.'),
            'Унікальні: ' + (st.distinct ? 'так' : 'ні'),
            'Перші N: ' + (st.limit ? st.limit : '—'),
        ];
        lines.push('- Налаштування: ' + settings.join(sep));

        var cols = Array.isArray(st.columns) ? st.columns : [];
        var hasAnyFilledCol = cols.some(function (c) {
            return !!(c && (c.field || c.table || c.criteria || c.orCriteria || c.sort));
        });
        if (!hasAnyFilledCol) {
            lines.push('- Стовпці бланка QBE: (порожній бланк)');
        } else {
            var showTotals = !!st.totalsEnabled;
            var showOr = !!st.showOrRow || cols.some(function (c) { return !!(c && c.orCriteria); });
            var headers = compact ? ['Поле', 'Табл.'] : ['Поле', 'Таблиця'];
            if (showTotals) headers.push(compact ? 'Груп.' : 'Групова операція');
            headers.push(compact ? 'Сорт.' : 'Сортування', 'Вивід', 'Умова');
            if (showOr) headers.push('Або');

            lines.push('- Стовпці бланка QBE (' + headers.join(sep) + '):');
            var colNum = 0;
            for (var i = 0; i < cols.length; i++) {
                var c = cols[i];
                if (!c || (!c.field && !c.table && !c.criteria && !c.orCriteria && !c.sort)) continue;
                colNum++;
                var fieldText;
                if (c.isCustom) {
                    var exprVal = c.alias && String(c.field || '').indexOf(':') === -1
                        ? (c.alias + ': ' + c.field)
                        : (c.field || '—');
                    fieldText = exprVal;
                } else {
                    fieldText = c.field || '—';
                }
                var tblText = c.isCustom ? '—' : (c.table || '—');
                var totalKey = String(c.total || 'GROUP BY').toUpperCase();
                var isWhereLocked = showTotals && totalKey === 'WHERE';
                var showFlag = (!isWhereLocked && c.show !== false) ? (compact ? '+' : 'так') : (compact ? '-' : 'ні');
                var sortKey = String(c.sort || '').toUpperCase();
                var sortText = compact
                    ? (sortKey || '-')
                    : (AI_SORT_LABELS[sortKey] || '—');

                var row = [fieldText, tblText];
                if (showTotals) {
                    row.push(compact ? totalKey : (AI_TOTAL_LABELS[totalKey] || totalKey));
                }
                row.push(sortText, showFlag, c.criteria || (compact ? '-' : '—'));
                if (showOr) row.push(c.orCriteria || (compact ? '-' : '—'));
                lines.push((compact ? '' : '  ') + colNum + '. ' + row.join(sep));
            }
        }

        return lines.join('\n');
    }

    function buildAiErrorPrompt(ctx, opts) {
        var db = ctx && ctx.db ? ctx.db : {};
        var task = ctx && ctx.task ? ctx.task : {};
        var state = ctx && ctx.state ? ctx.state : {};
        var sql = ctx && ctx.sql ? String(ctx.sql).trim() : '';
        var errorHeading = ctx && ctx.errorHeading ? String(ctx.errorHeading).trim() : '';
        var errorDetail = ctx && ctx.errorDetail ? String(ctx.errorDetail).trim() : '';

        var usedTables = null;
        if (opts && (opts.namesOnlyUnused || opts.dropUnused) && Array.isArray(state.tables) && state.tables.length) {
            usedTables = {};
            for (var t = 0; t < state.tables.length; t++) {
                if (state.tables[t] && state.tables[t].table) {
                    usedTables[state.tables[t].table] = true;
                }
            }
        }

        var sections = [];
        sections.push('Ти — ментор із MS Access (Конструктор запитів / QBE) для підготовки до олімпіади з ІТ.');

        sections.push(
            'БД: ' + (db.title || '—') + '\nСхема:\n' +
            formatSchemaSummary(db, {
                usedTables: usedTables,
                namesOnlyUnused: !!(opts && opts.namesOnlyUnused),
                dropUnused: !!(opts && opts.dropUnused),
                shortFk: !!(opts && opts.shortFk),
            })
        );

        var expectedCols = Array.isArray(task.expected_columns) && task.expected_columns.length
            ? task.expected_columns.join(', ')
            : '—';
        var orderText = task.order_sensitive ? 'важливий' : 'довільний';
        var taskPromptText = String(task.prompt || '—');
        if (opts && opts.maxPromptChars && taskPromptText.length > opts.maxPromptChars) {
            taskPromptText = taskPromptText.slice(0, opts.maxPromptChars).replace(/\s+$/, '') + '…';
        }
        var taskLines = [
            'Завдання: ' + (task.title || '—'),
            'Умова: ' + taskPromptText,
        ];
        if (task.note && !(opts && opts.omitNote)) {
            taskLines.push('Примітка: ' + task.note);
        }
        taskLines.push('Очікувані стовпці: ' + expectedCols + ' (порядок: ' + orderText + ')');
        sections.push(taskLines.join('\n'));

        sections.push('Поточний бланк QBE:\n' + formatQbeSetup(state, { compact: !!(opts && opts.compactQbe) }));

        if (sql) {
            var sqlOut = (opts && opts.singleLineSql) ? sql.replace(/\s+/g, ' ').trim() : sql;
            if (opts && opts.maxSqlChars && sqlOut.length > opts.maxSqlChars) {
                sqlOut = sqlOut.slice(0, opts.maxSqlChars).replace(/\s+$/, '') + ' …';
            }
            sections.push('SQL (SQLite):\n```sql\n' + sqlOut + '\n```');
        }

        var errLines = ['Помилка:'];
        if (errorHeading) errLines.push(errorHeading);
        if (errorDetail) errLines.push(errorDetail);
        sections.push(errLines.join('\n'));

        var instruction = (opts && opts.shortInstruction)
            ? 'Поясни українською, що неправильно в конструкторі MS Access (таблиці, зв\'язки, Σ Підсумки, умови чи сортування), і дай підказку для бланка QBE без повного готового рішення.'
            : 'Поясни українською, що саме налаштовано неправильно в моєму конструкторі запитів MS Access (таблиці, зв\'язки, Σ Підсумки, умови відбору чи сортування), і підкажи, що змінити в бланку QBE. Не давай одразу повне готове рішення — спочатку поясни помилку і дай підказку саме для візуального конструктора Access.';
        sections.push(instruction);

        return sections.join('\n\n');
    }

    function buildAiUrlPrompt(ctx, fullPrompt, maxEncodedLen) {
        var limit = maxEncodedLen || AI_URL_MAX_ENCODED;
        var candidate = fullPrompt || buildAiErrorPrompt(ctx);
        if (encodeURIComponent(candidate).length <= limit) {
            return candidate;
        }

        // Progressive compaction stages that preserve QBE setup, SQL, error, and pedagogical instruction
        var stages = [
            { omitNote: true, shortFk: true, singleLineSql: true },
            { omitNote: true, shortFk: true, singleLineSql: true, compactQbe: true },
            { omitNote: true, shortFk: true, singleLineSql: true, compactQbe: true, namesOnlyUnused: true },
            { omitNote: true, shortFk: true, singleLineSql: true, compactQbe: true, dropUnused: true, shortInstruction: true },
            { omitNote: true, shortFk: true, singleLineSql: true, compactQbe: true, dropUnused: true, shortInstruction: true, maxPromptChars: 140 },
            { omitNote: true, shortFk: true, singleLineSql: true, compactQbe: true, dropUnused: true, shortInstruction: true, maxPromptChars: 100, maxSqlChars: 240 },
        ];
        for (var s = 0; s < stages.length; s++) {
            candidate = buildAiErrorPrompt(ctx, stages[s]);
            if (encodeURIComponent(candidate).length <= limit) {
                return candidate;
            }
        }

        // Last-resort hard cap: keep head + tail (error + instruction) within encoded budget
        var parts = candidate.split('\n\n');
        var tail = parts.length >= 2 ? '\n\n' + parts.slice(-2).join('\n\n') : '';
        var marker = '\n…';
        var tailEncLen = encodeURIComponent(marker + tail).length;
        if (tail && tailEncLen < limit - 200) {
            var head = parts.slice(0, -2).join('\n\n');
            var headBudget = limit - tailEncLen;
            var loH = 0;
            var hiH = head.length;
            while (loH < hiH) {
                var midH = Math.ceil((loH + hiH) / 2);
                if (encodeURIComponent(head.slice(0, midH)).length <= headBudget) {
                    loH = midH;
                } else {
                    hiH = midH - 1;
                }
            }
            return head.slice(0, loH).replace(/\s+$/, '') + marker + tail;
        }

        var lo = 0;
        var hi = candidate.length;
        var budget = Math.max(0, limit - encodeURIComponent(marker).length);
        while (lo < hi) {
            var mid = Math.ceil((lo + hi) / 2);
            if (encodeURIComponent(candidate.slice(0, mid)).length <= budget) {
                lo = mid;
            } else {
                hi = mid - 1;
            }
        }
        return candidate.slice(0, lo).replace(/\s+$/, '') + marker;
    }

    var publicApi = {
        extractSchemaRelations: extractSchemaRelations,
        translateCriteria: translateCriteria,
        compileQbeToSql: compileQbeToSql,
        compareResults: compareResults,
        buildAiErrorPrompt: buildAiErrorPrompt,
        buildAiUrlPrompt: buildAiUrlPrompt,
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = publicApi;
    }
    if (root) {
        root.ItolympQbe = publicApi;
    }

    if (typeof document === 'undefined') return;

    /* =============================================
       3. Interactive MS Access QBE UI Controller
       ============================================= */

    var STORAGE_SOLVED_KEY = 'itolymp_qbe_trainer_solved_v1';
    var STORAGE_DRAFTS_KEY = 'itolymp_qbe_trainer_drafts_v1';
    var SQL_WASM_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/';

    var dataEl = document.getElementById('qbe-trainer-data');
    if (!dataEl) return;

    var TRAINER_DATA;
    try {
        TRAINER_DATA = JSON.parse(dataEl.textContent);
    } catch (e) {
        console.error('Failed to parse QBE trainer payload:', e);
        return;
    }

    var databases = TRAINER_DATA.databases || [];
    if (!databases.length) return;

    // App State
    var SQL = null;
    var activeDbIndex = 0;
    var activeTaskIndex = 0;
    var dbInstance = null;
    var refDbInstance = null;
    var solvedMap = loadJson(STORAGE_SOLVED_KEY, {});
    var draftsMap = loadJson(STORAGE_DRAFTS_KEY, {});
    var currentRelations = [];
    var qbeState = createEmptyState();
    var isTableMenuOpen = false;
    var isJoinPopoverOpen = false;
    var isSchemaModalOpen = false;
    var isAiMenuOpen = false;
    var activeFeedbackAiCtx = null;
    var aiToastTimer = null;
    var openModalPreviews = {};
    var redrawRaf = null;

    // DOM Elements
    var elDbTabs = document.getElementById('qbe-db-tabs');
    var elProgressText = document.getElementById('qbe-progress-text');
    var elProgressBar = document.getElementById('qbe-progress-bar');
    var elResetProgress = document.getElementById('qbe-reset-progress');
    var elDbOrigin = document.getElementById('qbe-db-origin');
    var elDbLinks = document.getElementById('qbe-db-links');
    var elSchemaOpenBtn = document.getElementById('qbe-schema-open-btn');
    var elEngineStatus = document.getElementById('qbe-engine-status');
    var elTaskList = document.getElementById('qbe-task-list');
    var elTasksPanel = document.getElementById('qbe-tasks-panel');
    var elMobileTaskToggle = document.getElementById('qbe-mobile-task-toggle');
    var elMobileTaskLabel = document.getElementById('qbe-mobile-task-label');
    var elMobilePrevTask = document.getElementById('qbe-mobile-prev-task');
    var elMobileNextTask = document.getElementById('qbe-mobile-next-task');
    var elWorkspacePanel = document.getElementById('qbe-workspace-panel');

    var elTaskMetaText = document.getElementById('qbe-task-meta-text');
    var elTaskSolvedBadge = document.getElementById('qbe-task-solved-badge');
    var elTaskTitle = document.getElementById('qbe-task-title');
    var elTaskPrompt = document.getElementById('qbe-task-prompt');
    var elTaskNote = document.getElementById('qbe-task-note');
    var elTaskExpectedMeta = document.getElementById('qbe-task-expected-meta');

    // Designer toolbar elements
    var elBtnAddTable = document.getElementById('qbe-btn-add-table');
    var elTablePopover = document.getElementById('qbe-table-popover');
    var elTableMenuList = document.getElementById('qbe-table-menu-list');
    var elBtnAddJoin = document.getElementById('qbe-btn-add-join');
    var elJoinPopover = document.getElementById('qbe-join-popover');
    var elJoinPopoverBody = document.getElementById('qbe-join-popover-body');
    var elBtnTotals = document.getElementById('qbe-btn-totals');
    var elBtnDistinct = document.getElementById('qbe-btn-distinct');
    var elLimitInput = document.getElementById('qbe-limit-input');
    var elBtnClear = document.getElementById('qbe-btn-clear');

    // Designer panes
    var elCanvasPane = document.getElementById('qbe-canvas-pane');
    var elGridScroll = document.getElementById('qbe-grid-scroll');
    var elBtnAddCol = document.getElementById('qbe-btn-add-col');
    var elBtnToggleOr = document.getElementById('qbe-btn-toggle-or');
    var elGridTip = document.getElementById('qbe-grid-tip');

    // Actions, SQL preview, feedback, results
    var elBtnCheck = document.getElementById('qbe-btn-check');
    var elBtnRun = document.getElementById('qbe-btn-run');
    var elBtnHint = document.getElementById('qbe-btn-hint');
    var elBtnReference = document.getElementById('qbe-btn-reference');
    var elBtnSql = document.getElementById('qbe-btn-sql');
    var elHintBox = document.getElementById('qbe-hint-box');
    var elHintText = document.getElementById('qbe-hint-text');
    var elSqlPreview = document.getElementById('qbe-sql-preview');
    var elSqlPreviewCode = document.getElementById('qbe-sql-preview-code');
    var elFeedback = document.getElementById('qbe-feedback');
    var elResultsCard = document.getElementById('qbe-results-card');
    var elResultsMeta = document.getElementById('qbe-results-meta');
    var elResultsWrap = document.getElementById('qbe-results-wrap');

    // Schema Modal
    var elSchemaModal = document.getElementById('qbe-schema-modal');
    var elSchemaModalTitle = document.getElementById('qbe-schema-modal-title');
    var elSchemaModalSub = document.getElementById('qbe-schema-modal-sub');
    var elSchemaModalBody = document.getElementById('qbe-schema-modal-body');
    var elSchemaModalClose = document.getElementById('qbe-schema-modal-close');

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

    function saveDraft() {
        var task = getActiveTask();
        if (!task) return;
        draftsMap[task.id] = cloneState(qbeState);
        saveJson(STORAGE_DRAFTS_KEY, draftsMap);
    }

    function setEngineStatus(text, state) {
        if (!elEngineStatus) return;
        if (state === 'ready') {
            elEngineStatus.hidden = true;
            elEngineStatus.textContent = '';
            elEngineStatus.className = 'qbe-engine-pill is-ready';
            return;
        }
        elEngineStatus.hidden = false;
        elEngineStatus.textContent = text;
        elEngineStatus.className = 'qbe-engine-pill is-' + state;
    }

    function setControlsEnabled(enabled) {
        if (elBtnRun) elBtnRun.disabled = !enabled;
        if (elBtnCheck) elBtnCheck.disabled = !enabled;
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

            setEngineStatus('', 'ready');
            setControlsEnabled(true);
            if (isSchemaModalOpen) {
                renderSchemaModalBody();
            }
        } catch (err) {
            console.error('Seed SQL error:', err);
            setEngineStatus('Помилка ініціалізації БД', 'error');
            showFeedback('error', 'Не вдалося ініціалізувати базу даних', escHtml(err.message || String(err)));
        }
    }

    /* =============================================
       4. Top Bar, Meta, Task List & Prompt Rendering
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

    function renderDbTabs() {
        var html = [];
        for (var i = 0; i < databases.length; i++) {
            var db = databases[i];
            var solved = getSolvedCountForDb(db);
            var total = db.tasks.length;
            var isActive = i === activeDbIndex;
            var allDone = solved === total && total > 0;
            html.push(
                '<button type="button" class="qbe-db-tab' + (isActive ? ' active' : '') + '" data-db-idx="' + i + '" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '">' +
                '<span>' + escHtml(db.title) + '</span>' +
                '<span class="qbe-db-tab-count' + (allDone ? ' done' : '') + '">' + solved + '/' + total + '</span>' +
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
            var label = String(lnk.label || '')
                .replace(/^Умови олімпіади$/i, 'Умови')
                .replace(/^Файл Access \(розбір\)$/i, 'Файл Access')
                .replace(/^Відеорозбір Access$/i, 'Відеорозбір');
            linksHtml.push(
                '<a class="qbe-origin-link" href="' + escHtml(lnk.url) + '" target="_blank" rel="noopener">' +
                escHtml(label) +
                '</a>'
            );
        }
        elDbLinks.innerHTML = linksHtml.join('');
        if (elSchemaOpenBtn) {
            elSchemaOpenBtn.textContent = 'Схема БД (' + db.schema.length + ' табл.)';
        }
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
                '<button type="button" class="qbe-task-item' + (isActive ? ' active' : '') + (isSolved ? ' solved' : '') + '" data-task-idx="' + i + '">' +
                '<span class="qbe-task-check" aria-hidden="true">' + (isSolved ? '✓' : t.number) + '</span>' +
                '<span class="qbe-task-item-body">' +
                '<span class="qbe-task-item-title">' + escHtml(t.title) + '</span>' +
                '<span class="qbe-diff-label ' + difficultyClass(t.difficulty) + '">' + escHtml(t.difficulty) + '</span>' +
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

    function setSqlPreviewOpen(isOpen) {
        if (!elSqlPreview || !elBtnSql) return;
        elSqlPreview.hidden = !isOpen;
        elBtnSql.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        elBtnSql.classList.toggle('is-active', !!isOpen);
        elBtnSql.textContent = isOpen ? 'SQL ▴' : 'SQL ▾';
    }

    function renderActiveTask() {
        var db = getActiveDb();
        var task = getActiveTask();
        var isSolved = !!solvedMap[task.id];

        renderMobileTaskbar();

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

        elHintText.textContent = task.hint || '';
        elHintBox.hidden = true;
        setSqlPreviewOpen(false);
        clearFeedback();
        elResultsCard.hidden = true;

        var saved = draftsMap[task.id];
        qbeState = saved ? normalizeState(saved) : createEmptyState();
        closeAllPopovers();
        renderDesignerAll();
    }

    /* =============================================
       5. QBE Designer Mutations (Tables, Joins, Grid)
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
        if (!getTableSchema(tableName)) return;
        var newAlias = nextAliasForTable(tableName);
        var existingTables = qbeState.tables.slice();
        qbeState.tables.push({ table: tableName, alias: newAlias });

        // Auto-wire FK joins between new table and existing canvas tables
        // Case 1: newAlias is the child (FK) table referencing existing parent (PK) table(s)
        var outgoingRels = currentRelations.filter(function (r) { return r.fromTable === tableName; });
        for (var r = 0; r < outgoingRels.length; r++) {
            var rel = outgoingRels[r];
            // Find matching parent aliases on canvas
            var parentCandidates = existingTables.filter(function (t) { return t.table === rel.toTable; });
            if (!parentCandidates.length) continue;
            // For multi-FK to same table (e.g. MechanismEvolution -> Mechanism & Mechanism_1), pick an unused parent alias if available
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

        // Case 2: existing table is the child (FK) table referencing newAlias (PK parent)
        for (var e = 0; e < existingTables.length; e++) {
            var ex = existingTables[e];
            var incomingRels = currentRelations.filter(function (rel2) {
                return rel2.fromTable === ex.table && rel2.toTable === tableName;
            });
            if (!incomingRels.length) continue;
            // Pick the first FK column on ex that is NOT already wired (handles Mechanism + Mechanism_1 cleanly!)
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

        saveDraft();
        renderDesignerAll();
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
        saveDraft();
        renderDesignerAll();
    }

    function cycleJoinType(joinIdx) {
        var jn = qbeState.joins[joinIdx];
        if (!jn) return;
        var cur = String(jn.type || 'INNER').toUpperCase();
        jn.type = cur === 'INNER' ? 'LEFT' : (cur === 'LEFT' ? 'RIGHT' : 'INNER');
        saveDraft();
        renderCanvasAndSql();
        if (isJoinPopoverOpen) renderJoinPopover();
    }

    function addFieldFromCard(alias, fieldName) {
        // Fill first empty slot if available, else append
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
        saveDraft();
        renderGridAndSql();
    }

    /* =============================================
       6. Rendering: Toolbar, Popovers, Canvas & SVG Joins
       ============================================= */

    function closeAiMenu() {
        isAiMenuOpen = false;
        var menu = document.getElementById('qbe-ai-menu');
        var trigger = document.getElementById('qbe-ai-trigger');
        if (menu) menu.hidden = true;
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
    }

    function closeAllPopovers() {
        isTableMenuOpen = false;
        isJoinPopoverOpen = false;
        if (elTablePopover) elTablePopover.hidden = true;
        if (elJoinPopover) elJoinPopover.hidden = true;
        if (elBtnAddTable) elBtnAddTable.setAttribute('aria-expanded', 'false');
        if (elBtnAddJoin) elBtnAddJoin.setAttribute('aria-expanded', 'false');
        closeAiMenu();
    }

    function renderToolbar() {
        elBtnTotals.classList.toggle('is-active', !!qbeState.totalsEnabled);
        elBtnTotals.setAttribute('aria-pressed', qbeState.totalsEnabled ? 'true' : 'false');

        elBtnDistinct.classList.toggle('is-active', !!qbeState.distinct);
        elBtnDistinct.setAttribute('aria-pressed', qbeState.distinct ? 'true' : 'false');

        if (document.activeElement !== elLimitInput) {
            elLimitInput.value = qbeState.limit || '';
        }

        elBtnAddJoin.hidden = qbeState.tables.length < 2;
        renderTableMenu();
        if (isJoinPopoverOpen) {
            renderJoinPopover();
        }
    }

    function renderTableMenu() {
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
            '<button type="button" class="qbe-btn qbe-btn-check" style="padding:5px 10px;font-size:12px;justify-content:center" data-create-join>+ Додати зв\'язок</button>' +
            '</div>' +
            existingHtml;
    }

    function renderCanvas() {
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
            if (elGridTip) {
                elGridTip.hidden = true;
            }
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
                    'title="Додати ' + escHtml(tObj.alias + '.' + col.name) + ' у бланк QBE">' +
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

        var cardsCls = 'qbe-canvas-cards' + (qbeState.tables.length >= 4 ? ' is-compact' : '');
        elCanvasPane.innerHTML =
            '<div class="qbe-canvas-stage" id="qbe-canvas-stage">' +
            '<svg class="qbe-canvas-svg" id="qbe-canvas-svg" xmlns="http://www.w3.org/2000/svg"></svg>' +
            '<div class="' + cardsCls + '" id="qbe-canvas-cards">' + cardsHtml.join('') + '</div>' +
            '</div>';

        // Redraw join lines when any card field list scrolls
        var lists = elCanvasPane.querySelectorAll('.qbe-table-card-fields');
        for (var l = 0; l < lists.length; l++) {
            lists[l].addEventListener('scroll', scheduleRedrawJoins);
        }

        if (elGridTip) {
            elGridTip.hidden = qbeState.tables.length === 0;
        }

        scheduleRedrawJoins();
    }

    function scheduleRedrawJoins() {
        if (redrawRaf) cancelAnimationFrame(redrawRaf);
        redrawRaf = requestAnimationFrame(function () {
            redrawRaf = null;
            drawJoinSvgLines();
        });
    }

    function drawJoinSvgLines() {
        var stage = document.getElementById('qbe-canvas-stage');
        var svg = document.getElementById('qbe-canvas-svg');
        if (!stage || !svg) return;

        var cards = stage.querySelectorAll('.qbe-table-card');
        if (!qbeState.joins.length) {
            stage.style.paddingTop = '';
            var emptyW = Math.max(stage.scrollWidth, stage.clientWidth);
            var emptyH = Math.max(stage.scrollHeight, stage.clientHeight);
            svg.setAttribute('width', String(emptyW));
            svg.setAttribute('height', String(emptyH));
            svg.setAttribute('viewBox', '0 0 ' + emptyW + ' ' + emptyH);
            svg.innerHTML = '';
            return;
        }

        // Count non-adjacent joins FIRST so dynamic top padding is applied before measuring card rects
        var idxByAlias = {};
        for (var ci = 0; ci < cards.length; ci++) {
            idxByAlias[cards[ci].getAttribute('data-table-alias')] = parseInt(cards[ci].getAttribute('data-card-idx'), 10);
        }
        var nonAdjTotal = 0;
        for (var nj = 0; nj < qbeState.joins.length; nj++) {
            var jn0 = qbeState.joins[nj];
            if (idxByAlias[jn0.leftTable] !== undefined && idxByAlias[jn0.rightTable] !== undefined) {
                if (Math.abs(idxByAlias[jn0.leftTable] - idxByAlias[jn0.rightTable]) > 1) {
                    nonAdjTotal++;
                }
            }
        }
        stage.style.paddingTop = nonAdjTotal > 0 ? ((20 + nonAdjTotal * 24) + 'px') : '';

        var stageW = Math.max(stage.scrollWidth, stage.clientWidth);
        var stageH = Math.max(stage.scrollHeight, stage.clientHeight);
        svg.setAttribute('width', String(stageW));
        svg.setAttribute('height', String(stageH));
        svg.setAttribute('viewBox', '0 0 ' + stageW + ' ' + stageH);

        var stageRect = stage.getBoundingClientRect();
        var cardMap = {};
        for (var i = 0; i < cards.length; i++) {
            var al = cards[i].getAttribute('data-table-alias');
            var r = cards[i].getBoundingClientRect();
            cardMap[al] = {
                el: cards[i],
                idx: parseInt(cards[i].getAttribute('data-card-idx'), 10),
                left: r.left - stageRect.left,
                right: r.right - stageRect.left,
                top: r.top - stageRect.top,
                bottom: r.bottom - stageRect.top,
            };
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

        var parts = [];
        var archIdx = 0;

        for (var j = 0; j < qbeState.joins.length; j++) {
            var jn = qbeState.joins[j];
            var leftCard = cardMap[jn.leftTable];
            var rightCard = cardMap[jn.rightTable];
            if (!leftCard || !rightCard) continue;

            var jType = String(jn.type || 'INNER').toUpperCase();
            var leftIsLeft = leftCard.left <= rightCard.left;
            var aCard = leftIsLeft ? leftCard : rightCard;
            var bCard = leftIsLeft ? rightCard : leftCard;
            var aCol = leftIsLeft ? jn.leftCol : jn.rightCol;
            var bCol = leftIsLeft ? jn.rightCol : jn.leftCol;

            var y1 = getFieldAnchorY(aCard, aCol);
            var y2 = getFieldAnchorY(bCard, bCol);
            var x1 = aCard.right;
            var x2 = bCard.left;

            // Pill label reflects visual arrow direction of preserved table!
            var pillLabel = 'INNER';
            var tooltip = '';
            if (jType === 'INNER') {
                tooltip = 'INNER JOIN: ' + jn.leftTable + '.' + jn.leftCol + ' = ' + jn.rightTable + '.' + jn.rightCol + ' (клікніть, щоб змінити тип)';
            } else if (jType === 'LEFT') {
                pillLabel = leftIsLeft ? 'LEFT →' : '← LEFT';
                tooltip = 'LEFT JOIN: усі рядки з ' + jn.leftTable + ' + збіги з ' + jn.rightTable + ' (клікніть, щоб змінити тип)';
            } else {
                pillLabel = leftIsLeft ? '← RIGHT' : 'RIGHT →';
                tooltip = 'RIGHT JOIN: усі рядки з ' + jn.rightTable + ' + збіги з ' + jn.leftTable + ' (клікніть, щоб змінити тип)';
            }

            var pathD;
            var midX;
            var midY;
            var gapSpan = Math.abs(bCard.idx - aCard.idx);

            if (gapSpan <= 1) {
                var dx = Math.max(16, (x2 - x1) * 0.45);
                pathD = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
                    ' C ' + (x1 + dx).toFixed(1) + ' ' + y1.toFixed(1) + ', ' +
                    (x2 - dx).toFixed(1) + ' ' + y2.toFixed(1) + ', ' +
                    x2.toFixed(1) + ' ' + y2.toFixed(1);
                midX = (x1 + x2) / 2;
                midY = (y1 + y2) / 2;
            } else {
                // Route non-adjacent join cleanly along top arch so it never crosses intermediate cards or borders
                var archY = 12 + archIdx * 24;
                archIdx++;
                var ax = (aCard.left + aCard.right) / 2;
                var bx = (bCard.left + bCard.right) / 2;
                x1 = ax;
                y1 = aCard.top;
                x2 = bx;
                y2 = bCard.top;
                pathD = 'M ' + x1.toFixed(1) + ' ' + y1.toFixed(1) +
                    ' L ' + x1.toFixed(1) + ' ' + archY.toFixed(1) +
                    ' L ' + x2.toFixed(1) + ' ' + archY.toFixed(1) +
                    ' L ' + x2.toFixed(1) + ' ' + y2.toFixed(1);
                midX = (x1 + x2) / 2;
                midY = archY;
            }

            var pillW = Math.max(38, pillLabel.length * 5.8 + 10);
            var pillH = 16;
            var cls = 'qbe-join-group is-' + jType.toLowerCase();

            parts.push(
                '<g class="' + cls + '" data-join-idx="' + j + '" tabindex="0" role="button" aria-label="' + escHtml(tooltip) + '">' +
                '<title>' + escHtml(tooltip) + '</title>' +
                '<path class="qbe-join-hit" d="' + pathD + '"/>' +
                '<path class="qbe-join-path" d="' + pathD + '"/>' +
                '<circle class="qbe-join-dot" cx="' + x1.toFixed(1) + '" cy="' + y1.toFixed(1) + '" r="3"/>' +
                '<circle class="qbe-join-dot" cx="' + x2.toFixed(1) + '" cy="' + y2.toFixed(1) + '" r="3"/>' +
                '<rect class="qbe-join-pill-rect" x="' + (midX - pillW / 2).toFixed(1) + '" y="' + (midY - pillH / 2).toFixed(1) + '" width="' + pillW.toFixed(1) + '" height="' + pillH + '" rx="8"/>' +
                '<text class="qbe-join-pill-text" x="' + midX.toFixed(1) + '" y="' + (midY + 0.5).toFixed(1) + '" text-anchor="middle" dominant-baseline="central">' + escHtml(pillLabel) + '</text>' +
                '</g>'
            );
        }

        svg.innerHTML = parts.join('');
    }

    /* =============================================
       7. Rendering: Classic MS Access QBE Design Grid
       ============================================= */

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
        var cols = qbeState.columns;
        var showTotals = !!qbeState.totalsEnabled;
        var showOr = !!qbeState.showOrRow || cols.some(function (c) { return !!c.orCriteria; });

        // Header row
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

        // Row 1: Поле
        var fieldCells = ['<th class="qbe-grid-label-col">Поле</th>'];
        for (var f = 0; f < cols.length; f++) {
            var fc = cols[f];
            if (fc.isCustom) {
                var displayVal = fc.alias && fc.field.indexOf(':') === -1 ? (fc.alias + ': ' + fc.field) : fc.field;
                fieldCells.push(
                    '<td class="qbe-grid-col">' +
                    '<div class="qbe-custom-field-wrap">' +
                    '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + f + '" data-col-prop="customField" value="' + escHtml(displayVal) + '" placeholder="назва: вираз" aria-label="Власний вираз стовпця ' + (f + 1) + '">' +
                    '<button type="button" class="qbe-custom-back-btn" data-col-uncustom="' + f + '" title="Повернутися до списку полів">↩</button>' +
                    '</div>' +
                    '</td>'
                );
            } else {
                fieldCells.push('<td class="qbe-grid-col">' + buildFieldSelectHtml(fc, f) + '</td>');
            }
        }

        // Row 2: Таблиця
        var tableCells = ['<th class="qbe-grid-label-col">Таблиця</th>'];
        for (var t = 0; t < cols.length; t++) {
            var tblText = cols[t].isCustom ? '—' : (cols[t].table || '—');
            tableCells.push('<td class="qbe-grid-col qbe-grid-table-cell" title="' + escHtml(tblText) + '">' + escHtml(tblText) + '</td>');
        }

        // Optional Row: Групова операція
        var totalRowHtml = '';
        if (showTotals) {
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

        // Row: Сортування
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

        // Row: Вивід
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

        // Row: Умова відбору
        var critCells = ['<th class="qbe-grid-label-col">Умова відбору</th>'];
        for (var k = 0; k < cols.length; k++) {
            var critPh = k === 0 ? ' placeholder="' + escHtml('> 10 або "текст"') + '"' : '';
            critCells.push(
                '<td class="qbe-grid-col">' +
                '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + k + '" data-col-prop="criteria" value="' + escHtml(cols[k].criteria || '') + '"' + critPh + ' aria-label="Умова відбору стовпця ' + (k + 1) + '">' +
                '</td>'
            );
        }

        // Optional Row: Або
        var orRowHtml = '';
        if (showOr) {
            var orCells = ['<th class="qbe-grid-label-col">Або</th>'];
            for (var o = 0; o < cols.length; o++) {
                var orPh = o === 0 ? ' placeholder="Альтернативна умова"' : '';
                orCells.push(
                    '<td class="qbe-grid-col">' +
                    '<input type="text" class="qbe-grid-input is-mono" data-col-idx="' + o + '" data-col-prop="orCriteria" value="' + escHtml(cols[o].orCriteria || '') + '"' + orPh + ' aria-label="Умова Або стовпця ' + (o + 1) + '">' +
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

    function updateSqlPreview() {
        var compiled = compileQbeToSql(qbeState);
        if (compiled.error) {
            elSqlPreviewCode.textContent = '-- ' + compiled.error;
        } else {
            elSqlPreviewCode.textContent = compiled.sql;
        }
    }

    function renderCanvasAndSql() {
        renderToolbar();
        renderCanvas();
        updateSqlPreview();
    }

    function renderGridAndSql() {
        renderToolbar();
        renderGrid();
        updateSqlPreview();
    }

    function renderDesignerAll() {
        renderToolbar();
        renderCanvas();
        renderGrid();
        updateSqlPreview();
    }

    /* =============================================
       8. Query Execution & Auto-Grading
       ============================================= */

    function clearFeedback() {
        activeFeedbackAiCtx = null;
        isAiMenuOpen = false;
        if (aiToastTimer) {
            clearTimeout(aiToastTimer);
            aiToastTimer = null;
        }
        elFeedback.hidden = true;
        elFeedback.className = 'qbe-feedback';
        elFeedback.innerHTML = '';
    }

    function fallbackCopyText(text) {
        try {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.top = '-9999px';
            ta.style.left = '-9999px';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            return true;
        } catch (e) {
            return false;
        }
    }

    function copyPromptToClipboard(text) {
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
                // fall back to execCommand below
            }
        }
        fallbackCopyText(text);
    }

    function showAiToast(msg) {
        var elToast = document.getElementById('qbe-ai-toast');
        if (!elToast) return;
        elToast.textContent = msg;
        elToast.hidden = false;
        if (aiToastTimer) clearTimeout(aiToastTimer);
        aiToastTimer = setTimeout(function () {
            var t = document.getElementById('qbe-ai-toast');
            if (t) t.hidden = true;
            aiToastTimer = null;
        }, 4500);
    }

    function handleAiProviderAction(provider) {
        if (!activeFeedbackAiCtx) return;
        var fullPrompt = buildAiErrorPrompt(activeFeedbackAiCtx);
        var urlPrompt = buildAiUrlPrompt(activeFeedbackAiCtx, fullPrompt, AI_URL_MAX_ENCODED);

        // Initiate clipboard copy synchronously while current tab has focus
        copyPromptToClipboard(fullPrompt);

        var toastMsg = 'Промпт скопійовано';
        if (provider === 'chatgpt') {
            window.open('https://chatgpt.com/?q=' + encodeURIComponent(urlPrompt), '_blank', 'noopener');
            toastMsg = 'Відкрито ChatGPT із промптом';
        } else if (provider === 'claude') {
            window.open('https://claude.ai/new?q=' + encodeURIComponent(urlPrompt), '_blank', 'noopener');
            toastMsg = 'Відкрито Claude — натисніть Enter';
        } else if (provider === 'gemini') {
            window.open('https://gemini.google.com/app', '_blank', 'noopener');
            toastMsg = 'Промпт скопійовано — вставте в Gemini (Ctrl+V / ⌘V)';
        }

        closeAiMenu();
        showAiToast(toastMsg);
    }

    function buildAiHandoffHtml() {
        return (
            '<div class="qbe-feedback-actions">' +
            '<div class="qbe-ai-wrap">' +
            '<button type="button" class="qbe-ai-trigger" id="qbe-ai-trigger" aria-haspopup="menu" aria-expanded="false" aria-controls="qbe-ai-menu">' +
            '<svg class="qbe-ai-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/>' +
            '<path d="M19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8L19 3z"/>' +
            '</svg>' +
            '<span>Розібрати помилку з ШІ ▾</span>' +
            '</button>' +
            '<div class="qbe-ai-menu" id="qbe-ai-menu" role="menu" aria-label="Вибір ШІ-чату" hidden>' +
            '<button type="button" class="qbe-ai-item" role="menuitem" data-ai-provider="chatgpt">' +
            '<span class="qbe-ai-item-name">ChatGPT</span>' +
            '<span class="qbe-ai-item-hint">відкриє і відправить</span>' +
            '</button>' +
            '<button type="button" class="qbe-ai-item" role="menuitem" data-ai-provider="claude">' +
            '<span class="qbe-ai-item-name">Claude</span>' +
            '<span class="qbe-ai-item-hint">заповнить поле чату</span>' +
            '</button>' +
            '<button type="button" class="qbe-ai-item" role="menuitem" data-ai-provider="gemini">' +
            '<span class="qbe-ai-item-name">Gemini</span>' +
            '<span class="qbe-ai-item-hint">скопіює промпт + відкриє чат</span>' +
            '</button>' +
            '<div class="qbe-ai-divider" role="separator"></div>' +
            '<button type="button" class="qbe-ai-item is-copy" role="menuitem" data-ai-provider="copy">' +
            '<span class="qbe-ai-item-name">Скопіювати промпт</span>' +
            '</button>' +
            '</div>' +
            '</div>' +
            '<span class="qbe-ai-toast" id="qbe-ai-toast" role="status" aria-live="polite" hidden></span>' +
            '</div>'
        );
    }

    function showFeedback(type, heading, bodyHtml, aiContext) {
        activeFeedbackAiCtx = aiContext || null;
        isAiMenuOpen = false;
        if (aiToastTimer) {
            clearTimeout(aiToastTimer);
            aiToastTimer = null;
        }
        elFeedback.hidden = false;
        elFeedback.className = 'qbe-feedback is-' + type;
        elFeedback.innerHTML =
            '<div class="qbe-feedback-title">' + escHtml(heading) + '</div>' +
            (bodyHtml ? '<div class="qbe-feedback-body">' + bodyHtml + '</div>' : '') +
            (activeFeedbackAiCtx ? buildAiHandoffHtml() : '');
    }

    function renderQueryResults(resultSets, elapsedMs) {
        elResultsCard.hidden = false;
        if (!resultSets || !resultSets.length) {
            elResultsMeta.textContent = 'Виконано за ' + elapsedMs.toFixed(1) + ' мс';
            elResultsWrap.innerHTML = '<div class="qbe-empty-result">Запит повернув 0 рядків.</div>';
            return;
        }
        var last = resultSets[resultSets.length - 1];
        elResultsMeta.textContent =
            'Рядків: ' + last.values.length + ' · Стовпців: ' + last.columns.length + ' · ' + elapsedMs.toFixed(1) + ' мс';
        elResultsWrap.innerHTML = renderTableHtml(last.columns, last.values, 200);
    }

    function executeQbeQuery(shouldCheck) {
        if (!dbInstance) return;
        var compiled = compileQbeToSql(qbeState);
        if (compiled.error) {
            var compHeading = 'Бланк запиту ще не заповнено';
            showFeedback('warn', compHeading, escHtml(compiled.error), {
                db: getActiveDb(),
                task: getActiveTask(),
                state: cloneState(qbeState),
                sql: '',
                errorHeading: compHeading,
                errorDetail: String(compiled.error),
            });
            return;
        }

        saveDraft();
        updateSqlPreview();

        var t0 = performance.now();
        var userResults;
        try {
            userResults = dbInstance.exec(compiled.sql);
        } catch (err) {
            var execHeading = 'Помилка виконання запиту';
            var execMsg = err && err.message ? String(err.message) : String(err);
            showFeedback('error', execHeading, '<code>' + escHtml(execMsg) + '</code>', {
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
                nextBtnHtml = ' <button type="button" class="qbe-next-task-btn" id="qbe-btn-next-task">Наступне завдання →</button>';
            } else if (activeDbIndex + 1 < databases.length) {
                nextBtnHtml = ' <button type="button" class="qbe-next-task-btn" id="qbe-btn-next-db">Наступна база даних →</button>';
            }

            showFeedback(
                'success',
                'Правильно! Завдання зараховано.',
                'Ваш запит повернув усі ' + expected.values.length + ' очікуваних рядків за ' + elapsed.toFixed(1) + ' мс.' + nextBtnHtml
            );

            var nextTaskBtn = document.getElementById('qbe-btn-next-task');
            if (nextTaskBtn) {
                nextTaskBtn.addEventListener('click', function () {
                    selectTask(activeTaskIndex + 1, false);
                });
            }
            var nextDbBtn = document.getElementById('qbe-btn-next-db');
            if (nextDbBtn) {
                nextDbBtn.addEventListener('click', function () {
                    selectDatabase(activeDbIndex + 1);
                });
            }
        } else {
            showFeedback('warn', verdict.heading, verdict.body, {
                db: getActiveDb(),
                task: getActiveTask(),
                state: cloneState(qbeState),
                sql: compiled.sql,
                errorHeading: verdict.heading,
                errorDetail: extractPlainFeedbackText(verdict.body),
            });
        }
    }

    /* =============================================
       9. Schema Modal with 5-Row Live Preview
       ============================================= */

    function renderSchemaModalBody() {
        var db = getActiveDb();
        elSchemaModalTitle.textContent = 'Схема БД: ' + db.title;
        elSchemaModalSub.textContent = db.schema.length + ' табл. · ' + currentRelations.length + ' зв\'язк.';

        var html = [];
        for (var i = 0; i < db.schema.length; i++) {
            var tbl = db.schema[i];
            var isPrev = !!openModalPreviews[tbl.table];
            var colsHtml = tbl.columns.map(function (c) {
                var keyBadge = '';
                if (c.key) {
                    var isPk = c.key.indexOf('PK') !== -1;
                    var isFk = c.key.indexOf('FK') !== -1;
                    var cls = isPk && isFk ? 'pkfk' : (isPk ? 'pk' : 'fk');
                    keyBadge = '<span class="qbe-key-badge ' + cls + '">' + escHtml(c.key) + '</span>';
                }
                return (
                    '<li class="qbe-schema-col">' +
                    '<code>' + escHtml(c.name) + '</code>' +
                    '<span class="qbe-schema-col-type">' + escHtml(c.type) + '</span>' +
                    keyBadge +
                    '</li>'
                );
            }).join('');

            var previewHtml = '';
            if (isPrev) {
                if (!dbInstance) {
                    previewHtml = '<div class="qbe-empty-result">Завантаження SQLite…</div>';
                } else {
                    try {
                        var safeIdent = '"' + tbl.table.replace(/"/g, '""') + '"';
                        var res = dbInstance.exec('SELECT * FROM ' + safeIdent + ' LIMIT 5;');
                        previewHtml = res.length ? renderTableHtml(res[0].columns, res[0].values, 5) : '<div class="qbe-empty-result">Таблиця порожня.</div>';
                    } catch (err) {
                        previewHtml = '<div class="text-danger small">' + escHtml(err.message || String(err)) + '</div>';
                    }
                }
            }

            html.push(
                '<div class="qbe-schema-card">' +
                '<div class="qbe-schema-card-head">' +
                '<div><span class="qbe-schema-tbl-name">' + escHtml(tbl.table) + '</span><span class="qbe-schema-rows">' + tbl.rows + ' рядк.</span></div>' +
                '<div class="qbe-schema-card-btns">' +
                '<button type="button" class="qbe-schema-mini-btn" data-modal-add-table="' + escHtml(tbl.table) + '">+ На схему</button>' +
                '<button type="button" class="qbe-schema-mini-btn' + (isPrev ? ' active' : '') + '" data-modal-preview="' + escHtml(tbl.table) + '">' + (isPrev ? 'Сховати' : '5 рядків') + '</button>' +
                '</div>' +
                '</div>' +
                '<p class="qbe-schema-desc">' + escHtml(tbl.description) + '</p>' +
                '<ul class="qbe-schema-cols">' + colsHtml + '</ul>' +
                '<div class="qbe-schema-preview"' + (isPrev ? '' : ' hidden') + '>' + previewHtml + '</div>' +
                '</div>'
            );
        }

        elSchemaModalBody.innerHTML = '<div class="qbe-schema-grid">' + html.join('') + '</div>';
    }

    function openSchemaModal() {
        isSchemaModalOpen = true;
        elSchemaModal.hidden = false;
        document.body.classList.add('qbe-modal-open');
        renderSchemaModalBody();
        if (elSchemaModalClose) elSchemaModalClose.focus();
    }

    function closeSchemaModal() {
        if (!isSchemaModalOpen) return;
        isSchemaModalOpen = false;
        elSchemaModal.hidden = true;
        document.body.classList.remove('qbe-modal-open');
        if (elSchemaOpenBtn) elSchemaOpenBtn.focus();
    }

    /* =============================================
       10. Navigation & Event Bindings
       ============================================= */

    function selectDatabase(idx) {
        if (idx < 0 || idx >= databases.length) return;
        activeDbIndex = idx;
        activeTaskIndex = 0;
        openModalPreviews = {};
        setMobileTaskListOpen(false);
        currentRelations = extractSchemaRelations(getActiveDb());
        renderDbTabs();
        renderDbMeta();
        renderTaskList();
        renderActiveTask();
        initDatabaseInstance();
    }

    function selectTask(idx, shouldScrollMobile) {
        var db = getActiveDb();
        if (idx < 0 || idx >= db.tasks.length) return;
        activeTaskIndex = idx;
        setMobileTaskListOpen(false);
        renderTaskList();
        renderActiveTask();
        if (shouldScrollMobile && window.innerWidth < 768 && elWorkspacePanel) {
            elWorkspacePanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    elDbTabs.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-db-idx]');
        if (!btn) return;
        selectDatabase(parseInt(btn.getAttribute('data-db-idx'), 10));
    });

    elTaskList.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-task-idx]');
        if (!btn) return;
        selectTask(parseInt(btn.getAttribute('data-task-idx'), 10), false);
    });

    if (elMobileTaskToggle) {
        elMobileTaskToggle.addEventListener('click', function () {
            var currentlyOpen = elTasksPanel && elTasksPanel.classList.contains('is-mobile-open');
            setMobileTaskListOpen(!currentlyOpen);
        });
    }

    if (elMobilePrevTask) {
        elMobilePrevTask.addEventListener('click', function () {
            selectTask(activeTaskIndex - 1, false);
        });
    }

    if (elMobileNextTask) {
        elMobileNextTask.addEventListener('click', function () {
            selectTask(activeTaskIndex + 1, false);
        });
    }

    // Designer toolbar events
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
                saveDraft();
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
                    saveDraft();
                    renderCanvasAndSql();
                    renderJoinPopover();
                }
            }
        }
    });

    elBtnTotals.addEventListener('click', function () {
        qbeState.totalsEnabled = !qbeState.totalsEnabled;
        saveDraft();
        renderGridAndSql();
    });

    elBtnDistinct.addEventListener('click', function () {
        qbeState.distinct = !qbeState.distinct;
        saveDraft();
        renderToolbar();
        updateSqlPreview();
    });

    elLimitInput.addEventListener('input', function () {
        var clean = elLimitInput.value.replace(/[^0-9]/g, '');
        if (elLimitInput.value !== clean) elLimitInput.value = clean;
        qbeState.limit = clean;
        saveDraft();
        updateSqlPreview();
    });

    elBtnClear.addEventListener('click', function () {
        qbeState = createEmptyState();
        saveDraft();
        clearFeedback();
        elResultsCard.hidden = true;
        renderDesignerAll();
    });

    // Canvas events (quick add pills, remove table, click field, click join line)
    elCanvasPane.addEventListener('click', function (e) {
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
            cycleJoinType(parseInt(joinGrp.getAttribute('data-join-idx'), 10));
        }
    });

    elCanvasPane.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var joinGrp = e.target.closest('[data-join-idx]');
        if (joinGrp) {
            e.preventDefault();
            cycleJoinType(parseInt(joinGrp.getAttribute('data-join-idx'), 10));
        }
    });

    // Grid events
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
                saveDraft();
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
                saveDraft();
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
                saveDraft();
                renderGridAndSql();
            }
        }
    });

    if (elBtnAddCol) {
        elBtnAddCol.addEventListener('click', function () {
            qbeState.columns.push(createEmptyColumn());
            saveDraft();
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
                saveDraft();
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
            saveDraft();
            renderGridAndSql();
        } else if (prop === 'total') {
            col.total = el.value;
            if (col.total === 'WHERE') {
                col.show = false;
            }
            saveDraft();
            renderGridAndSql();
        } else if (prop === 'sort') {
            col.sort = el.value;
            saveDraft();
            updateSqlPreview();
        } else if (prop === 'show') {
            col.show = !!el.checked;
            saveDraft();
            updateSqlPreview();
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
            saveDraft();
            updateSqlPreview();
        } else if (prop === 'criteria') {
            col.criteria = el.value;
            saveDraft();
            updateSqlPreview();
        } else if (prop === 'orCriteria') {
            col.orCriteria = el.value;
            saveDraft();
            updateSqlPreview();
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
        saveDraft();
        renderGridAndSql();
    });

    // Action toolbar events
    elBtnCheck.addEventListener('click', function () {
        executeQbeQuery(true);
    });

    elBtnRun.addEventListener('click', function () {
        executeQbeQuery(false);
    });

    elBtnHint.addEventListener('click', function () {
        elHintBox.hidden = !elHintBox.hidden;
    });

    elBtnReference.addEventListener('click', function () {
        var task = getActiveTask();
        if (!task || !task.reference_qbe) return;
        qbeState = normalizeState(cloneState(task.reference_qbe));
        saveDraft();
        renderDesignerAll();
        showFeedback('info', 'Еталонний запит завантажено у конструктор', 'Розгляньте таблиці, зв\'язки та бланк QBE — тепер натисніть «✓ Перевірити», щоб виконати перевірку.');
    });

    if (elBtnSql && elSqlPreview) {
        elBtnSql.addEventListener('click', function () {
            setSqlPreviewOpen(elSqlPreview.hidden);
        });
    }

    // Schema Modal events
    elSchemaOpenBtn.addEventListener('click', function () {
        openSchemaModal();
    });

    elSchemaModal.addEventListener('click', function (e) {
        if (e.target.closest('[data-qbe-modal-close]')) {
            closeSchemaModal();
            return;
        }
        var addBtn = e.target.closest('[data-modal-add-table]');
        if (addBtn) {
            addTableToCanvas(addBtn.getAttribute('data-modal-add-table'));
            closeSchemaModal();
            return;
        }
        var prevBtn = e.target.closest('[data-modal-preview]');
        if (prevBtn) {
            var tn = prevBtn.getAttribute('data-modal-preview');
            if (openModalPreviews[tn]) delete openModalPreviews[tn];
            else openModalPreviews[tn] = true;
            renderSchemaModalBody();
        }
    });

    // Reset progress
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

    // AI error handoff dropdown events (delegated on feedback banner)
    if (elFeedback) {
        elFeedback.addEventListener('click', function (e) {
            var trigger = e.target.closest('#qbe-ai-trigger');
            if (trigger) {
                e.stopPropagation();
                var menu = document.getElementById('qbe-ai-menu');
                if (!menu) return;
                var next = !isAiMenuOpen;
                closeAllPopovers();
                isAiMenuOpen = next;
                menu.hidden = !next;
                trigger.setAttribute('aria-expanded', next ? 'true' : 'false');
                return;
            }

            var item = e.target.closest('[data-ai-provider]');
            if (item) {
                e.stopPropagation();
                handleAiProviderAction(item.getAttribute('data-ai-provider'));
            }
        });
    }

    // Close popovers on outside click / Escape
    document.addEventListener('click', function (e) {
        if ((isTableMenuOpen || isJoinPopoverOpen) && !e.target.closest('.qbe-dropdown-wrap')) {
            isTableMenuOpen = false;
            isJoinPopoverOpen = false;
            if (elTablePopover) elTablePopover.hidden = true;
            if (elJoinPopover) elJoinPopover.hidden = true;
            if (elBtnAddTable) elBtnAddTable.setAttribute('aria-expanded', 'false');
            if (elBtnAddJoin) elBtnAddJoin.setAttribute('aria-expanded', 'false');
        }
        if (isAiMenuOpen && !e.target.closest('.qbe-ai-wrap')) {
            closeAiMenu();
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            if (isSchemaModalOpen) {
                e.preventDefault();
                closeSchemaModal();
            } else if (isAiMenuOpen) {
                e.preventDefault();
                closeAiMenu();
                var aiTrigger = document.getElementById('qbe-ai-trigger');
                if (aiTrigger) aiTrigger.focus();
            } else if (isTableMenuOpen || isJoinPopoverOpen) {
                closeAllPopovers();
            }
        }
    });

    window.addEventListener('resize', scheduleRedrawJoins);

    /* =============================================
       11. Bootstrap & Load sql.js WASM
       ============================================= */

    currentRelations = extractSchemaRelations(getActiveDb());
    setControlsEnabled(false);
    renderProgress();
    renderDbTabs();
    renderDbMeta();
    renderTaskList();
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
