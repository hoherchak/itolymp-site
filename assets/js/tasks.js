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
    var PAGE_SIZE = 12;
    var MAX_CARD_TAGS = 3;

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

    var tagsDrawerOpen = false;
    var visibleLimit = PAGE_SIZE;
    var lastFiltered = ALL_TASKS;

    var appPillsEl = document.getElementById('tasks-app-pills');
    var levelSelectEl = document.getElementById('tasks-level-select');
    var yearSelectEl = document.getElementById('tasks-year-select');
    var searchInputEl = document.getElementById('tasks-search-input');
    var searchClearEl = document.getElementById('tasks-search-clear');
    var toggleSolEl = document.getElementById('tasks-toggle-sol');
    var toggleVideoEl = document.getElementById('tasks-toggle-video');
    var toggleCriteriaEl = document.getElementById('tasks-toggle-criteria');
    var tagsToggleEl = document.getElementById('tasks-tags-toggle');
    var tagsToggleLabelEl = document.getElementById('tasks-tags-toggle-label');
    var tagsDrawerEl = document.getElementById('tasks-tags-drawer');
    var tagChipsEl = document.getElementById('tasks-tag-chips');
    var activeTagsEl = document.getElementById('tasks-active-tags');
    var countEl = document.getElementById('tasks-results-count');
    var resetBtnEl = document.getElementById('tasks-reset-btn');
    var shareBtnEl = document.getElementById('tasks-share-btn');
    var toastEl = document.getElementById('tasks-toast');
    var gridEl = document.getElementById('tasks-grid');
    var loadMoreWrapEl = document.getElementById('tasks-load-more-wrap');
    var loadMoreBtnEl = document.getElementById('tasks-load-more-btn');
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

    function pluralTasks(n) {
        var mod10 = n % 10;
        var mod100 = n % 100;
        if (mod10 === 1 && mod100 !== 11) return 'задача';
        if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'задачі';
        return 'задач';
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

        // Support both ?tags=a,b and ?tag=a query styles
        var rawTags = [];
        var tagsParam = params.get('tags');
        if (tagsParam) {
            tagsParam.split(',').forEach(function (s) {
                var trimmed = s.trim();
                if (trimmed) rawTags.push(trimmed);
            });
        }
        var singleTags = params.getAll('tag');
        singleTags.forEach(function (entry) {
            entry.split(',').forEach(function (s) {
                var trimmed = s.trim();
                if (trimmed) rawTags.push(trimmed);
            });
        });

        var valid = getAvailableTags(state.app);
        var unique = [];
        rawTags.forEach(function (t) {
            if (valid.indexOf(t) !== -1 && unique.indexOf(t) === -1) {
                unique.push(t);
            }
        });
        state.tags = unique;

        // Progressive disclosure: collapsed on 'all', auto-expanded on specific app
        tagsDrawerOpen = state.app !== 'all';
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

    function syncTagsDrawerUI() {
        if (tagsDrawerEl) {
            tagsDrawerEl.hidden = !tagsDrawerOpen;
        }
        if (tagsToggleEl) {
            tagsToggleEl.setAttribute('aria-expanded', tagsDrawerOpen ? 'true' : 'false');
            tagsToggleEl.classList.toggle('has-active', state.tags.length > 0);
        }
        if (tagsToggleLabelEl) {
            tagsToggleLabelEl.textContent = state.tags.length > 0
                ? 'Навички (' + state.tags.length + ')'
                : 'Навички';
        }
    }

    function syncControlsUI() {
        if (levelSelectEl) {
            levelSelectEl.value = state.level;
            levelSelectEl.classList.toggle('active', state.level !== 'all');
        }
        if (yearSelectEl) {
            yearSelectEl.value = state.year;
            yearSelectEl.classList.toggle('active', state.year !== 'all');
        }
        if (searchInputEl && searchInputEl.value !== state.q) {
            searchInputEl.value = state.q;
        }
        if (searchClearEl) {
            searchClearEl.classList.toggle('visible', state.q.length > 0);
        }

        [
            [toggleSolEl, state.onlySol],
            [toggleVideoEl, state.onlyVideo],
            [toggleCriteriaEl, state.onlyCriteria]
        ].forEach(function (pair) {
            var el = pair[0];
            var active = pair[1];
            if (!el) return;
            el.classList.toggle('active', active);
            el.setAttribute('aria-pressed', active ? 'true' : 'false');
        });

        if (resetBtnEl) {
            resetBtnEl.style.display = hasActiveFilters() ? '' : 'none';
        }

        syncTagsDrawerUI();
    }

    function renderAppTabs() {
        if (!appPillsEl) return;
        var baseList = filterTasks({ app: 'all', tags: [] });
        var counts = { all: baseList.length };
        APPS.forEach(function (a) { counts[a] = 0; });
        baseList.forEach(function (t) {
            if (counts[t.app] !== undefined) counts[t.app]++;
        });

        var items = [{ key: 'all', label: 'Усі' }].concat(
            APPS.map(function (a) {
                return { key: a, label: a };
            })
        );

        appPillsEl.innerHTML = items.map(function (it) {
            var isActive = state.app === it.key;
            var cls = 'tasks-app-tab' + (isActive ? ' active' : '');
            return (
                '<button type="button" role="tab" aria-selected="' + (isActive ? 'true' : 'false') + '" class="' + cls + '" data-app="' + esc(it.key) + '">' +
                esc(it.label) +
                '<span class="tasks-tab-count">' + counts[it.key] + '</span></button>'
            );
        }).join('');
    }

    function renderTagChips(currentFiltered) {
        if (!tagChipsEl) return;
        var available = getAvailableTags(state.app);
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

        tagChipsEl.innerHTML = available.map(function (tag) {
            var isSelected = state.tags.indexOf(tag) !== -1;
            var cnt = counts[tag] || 0;
            var cls = 'tasks-tag-chip' + (isSelected ? ' active' : '') + (!isSelected && cnt === 0 ? ' dimmed' : '');
            return (
                '<button type="button" class="' + cls + '" data-tag="' + esc(tag) + '" aria-pressed="' + (isSelected ? 'true' : 'false') + '">' +
                esc(tag) + ' <span class="tasks-tag-chip-count">' + cnt + '</span></button>'
            );
        }).join('');
    }

    function renderActiveTagsBar() {
        if (!activeTagsEl) return;
        if (state.tags.length === 0) {
            activeTagsEl.innerHTML = '';
            activeTagsEl.style.display = 'none';
            return;
        }
        activeTagsEl.style.display = '';
        activeTagsEl.innerHTML = state.tags.map(function (tag) {
            return (
                '<button type="button" class="tasks-active-chip" data-remove-tag="' + esc(tag) + '" title="Прибрати навичку">' +
                esc(tag) + ' <span class="tasks-active-chip-x" aria-hidden="true">&times;</span></button>'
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
            if (hasActiveFilters()) {
                countEl.textContent = tasks.length + ' із ' + ALL_TASKS.length + ' ' + pluralTasks(ALL_TASKS.length);
            } else {
                countEl.textContent = tasks.length + ' ' + pluralTasks(tasks.length);
            }
        }

        if (tasks.length === 0) {
            gridEl.innerHTML = '';
            gridEl.style.display = 'none';
            if (loadMoreWrapEl) loadMoreWrapEl.style.display = 'none';
            emptyEl.style.display = '';
            return;
        }

        gridEl.style.display = '';
        emptyEl.style.display = 'none';

        var visibleTasks = tasks.slice(0, visibleLimit);

        gridEl.innerHTML = visibleTasks.map(function (t) {
            var appCls = 'app-' + t.app.toLowerCase();
            var dCls = diffClass(t.difficulty);
            var metaText = [t.year, t.stage, t.region].filter(Boolean).join(' · ');

            // Prioritize currently selected tags in the 3 visible slots
            var allTags = (t.tags || []).slice();
            if (state.tags.length > 0 && allTags.length > MAX_CARD_TAGS) {
                allTags.sort(function (a, b) {
                    var aSel = state.tags.indexOf(a) !== -1 ? 0 : 1;
                    var bSel = state.tags.indexOf(b) !== -1 ? 0 : 1;
                    return aSel - bSel;
                });
            }
            var shownTags = allTags.slice(0, MAX_CARD_TAGS);
            var hiddenTags = allTags.slice(MAX_CARD_TAGS);

            var tagsHtml = shownTags.map(function (tag) {
                var active = state.tags.indexOf(tag) !== -1 ? ' active' : '';
                return '<button type="button" class="task-skill-btn' + active + '" data-card-tag="' + esc(tag) + '" title="Фільтрувати за навичкою">' + esc(tag) + '</button>';
            }).join('');

            if (hiddenTags.length > 0) {
                tagsHtml += '<span class="task-skill-more" title="' + esc(hiddenTags.join(', ')) + '">+' + hiddenTags.length + '</span>';
            }

            var actions = [];
            if (t.task_url) {
                actions.push('<a class="task-action-btn primary" href="' + esc(t.task_url) + '" target="_blank" rel="noopener"><i class="lni-files" aria-hidden="true"></i> Умова</a>');
            }
            if (t.criteria_url) {
                actions.push('<a class="task-action-btn" href="' + esc(t.criteria_url) + '" target="_blank" rel="noopener"><i class="lni-list" aria-hidden="true"></i> Критерії</a>');
            }
            if (t.solution_url) {
                actions.push('<a class="task-action-btn" href="' + esc(t.solution_url) + '" target="_blank" rel="noopener"><i class="lni-check-mark-circle task-icon-sol" aria-hidden="true"></i> Розв\'язок</a>');
            }
            if (t.video_url) {
                actions.push('<a class="task-action-btn" href="' + esc(t.video_url) + '" target="_blank" rel="noopener"><i class="lni-youtube task-icon-video" aria-hidden="true"></i> Відео</a>');
            }

            return (
                '<article class="task-card" data-id="' + esc(t.id) + '">' +
                '  <div class="task-card-top">' +
                '    <div class="task-card-badges">' +
                '      <span class="task-app-badge ' + appCls + '">' + esc(t.app) + '</span>' +
                '      <span class="task-round-meta">' + esc(metaText) + '</span>' +
                '    </div>' +
                '    <span class="task-diff-indicator ' + dCls + '" title="' + esc(t.difficulty_reason || t.difficulty) + '">' +
                '      <span class="task-diff-dot" aria-hidden="true"></span>' + esc(t.difficulty) +
                '    </span>' +
                '  </div>' +
                '  <h5 class="task-card-title">' + esc(t.title) + '</h5>' +
                '  <p class="task-card-summary">' + esc(t.summary) + '</p>' +
                '  <div class="task-card-tags">' + tagsHtml + '</div>' +
                '  <div class="task-card-actions">' + actions.join('') + '</div>' +
                '</article>'
            );
        }).join('');

        if (loadMoreWrapEl && loadMoreBtnEl) {
            var remaining = tasks.length - visibleTasks.length;
            if (remaining > 0) {
                loadMoreWrapEl.style.display = '';
                loadMoreBtnEl.textContent = 'Показати ще (' + remaining + ')';
            } else {
                loadMoreWrapEl.style.display = 'none';
            }
        }
    }

    function renderAll() {
        visibleLimit = PAGE_SIZE;
        syncControlsUI();
        syncToURL();
        var filtered = filterTasks();
        lastFiltered = filtered;
        renderAppTabs();
        renderTagChips(filtered);
        renderActiveTagsBar();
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
        tagsDrawerOpen = false;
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
                shareBtnEl.innerHTML = '<i class="lni-checkmark" aria-hidden="true"></i> Скопійовано';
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
            // Auto-expand compact ~8 app-specific tags; collapse when returning to 'all'
            tagsDrawerOpen = state.app !== 'all';
            renderAll();
        });
    }

    if (levelSelectEl) {
        levelSelectEl.addEventListener('change', function () {
            state.level = levelSelectEl.value;
            renderAll();
        });
    }

    if (yearSelectEl) {
        yearSelectEl.addEventListener('change', function () {
            state.year = yearSelectEl.value;
            renderAll();
        });
    }

    if (toggleSolEl) {
        toggleSolEl.addEventListener('click', function () {
            state.onlySol = !state.onlySol;
            renderAll();
        });
    }

    if (toggleVideoEl) {
        toggleVideoEl.addEventListener('click', function () {
            state.onlyVideo = !state.onlyVideo;
            renderAll();
        });
    }

    if (toggleCriteriaEl) {
        toggleCriteriaEl.addEventListener('click', function () {
            state.onlyCriteria = !state.onlyCriteria;
            renderAll();
        });
    }

    if (tagsToggleEl) {
        tagsToggleEl.addEventListener('click', function () {
            tagsDrawerOpen = !tagsDrawerOpen;
            syncTagsDrawerUI();
        });
    }

    if (tagChipsEl) {
        tagChipsEl.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-tag]');
            if (!btn) return;
            toggleTag(btn.getAttribute('data-tag'));
        });
    }

    if (activeTagsEl) {
        activeTagsEl.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-remove-tag]');
            if (!btn) return;
            toggleTag(btn.getAttribute('data-remove-tag'));
        });
    }

    if (gridEl) {
        gridEl.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-card-tag]');
            if (!btn) return;
            toggleTag(btn.getAttribute('data-card-tag'));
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

    if (loadMoreBtnEl) {
        loadMoreBtnEl.addEventListener('click', function () {
            visibleLimit += PAGE_SIZE;
            renderCards(lastFiltered);
        });
    }

    if (resetBtnEl) resetBtnEl.addEventListener('click', resetFilters);
    if (emptyResetBtnEl) emptyResetBtnEl.addEventListener('click', resetFilters);
    if (shareBtnEl) shareBtnEl.addEventListener('click', copyShareUrl);

    readFromURL();
    renderAll();
})();
