(function () {
    'use strict';

    function track(eventName, params) {
        if (typeof window.itolympTrack === 'function') {
            window.itolympTrack(eventName, params || {});
        }
    }

    function clip(val, maxLen) {
        var s = String(val || '').replace(/\s+/g, ' ').trim();
        var limit = maxLen || 100;
        return s.length > limit ? s.slice(0, limit) : s;
    }

    function normalizePathSlug(pathname) {
        return String(pathname || '/').replace(/^\/+|\/+$/g, '') || 'home';
    }

    function classifyCourseLink(href, label) {
        var url = String(href || '').toLowerCase();
        var text = String(label || '').toLowerCase();
        if (/(^|\/\/)(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(url)) {
            return { eventName: 'lesson_open', resourceType: 'video' };
        }
        if (
            /(^|\/\/)(drive|docs)\.google\.com\//.test(url) ||
            /\.(pdf|zip|rar|7z|xlsx?|docx?|pptx?|accdb|mdb|csv|py|txt)(\?|#|$)/.test(url) ||
            /завантаж|файл|матеріал|конспект|презентац|заготовк/.test(text)
        ) {
            return { eventName: 'course_material_click', resourceType: 'material' };
        }
        return { eventName: 'course_material_click', resourceType: 'practice' };
    }

    document.addEventListener('click', function (ev) {
        if (!ev.target || !ev.target.closest) return;

        // 1. Course lesson video & material clicks
        var courseLink = ev.target.closest('.single-blog a[href]');
        if (courseLink) {
            var card = courseLink.closest('.single-blog');
            var grid = courseLink.closest('[data-course-slug]');
            var titleEl = card ? card.querySelector('.blog-title') : null;
            var numEl = card ? card.querySelector('.blog-content > span') : null;
            var label = clip(courseLink.textContent, 80);
            var href = courseLink.getAttribute('href') || '';
            var kind = classifyCourseLink(courseLink.href || href, label);

            track(kind.eventName, {
                course: clip(grid ? grid.getAttribute('data-course-slug') : normalizePathSlug(window.location.pathname), 40),
                lesson_number: clip(numEl ? numEl.textContent : '', 30),
                lesson_title: clip(titleEl ? titleEl.textContent : '', 100),
                resource_type: kind.resourceType,
                link_label: label,
                link_url: clip(courseLink.href || href, 100),
            });
            return;
        }

        // 2. Olympiad archive links (tasks, solutions, video walkthroughs)
        var archiveLink = ev.target.closest('.olympiad-archive-table a.archive-link[href]');
        if (archiveLink) {
            var row = archiveLink.closest('tr.archive-data-row');
            var cell = archiveLink.closest('td');
            var colLabel = cell ? String(cell.getAttribute('data-col-label') || '') : '';
            var resourceType = 'doc';
            if (archiveLink.classList.contains('video-ours')) {
                resourceType = 'video_ours';
            } else if (archiveLink.classList.contains('video-partial')) {
                resourceType = 'video_partial';
            } else if (archiveLink.classList.contains('video-ext')) {
                resourceType = 'video_external';
            } else if (archiveLink.classList.contains('video')) {
                resourceType = 'video';
            } else if (colLabel.indexOf('Завдання') !== -1) {
                resourceType = 'tasks';
            } else if (colLabel.indexOf('Розв') !== -1) {
                resourceType = 'solutions';
            }

            track('olympiad_resource_click', {
                year: clip(row ? row.getAttribute('data-year') : '', 20),
                stage: clip(row ? row.getAttribute('data-stage') : '', 40),
                region: clip(row ? row.getAttribute('data-region') : '', 60),
                resource_type: resourceType,
                link_label: clip(archiveLink.textContent, 80),
                link_url: clip(archiveLink.href || archiveLink.getAttribute('href') || '', 100),
            });
        }
    });

    // 3. Olympiad archive filter selections
    document.addEventListener('change', function (ev) {
        var el = ev.target;
        if (!el || el.tagName !== 'SELECT') return;
        var filterType = '';
        if (el.hasAttribute('data-archive-year-filter')) filterType = 'year';
        else if (el.hasAttribute('data-archive-stage-filter')) filterType = 'stage';
        else if (el.hasAttribute('data-archive-region-filter')) filterType = 'region';
        else if (el.hasAttribute('data-archive-video-filter')) filterType = 'video';
        if (!filterType) return;

        var val = String(el.value || '');
        if (!val || val === 'all') return;
        track('olympiad_filter_change', {
            filter_type: filterType,
            filter_value: clip(val, 60),
        });
    });
})();
