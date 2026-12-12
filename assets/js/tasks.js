(function () {
    'use strict';

    var dataEl = document.getElementById('tasks-catalog-data');
    if (!dataEl) return;

    var catalog;
    try {
        catalog = JSON.parse(dataEl.textContent);
    } catch (e) {
        return;
    }

    var ALL_TASKS = catalog.tasks || [];
    var TAXONOMY = catalog.taxonomy || {};
    var APPS = ['Excel', 'Word', 'PowerPoint', 'Access'];
    var LEVELS = ['Базова', 'Середня', 'Висока'];

    var state = {
        app: 'all',
        level: 'all',
        year: 'all',
        tags: [],
        onlySol: false,
        onlyVideo: false,
        onlyCriteria: false,
        q: ''
    };

    var appPillsEl = document.getElementById('tasks-app-pills');
    var levelPillsEl = document.getElementById('tasks-level-pills');
    var yearSelectEl = document.getElementById('tasks-year-select');
    var searchInputEl = document.getElementById('tasks-search-input');
    var searchClearEl = document.getElementById('tasks-search-clear');
    var chkSolEl = document.getElementById('tasks-chk-sol');
    var chkVideoEl = document.getElementById('tasks-chk-video');
    var chkCriteriaEl = document.getElementById('tasks-chk-criteria');
    var tagChipsEl = document.getElementById('tasks-tag-chips');
    var tagsHintEl = document.getElementById('tasks-tags-hint');
    var countEl = document.getElementById('tasks-results-count');
    var resetBtnEl = document.getElementById('tasks-reset-btn');
    var shareBtnEl = document.getElementById('tasks-share-btn');
    var toastEl = document.getElementById('tasks-toast');
    var gridEl = document.getElementById('tasks-grid');
    var emptyEl = document.getElementById('tasks-empty-state');
    var emptyResetBtnEl = document.getElementById('tasks-empty-reset');

    var toastTimer = null;

    function esc(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizeAppParam(val) {
        if (!val) return 'all';
        var low = val.trim().toLowerCase();
        for (var i = 0; i < APPS.length; i++) {
            if (APPS[i].toLowerCase() === low) return APPS[i];
        }
        return 'all';
    }

    function normalizeLevelParam(val) {
        if (!val) return 'all';
        var low = val.trim().toLowerCase();
        for (var i = 0; i < LEVELS.length; i++) {
            if (LEVELS[i].toLowerCase() === low) return LEVELS[i];
        }
        return 'all';
    }

    function getAvailableTags(app) {
        if (app !== 'all' && TAXONOMY[app]) {
            return TAXONOMY[app].slice();
        }
        var seen = {};
        var all = [];
        APPS.forEach(function (a) {
            (TAXONOMY[a] || []).forEach(function (t) {
                if (!seen[t]) {
                    seen[t] = true;
                    all.push(t);
                }
            });
        });
        return all;
    }

    function readFromURL() {
        var params = new URLSearchParams(window.location.search);
        state.app = normalizeAppParam(params.get('app'));
        state.level = normalizeLevelParam(params.get('level'));
        var yearParam = params.get('year');
        if (yearParam && yearSelectEl) {
            var hasYear = Array.prototype.some.call(yearSelectEl.options, function (o) {
                return o.value === yearParam;
            });
            state.year = hasYear ? yearParam : 'all';
        }
        state.onlySol = params.get('sol') === '1';
        state.onlyVideo = params.get('video') === '1';
        state.onlyCriteria = params.get('criteria') === '1';
        state.q = (params.get('q') || '').trim();

        var tagsParam = params.get('tags');
        if (tagsParam) {
            var valid = getAvailableTags(state.app);
            state.tags = tagsParam
                .split(',')
                .map(function (s) { return s.trim(); })
                .filter(function (t) { return t && valid.indexOf(t) !== -1; });
        } else {
            state.tags = [];
        }
    }

    function syncToURL() {
        var params = new URLSearchParams();
        if (state.app !== 'all') params.set('app', state.app.toLowerCase());
        if (state.level !== 'all') params.set('level', state.level);
        if (state.year !== 'all') params.set('year', state.year);
        if (state.tags.length > 0) params.set('tags', state.tags.join(','));
        if (state.onlySol) params.set('sol', '1');
        if (state.onlyVideo) params.set('video', '1');
        if (state.onlyCriteria) params.set('criteria', '1');
        if (state.q) params.set('q', state.q);

        var qs = params.toString();
        var nextUrl = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
        if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', nextUrl);
        }
    }

    function taskMatchesSearch(task, query) {
        if (!query) return true;
        var hay = [
            task.title,
            task.summary,
            task.app,
            task.year,
            task.stage,
            task.region,
            task.theme,
            task.difficulty,
            task.difficulty_reason,
            (task.tags || []).join(' '),
            (task.detected_features || []).join(' ')
        ].join(' ').toLowerCase();

        var tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
        for (var i = 0; i < tokens.length; i++) {
            if (hay.indexOf(tokens[i]) === -1) return false;
        }
        return true;
    }

    function filterTasks(overrides) {
        var cfg = {
            app: overrides && overrides.app !== undefined ? overrides.app : state.app,
            level: overrides && overrides.level !== undefined ? overrides.level : state.level,
            year: overrides && overrides.year !== undefined ? overrides.year : state.year,
            tags: overrides && overrides.tags !== undefined ? overrides.tags : state.tags,
            onlySol: overrides && overrides.onlySol !== undefined ? overrides.onlySol : state.onlySol,
            onlyVideo: overrides && overrides.onlyVideo !== undefined ? overrides.onlyVideo : state.onlyVideo,
            onlyCriteria: overrides && overrides.onlyCriteria !== undefined ? overrides.onlyCriteria : state.onlyCriteria,
            q: overrides && overrides.q !== undefined ? overrides.q : state.q
        };

        return ALL_TASKS.filter(function (t) {
            if (cfg.app !== 'all' && t.app !== cfg.app) return false;
            if (cfg.level !== 'all' && t.difficulty !== cfg.level) return false;
            if (cfg.year !== 'all' && t.year !== cfg.year) return false;
            if (cfg.onlySol && !t.solution_url) return false;
            if (cfg.onlyVideo && !t.video_url) return false;
            if (cfg.onlyCriteria && !t.criteria_url) return false;
            if (cfg.tags.length > 0) {
                for (var i = 0; i < cfg.tags.length; i++) {
                    if ((t.tags || []).indexOf(cfg.tags[i]) === -1) return false;
                }
            }
            if (!taskMatchesSearch(t, cfg.q)) return false;
            return true;
        });
    }

    function hasActiveFilters() {
        return (
            state.app !== 'all' ||
            state.level !== 'all' ||
            state.year !== 'all' ||
            state.tags.length > 0 ||
            state.onlySol ||
            state.onlyVideo ||
            state.onlyCriteria ||
            state.q.length > 0
        );
    }

    function syncControlsUI() {
        if (yearSelectEl) yearSelectEl.value = state.year;
        if (searchInputEl && searchInputEl.value !== state.q) searchInputEl.value = state.q;
        if (searchClearEl) searchClearEl.classList.toggle('visible', state.q.length > 0);

        [
            [chkSolEl, state.onlySol],
            [chkVideoEl, state.onlyVideo],
            [chkCriteriaEl, state.onlyCriteria]
        ].forEach(function (pair) {
            var el = pair[0];
            var checked = pair[1];
            if (!el) return;
            el.checked = checked;
            if (el.parentElement) el.parentElement.classList.toggle('checked', checked);
        });

        if (resetBtnEl) {
            resetBtnEl.style.display = hasActiveFilters() ? '' : 'none';
        }
    }

    function renderAppPills() {
        if (!appPillsEl) return;
        // Count tasks matching all filters EXCEPT app and app-specific tags
        var baseList = filterTasks({ app: 'all', tags: [] });
        var counts = { all: baseList.length };
        APPS.forEach(function (a) { counts[a] = 0; });
        baseList.forEach(function (t) {
            if (counts[t.app] !== undefined) counts[t.app]++;
        });

        var items = [{ key: 'all', label: 'Усі', dot: '' }].concat(
            APPS.map(function (a) {
                return { key: a, label: a, dot: a.toLowerCase() };
            })
        );

        appPillsEl.innerHTML = items.map(function (it) {
            var active = state.app === it.key ? ' active' : '';
            var dotHtml = it.dot ? '<span class="app-dot ' + it.dot + '"></span>' : '';
            return (
                '<button type="button" class="tasks-pill' + active + '" data-app="' + esc(it.key) + '">' +
                dotHtml + esc(it.label) +
                ' <span class="tasks-pill-count">' + counts[it.key] + '</span></button>'
            );
        }).join('');
    }

    function renderLevelPills() {
        if (!levelPillsEl) return;
        var baseList = filterTasks({ level: 'all' });
        var counts = { all: baseList.length, 'Базова': 0, 'Середня': 0, 'Висока': 0 };
        baseList.forEach(function (t) {
            if (counts[t.difficulty] !== undefined) counts[t.difficulty]++;
        });

        var items = [
            { key: 'all', label: 'Усі', dot: '' },
            { key: 'Базова', label: 'Базова', dot: 'lvl-basic' },
            { key: 'Середня', label: 'Середня', dot: 'lvl-medium' },
            { key: 'Висока', label: 'Висока', dot: 'lvl-high' }
        ];

        levelPillsEl.innerHTML = items.map(function (it) {
            var active = state.level === it.key ? ' active' : '';
            var dotHtml = it.dot ? '<span class="app-dot ' + it.dot + '"></span>' : '';
            return (
                '<button type="button" class="tasks-pill' + active + '" data-level="' + esc(it.key) + '">' +
                dotHtml + esc(it.label) +
                ' <span class="tasks-pill-count">' + counts[it.key] + '</span></button>'
            );
        }).join('');
    }

    function renderTagChips(currentFiltered) {
        if (!tagChipsEl) return;
        var available = getAvailableTags(state.app);
        // Count how many tasks would remain if this tag is active
        var counts = {};
        available.forEach(function (tag) {
            if (state.tags.indexOf(tag) !== -1) {
                counts[tag] = currentFiltered.length;
            } else {
                var c = 0;
                for (var i = 0; i < currentFiltered.length; i++) {
                    if ((currentFiltered[i].tags || []).indexOf(tag) !== -1) c++;
                }
                counts[tag] = c;
            }
        });

        if (tagsHintEl) {
            tagsHintEl.textContent = state.app === 'all'
                ? 'Усі навички (оберіть програму вище, щоб звузити список)'
                : 'Навички для ' + state.app + ' (можна обрати кілька)';
        }

        tagChipsEl.innerHTML = available.map(function (tag) {
            var isSelected = state.tags.indexOf(tag) !== -1;
            var cnt = counts[tag] || 0;
            var cls = 'tasks-tag-chip' + (isSelected ? ' active' : '') + (!isSelected && cnt === 0 ? ' dimmed' : '');
            return (
                '<button type="button" class="' + cls + '" data-tag="' + esc(tag) + '">' +
                esc(tag) + ' <span class="tasks-tag-chip-count">' + cnt + '</span></button>'
            );
        }).join('');
    }

    function diffClass(diff) {
        if (diff === 'Базова') return 'diff-basic';
        if (diff === 'Середня') return 'diff-medium';
        return 'diff-high';
    }

    function renderCards(tasks) {
        if (!gridEl || !emptyEl) return;

        if (countEl) {
            countEl.textContent = 'Знайдено: ' + tasks.length + ' із ' + ALL_TASKS.length + ' задач';
        }

        if (tasks.length === 0) {
            gridEl.innerHTML = '';
            gridEl.style.display = 'none';
            emptyEl.style.display = '';
            return;
        }

        gridEl.style.display = '';
        emptyEl.style.display = 'none';

        gridEl.innerHTML = tasks.map(function (t) {
            var appCls = 'app-' + t.app.toLowerCase();
            var dCls = diffClass(t.difficulty);
            var metaText = [t.year, t.stage, t.region].filter(Boolean).join(' · ');

            var tagsHtml = (t.tags || []).map(function (tag) {
                var active = state.tags.indexOf(tag) !== -1 ? ' active' : '';
                return '<button type="button" class="task-skill-btn' + active + '" data-card-tag="' + esc(tag) + '" title="Фільтрувати за навичкою">' + esc(tag) + '</button>';
            }).join('');

            var featsHtml = '';
            if (t.detected_features && t.detected_features.length > 0) {
                featsHtml =
                    '<div class="task-features-row">' +
                    '<span class="task-features-label">Виявлено у файлах:</span>' +
                    t.detected_features.map(function (f) {
                        return '<span class="task-feature-chip">' + esc(f) + '</span>';
                    }).join('') +
                    '</div>';
            }

            var actions = [];
            if (t.task_url) {
                actions.push('<a class="task-action-btn" href="' + esc(t.task_url) + '" target="_blank" rel="noopener"><i class="lni-files"></i> Умова</a>');
            }
            if (t.criteria_url) {
                actions.push('<a class="task-action-btn" href="' + esc(t.criteria_url) + '" target="_blank" rel="noopener"><i class="lni-list"></i> Критерії</a>');
            }
            if (t.solution_url) {
                actions.push('<a class="task-action-btn sol" href="' + esc(t.solution_url) + '" target="_blank" rel="noopener"><i class="lni-check-mark-circle"></i> Авторський</a>');
            }
            if (t.video_url) {
                actions.push('<a class="task-action-btn video" href="' + esc(t.video_url) + '" target="_blank" rel="noopener"><i class="lni-youtube"></i> Відеорозбір</a>');
            }

            return (
                '<article class="task-card" data-id="' + esc(t.id) + '">' +
                '  <div>' +
                '    <div class="task-card-top">' +
                '      <div class="task-card-badges">' +
                '        <span class="task-app-badge ' + appCls + '">' + esc(t.app) + '</span>' +
                '        <span class="task-round-meta">' + esc(metaText) + '</span>' +
                '      </div>' +
                '      <span class="task-diff-pill ' + dCls + '" tabindex="0" data-tooltip="' + esc(t.difficulty_reason) + '" title="' + esc(t.difficulty_reason) + '">' +
                '        ' + esc(t.difficulty) + ' <span class="diff-info-icon" aria-hidden="true">ⓘ</span>' +
                '      </span>' +
                '    </div>' +
                '    <h5 class="task-card-title">' + esc(t.title) + '</h5>' +
                '    <p class="task-card-summary">' + esc(t.summary) + '</p>' +
                '    <div class="task-card-tags">' + tagsHtml + '</div>' +
                '  </div>' +
                '  <div>' +
                     featsHtml +
                '    <div class="task-card-actions">' + actions.join('') + '</div>' +
                '  </div>' +
                '</article>'
            );
        }).join('');
    }

    function renderAll() {
        syncControlsUI();
        syncToURL();
        var filtered = filterTasks();
        renderAppPills();
        renderLevelPills();
        renderTagChips(filtered);
        renderCards(filtered);
    }

    function toggleTag(tag) {
        var idx = state.tags.indexOf(tag);
        if (idx === -1) {
            state.tags.push(tag);
        } else {
            state.tags.splice(idx, 1);
        }
        renderAll();
    }

    function resetFilters() {
        state.app = 'all';
        state.level = 'all';
        state.year = 'all';
        state.tags = [];
        state.onlySol = false;
        state.onlyVideo = false;
        state.onlyCriteria = false;
        state.q = '';
        renderAll();
    }

    function showToast(message) {
        if (!toastEl) return;
        toastEl.textContent = message;
        toastEl.classList.add('show');
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toastEl.classList.remove('show');
        }, 2400);
    }

    function copyShareUrl() {
        var url = window.location.href;
        function onSuccess() {
            showToast('Посилання на добірку скопійовано!');
            if (shareBtnEl) {
                shareBtnEl.classList.add('copied');
                var orig = shareBtnEl.getAttribute('data-orig-html') || shareBtnEl.innerHTML;
                shareBtnEl.setAttribute('data-orig-html', orig);
                shareBtnEl.innerHTML = '<i class="lni-checkmark"></i> Скопійовано!';
                setTimeout(function () {
                    shareBtnEl.classList.remove('copied');
                    shareBtnEl.innerHTML = orig;
                }, 2000);
            }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(url).then(onSuccess, fallbackCopy);
        } else {
            fallbackCopy();
        }
        function fallbackCopy() {
            var ta = document.createElement('textarea');
            ta.value = url;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try {
                document.execCommand('copy');
                onSuccess();
            } catch (err) {
                showToast('Скопіюйте URL з адресного рядка');
            }
            document.body.removeChild(ta);
        }
    }

    // Event bindings
    if (appPillsEl) {
        appPillsEl.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-app]');
            if (!btn) return;
            var nextApp = btn.getAttribute('data-app');
            if (nextApp === state.app) return;
            state.app = nextApp;
            var valid = getAvailableTags(state.app);
            state.tags = state.tags.filter(function (t) { return valid.indexOf(t) !== -1; });
            renderAll();
        });
    }

    if (levelPillsEl) {
        levelPillsEl.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-level]');
            if (!btn) return;
            state.level = btn.getAttribute('data-level');
            renderAll();
        });
    }

    if (tagChipsEl) {
        tagChipsEl.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-tag]');
            if (!btn) return;
            toggleTag(btn.getAttribute('data-tag'));
        });
    }

    if (gridEl) {
        gridEl.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-card-tag]');
            if (!btn) return;
            toggleTag(btn.getAttribute('data-card-tag'));
        });
    }

    if (yearSelectEl) {
        yearSelectEl.addEventListener('change', function () {
            state.year = yearSelectEl.value;
            renderAll();
        });
    }

    if (searchInputEl) {
        searchInputEl.addEventListener('input', function () {
            state.q = searchInputEl.value.trim();
            renderAll();
        });
    }

    if (searchClearEl) {
        searchClearEl.addEventListener('click', function () {
            state.q = '';
            if (searchInputEl) {
                searchInputEl.value = '';
                searchInputEl.focus();
            }
            renderAll();
        });
    }

    if (chkSolEl) {
        chkSolEl.addEventListener('change', function () {
            state.onlySol = chkSolEl.checked;
            renderAll();
        });
    }
    if (chkVideoEl) {
        chkVideoEl.addEventListener('change', function () {
            state.onlyVideo = chkVideoEl.checked;
            renderAll();
        });
    }
    if (chkCriteriaEl) {
        chkCriteriaEl.addEventListener('change', function () {
            state.onlyCriteria = chkCriteriaEl.checked;
            renderAll();
        });
    }

    if (resetBtnEl) resetBtnEl.addEventListener('click', resetFilters);
    if (emptyResetBtnEl) emptyResetBtnEl.addEventListener('click', resetFilters);
    if (shareBtnEl) shareBtnEl.addEventListener('click', copyShareUrl);

    readFromURL();
    renderAll();
})();
