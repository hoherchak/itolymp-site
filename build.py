#!/usr/bin/env python3
"""Config-driven static site generator for itolymp.com (GitHub Pages).

Usage:
  python3 build.py
"""
from datetime import date
import hashlib
import html as htmllib
import json
import re
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
DATA_DIR = ROOT_DIR / "data"
SRC_DIR = ROOT_DIR / "src"
CUSTOM_CSS_VERSION = hashlib.sha256((ROOT_DIR / "assets" / "css" / "custom.css").read_bytes()).hexdigest()[:8]
AI_HANDOFF_CSS_PATH = ROOT_DIR / "assets" / "css" / "ai-handoff.css"
AI_HANDOFF_CSS_VERSION = (
    hashlib.sha256(AI_HANDOFF_CSS_PATH.read_bytes()).hexdigest()[:8]
    if AI_HANDOFF_CSS_PATH.exists()
    else "dev"
)
QBE_CSS_PATH = ROOT_DIR / "assets" / "css" / "qbe.css"
QBE_CSS_VERSION = (
    hashlib.sha256(QBE_CSS_PATH.read_bytes()).hexdigest()[:8]
    if QBE_CSS_PATH.exists()
    else "dev"
)
AI_HANDOFF_JS_PATH = ROOT_DIR / "assets" / "js" / "ai-handoff.js"
AI_HANDOFF_JS_VERSION = (
    hashlib.sha256(AI_HANDOFF_JS_PATH.read_bytes()).hexdigest()[:8]
    if AI_HANDOFF_JS_PATH.exists()
    else "dev"
)
SQL_TRAINER_JS_PATH = ROOT_DIR / "assets" / "js" / "sql-trainer.js"
SQL_TRAINER_JS_VERSION = (
    hashlib.sha256(SQL_TRAINER_JS_PATH.read_bytes()).hexdigest()[:8]
    if SQL_TRAINER_JS_PATH.exists()
    else "dev"
)
GUIDE_SANDBOXES_JS_PATH = ROOT_DIR / "assets" / "js" / "guide-sandboxes.js"
GUIDE_SANDBOXES_JS_VERSION = (
    hashlib.sha256(GUIDE_SANDBOXES_JS_PATH.read_bytes()).hexdigest()[:8]
    if GUIDE_SANDBOXES_JS_PATH.exists()
    else "dev"
)
ANALYTICS_JS_PATH = ROOT_DIR / "assets" / "js" / "analytics.js"
ANALYTICS_JS_VERSION = (
    hashlib.sha256(ANALYTICS_JS_PATH.read_bytes()).hexdigest()[:8]
    if ANALYTICS_JS_PATH.exists()
    else "dev"
)


def esc(val: str) -> str:
    return htmllib.escape(str(val or ""), quote=True)


def render_head(
    site: dict,
    title: str,
    description: str,
    canonical_path: str,
    root: str,
    extra_css: list | None = None,
    og_image: str = "assets/images/og/og-home.png",
    og_type: str = "website",
    json_ld: list | dict | None = None,
) -> str:
    domain = site["domain"].rstrip("/")
    canonical_url = f"{domain}{canonical_path}"
    og_image_url = f"{domain}/{og_image.lstrip('/')}"
    ga_id = site.get("ga_id", "")
    adsense = site.get("adsense_client", "")
    ga_block = ""
    if ga_id:
        ga_block = f"""    <!-- Global site tag (gtag.js) - Google Analytics (production domain only) -->
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){{dataLayer.push(arguments);}}
      (function () {{
        var host = (window.location && window.location.hostname || '').toLowerCase();
        var isProd = host === 'itolymp.com' || host === 'www.itolymp.com';
        window.__itolympGaEnabled = isProd;
        window.itolympTrack = function (eventName, params) {{
          if (!isProd || !eventName) return;
          gtag('event', eventName, params || {{}});
        }};
        if (!isProd) return;
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.googletagmanager.com/gtag/js?id={esc(ga_id)}';
        document.head.appendChild(s);
        gtag('js', new Date());
        gtag('config', '{esc(ga_id)}');
      }})();
    </script>"""
    ads_block = ""
    if adsense:
        ads_block = f'    <script data-ad-client="{esc(adsense)}" async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"></script>'
    extra_css_block = ""
    if extra_css:
        extra_css_block = "\n" + "\n".join(
            f'    <link rel="stylesheet" href="{esc(href)}">'
            for href in extra_css
        )
    json_ld_block = ""
    if json_ld:
        schemas = json_ld if isinstance(json_ld, list) else [json_ld]
        parts = []
        for sch in schemas:
            payload = json.dumps(sch, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
            parts.append(f'    <script type="application/ld+json">{payload}</script>')
        json_ld_block = "\n" + "\n".join(parts)

    return f"""<!doctype html>
<html lang="uk">
<head>
    <meta charset="utf-8">
    <meta http-equiv="x-ua-compatible" content="ie=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
    <meta name="description" content="{esc(description)}">
    <title>{esc(title)}</title>
    <link rel="canonical" href="{esc(canonical_url)}">

    <meta property="og:type" content="{esc(og_type)}">
    <meta property="og:locale" content="uk_UA">
    <meta property="og:url" content="{esc(canonical_url)}">
    <meta property="og:title" content="{esc(title)}">
    <meta property="og:description" content="{esc(description)}">
    <meta property="og:site_name" content="it:olymp - Олімп інформаційних технологій">
    <meta property="og:image" content="{esc(og_image_url)}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="{esc(title)}">
    <meta name="twitter:description" content="{esc(description)}">
    <meta name="twitter:image" content="{esc(og_image_url)}">

    <style>
        :root {{
          --main-color: #005ad5;
          --darker-color: #0067f4;
        }}
    </style>

    <link rel="icon" href="{root}assets/images/logo.png" type="image/png">
    <link rel="stylesheet" href="{root}assets/css/bootstrap.min.css">
    <link rel="stylesheet" href="{root}assets/css/slick.css">
    <link rel="stylesheet" href="{root}assets/css/magnific-popup.css">
    <link rel="stylesheet" href="{root}assets/css/LineIcons.css">
    <link rel="stylesheet" href="{root}assets/css/default.css">
    <link rel="stylesheet" href="{root}assets/css/style.css">
    <link rel="stylesheet" href="{root}assets/css/disabled.css">
    <link rel="stylesheet" href="{root}assets/css/custom.css?v={CUSTOM_CSS_VERSION}">{extra_css_block}{json_ld_block}
{ads_block}
{ga_block}
</head>"""


def render_navbar(site: dict, root: str, is_home: bool = False, active: str = "") -> str:
    soc = site["socials"]

    def cls(slug):
        return ' class="nav-item active"' if active == slug else ' class="nav-item"'

    def sub_cls(slugs):
        return ' class="active"' if active in slugs else ""

    course_slugs = {
        "excel/0", "word/0", "powerpoint/0",
        "access", "access/0", "access/1", "access/2",
        "python/0", "robotics/0", "web/0",
    }
    is_guides = active == "guides" or active.startswith("guides/")
    courses_active = " active" if (active in course_slugs or is_guides) else ""
    guides_sub_cls = ' class="sub-menu-sep active"' if is_guides else ' class="sub-menu-sep"'
    tools_slugs = {"sql"}
    tools_active = " active" if active in tools_slugs else ""

    home_href = "#home" if is_home else f"{root}"
    home_cls = ' class="page-scroll"' if is_home else ""
    home_li_cls = ' class="nav-item active"' if is_home else ' class="nav-item"'
    courses_href = "#features" if is_home else f"{root}#features"
    courses_a_cls = ' class="page-scroll"' if is_home else ""
    about_href = "#about" if is_home else f"{root}#about"
    about_a_cls = ' class="page-scroll"' if is_home else ""
    portfolio_href = "#portfolio" if is_home else f"{root}#portfolio"
    portfolio_a_cls = ' class="page-scroll"' if is_home else ""

    nav_items = f"""                                    <li{home_li_cls}>
                                        <a{home_cls} href="{home_href}">Головна</a>
                                    </li>
                                    <li{cls("olympiads")}>
                                        <a href="{root}olympiads/">Олімпіади</a>
                                    </li>
                                    <li class="nav-item has-dropdown{courses_active}">
                                        <a{courses_a_cls} href="{courses_href}">Курси <i class="lni-chevron-down nav-caret"></i></a>
                                        <ul class="sub-menu">
                                            <li{sub_cls({"excel/0"})}><a href="{root}excel/0/">Excel (Таблиці)</a></li>
                                            <li{sub_cls({"word/0"})}><a href="{root}word/0/">Word (Текстовий процесор)</a></li>
                                            <li{sub_cls({"powerpoint/0"})}><a href="{root}powerpoint/0/">PowerPoint (Презентації)</a></li>
                                            <li{sub_cls({"access", "access/0", "access/1", "access/2"})}><a href="{root}access/">Бази даних (Access)</a></li>
                                            <li{sub_cls({"python/0"})}><a href="{root}python/0/">Python</a></li>
                                            <li{sub_cls({"robotics/0"})}><a href="{root}robotics/0/">Робототехніка (LEGO)</a></li>
                                            <li{sub_cls({"web/0"})}><a href="{root}web/0/">Веб-технології</a></li>
                                            <li{guides_sub_cls}><a href="{root}guides/">Шпаргалки та гайди</a></li>
                                        </ul>
                                    </li>
                                    <li class="nav-item has-dropdown{tools_active}">
                                        <a href="{root}sql/">Інструменти <i class="lni-chevron-down nav-caret"></i></a>
                                        <ul class="sub-menu">
                                            <li{sub_cls({"sql"})}><a href="{root}sql/">Тренажер запитів <span class="nav-beta-pill">бета</span></a></li>
                                        </ul>
                                    </li>
                                    <li class="nav-item">
                                        <a{about_a_cls} href="{about_href}">Про нас</a>
                                    </li>
                                    <li class="nav-item">
                                        <a{portfolio_a_cls} href="{portfolio_href}">Проєкти</a>
                                    </li>"""

    brand_href = "#home" if is_home else f"{root}"
    return f"""        <div class="navbar-area navbar-one navbar-transparent">
            <div class="container">
                <div class="row">
                    <div class="col-lg-12">
                        <nav class="navbar navbar-expand-lg">
                            <a class="navbar-brand white" href="{brand_href}">
                                it:olymp
                            </a>

                            <button class="navbar-toggler" type="button" data-toggle="collapse" data-target="#navbarOne" aria-controls="navbarOne" aria-expanded="false" aria-label="Toggle navigation">
                                <span class="toggler-icon"></span>
                                <span class="toggler-icon"></span>
                                <span class="toggler-icon"></span>
                            </button>

                            <div class="collapse navbar-collapse sub-menu-bar" id="navbarOne">
                                <ul class="navbar-nav m-auto">
{nav_items}
                                </ul>
                            </div>

                            <div class="navbar-btn d-none d-sm-inline-block">
                                <ul>
                                    <li><a class="light nav-tg-btn" href="{esc(soc['telegram'])}" target="_blank" rel="noopener" title="Telegram-канал"><i class="lni-telegram"></i> Telegram</a></li>
                                    <li><a class="light nav-icon-btn" href="{esc(soc['youtube'])}" target="_blank" rel="noopener" title="YouTube"><i class="lni-youtube"></i></a></li>
                                    <li><a class="light nav-icon-btn" href="{esc(soc['facebook'])}" target="_blank" rel="noopener" title="Facebook"><i class="lni-facebook-filled"></i></a></li>
                                </ul>
                            </div>
                        </nav>
                    </div>
                </div>
            </div>
        </div>"""


def render_hero(title_html: str, subtitle: str, buttons_html: str, root: str) -> str:
    return f"""        <div id="home" class="header-content-area d-flex align-items-center">
            <div class="container">
                <div class="row">
                    <div class="col-lg-12">
                        <div class="header-wrapper">
                            <div class="header-content">
                                <h1 class="header-title">{title_html}</h1>
                                <p class="text">{esc(subtitle)}</p>
                                {buttons_html}
                            </div>

                            <div class="header-image d-none d-lg-block">
                                <div class="image">
                                    <img src="{root}assets/images/header.png" alt="it:olymp">
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="header-shape">
                <img src="{root}assets/images/header-shape.svg" alt="shape">
            </div>
        </div>"""


def make_breadcrumb_schema(domain: str, items: list[tuple[str, str | None]]) -> dict:
    elements = []
    for idx, (name, path) in enumerate(items, start=1):
        entry = {"@type": "ListItem", "position": idx, "name": name}
        if path is not None:
            entry["item"] = f"{domain.rstrip('/')}{path}"
        elements.append(entry)
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": elements,
    }


def render_breadcrumbs(items: list[tuple[str, str | None]]) -> str:
    parts = []
    for idx, (name, href) in enumerate(items):
        if idx > 0:
            parts.append('<span class="site-crumb-sep" aria-hidden="true">/</span>')
        if href is not None:
            parts.append(f'<a class="site-crumb-link" href="{esc(href)}">{esc(name)}</a>')
        else:
            parts.append(f'<span class="site-crumb-current" aria-current="page">{esc(name)}</span>')
    return f'<nav class="site-breadcrumbs" aria-label="Навігаційний ланцюжок">{"".join(parts)}</nav>'


def render_footer(site: dict, root: str, is_home: bool = False) -> str:
    soc = site["socials"]
    email = site["email"]
    portals_html = "\n".join(
        f'                                <li><a href="{esc(p["url"])}" target="_blank" rel="noopener">{esc(p["label"])}</a></li>'
        for p in site["portals"]
    )
    about_href = "#about" if is_home else f"{root}#about"

    return f"""    <footer id="footer" class="contact-area">
        <div class="footer-widget">
            <div class="container">
                <div class="row">
                    <div class="col-lg-2 col-md-4 col-12">
                        <div class="footer-support">
                            <span class="mail"><a href="mailto:{esc(email)}">{esc(email)}</a></span>
                        </div>
                        <ul class="social">
                            <li><a href="{esc(soc['telegram'])}" target="_blank" rel="noopener" title="Telegram"><i class="lni-telegram"></i></a></li>
                            <li><a href="{esc(soc['youtube'])}" target="_blank" rel="noopener" title="YouTube"><i class="lni-youtube"></i></a></li>
                            <li><a href="{esc(soc['facebook'])}" target="_blank" rel="noopener" title="Facebook"><i class="lni-facebook-filled"></i></a></li>
                        </ul>
                    </div>
                    <div class="col-lg-2 col-md-3 col-12">
                        <div class="footer-link">
                            <h6 class="footer-title">it:olymp</h6>
                            <ul class="footer-nav-list">
                                <li><a href="{root}olympiads/">Архів олімпіад</a></li>
                                <li><a href="{root}guides/">Шпаргалки</a></li>
                                <li><a href="{root}sql/">Тренажер запитів</a></li>
                                <li><a href="{about_href}">Про нас</a></li>
                            </ul>
                        </div>
                    </div>
                    <div class="col-lg-3 col-md-5 col-12">
                        <div class="footer-link">
                            <h6 class="footer-title">Курси</h6>
                            <ul class="footer-courses-grid">
                                <li><a href="{root}excel/0/">Excel</a></li>
                                <li><a href="{root}word/0/">Word</a></li>
                                <li><a href="{root}powerpoint/0/">PowerPoint</a></li>
                                <li><a href="{root}access/">Бази даних</a></li>
                                <li><a href="{root}python/0/">Python</a></li>
                                <li><a href="{root}robotics/0/">Робототехніка</a></li>
                                <li><a href="{root}web/0/">Вебтехнології</a></li>
                            </ul>
                        </div>
                    </div>
                    <div class="col-lg-5 col-md-12 col-12">
                        <div class="footer-link">
                            <h6 class="footer-title">Наші портали</h6>
                            <ul>
{portals_html}
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="footer-copyright">
            <div class="container">
                <div class="row">
                    <div class="col-lg-12">
                        <div class="copyright text-center">
                            <p class="text">{esc(site['copyright'])}</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </footer>

    <a href="#" class="back-to-top"><i class="lni-chevron-up"></i></a>

    <script src="{root}assets/js/vendor/modernizr-3.6.0.min.js"></script>
    <script src="{root}assets/js/vendor/jquery-1.12.4.min.js"></script>
    <script src="{root}assets/js/bootstrap.min.js"></script>
    <script src="{root}assets/js/popper.min.js"></script>
    <script src="{root}assets/js/isotope.pkgd.min.js"></script>
    <script src="{root}assets/js/imagesloaded.pkgd.min.js"></script>
    <script src="{root}assets/js/jquery.easing.min.js"></script>
    <script src="{root}assets/js/scrolling-nav.js"></script>
    <script src="{root}assets/js/ajax-contact.js"></script>
    <script src="{root}assets/js/slick.min.js"></script>
    <script src="{root}assets/js/jquery.magnific-popup.min.js"></script>
    <script src="{root}assets/js/main.js"></script>
    <script src="{root}assets/js/analytics.js?v={ANALYTICS_JS_VERSION}"></script>
</body>
</html>
"""


def build_home(site: dict) -> str:
    root = "./"
    soc = site["socials"]
    domain = site["domain"].rstrip("/")
    home_schemas = [
        {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "it:olymp — Олімп інформаційних технологій",
            "url": f"{domain}/",
            "inLanguage": "uk",
        },
        {
            "@context": "https://schema.org",
            "@type": "Organization",
            "name": "it:olymp — Олімп інформаційних технологій",
            "url": f"{domain}/",
            "logo": f"{domain}/assets/images/logo.png",
            "email": site.get("email", "it@itolymp.com"),
            "sameAs": [soc["youtube"], soc["telegram"], soc["facebook"]],
        },
    ]
    head = render_head(
        site,
        "it:olymp :: Курси Excel, SQL, Word, Python і олімпіади з ІТ",
        "Безкоштовні курси Excel, MS Word, PowerPoint, SQL і Python українською, інтерактивні шпаргалки, тренажер запитів та повний архів олімпіад з ІТ.",
        "/",
        root,
        og_image="assets/images/og/og-home.png",
        json_ld=home_schemas,
    )
    navbar = render_navbar(site, root, is_home=True)
    hero_btns = f"""                                <div class="header-actions">
                                    <div class="header-btn rounded-buttons">
                                        <a class="main-btn rounded-one page-scroll" href="#features">Наші курси</a>
                                    </div>
                                    <div class="header-btn rounded-buttons">
                                        <a class="main-btn rounded-one btn-outline-white" href="{root}olympiads/">Архів олімпіад</a>
                                    </div>
                                </div>"""
    hero = render_hero(
        f'<img class="itolymp-logo" src="{root}assets/images/header.gif" alt="it:olymp" width="400">'
        f'<span class="sr-only">it:olymp — Олімп інформаційних технологій: безкоштовні курси Excel, SQL, Word, Python та архів олімпіад з ІТ</span>',
        "Вивчаємо інформаційні технології разом!",
        hero_btns,
        root,
    )
    body = (SRC_DIR / "home.html").read_text(encoding="utf-8")
    body = (
        body.replace("{{ROOT}}", root)
        .replace("{{TG_URL}}", soc["telegram"])
        .replace("{{YT_URL}}", soc["youtube"])
        .replace("{{YT_SUB_URL}}", soc["youtube_subscribe"])
        .replace("{{FB_URL}}", soc["facebook"])
    )
    footer = render_footer(site, root, is_home=True)
    return f"{head}\n<body>\n    <header class=\"header-area\">\n{navbar}\n\n{hero}\n    </header>\n\n{body}\n\n{footer}"


UK_ALPHABET = "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"
UK_ORDER = {ch: idx for idx, ch in enumerate(UK_ALPHABET)}

STAGE_FILTER_ORDER = [
    ("city-district", "Міський / районний"),
    ("regional", "Обласний / міський"),
    ("national", "Всеукраїнський"),
    ("selection", "Відбори"),
    ("stage-1", "І етап"),
    ("stage-2", "ІІ етап"),
    ("stage-3", "ІІІ етап"),
    ("stage-4", "IV етап"),
]
LEVEL_TO_STAGE_KEY = {
    "міський/районний": "city-district",
    "обласний/міський": "regional",
    "всеукраїнський": "national",
}
ROMAN_TO_STAGE_KEY = {
    "І": "stage-1",
    "ІІ": "stage-2",
    "ІІІ": "stage-3",
    "IV": "stage-4",
}

ARCHIVE_VIDEO_LEGEND = """                <div class="archive-video-legend" aria-label="Позначення відеорозборів">
                    <span class="legend-item"><span class="legend-pill legend-pill-ours"><i class="lni-youtube"></i> Excel</span> — розбір <strong>it:olymp</strong></span>
                    <span class="legend-sep" aria-hidden="true">·</span>
                    <span class="legend-item"><span class="legend-pill legend-pill-partial"><i class="lni-youtube"></i> Excel <span class="video-scope-tag">· урок</span></span> — фрагмент уроку it:olymp</span>
                    <span class="legend-sep" aria-hidden="true">·</span>
                    <span class="legend-item"><span class="legend-pill legend-pill-ext"><i class="lni-youtube"></i> Excel <span class="video-ext-arrow" aria-hidden="true">↗</span></span> — сторонній канал</span>
                </div>"""

ARCHIVE_FILTER_SCRIPT = """    <script>
    (function () {
        document.querySelectorAll('[data-archive-section]').forEach(function (section) {
            var yearSelect = section.querySelector('[data-archive-year-filter]');
            var stageSelect = section.querySelector('[data-archive-stage-filter]');
            var regionSelect = section.querySelector('[data-archive-region-filter]');
            var videoSelect = section.querySelector('[data-archive-video-filter]');
            var resetBtns = section.querySelectorAll('[data-archive-reset]');
            var toolbarResetBtn = section.querySelector('.archive-filters [data-archive-reset]');
            var rows = section.querySelectorAll('tbody tr.archive-data-row');
            var groups = section.querySelectorAll('tbody tr.year-group-row');
            var emptyRow = section.querySelector('[data-archive-empty]');
            var countEl = section.querySelector('[data-archive-count]');

            function applyFilters() {
                var year = yearSelect ? yearSelect.value : 'all';
                var stage = stageSelect ? stageSelect.value : 'all';
                var region = regionSelect ? regionSelect.value : 'all';
                var video = videoSelect ? videoSelect.value : 'all';
                var hasActive = (year !== 'all' || stage !== 'all' || region !== 'all' || video !== 'all');
                var visibleByYear = {};
                var total = 0;

                if (yearSelect) yearSelect.classList.toggle('is-active', year !== 'all');
                if (stageSelect) stageSelect.classList.toggle('is-active', stage !== 'all');
                if (regionSelect) regionSelect.classList.toggle('is-active', region !== 'all');
                if (videoSelect) videoSelect.classList.toggle('is-active', video !== 'all');
                if (toolbarResetBtn) toolbarResetBtn.hidden = !hasActive;
                section.dataset.videoFilter = video;

                rows.forEach(function (tr) {
                    var videoMatch = (
                        video === 'all' ||
                        (video === 'ours' && tr.dataset.hasOurVideo === '1') ||
                        (video === 'any' && tr.dataset.hasAnyVideo === '1')
                    );
                    var show = (
                        (year === 'all' || tr.dataset.year === year) &&
                        (stage === 'all' || tr.dataset.stage === stage) &&
                        (region === 'all' || tr.dataset.region === region) &&
                        videoMatch
                    );
                    tr.style.display = show ? '' : 'none';
                    if (show) {
                        total++;
                        visibleByYear[tr.dataset.year] = true;
                    }
                });
                groups.forEach(function (gr) {
                    gr.style.display = visibleByYear[gr.dataset.groupYear] ? '' : 'none';
                });
                if (emptyRow) emptyRow.style.display = total === 0 ? '' : 'none';
                if (countEl) {
                    countEl.textContent = hasActive
                        ? ('Показано: ' + total + ' з ' + rows.length)
                        : ('Показано: ' + total);
                }
            }

            [yearSelect, stageSelect, regionSelect, videoSelect].forEach(function (sel) {
                if (sel) sel.addEventListener('change', applyFilters);
            });

            resetBtns.forEach(function (btn) {
                btn.addEventListener('click', function () {
                    if (yearSelect) yearSelect.value = 'all';
                    if (stageSelect) stageSelect.value = 'all';
                    if (regionSelect) regionSelect.value = 'all';
                    if (videoSelect) videoSelect.value = 'all';
                    applyFilters();
                });
            });
        });
    })();
    </script>"""

REGION_SLICE_SPECS = [
    {
        "slug": "vseukrainskyi",
        "kind": "stage",
        "label": "Всеукраїнський етап",
        "short_label": "Всеукраїнський етап",
        "title": "Всеукраїнський етап олімпіади з ІТ: архів :: it:olymp",
        "hero_title": "Всеукраїнський етап олімпіади з ІТ",
        "hero_subtitle": "Умови завдань, авторські розв'язки та відеорозбори фінальних етапів за всі роки",
        "description": "Архів всеукраїнського етапу олімпіади з ІТ (Excel, Word, Access, PowerPoint): умови завдань, авторські розв'язки та відеорозбори it:olymp.",
        "match": lambda r: (
            r.get("category", "ІТ") == "ІТ"
            and r["competition"] == "Олімпіада з інформаційних технологій"
            and stage_filter_key(r["year"], r.get("stage", ""), r["competition"], r.get("note", "")) == "national"
        ),
        "mode": "oit-region",
    },
    {
        "slug": "yedyni",
        "kind": "region",
        "label": "Єдині завдання",
        "short_label": "Єдині завдання",
        "title": "Єдині завдання олімпіади з ІТ: умови й розбори :: it:olymp",
        "hero_title": "Єдині завдання олімпіади з ІТ",
        "hero_subtitle": "Завдання дніпровського авторського колективу, критерії оцінювання та офіційні відеорозбори",
        "description": "Архів єдиних завдань олімпіади з ІТ (дніпровський колектив): умови завдань, критерії оцінювання, авторські розв'язки та відеорозбори.",
        "match": lambda r: r.get("city") == "Єдині завдання",
        "mode": "oit-region",
    },
    {
        "slug": "kyiv",
        "kind": "region",
        "label": "м. Київ",
        "short_label": "м. Київ",
        "title": "Київська олімпіада з ІТ: завдання й розбори :: it:olymp",
        "hero_title": "Олімпіада з ІТ — м. Київ",
        "hero_subtitle": "Районний, міський етапи та відбори команди Києва за 2011–2027 роки",
        "description": "Архів Київської олімпіади з ІТ (районний, міський етапи та відбори): умови завдань, авторські розв'язки та відеорозбори від it:olymp.",
        "match": lambda r: r.get("city") == "м. Київ" and r.get("category", "ІТ") == "ІТ",
        "mode": "oit-region",
    },
    {
        "slug": "dnipropetrovska",
        "kind": "region",
        "label": "Дніпропетровська область",
        "short_label": "Дніпропетровська обл.",
        "title": "Олімпіада з ІТ — Дніпропетровська область :: it:olymp",
        "hero_title": "Олімпіада з ІТ — Дніпропетровська обл.",
        "hero_subtitle": "Обласний та міський/районний етапи Дніпропетровської області за різні роки",
        "description": "Архів олімпіади з ІТ у Дніпропетровській області: умови завдань, авторські розв'язки та відеорозбори (Excel, Word, Access, PowerPoint).",
        "match": lambda r: r.get("city") == "Дніпропетровська обл.",
        "mode": "oit-region",
    },
    {
        "slug": "lvivska",
        "kind": "region",
        "label": "Львівська область",
        "short_label": "Львівська обл.",
        "title": "Олімпіада з ІТ — Львівська область :: it:olymp",
        "hero_title": "Олімпіада з ІТ — Львівська обл.",
        "hero_subtitle": "Районний та обласний етапи олімпіади з інформаційних технологій у Львівській області",
        "description": "Завдання, критерії оцінювання, авторські розв'язки та відеорозбори олімпіади з інформаційних технологій у Львівській області.",
        "match": lambda r: r.get("city") == "Львівська обл.",
        "mode": "oit-region",
    },
    {
        "slug": "mykolaivska",
        "kind": "region",
        "label": "Миколаївська область",
        "short_label": "Миколаївська обл.",
        "title": "Олімпіада з ІТ — Миколаївська область :: it:olymp",
        "hero_title": "Олімпіада з ІТ — Миколаївська обл.",
        "hero_subtitle": "Обласний і районний етапи олімпіади з інформаційних технологій у Миколаївській області",
        "description": "Архів завдань та розв'язків олімпіади з інформаційних технологій у Миколаївській області за різні навчальні роки.",
        "match": lambda r: r.get("city") == "Миколаївська обл.",
        "mode": "oit-region",
    },
    {
        "slug": "chernihivska",
        "kind": "region",
        "label": "Чернігівська область",
        "short_label": "Чернігівська обл.",
        "title": "Олімпіада з ІТ — Чернігівська область :: it:olymp",
        "hero_title": "Олімпіада з ІТ — Чернігівська обл.",
        "hero_subtitle": "Матеріали обласного та районного етапів олімпіади з ІТ у Чернігівській області",
        "description": "Завдання та матеріали учнівської олімпіади з інформаційних технологій у Чернігівській області за різні роки.",
        "match": lambda r: r.get("city") == "Чернігівська обл.",
        "mode": "oit-region",
    },
    {
        "slug": "zaporizka",
        "kind": "region",
        "label": "Запорізька область",
        "short_label": "Запорізька обл.",
        "title": "Олімпіада з ІТ — Запорізька область :: it:olymp",
        "hero_title": "Олімпіада з ІТ — Запорізька обл.",
        "hero_subtitle": "Завдання та відеорозбори олімпіади з інформаційних технологій у Запорізькій області",
        "description": "Архів завдань і відеорозборів олімпіади з інформаційних технологій у Запорізькій області (Excel, Word, PowerPoint, Access).",
        "match": lambda r: r.get("city") == "Запорізька обл.",
        "mode": "oit-region",
    },
    {
        "slug": "chernivetska",
        "kind": "region",
        "label": "Чернівецька область",
        "short_label": "Чернівецька обл.",
        "title": "Олімпіада з ІТ — Чернівецька область :: it:olymp",
        "hero_title": "Олімпіада з ІТ — Чернівецька обл.",
        "hero_subtitle": "Районний та обласний етапи олімпіади з ІТ у Чернівецькій області",
        "description": "Умови завдань і критерії оцінювання олімпіади з інформаційних технологій у Чернівецькій області.",
        "match": lambda r: r.get("city") == "Чернівецька обл.",
        "mode": "oit-region",
    },
    {
        "slug": "poltavska",
        "kind": "region",
        "label": "Полтавська область",
        "short_label": "Полтавська обл.",
        "title": "Олімпіада з ІТ — Полтавська область :: it:olymp",
        "hero_title": "Олімпіада з ІТ — Полтавська обл.",
        "hero_subtitle": "Обласні етапи олімпіади з інформаційних технологій у Полтавській області",
        "description": "Завдання та відеорозбори олімпіади з інформаційних технологій у Полтавській області за різні роки.",
        "match": lambda r: r.get("city") == "Полтавська обл.",
        "mode": "oit-region",
    },
    {
        "slug": "ioit",
        "kind": "format",
        "label": "Інтернет-олімпіада (ІОІТ)",
        "short_label": "Інтернет-олімпіада (ІОІТ)",
        "title": "Інтернет-олімпіада з ІТ (ІОІТ) і турнір :: it:olymp",
        "hero_title": "Інтернет-олімпіада з ІТ (ІОІТ)",
        "hero_subtitle": "Номінації «Інформаційні системи та бази даних» і «Веб-технології», Дистанційний турнір з ІТ та Інтернет-олімпіада КНУ (УФМЛ)",
        "description": "Архів Інтернет-олімпіад з ІТ (ІОІТ, КНУ/УФМЛ) і Дистанційного турніру: умови, авторські розв'язки й відеорозбори з Excel, Word, SQL і вебу.",
        "match": lambda r: r.get("category", "ІТ") == "ІТ" and r["competition"] != "Олімпіада з інформаційних технологій",
        "mode": "ioit",
    },
]


def uk_sort_key(text: str) -> tuple:
    return tuple((0, UK_ORDER[ch]) if ch in UK_ORDER else (1, ord(ch)) for ch in text.lower())


def year_to_slug(year_str: str) -> str:
    return year_str.replace("/", "-")


def render_doc_links(items: list, icon: str) -> str:
    if not items:
        return '<span class="archive-empty">—</span>'
    parts = []
    for x in items:
        item_icon = x.get("icon", icon)
        parts.append(
            f'<a class="archive-link doc" href="{esc(x["url"])}" target="_blank" rel="noopener">'
            f'<i class="{esc(item_icon)}"></i> {esc(x["label"])}</a>'
        )
    return f'<div class="archive-links">{" ".join(parts)}</div>'


def extract_external_source(item: dict) -> str:
    if item.get("source"):
        return str(item["source"]).strip()
    ext = item.get("external", "")
    if "ліцей № 1, м. Полтава" in ext or "ліцею № 1, м. Полтава" in ext:
        return "Ліцей № 1, Полтава"
    if "Людмили Гаршиної" in ext:
        return "Л. Гаршина"
    if "Максима Паламарюка" in ext:
        return "М. Паламарюк"
    m = re.search(r'каналу\s+«([^»]+)»', ext)
    if m:
        return m.group(1).strip()
    m2 = re.search(r'від\s+([^—(]+)', ext)
    if m2:
        return m2.group(1).strip()
    return "Сторонній канал"


def clean_video_label(raw_label: str, is_external: bool, is_partial: bool) -> str:
    lbl = (raw_label or "").strip()
    if lbl == "Дивитись":
        return "Повний розбір"
    if is_external:
        lbl = re.sub(r'\s*\(канал[^)]*\)\s*', '', lbl).strip()
    if is_partial:
        lbl = re.sub(r'\s*\(урок\)\s*', '', lbl).strip()
    return lbl or "Розбір"


def render_video_cell(items: list) -> str:
    if not items:
        return '<span class="archive-empty">—</span>'
    ours_full = []
    ours_partial = []
    ext_groups = []
    ext_map = {}

    for x in items:
        if x.get("external"):
            src = extract_external_source(x)
            if src not in ext_map:
                ext_map[src] = []
                ext_groups.append((src, ext_map[src]))
            ext_map[src].append(x)
        elif x.get("partial"):
            ours_partial.append(x)
        else:
            ours_full.append(x)

    blocks = []
    ours_all = ours_full + ours_partial
    if ours_all:
        pills = []
        for x in ours_all:
            partial_msg = x.get("partial")
            item_icon = x.get("icon", "lni-youtube")
            label = clean_video_label(x.get("label", ""), is_external=False, is_partial=bool(partial_msg))
            if partial_msg:
                tip_attr = f' data-tooltip="{esc(partial_msg)}" title="{esc(partial_msg)}"'
                pills.append(
                    f'<a class="archive-link video video-partial" href="{esc(x["url"])}" target="_blank" rel="noopener"{tip_attr}>'
                    f'<i class="{esc(item_icon)}"></i> <span>{esc(label)}</span><span class="video-scope-tag">· урок</span></a>'
                )
            else:
                pills.append(
                    f'<a class="archive-link video video-ours" href="{esc(x["url"])}" target="_blank" rel="noopener" title="Офіційний розбір каналу it:olymp">'
                    f'<i class="{esc(item_icon)}"></i> <span>{esc(label)}</span></a>'
                )
        blocks.append(
            f'<div class="video-group video-group-ours">'
            f'<span class="video-source-label video-source-ours">it:olymp</span>'
            f'<div class="video-pills">{"".join(pills)}</div>'
            f'</div>'
        )

    for src_name, src_items in ext_groups:
        pills = []
        for x in src_items:
            ext_msg = x.get("external", "")
            item_icon = x.get("icon", "lni-youtube")
            label = clean_video_label(x.get("label", ""), is_external=True, is_partial=False)
            tip_attr = f' data-tooltip="{esc(ext_msg)}" title="{esc(ext_msg)}"' if ext_msg else ""
            pills.append(
                f'<a class="archive-link video video-ext" href="{esc(x["url"])}" target="_blank" rel="noopener"{tip_attr}>'
                f'<i class="{esc(item_icon)}"></i> <span>{esc(label)}</span><span class="video-ext-arrow" aria-hidden="true">↗</span></a>'
            )
        blocks.append(
            f'<div class="video-group video-group-ext">'
            f'<span class="video-source-label">{esc(src_name)}</span>'
            f'<div class="video-pills">{"".join(pills)}</div>'
            f'</div>'
        )

    return f'<div class="archive-video-stack">{"".join(blocks)}</div>'


def stage_level(year_str: str, stage_str: str, comp_str: str, note_str: str = "") -> str:
    if not comp_str.startswith("Олімпіада") or note_str == "UOI":
        return ""
    base = stage_str.split("·")[0].strip()
    start_year = int(year_str[:4]) if year_str[:4].isdigit() else 0
    if start_year >= 2025:
        mapping = {
            "І": "міський/районний",
            "ІІ": "обласний/міський",
            "ІІІ": "всеукраїнський",
        }
    else:
        mapping = {
            "ІІ": "міський/районний",
            "ІІІ": "обласний/міський",
            "IV": "всеукраїнський",
        }
    return mapping.get(base, "")


def stage_filter_key(year_str: str, stage_str: str, comp_str: str, note_str: str = "") -> str:
    lv = stage_level(year_str, stage_str, comp_str, note_str)
    if lv in LEVEL_TO_STAGE_KEY:
        return LEVEL_TO_STAGE_KEY[lv]
    if stage_str.startswith(("Відбор", "Відбір")):
        return "selection"
    if not comp_str.startswith("Олімпіада") or note_str == "UOI":
        base = stage_str.split("·")[0].split("(")[0].strip()
        return ROMAN_TO_STAGE_KEY.get(base, "")
    return ""


def render_archive_section(
    sec_id: str,
    title: str,
    subtitle: str,
    sec_rows: list,
    nested: bool = False,
    mode: str = "oit",
    year_link_prefix: str | None = None,
    show_year_headers: bool = True,
) -> str:
    if not sec_rows:
        return ""
    col_count = 4 if mode in ("ioit", "oit-region") else 5
    rows_html = []
    years_ordered = []
    stages_present = set()
    regions_present = set()
    has_any_our_video = False
    has_any_ext_video = False
    has_any_video_in_section = False
    prev_year = None

    for row in sec_rows:
        year = row["year"]
        if year not in years_ordered:
            years_ordered.append(year)
        if show_year_headers and year != prev_year:
            prev_year = year
            year_label = f"{year} навчальний рік" if "/" in year else f"{year} роки"
            if year_link_prefix is not None and "/" in year:
                y_href = f"{year_link_prefix}{year_to_slug(year)}/"
                group_inner = (
                    f'<div class="year-group-inner">'
                    f'<span>{esc(year_label)}</span>'
                    f'<a class="year-page-link" href="{esc(y_href)}">Сторінка року →</a>'
                    f'</div>'
                )
            else:
                group_inner = esc(year_label)
            rows_html.append(f"""                        <tr class="year-group-row" data-group-year="{esc(year)}">
                            <td colspan="{col_count}">{group_inner}</td>
                        </tr>""")

        comp = row["competition"]
        note = row.get("note", "")
        stage = row.get("stage", "—")
        level = stage_level(year, stage, comp, note)
        stage_key = stage_filter_key(year, stage, comp, note)
        if stage_key:
            stages_present.add(stage_key)
        city = row.get("city", "—")
        if city and city != "—":
            regions_present.add(city)

        tasks = row.get("tasks", [])
        solutions = row.get("solutions", [])
        videos = row.get("videos", [])
        row_has_ours = any(not v.get("external") for v in videos)
        row_has_ext = any(v.get("external") for v in videos)
        row_has_any = len(videos) > 0
        if row_has_ours:
            has_any_our_video = True
        if row_has_ext:
            has_any_ext_video = True
        if row_has_any:
            has_any_video_in_section = True

        if stage and stage != "—":
            level_html = f'<span class="stage-level">{esc(level)}</span>' if level else ""
            stage_html = f'<div class="stage-cell"><span class="stage-name">{esc(stage)}</span>{level_html}</div>'
        else:
            stage_html = '<span class="archive-empty">—</span>'

        tasks_cls = "col-links" + ("" if tasks else " is-empty-cell")
        sols_cls = "col-links" + ("" if solutions else " is-empty-cell")
        vid_cls = "col-video" + ("" if videos else " is-empty-cell")

        if mode == "ioit":
            ioit_meta = note or comp
            meta_html = f'<span class="comp-note">{esc(ioit_meta)}</span>' if ioit_meta else ""
            first_cells = (
                f'<td class="col-stage-ioit" data-col-label="Етап">'
                f'<div class="stage-cell"><span class="stage-name">{esc(stage)}</span>{meta_html}</div>'
                f'</td>'
            )
        elif mode == "oit-region":
            note_html = f'<span class="comp-note">{esc(note)}</span>' if note else ""
            level_html = f'<span class="stage-level">{esc(level)}</span>' if level else ""
            first_cells = (
                f'<td class="col-stage-ioit col-stage" data-col-label="Етап">'
                f'<div class="stage-cell"><span class="stage-name">{esc(stage)}</span>{level_html}{note_html}</div>'
                f'</td>'
            )
        elif mode == "informatics":
            sub_parts = [p for p in (city if city != "—" else "", note) if p]
            sub_html = f'<span class="comp-note">{esc(" · ".join(sub_parts))}</span>' if sub_parts else ""
            first_cells = (
                f'<td class="col-stage" data-col-label="Етап">{stage_html}</td>\n'
                f'                            <td class="col-region" data-col-label="Змагання">'
                f'<div class="comp-info"><span class="comp-name">{esc(comp)}</span>{sub_html}</div></td>'
            )
        else:
            has_region = bool(city and city != "—")
            note_html = f'<span class="comp-note">{esc(note)}</span>' if note else ""
            region_display = (
                f'<span class="region-name">{esc(city)}</span>'
                if has_region
                else '<span class="archive-empty">—</span>'
            )
            region_cls = "col-region" + ("" if (has_region or note) else " is-empty-cell")
            first_cells = (
                f'<td class="col-stage" data-col-label="Етап">{stage_html}</td>\n'
                f'                            <td class="{region_cls}" data-col-label="Регіон">'
                f'<div class="comp-info">{region_display}{note_html}</div></td>'
            )

        rows_html.append(
            f"""                        <tr class="archive-data-row" data-year="{esc(year)}" data-stage="{esc(stage_key)}" data-region="{esc(city)}" data-has-our-video="{'1' if row_has_ours else '0'}" data-has-any-video="{'1' if row_has_any else '0'}">
                            {first_cells}
                            <td class="{tasks_cls}" data-col-label="Завдання">{render_doc_links(tasks, 'lni-files')}</td>
                            <td class="{sols_cls}" data-col-label="Розв'язки">{render_doc_links(solutions, 'lni-check-mark-circle')}</td>
                            <td class="{vid_cls}" data-col-label="Відеорозбір">{render_video_cell(videos)}</td>
                        </tr>"""
        )

    filter_groups = []
    if len(years_ordered) >= 2:
        year_options = "\n".join(
            f'                                <option value="{esc(y)}">{esc(y)}</option>'
            for y in years_ordered
        )
        year_select_id = f"{sec_id}-year-filter"
        filter_groups.append(f"""                            <div class="filter-group">
                                <label class="filter-label" for="{esc(year_select_id)}">Рік:</label>
                                <select id="{esc(year_select_id)}" class="archive-select" data-archive-year-filter>
                                    <option value="all">Усі роки</option>
{year_options}
                                </select>
                            </div>""")

    stages_ordered = [(key, label) for key, label in STAGE_FILTER_ORDER if key in stages_present]
    if len(stages_ordered) >= 2:
        stage_select_id = f"{sec_id}-stage-filter"
        stage_options = "\n".join(
            f'                                <option value="{esc(key)}">{esc(label)}</option>'
            for key, label in stages_ordered
        )
        filter_groups.append(f"""                            <div class="filter-group">
                                <label class="filter-label" for="{esc(stage_select_id)}">Етап:</label>
                                <select id="{esc(stage_select_id)}" class="archive-select" data-archive-stage-filter>
                                    <option value="all">Усі етапи</option>
{stage_options}
                                </select>
                            </div>""")

    if mode != "oit-region" and len(regions_present) >= 2:
        priority_regions = [r for r in ("Єдині завдання", "м. Київ") if r in regions_present]
        other_regions = sorted(
            (r for r in regions_present if r not in ("Єдині завдання", "м. Київ")),
            key=uk_sort_key,
        )
        regions_ordered = priority_regions + other_regions
        region_select_id = f"{sec_id}-region-filter"
        region_options = "\n".join(
            f'                                <option value="{esc(r)}">{esc(r)}</option>'
            for r in regions_ordered
        )
        filter_groups.append(f"""                            <div class="filter-group">
                                <label class="filter-label" for="{esc(region_select_id)}">Регіон:</label>
                                <select id="{esc(region_select_id)}" class="archive-select" data-archive-region-filter>
                                    <option value="all">Усі регіони</option>
{region_options}
                                </select>
                            </div>""")

    if has_any_video_in_section and (has_any_our_video or has_any_ext_video) and len(sec_rows) >= 3:
        video_select_id = f"{sec_id}-video-filter"
        v_opts = ['                                    <option value="all">Усі</option>']
        if has_any_our_video:
            v_opts.append('                                    <option value="ours">Лише it:olymp</option>')
        if has_any_ext_video or has_any_our_video:
            v_opts.append('                                    <option value="any">Усі з відео</option>')
        filter_groups.append(f"""                            <div class="filter-group">
                                <label class="filter-label" for="{esc(video_select_id)}">Відео:</label>
                                <select id="{esc(video_select_id)}" class="archive-select" data-archive-video-filter>
{chr(10).join(v_opts)}
                                </select>
                            </div>""")

    if mode == "ioit":
        thead_html = """                                <tr>
                                    <th class="th-stage-ioit">Етап / Турнір</th>
                                    <th class="th-links">Завдання</th>
                                    <th class="th-links">Розв'язки</th>
                                    <th class="th-video">Відеорозбір</th>
                                </tr>"""
    elif mode == "oit-region":
        thead_html = """                                <tr>
                                    <th class="th-stage-ioit">Етап</th>
                                    <th class="th-links">Завдання</th>
                                    <th class="th-links">Розв'язки</th>
                                    <th class="th-video">Відеорозбір</th>
                                </tr>"""
    elif mode == "informatics":
        thead_html = """                                <tr>
                                    <th class="th-stage">Етап</th>
                                    <th class="th-region">Змагання</th>
                                    <th class="th-links">Завдання</th>
                                    <th class="th-links">Розв'язки</th>
                                    <th class="th-video">Відеорозбір</th>
                                </tr>"""
    else:
        thead_html = """                                <tr>
                                    <th class="th-stage">Етап</th>
                                    <th class="th-region">Регіон</th>
                                    <th class="th-links">Завдання</th>
                                    <th class="th-links">Розв'язки</th>
                                    <th class="th-video">Відеорозбір</th>
                                </tr>"""

    filters_block = ""
    if filter_groups:
        filters_block = f"""                    <div class="archive-filters">
                        <div class="archive-filters-controls">
{chr(10).join(filter_groups)}
                        </div>
                        <div class="archive-filters-meta">
                            <button type="button" class="archive-reset-btn" data-archive-reset hidden>Скинути</button>
                            <span class="archive-count" data-archive-count>Показано: {len(sec_rows)}</span>
                        </div>
                    </div>"""

    wrap_cls = "archive-nested-subsection" if nested else "archive-subsection"
    hdr_cls = "archive-nested-header" if nested else "archive-subsection-header"
    title_tag = "h3" if nested else "h2"
    title_cls = "archive-nested-title" if nested else "archive-subsection-title"
    sub_cls = "archive-nested-subtitle" if nested else "archive-subsection-subtitle"
    table_cls = f"table olympiad-archive-table archive-table-{mode}"
    header_block = ""
    if title or subtitle:
        sub_html = f'\n                        <p class="{sub_cls}">{esc(subtitle)}</p>' if subtitle else ""
        header_block = f"""                    <div class="{hdr_cls}">
                        <{title_tag} class="{title_cls}">{esc(title)}</{title_tag}>{sub_html}
                    </div>"""

    return f"""                <div class="{wrap_cls}" id="{esc(sec_id)}" data-archive-section>
{header_block}
{filters_block}
                    <div class="table-responsive olympiad-table-wrap">
                        <table class="{table_cls}">
                            <thead>
{thead_html}
                            </thead>
                            <tbody>
{chr(10).join(rows_html)}
                                <tr class="archive-empty-row" data-archive-empty style="display:none;">
                                    <td colspan="{col_count}" class="text-center archive-no-results">За вибраними фільтрами нічого не знайдено. <button type="button" class="archive-empty-reset" data-archive-reset>Скинути фільтри</button></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>"""


def build_olympiads(site: dict, oly_data: dict) -> str:
    root = "../"
    soc = site["socials"]
    domain = site["domain"].rstrip("/")
    all_rows = oly_data.get("archive_table", [])

    oly_schemas = [
        {
            "@context": "https://schema.org",
            "@type": "CollectionPage",
            "name": oly_data["title"],
            "description": oly_data["description"],
            "url": f"{domain}/olympiads/",
            "inLanguage": "uk",
        },
        make_breadcrumb_schema(domain, [("Головна", "/"), ("Архів олімпіад", "/olympiads/")]),
    ]
    head = render_head(
        site,
        oly_data["title"],
        oly_data["description"],
        "/olympiads/",
        root,
        og_image="assets/images/og/og-olympiads.png",
        json_ld=oly_schemas,
    )
    navbar = render_navbar(site, root, is_home=False, active="olympiads")
    hero_btns = """                                <div class="header-actions">
                                    <div class="header-btn rounded-buttons">
                                        <a class="main-btn rounded-one page-scroll" href="#content">До матеріалів</a>
                                    </div>
                                </div>"""
    hero = render_hero(esc(oly_data["hero_title"]), oly_data["hero_subtitle"], hero_btns, root)

    seasons_html = []
    for season in oly_data["seasons"]:
        cards = []
        for item in season["items"]:
            links = [
                f'<a class="olympiad-link video" href="{esc(item["video_url"])}" target="_blank" rel="noopener"><i class="lni-youtube"></i> Дивитись</a>'
            ]
            if item.get("task_url"):
                links.append(
                    f'<a class="olympiad-link" href="{esc(item["task_url"])}" target="_blank" rel="noopener"><i class="lni-files"></i> Умова</a>'
                )
            if item.get("solution_url"):
                links.append(
                    f'<a class="olympiad-link" href="{esc(item["solution_url"])}" target="_blank" rel="noopener"><i class="lni-check-mark-circle"></i> Розв\'язання</a>'
                )

            cards.append(f"""                <div class="col-lg-4 col-md-6" data-text="{esc(item['search'])}">
                    <div class="olympiad-card">
                        <div>
                            <span class="olympiad-badge">{esc(item['subject'])}</span>
                            <h5>{esc(item['title'])}</h5>
                            <div class="olympiad-meta">{esc(item['author'])} · {esc(item['duration'])}</div>
                            <p class="desc">{esc(item['description'])}</p>
                        </div>
                        <div class="olympiad-links">
                            {' '.join(links)}
                        </div>
                    </div>
                </div>""")

        seasons_html.append(f"""            <div class="olympiad-season" id="{esc(season['id'])}">
                <div class="row justify-content-center">
                    <div class="col-lg-8 text-center">
                        <div class="section-title pb-10">
                            <h2 class="title">{esc(season['heading'])}</h2>
                            <p class="text">{esc(season['subheading'])}</p>
                        </div>
                    </div>
                </div>
                <div class="row" data-label="olympiads">
{chr(10).join(cards)}
                </div>
            </div>""")

    oit_rows = [
        r for r in all_rows
        if r.get("category", "ІТ") == "ІТ" and r["competition"] == "Олімпіада з інформаційних технологій"
    ]
    ioit_all_rows = [
        r for r in all_rows
        if r.get("category", "ІТ") == "ІТ" and r["competition"] != "Олімпіада з інформаційних технологій"
    ]
    knu_rows = [r for r in ioit_all_rows if "КНУ" in r.get("note", "")]
    web_rows = [r for r in ioit_all_rows if "Веб-технології" in r.get("note", "")]
    isdb_rows = [r for r in ioit_all_rows if "Веб-технології" not in r.get("note", "") and "КНУ" not in r.get("note", "")]
    informatics_rows = [r for r in all_rows if r.get("category") == "Інформатика"]

    ioit_nested_html = "\n".join(filter(None, [
        render_archive_section(
            "archive-isdb",
            "Інформаційні системи та бази даних",
            "ІОІТ у номінації ІСБД (2015–2018) та Дистанційний турнір з ІТ (2013–2015).",
            isdb_rows,
            nested=True,
            mode="ioit",
            year_link_prefix="",
        ),
        render_archive_section(
            "archive-web",
            "Веб-технології",
            "ІОІТ у номінації «Веб-технології» (2016–2018).",
            web_rows,
            nested=True,
            mode="ioit",
            year_link_prefix="",
        ),
        render_archive_section(
            "archive-knu",
            "Всеукраїнська учнівська Інтернет-олімпіада (КНУ, УФМЛ)",
            "Олімпіада КНУ ім. Тараса Шевченка та УФМЛ: заочні тури й фінальний (очний) етап з Word, Excel, PowerPoint і Access.",
            knu_rows,
            nested=True,
            mode="ioit",
            year_link_prefix="",
        ),
    ]))

    ioit_section_html = ""
    if ioit_nested_html:
        ioit_section_html = f"""                <div class="archive-subsection" id="archive-ioit">
                    <div class="archive-subsection-header">
                        <h2 class="archive-subsection-title">Інтернет-олімпіада з інформаційних технологій</h2>
                        <p class="archive-subsection-subtitle">Інтернет-олімпіади з ІТ та Дистанційний турнір з ІТ у двох номінаціях.</p>
                        <div class="archive-subnav" role="navigation" aria-label="Номінації Інтернет-олімпіади">
                            <a class="archive-subnav-btn page-scroll" href="#archive-isdb">Інформаційні системи та бази даних</a>
                            <a class="archive-subnav-btn page-scroll" href="#archive-web">Веб-технології</a>
                            <a class="archive-subnav-btn" href="ioit/">Окрема сторінка ІОІТ →</a>
                        </div>
                    </div>
{ioit_nested_html}
                </div>"""

    subsections_html = "\n".join(filter(None, [
        render_archive_section(
            "archive-oit",
            "Олімпіада з інформаційних технологій",
            "Всеукраїнська учнівська олімпіада з інформаційних технологій — районні, міські, обласні та всеукраїнські етапи.",
            oit_rows,
            mode="oit",
            year_link_prefix="",
        ),
        ioit_section_html,
        render_archive_section(
            "archive-informatics",
            "Олімпіада з інформатики",
            "Олімпіади та відбіркові тури з інформатики (спортивного програмування).",
            informatics_rows,
            mode="informatics",
            year_link_prefix="",
        ),
    ]))

    # Compact SEO & user directory linking all programmatic year and region pages
    all_years = sorted({r["year"] for r in all_rows if "/" in r["year"]}, reverse=True)
    year_pills = "".join(
        f'<a class="directory-pill" href="{esc(year_to_slug(y))}/">{esc(y)}</a>'
        for y in all_years
    )
    region_pills = "".join(
        f'<a class="directory-pill" href="{esc(spec["slug"])}/">{esc(spec["short_label"])}</a>'
        for spec in REGION_SLICE_SPECS
    )
    directory_html = f"""            <div class="archive-directory" aria-label="Окремі сторінки архіву за роками та регіонами">
                <h3 class="archive-directory-title">Окремі добірки за роками та регіонами</h3>
                <div class="archive-directory-group">
                    <span class="archive-directory-label">Навчальні роки</span>
                    <div class="archive-directory-pills">{year_pills}</div>
                </div>
                <div class="archive-directory-group">
                    <span class="archive-directory-label">Етапи, регіони та формати</span>
                    <div class="archive-directory-pills">{region_pills}</div>
                </div>
            </div>"""

    archive_section = ""
    if subsections_html:
        archive_section = f"""
            <div class="olympiad-archive-section" id="archive-table">
                <div class="archive-header text-center">
                    <h2 class="archive-title">Зведений архів олімпіад</h2>
                    <p class="archive-subtitle">Усі етапи та змагання за навчальними роками з прямими посиланнями на умови, розв'язки та відеорозбори.</p>
                </div>
                <div class="archive-nav" role="navigation" aria-label="Розділи архіву олімпіад">
                    <a class="archive-nav-btn page-scroll" href="#archive-oit">Олімпіада з інформаційних технологій</a>
                    <a class="archive-nav-btn page-scroll" href="#archive-ioit">Інтернет-олімпіада з інформаційних технологій</a>
                    <a class="archive-nav-btn page-scroll" href="#archive-informatics">Олімпіада з інформатики</a>
                </div>
{ARCHIVE_VIDEO_LEGEND}
{subsections_html}
            </div>"""

    content = f"""    <section id="content" class="pricing-area pricing-one pt-50 pb-100">
        <div class="container">
{chr(10).join(seasons_html)}
{archive_section}
{directory_html}

            <div class="tg-callout">
                <div>
                    <h4>Отримуйте нові розбори та файли завдань першими</h4>
                    <p>Публікуємо умови олімпіад, авторські розв'язки, шпаргалки з Excel і дати етапів у Telegram-каналі it:olymp.</p>
                </div>
                <div class="rounded-buttons">
                    <a class="main-btn rounded-one" href="{esc(soc['telegram'])}" target="_blank" rel="noopener"><i class="lni-telegram"></i> Підписатися в Telegram</a>
                </div>
            </div>
        </div>
    </section>
{ARCHIVE_FILTER_SCRIPT}"""

    footer = render_footer(site, root, is_home=False)
    return f"{head}\n<body class=\"page-olympiads\">\n    <header class=\"header-area\">\n{navbar}\n\n{hero}\n    </header>\n\n{content}\n\n{footer}"


def render_compact_header(title_text: str, subtitle_text: str) -> str:
    return f"""        <div id="home" class="page-compact-header">
            <div class="container">
                <h1 class="page-compact-title">{esc(title_text)}</h1>
                <p class="page-compact-subtitle">{esc(subtitle_text)}</p>
            </div>
        </div>"""


def render_slice_legend() -> str:
    return f"""            <div class="slice-legend-desktop" aria-label="Позначення відеорозборів">
                <span class="legend-item"><span class="legend-pill legend-pill-ours"><i class="lni-youtube"></i> Excel</span> — розбір <strong>it:olymp</strong></span>
                <span class="legend-sep" aria-hidden="true">·</span>
                <span class="legend-item"><span class="legend-pill legend-pill-partial"><i class="lni-youtube"></i> Excel <span class="video-scope-tag">· урок</span></span> — фрагмент уроку it:olymp</span>
                <span class="legend-sep" aria-hidden="true">·</span>
                <span class="legend-item"><span class="legend-pill legend-pill-ext"><i class="lni-youtube"></i> Excel <span class="video-ext-arrow" aria-hidden="true">↗</span></span> — сторонній канал</span>
            </div>
            <details class="slice-legend-mobile">
                <summary class="slice-legend-summary">Позначення відеорозборів <span class="slice-legend-caret" aria-hidden="true">▾</span></summary>
                <div class="slice-legend-mobile-body">
                    <span class="legend-item"><span class="legend-pill legend-pill-ours"><i class="lni-youtube"></i> Excel</span> — розбір <strong>it:olymp</strong></span>
                    <span class="legend-item"><span class="legend-pill legend-pill-partial"><i class="lni-youtube"></i> Excel <span class="video-scope-tag">· урок</span></span> — фрагмент уроку it:olymp</span>
                    <span class="legend-item"><span class="legend-pill legend-pill-ext"><i class="lni-youtube"></i> Excel <span class="video-ext-arrow" aria-hidden="true">↗</span></span> — сторонній канал</span>
                </div>
            </details>"""


def build_olympiad_slice_pages(site: dict, oly_data: dict) -> list[tuple[str, str]]:
    """Generate static SEO-optimized archive landing pages for each academic year and major region/stage."""
    root = "../../"
    domain = site["domain"].rstrip("/")
    all_rows = oly_data.get("archive_table", [])
    all_years = sorted({r["year"] for r in all_rows if "/" in r["year"]}, reverse=True)
    generated: list[tuple[str, str]] = []

    def summarize_rows(rows: list) -> str:
        n_total = len(rows)
        n_ours = sum(1 for r in rows if any(not v.get("external") for v in r.get("videos", [])))
        n_any_vid = sum(1 for r in rows if r.get("videos"))
        parts = [f"Етапів: {n_total}"]
        if n_ours:
            parts.append(f"відеорозборів it:olymp: {n_ours}")
        elif n_any_vid:
            parts.append(f"із відеорозборами: {n_any_vid}")
        return " · ".join(parts)

    def render_slice_page(
        slug: str,
        title: str,
        description: str,
        hero_title: str,
        hero_subtitle: str,
        crumb_label: str,
        sections_html: str,
        has_videos: bool,
        pager_html: str,
        related_html: str,
    ) -> tuple[str, str]:
        route = f"/olympiads/{slug}/"
        schemas = [
            {
                "@context": "https://schema.org",
                "@type": "CollectionPage",
                "name": hero_title,
                "description": description,
                "url": f"{domain}{route}",
                "inLanguage": "uk",
            },
            make_breadcrumb_schema(
                domain,
                [("Головна", "/"), ("Архів олімпіад", "/olympiads/"), (crumb_label, route)],
            ),
        ]
        head = render_head(
            site,
            title,
            description,
            route,
            root,
            og_image="assets/images/og/og-olympiads.png",
            json_ld=schemas,
        )
        navbar = render_navbar(site, root, is_home=False, active="olympiads")
        compact_hdr = render_compact_header(hero_title, hero_subtitle)
        crumbs = render_breadcrumbs([("Головна", root), ("Архів олімпіад", "../"), (crumb_label, None)])
        legend_block = f"\n{render_slice_legend()}" if has_videos else ""

        content = f"""    <section id="content" class="pricing-area pricing-one pt-25 pb-100">
        <div class="container">
            {crumbs}
{legend_block}
            <div class="olympiad-slice-sections">
{sections_html}
            </div>
{pager_html}
{related_html}
            <div class="course-crosslink-card">
                <div class="course-crosslink-body">
                    <h3>Готуйтесь до олімпіад із практикою прямо в браузері</h3>
                    <p>Тренуйте SQL та конструктор запитів на реальних олімпіадних базах даних або повторюйте Excel, Word і Python за нашими відеокурсами.</p>
                </div>
                <div class="course-crosslink-actions">
                    <a class="course-cta-btn primary" href="{root}sql/">Тренажер запитів SQL</a>
                    <a class="course-cta-btn secondary" href="{root}excel/0/">Курс Excel</a>
                </div>
            </div>
        </div>
    </section>
{ARCHIVE_FILTER_SCRIPT}"""
        footer = render_footer(site, root, is_home=False)
        html = f"{head}\n<body class=\"page-olympiads page-olympiad-slice\">\n    <header class=\"header-area\">\n{navbar}\n\n{compact_hdr}\n    </header>\n\n{content}\n\n{footer}"
        return route, html

    # 1. Year pages (/olympiads/2026-2027/ ... /olympiads/2011-2012/)
    for idx, year in enumerate(all_years):
        y_rows = [r for r in all_rows if r["year"] == year]
        if not y_rows:
            continue
        y_slug = year_to_slug(year)
        oit = [r for r in y_rows if r.get("category", "ІТ") == "ІТ" and r["competition"] == "Олімпіада з інформаційних технологій"]
        ioit = [r for r in y_rows if r.get("category", "ІТ") == "ІТ" and r["competition"] != "Олімпіада з інформаційних технологій"]
        inf = [r for r in y_rows if r.get("category") == "Інформатика"]

        non_empty_groups = sum(1 for g in (oit, ioit, inf) if g)
        show_sec_headers = non_empty_groups >= 2

        sec_parts = []
        if oit:
            sec_parts.append(
                render_archive_section(
                    "slice-oit",
                    "Олімпіада з інформаційних технологій" if show_sec_headers else "",
                    "" if not show_sec_headers else "Районні, міські, обласні, відбіркові та всеукраїнські етапи.",
                    oit,
                    mode="oit",
                    show_year_headers=False,
                )
            )
        if ioit:
            sec_parts.append(
                render_archive_section(
                    "slice-ioit",
                    "Інтернет-олімпіада та Дистанційний турнір з ІТ" if show_sec_headers else "",
                    "" if not show_sec_headers else "Номінації «Інформаційні системи та бази даних» та «Веб-технології».",
                    ioit,
                    mode="ioit",
                    show_year_headers=False,
                )
            )
        if inf:
            sec_parts.append(
                render_archive_section(
                    "slice-informatics",
                    "Олімпіада з інформатики" if show_sec_headers else "",
                    "" if not show_sec_headers else "Олімпіади та відбіркові тури зі спортивного програмування.",
                    inf,
                    mode="informatics",
                    show_year_headers=False,
                )
            )

        newer_link = ""
        if idx > 0:
            ny = all_years[idx - 1]
            newer_link = f'<a class="slice-pager-link" href="../{year_to_slug(ny)}/">← {esc(ny)} навч. рік</a>'
        older_link = ""
        if idx < len(all_years) - 1:
            oy = all_years[idx + 1]
            older_link = f'<a class="slice-pager-link" href="../{year_to_slug(oy)}/">{esc(oy)} навч. рік →</a>'
        pager_html = f"""            <nav class="slice-pager" aria-label="Навігація між навчальними роками">
                <div class="slice-pager-side">{newer_link}</div>
                <a class="slice-pager-all" href="../">Усі роки</a>
                <div class="slice-pager-side slice-pager-right">{older_link}</div>
            </nav>"""

        year_pills = "".join(
            f'<a class="directory-pill{" is-current" if y == year else ""}" href="../{year_to_slug(y)}/">{esc(y)}</a>'
            for y in all_years
        )
        related_html = f"""            <div class="archive-directory archive-directory-compact">
                <div class="archive-directory-group">
                    <span class="archive-directory-label">Інші навчальні роки</span>
                    <div class="archive-directory-pills">{year_pills}</div>
                </div>
            </div>"""

        has_videos = any(r.get("videos") for r in y_rows)
        title = f"Олімпіада з ІТ {year}: завдання й розбори :: it:olymp"
        desc = f"Олімпіада з ІТ {year} ({summarize_rows(y_rows)}): умови завдань, авторські розв'язки та відеорозбори."
        generated.append(
            render_slice_page(
                slug=y_slug,
                title=title,
                description=desc,
                hero_title=f"Олімпіади з ІТ · {year}",
                hero_subtitle=f"{summarize_rows(y_rows)} — умови завдань, розв'язки та відеорозбори",
                crumb_label=f"{year} навч. рік",
                sections_html="\n".join(sec_parts),
                has_videos=has_videos,
                pager_html=pager_html,
                related_html=related_html,
            )
        )

    # 2. Region / stage / format pages (/olympiads/vseukrainskyi/, /olympiads/kyiv/, ...)
    for spec in REGION_SLICE_SPECS:
        matched = [r for r in all_rows if spec["match"](r)]
        if not matched:
            continue
        if spec["slug"] == "ioit":
            knu_rows = [r for r in matched if "КНУ" in r.get("note", "")]
            web_rows = [r for r in matched if "Веб-технології" in r.get("note", "")]
            isdb_rows = [r for r in matched if "Веб-технології" not in r.get("note", "") and "КНУ" not in r.get("note", "")]
            sections_html = "\n".join(filter(None, [
                render_archive_section(
                    "slice-isdb",
                    "Інформаційні системи та бази даних",
                    "ІОІТ у номінації ІСБД (2015–2018) та Дистанційний турнір з ІТ (2013–2015).",
                    isdb_rows,
                    mode="ioit",
                    year_link_prefix="../",
                ),
                render_archive_section(
                    "slice-web",
                    "Веб-технології",
                    "ІОІТ у номінації «Веб-технології» (2016–2018).",
                    web_rows,
                    mode="ioit",
                    year_link_prefix="../",
                ),
                render_archive_section(
                    "slice-knu",
                    "Всеукраїнська учнівська Інтернет-олімпіада (КНУ, УФМЛ)",
                    "Олімпіада КНУ ім. Тараса Шевченка та УФМЛ: заочні тури й фінальний (очний) етап з Word, Excel, PowerPoint і Access.",
                    knu_rows,
                    mode="ioit",
                    year_link_prefix="../",
                ),
            ]))
        else:
            sections_html = render_archive_section(
                f"slice-{spec['slug']}",
                "",
                "",
                matched,
                mode=spec["mode"],
                year_link_prefix="../",
            )

        region_pills = "".join(
            f'<a class="directory-pill{" is-current" if s["slug"] == spec["slug"] else ""}" href="../{esc(s["slug"])}/">{esc(s["short_label"])}</a>'
            for s in REGION_SLICE_SPECS
        )
        related_html = f"""            <div class="archive-directory archive-directory-compact">
                <div class="archive-directory-group">
                    <span class="archive-directory-label">Інші добірки архіву</span>
                    <div class="archive-directory-pills">{region_pills}</div>
                </div>
            </div>"""

        generated.append(
            render_slice_page(
                slug=spec["slug"],
                title=spec["title"],
                description=spec["description"],
                hero_title=spec["hero_title"],
                hero_subtitle=f"{spec['hero_subtitle']} · {summarize_rows(matched)}",
                crumb_label=spec["short_label"],
                sections_html=sections_html,
                has_videos=any(r.get("videos") for r in matched),
                pager_html="",
                related_html=related_html,
            )
        )

    return generated


COURSE_PROGRESS_SCRIPT = """    <script>
    (function () {
        var grid = document.querySelector('[data-label="materials"]');
        if (!grid) return;
        var courseKey = 'itolymp_course_done_' + (grid.dataset.courseSlug || location.pathname);
        var items = Array.prototype.slice.call(grid.querySelectorAll(':scope > [data-text]'));
        var total = items.length;
        var doneSet = new Set();
        try {
            var saved = JSON.parse(localStorage.getItem(courseKey) || '[]');
            if (Array.isArray(saved)) saved.forEach(function (idx) { doneSet.add(String(idx)); });
        } catch (e) {}

        var doneEl = document.querySelector('[data-course-done]');
        var totalEl = document.querySelector('[data-course-total]');
        var fillEl = document.querySelector('[data-course-bar]');
        var searchInput = document.querySelector('[data-course-search]');
        var onlyTodoToggle = document.querySelector('[data-course-only-todo]');
        var countLabel = document.querySelector('[data-course-visible]');
        var emptyState = document.querySelector('[data-course-empty]');
        if (totalEl) totalEl.textContent = String(total);

        function save() {
            try { localStorage.setItem(courseKey, JSON.stringify(Array.from(doneSet))); } catch (e) {}
        }

        function updateProgress() {
            var doneCount = doneSet.size;
            var pct = total ? Math.round((doneCount / total) * 100) : 0;
            if (doneEl) doneEl.textContent = String(doneCount);
            if (fillEl) {
                fillEl.style.width = pct + '%';
                fillEl.setAttribute('aria-valuenow', String(pct));
            }
        }

        function applyFilters() {
            var q = searchInput ? searchInput.value.trim().toLowerCase() : '';
            var onlyTodo = !!(onlyTodoToggle && onlyTodoToggle.checked);
            var active = Boolean(q || onlyTodo);
            var visible = 0;
            items.forEach(function (el, idx) {
                var key = String(idx + 1);
                var matchesText = !q || (el.dataset.text || '').toLowerCase().indexOf(q) !== -1;
                var matchesDone = !onlyTodo || !doneSet.has(key);
                var show = matchesText && matchesDone;
                el.style.display = show ? '' : 'none';
                if (show) visible++;
            });
            if (countLabel) {
                countLabel.hidden = !active;
                if (active) countLabel.textContent = 'Знайдено: ' + visible;
            }
            if (emptyState) emptyState.hidden = visible !== 0;
        }

        items.forEach(function (el, idx) {
            var key = String(idx + 1);
            var card = el.querySelector('.single-blog');
            if (!card) return;
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'course-done-circle';
            function syncBtn() {
                var isDone = doneSet.has(key);
                btn.classList.toggle('is-done', isDone);
                btn.setAttribute('aria-pressed', isDone ? 'true' : 'false');
                btn.setAttribute('aria-label', isDone ? 'Зняти позначку пройденого уроку' : 'Позначити урок пройденим');
                btn.title = isDone ? 'Пройдено (натисніть, щоб зняти)' : 'Позначити пройденим';
                btn.innerHTML = '<span aria-hidden="true">✓</span>';
                card.classList.toggle('is-lesson-done', isDone);
            }
            syncBtn();
            btn.addEventListener('click', function () {
                if (doneSet.has(key)) doneSet.delete(key);
                else doneSet.add(key);
                save();
                syncBtn();
                updateProgress();
                applyFilters();
                if (typeof window.itolympTrack === 'function') {
                    var titleEl = card.querySelector('.blog-title');
                    var numEl = card.querySelector('.blog-content > span');
                    window.itolympTrack('lesson_progress_toggle', {
                        course: grid.dataset.courseSlug || location.pathname.replace(/^\\/+|\\/+$/g, ''),
                        lesson_number: numEl ? numEl.textContent.trim().slice(0, 30) : key,
                        lesson_title: titleEl ? titleEl.textContent.trim().slice(0, 100) : '',
                        completed: doneSet.has(key),
                        completed_count: doneSet.size,
                        total_count: total,
                    });
                }
            });
            card.appendChild(btn);
        });

        if (searchInput) searchInput.addEventListener('input', applyFilters);
        if (onlyTodoToggle) onlyTodoToggle.addEventListener('change', applyFilters);

        updateProgress();
        applyFilters();
    })();
    </script>"""


COURSE_SVG_ICONS = {
    "grid": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/></svg>',
    "formula": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M18 4H7l6 8-6 8h11"/></svg>',
    "branch": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M6 8.5v7"/><path d="M18 8.5c0 4-3 5.5-12 5.5"/></svg>',
    "type": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>',
    "calendar": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    "chart": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="3" y1="20" x2="21" y2="20"/></svg>',
    "filter": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>',
    "search": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    "wand": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4V2"/><path d="M15 16v-2"/><path d="M8 9h2"/><path d="M20 9h2"/><path d="M17.8 11.8 19 13"/><path d="M15 9h.01"/><path d="M17.8 6.2 19 5"/><path d="m3 21 9-9"/><path d="M12.2 6.2 11 5"/></svg>',
    "database": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M20 12c0 1.66-3.58 3-8 3s-8-1.34-8-3"/><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"/></svg>',
    "network": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="7" height="6" rx="1.5"/><rect x="15" y="3" width="7" height="6" rx="1.5"/><rect x="8.5" y="15" width="7" height="6" rx="1.5"/><path d="M5.5 9v3h13V9"/><path d="M12 12v3"/></svg>',
    "terminal": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>',
    "code": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
    "layers": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    "image": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    "list": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
    "doc": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>',
    "mail": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><polyline points="22 6 12 13 2 6"/></svg>',
    "cpu": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="5"/><line x1="15" y1="1" x2="15" y2="5"/><line x1="9" y1="19" x2="9" y2="23"/><line x1="15" y1="19" x2="15" y2="23"/><line x1="1" y1="9" x2="5" y2="9"/><line x1="1" y1="15" x2="5" y2="15"/><line x1="19" y1="9" x2="23" y2="9"/><line x1="19" y1="15" x2="23" y2="15"/></svg>',
    "compass": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9.5"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    "award": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M8.21 13.89 7 22l5-3 5 3-1.21-8.12"/></svg>',
    "sliders": '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
}

COURSE_DEFAULT_ICON = {
    "excel": "grid",
    "word": "doc",
    "powerpoint": "layers",
    "access": "database",
    "python": "terminal",
    "robotics": "cpu",
    "web": "code",
}

LESSON_ICON_RULES = [
    ("calendar", ("дат", "час", "календар")),
    ("chart", ("діаграм", "графік", "візуаліз", "гістограм", "статистик")),
    ("filter", ("фільтр", "сортуван", "зведен", "підсумк", "умовн")),
    ("search", ("пошук", "замін", "підстановк", "вибірк", "select")),
    ("wand", ("автозаповн", "анімац", "морфінг", "переход", "ефект")),
    ("type", ("форматуван", "формат вивед", "текстов", "стил", "шрифт", "абзац")),
    ("branch", ("логічн", "розгалужен", "if", "else", "elif", "тригер", "алгоритм", "цикл")),
    ("network", ("зв'язк", "зв’язк", "сутніст", "er-", "концептуал", "модел", "структур", "draw.io", "нормаліз")),
    ("formula", ("формул", "функц", "математич", "арифметич", "обчислен", "ділення", "посилан", "масив", "бітов", "числен", "кодуван")),
    ("mail", ("розсилк", "імпорт", "експорт", "форми", "форм ", "звіт", "макрос")),
    ("image", ("графіка", "графіки", "зображен", "медіа", "мультимедіа", "ілюстрац", "малюн")),
    ("list", ("списк", "зміст", "колонтитул", "нумерац")),
    ("award", ("практикум", "практичн", "проєкт", "проект", "азбук", "астроном", "гори", "маятник", "льодовик", "укрзалізниц", "олімпіад", "задач")),
    ("terminal", ("sql", "запит", "python", "colab", "replit", "введенн", "виведенн", "print", "input")),
    ("code", ("html", "css", "flexbox", "верстк", "розмітк", "код", "веброзроб")),
    ("layers", ("презентац", "слайд", "блоков", "адаптив", "дизайн", "тренд")),
    ("cpu", ("робот", "датчик", "збірк", "віртуальн", "арканоїд", "веж", "пилосмок", "змінн")),
    ("compass", ("навігац", "кросбраузер", "інструмент", "аудитор", "види сайт", "історі", "як слід", "як не слід")),
    ("database", ("баз", "субд", "access", "sqlite", "реляційн", "цілісніст", "атрибут", "інформаційн")),
    ("sliders", ("налаштув", "підготовк", "параметр", "дані")),
    ("grid", ("таблиц", "комірк")),
    ("doc", ("документ", "реферат", "вступ")),
]


def pick_lesson_icon(title: str, theme_key: str) -> str:
    low = title.lower()
    for icon_name, keywords in LESSON_ICON_RULES:
        if any(kw in low for kw in keywords):
            return COURSE_SVG_ICONS[icon_name]
    return COURSE_SVG_ICONS[COURSE_DEFAULT_ICON.get(theme_key, "doc")]


COURSE_TO_GUIDE_CATEGORY = {
    "excel": "excel",
    "word": "word",
    "access": "sql",
}

GUIDE_CHIP_LABELS = {
    "excel-formulas": "Головні формули",
    "excel-vlookup-xlookup": "VLOOKUP, XLOOKUP, INDEX+MATCH",
    "excel-if-sumifs": "IF, SUMIFS, COUNTIFS",
    "excel-conditional-formatting": "Умовне форматування",
    "excel-shortcuts": "24 гарячі клавіші",
    "sql-cheatsheet": "Шпаргалка SQL",
    "sql-join": "JOIN",
    "sql-group-by-having": "GROUP BY і HAVING",
    "sql-subqueries-cte": "Підзапити та WITH (CTE)",
    "word-styles-toc": "Стилі й автозміст",
    "word-page-numbers-sections": "Нумерація сторінок і розділи",
    "word-find-replace": "Пошук і заміна (Ctrl+H)",
}


def render_course_guides_strip(theme_key: str, guides_data: dict | None, root: str, *, bottom: bool = False) -> str:
    if not guides_data:
        return ""
    cat = COURSE_TO_GUIDE_CATEGORY.get(theme_key)
    if not cat:
        return ""
    matched = [g for g in guides_data.get("guides", []) if g.get("category") == cat]
    if not matched:
        return ""
    chips = "\n".join(
        f'                    <a class="course-guide-chip" href="{root}guides/{esc(g["slug"])}/">'
        f'{esc(GUIDE_CHIP_LABELS.get(g["slug"], g["h1"].split(":")[0].strip()))}</a>'
        for g in matched
    )
    extra_cls = " course-guides-strip--bottom" if bottom else ""
    return f"""            <aside class="course-guides-strip{extra_cls}" aria-label="Шпаргалки до курсу">
                <div class="course-guides-strip-head">
                    <span class="course-guides-strip-title">Шпаргалки до курсу</span>
                    <a class="course-guides-strip-all" href="{root}guides/">Усі шпаргалки →</a>
                </div>
                <div class="course-guides-chips">
{chips}
                </div>
            </aside>"""


def transform_course_partial(body: str, meta: dict, root: str, guides_data: dict | None = None) -> tuple[str, int]:
    """Modernize legacy course partial HTML: responsive lazy embeds, themed icon lesson cards, breadcrumbs, guides strip, toolbar, CTA."""
    slug = meta["slug"]
    theme_key = slug.split("/")[0]
    lesson_count = len(re.findall(r'class="single-blog\b', body))

    # 1. Wrap fixed-size YouTube iframes into responsive 16:9 lazy-loaded containers
    def _wrap_iframe(m: re.Match) -> str:
        src = m.group(1)
        return (
            f'<div class="course-video-embed">'
            f'<iframe src="{src}" title="{esc(meta["hero_title"])} — вступне відео" '
            f'loading="lazy" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>'
            f'</div>'
        )

    body = re.sub(
        r'<iframe[^>]*src="(https://www\.youtube\.com/embed/[^"]+)"[^>]*></iframe>',
        _wrap_iframe,
        body,
    )

    # 2. Remove stale "Заняття вийшло ..." publication dates & empty paragraphs
    body = re.sub(
        r'<p class="text">\s*<b>\s*Заняття вийшло[\s\S]*?</b>\s*</p>',
        "",
        body,
    )
    body = re.sub(r'<p class="text">\s*</p>', "", body)

    # 3. Replace repeated PNG thumbs inside lesson cards with course-themed, topic-matched vector icon badges
    if lesson_count > 0:
        def _replace_card_thumb(m: re.Match) -> str:
            title_plain = re.sub(r'<[^>]+>', '', m.group(2)).strip()
            svg = pick_lesson_icon(title_plain, theme_key)
            return f'<div class="lesson-icon-badge" aria-hidden="true">{svg}</div>{m.group(1)}{m.group(2)}{m.group(3)}'

        body = re.sub(
            r'<div class="blog-image">[\s\S]*?</div>(\s*<div class="blog-content[^>]*>\s*<h4 class="blog-title">)([\s\S]*?)(</h4>)',
            _replace_card_thumb,
            body,
        )

    # 4. Tighten section top padding & inject breadcrumb
    body = re.sub(r'\bpt-95\b', 'pt-25', body, count=1)

    crumb_items = [("Головна", root)]
    parent = meta.get("breadcrumb_parent")
    if parent:
        crumb_items.append((parent["label"], f"{root}{parent['href']}"))
    crumb_items.append((meta.get("breadcrumb_label", meta["hero_title"]), None))
    crumbs_html = render_breadcrumbs(crumb_items)
    body = re.sub(
        r'(<section[^>]*>\s*<div class="container">)',
        rf'\1\n            {crumbs_html}',
        body,
        count=1,
    )

    # 5. Replace legacy bottom-border searchbox with modern course toolbar + localStorage progress tracker
    guides_strip_injected = False
    if lesson_count > 0:
        guides_strip = render_course_guides_strip(theme_key, guides_data, root, bottom=False)
        prefix_guides = f"{guides_strip}\n" if guides_strip else ""
        toolbar_html = f"""{prefix_guides}            <div class="course-toolbar">
                <div class="course-search-wrap">
                    <label for="course-search-input" class="sr-only">Пошук за темою уроку</label>
                    <input id="course-search-input" type="search" class="course-search-input" placeholder="Пошук за темою уроку…" data-course-search>
                </div>
                <div class="course-toolbar-meta">
                    <div class="course-progress-box" aria-label="Прогрес проходження курсу">
                        <span class="course-progress-label">Пройдено: <strong data-course-done>0</strong> / <span data-course-total>{lesson_count}</span></span>
                        <div class="course-progress-track">
                            <div class="course-progress-fill" data-course-bar role="progressbar" style="width:0%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>
                        </div>
                    </div>
                    <label class="course-todo-toggle">
                        <input type="checkbox" data-course-only-todo>
                        <span>Непройдені</span>
                    </label>
                    <span class="course-visible-count" data-course-visible hidden></span>
                </div>
            </div>
            <p class="course-empty-state" data-course-empty hidden>За вашим запитом уроків не знайдено.</p>"""
        new_body, n_sub = re.subn(
            r'<div class="row justify-content-center">\s*<input[^>]*class="searchbox"[^>]*>\s*</div>',
            toolbar_html,
            body,
            count=1,
        )
        if n_sub > 0 and guides_strip:
            guides_strip_injected = True
        body = new_body
        body = body.replace('data-label="materials"', f'data-label="materials" data-course-slug="{esc(slug)}"', 1)

    # 6. Inject contextual cross-link CTA (and guides strip if not placed above toolbar) right before closing </div></section>
    extra_bottom = ""
    if not guides_strip_injected:
        bottom_guides = render_course_guides_strip(theme_key, guides_data, root, bottom=True)
        if bottom_guides:
            extra_bottom += "\n" + bottom_guides

    cta = meta.get("cta")
    if cta:
        sec_btn = ""
        if cta.get("secondary_href") and cta.get("secondary_text"):
            sec_btn = f'<a class="course-cta-btn secondary" href="{root}{esc(cta["secondary_href"])}">{esc(cta["secondary_text"])}</a>'
        extra_bottom += f"""
            <div class="course-crosslink-card">
                <div class="course-crosslink-body">
                    <h3>{esc(cta["title"])}</h3>
                    <p>{esc(cta["text"])}</p>
                </div>
                <div class="course-crosslink-actions">
                    <a class="course-cta-btn primary" href="{root}{esc(cta["primary_href"])}">{esc(cta["primary_text"])}</a>
                    {sec_btn}
                </div>
            </div>"""

    if extra_bottom:
        idx = body.rfind("</section>")
        if idx != -1:
            div_idx = body.rfind("</div>", 0, idx)
            if div_idx != -1:
                body = body[:div_idx] + extra_bottom + "\n        " + body[div_idx:]

    return body, lesson_count


def build_subpage(site: dict, meta: dict, guides_data: dict | None = None) -> str:
    slug = meta["slug"]
    theme_key = slug.split("/")[0]
    root = "../" * meta["depth"]
    domain = site["domain"].rstrip("/")
    canonical_path = f"/{slug}/"

    raw_body = (ROOT_DIR / meta["partial"]).read_text(encoding="utf-8").replace("{{ROOT}}", root)
    body, lesson_count = transform_course_partial(raw_body, meta, root, guides_data=guides_data)

    crumb_schema_items = [("Головна", "/")]
    parent = meta.get("breadcrumb_parent")
    if parent:
        crumb_schema_items.append((parent["label"], f"/{parent['href']}"))
    crumb_schema_items.append((meta.get("breadcrumb_label", meta["hero_title"]), canonical_path))

    course_schema = {
        "@context": "https://schema.org",
        "@type": "Course",
        "name": meta["hero_title"],
        "description": meta["description"],
        "url": f"{domain}{canonical_path}",
        "inLanguage": "uk",
        "isAccessibleForFree": True,
        "provider": {
            "@type": "Organization",
            "name": "it:olymp — Олімп інформаційних технологій",
            "sameAs": f"{domain}/",
        },
    }
    if lesson_count > 0:
        course_schema["numberOfCredits"] = lesson_count

    head = render_head(
        site,
        meta["title"],
        meta["description"],
        canonical_path,
        root,
        og_image=meta.get("og_image", "assets/images/og/og-home.png"),
        json_ld=[course_schema, make_breadcrumb_schema(domain, crumb_schema_items)],
    )
    navbar = render_navbar(site, root, is_home=False, active=slug)
    compact_hdr = render_compact_header(meta["hero_title"], meta["hero_subtitle"])
    progress_script = f"\n{COURSE_PROGRESS_SCRIPT}" if lesson_count > 0 else ""
    footer = render_footer(site, root, is_home=False)
    return f"{head}\n<body class=\"page-course course-theme-{esc(theme_key)}\">\n    <header class=\"header-area\">\n{navbar}\n\n{compact_hdr}\n    </header>\n\n{body}{progress_script}\n\n{footer}"


def build_404(site: dict) -> str:
    root = "/"
    head = render_head(site, "Сторінку не знайдено :: it:olymp", "Сторінку не знайдено на порталі it:olymp.", "/404.html", root)
    navbar = render_navbar(site, root, is_home=False, active="")
    hero_btns = f"""                                <div class="header-actions">
                                    <div class="header-btn rounded-buttons">
                                        <a class="main-btn rounded-one" href="{root}">На головну</a>
                                    </div>
                                    <div class="header-btn rounded-buttons">
                                        <a class="main-btn rounded-one btn-outline-white" href="{root}olympiads/">Архів олімпіад</a>
                                    </div>
                                </div>"""
    hero = render_hero("404 — сторінку не знайдено", "Можливо, посилання застаріло. Перегляньте наші курси або архів олімпіад.", hero_btns, root)
    footer = render_footer(site, root, is_home=False)
    return f"{head}\n<body>\n    <header class=\"header-area\">\n{navbar}\n\n{hero}\n    </header>\n\n{footer}"


def build_sql_trainer(site: dict, sql_data: dict) -> str:
    root = "../"
    domain = site["domain"].rstrip("/")
    sql_schemas = [
        {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            "name": sql_data.get("hero_title", "Тренажер запитів: SQL та конструктор"),
            "description": sql_data["description"],
            "url": f"{domain}/sql/",
            "applicationCategory": "EducationalApplication",
            "operatingSystem": "Web",
            "inLanguage": "uk",
            "isAccessibleForFree": True,
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "UAH"},
        },
        make_breadcrumb_schema(domain, [("Головна", "/"), ("Тренажер запитів", "/sql/")]),
    ]
    head = render_head(
        site,
        sql_data["title"],
        sql_data["description"],
        "/sql/",
        root,
        extra_css=[
            f"{root}assets/css/ai-handoff.css?v={AI_HANDOFF_CSS_VERSION}",
            f"{root}assets/css/qbe.css?v={QBE_CSS_VERSION}",
        ],
        og_image="assets/images/og/og-sql.png",
        json_ld=sql_schemas,
    )
    navbar = render_navbar(site, root, is_home=False, active="sql")
    tool_header = f"""        <div id="home" class="sql-tool-header">
            <div class="container">
                <h1 class="sql-tool-title">{esc(sql_data.get("hero_title", "Тренажер запитів: SQL та конструктор"))} <span class="sql-beta-badge">бета</span></h1>
                <p class="sql-tool-subtitle">{esc(sql_data.get("hero_subtitle", "Будуйте запити візуально в конструкторі запитів (подібно до MS Access) або пишіть SQL напряму — на реальних базах олімпіад з ІТ"))}</p>
            </div>
        </div>"""

    total_tasks = sum(len(db.get("tasks", [])) for db in sql_data.get("databases", []))
    embedded_json = json.dumps(sql_data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    content = f"""    <section id="trainer" class="sql-trainer-section">
        <div class="container">
            <div class="sql-topbar">
                <div class="sql-db-picker">
                    <label for="sql-db-select" class="sql-db-picker-label">База даних:</label>
                    <select id="sql-db-select" class="sql-db-select" aria-label="Вибір олімпіадної бази даних"></select>
                </div>
                <div class="sql-progress-inline">
                    <span class="sql-progress-text" id="sql-progress-text">0 / {total_tasks}</span>
                    <div class="sql-progress-track">
                        <div class="sql-progress-fill" id="sql-progress-bar" role="progressbar" style="width:0%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>
                    </div>
                    <button type="button" class="sql-reset-progress-btn" id="sql-reset-progress" hidden>Скинути</button>
                    <button type="button" class="sql-tour-trigger-btn" id="sql-tour-btn" title="Короткий гід тренажером" aria-label="Відкрити короткий гід тренажером"><span class="sql-tour-trigger-icon" aria-hidden="true">?</span> Гід</button>
                </div>
            </div>

            <div class="sql-meta-bar">
                <div class="sql-meta-left">
                    <span class="sql-origin-text" id="sql-db-origin"></span>
                    <span class="sql-meta-sep" aria-hidden="true">·</span>
                    <div class="sql-origin-links" id="sql-db-links"></div>
                </div>
                <div class="sql-meta-right">
                    <span class="sql-engine-pill is-loading" id="sql-engine-status">Завантаження SQLite…</span>
                    <span class="sql-beta-feedback-inline">Відгуки: <a href="mailto:it@itolymp.com">it@itolymp.com</a></span>
                </div>
            </div>

            <div class="sql-panel sql-schema-panel" id="sql-schema-panel">
                <div class="sql-panel-head sql-schema-panel-head">
                    <div class="sql-schema-head-left">
                        <h5 class="sql-schema-title">Схема БД <span class="sql-schema-count" id="sql-schema-count"></span></h5>
                        <span class="sql-schema-legend" aria-label="Умовні позначення">PK · FK · 1–∞</span>
                        <span class="sql-er-hint sql-schema-head-hint" id="sql-er-hint">Клік по таблиці — прев'ю даних</span>
                    </div>
                    <div class="sql-schema-controls">
                        <div class="sql-schema-tabs" id="sql-schema-tabs" role="tablist" aria-label="Режим перегляду схеми даних">
                            <button type="button" class="sql-schema-tab active" data-schema-view="diagram" role="tab" aria-selected="true" aria-controls="sql-schema-view-diagram">Візуальна схема</button>
                            <button type="button" class="sql-schema-tab" data-schema-view="tables" role="tab" aria-selected="false" aria-controls="sql-schema-view-tables">Таблиці та дані</button>
                        </div>
                        <div class="sql-schema-diagram-tools" id="sql-schema-diagram-tools">
                            <div class="sql-er-zoom-controls" id="sql-er-zoom-controls" role="group" aria-label="Масштаб схеми">
                                <button type="button" class="sql-er-zoom-btn" id="sql-er-zoom-out" title="Зменшити масштаб" aria-label="Зменшити масштаб">−</button>
                                <button type="button" class="sql-er-zoom-pct" id="sql-er-zoom-reset" title="Скинути масштаб до оптимального">100%</button>
                                <button type="button" class="sql-er-zoom-btn" id="sql-er-zoom-in" title="Збільшити масштаб" aria-label="Збільшити масштаб">+</button>
                            </div>
                            <button type="button" class="sql-schema-ghost-btn" id="sql-er-fullscreen-btn" title="Відкрити схему на весь екран">На весь екран</button>
                        </div>
                        <button type="button" class="sql-schema-ghost-btn" id="sql-btn-reset-db" title="Відновити початковий стан таблиць" hidden>Скинути БД</button>
                    </div>
                    <button type="button" class="sql-schema-ghost-btn sql-schema-collapse-btn" id="sql-schema-collapse-btn" aria-expanded="true" aria-controls="sql-schema-panel-body">Згорнути ▴</button>
                </div>

                <div class="sql-schema-panel-body" id="sql-schema-panel-body">
                    <div class="sql-schema-view" id="sql-schema-view-diagram" role="tabpanel">
                        <div class="sql-er-viewport" id="sql-er-viewport" aria-label="Візуальна схема зв'язків таблиць бази даних"></div>
                        <div class="sql-er-preview" id="sql-er-preview" hidden></div>
                    </div>

                    <div class="sql-schema-view" id="sql-schema-view-tables" role="tabpanel" hidden>
                        <div class="sql-tables-tip" id="sql-tables-tip">Натисніть на таблицю або стовпець, щоб вставити в редактор.</div>
                        <div class="sql-schema-list" id="sql-schema-list"></div>
                    </div>
                </div>
            </div>

            <div class="sql-layout">
                <aside class="sql-sidebar">
                    <div class="sql-panel sql-tasks-panel" id="sql-tasks-panel">
                        <div class="sql-panel-head sql-tasks-head-desktop">
                            <h5>Завдання</h5>
                        </div>
                        <div class="sql-mobile-taskbar" id="sql-mobile-taskbar">
                            <button type="button" class="sql-mobile-task-toggle" id="sql-mobile-task-toggle" aria-expanded="false" aria-controls="sql-task-list">
                                <span class="sql-mobile-task-label" id="sql-mobile-task-label">Завдання</span>
                                <span class="sql-mobile-task-caret" aria-hidden="true">▾</span>
                            </button>
                            <div class="sql-mobile-task-nav">
                                <button type="button" class="sql-mobile-nav-btn" id="sql-mobile-prev-task" aria-label="Попереднє завдання" title="Попереднє завдання">‹</button>
                                <button type="button" class="sql-mobile-nav-btn" id="sql-mobile-next-task" aria-label="Наступне завдання" title="Наступне завдання">›</button>
                            </div>
                        </div>
                        <div class="sql-task-list" id="sql-task-list"></div>
                    </div>
                </aside>

                <div class="sql-main">
                    <div class="sql-panel sql-workspace-panel" id="sql-workspace-panel">
                        <div class="sql-task-card-body">
                            <div class="sql-task-meta-line">
                                <div class="sql-task-meta-left">
                                    <span class="sql-task-meta-text" id="sql-task-meta-text"></span>
                                    <span class="sql-badge sql-badge-solved" id="sql-task-solved-badge" hidden>✓ Розв'язано</span>
                                </div>
                                <div class="sql-mode-switcher" id="sql-mode-switcher" role="tablist" aria-label="Режим побудови запиту">
                                    <button type="button" class="sql-mode-btn active" data-mode="sql" role="tab" aria-selected="true" aria-controls="sql-pane-sql">SQL</button>
                                    <button type="button" class="sql-mode-btn" data-mode="qbe" role="tab" aria-selected="false" aria-controls="sql-pane-qbe">Конструктор запитів</button>
                                </div>
                            </div>
                            <h4 class="sql-task-title" id="sql-task-title"></h4>
                            <p class="sql-task-prompt" id="sql-task-prompt"></p>
                            <p class="sql-task-note" id="sql-task-note" hidden></p>
                            <div class="sql-task-expected-meta" id="sql-task-expected-meta"></div>
                        </div>

                        <div class="sql-mode-pane" id="sql-pane-qbe" role="tabpanel" hidden>
                            <div class="qbe-manual-sql-notice" id="qbe-manual-sql-notice" hidden>
                                <span class="qbe-notice-text">
                                    <span class="qbe-notice-dot" aria-hidden="true"></span>
                                    <span>У вкладці SQL є ручні правки — вони збережені</span>
                                </span>
                                <button type="button" class="qbe-notice-link" id="qbe-notice-goto-sql">Перейти до SQL →</button>
                            </div>

                            <div class="qbe-designer-frame">
                                <div class="qbe-designer-toolbar">
                                    <div class="qbe-dropdown-wrap">
                                        <button type="button" class="qbe-tool-btn qbe-tool-btn-primary-soft" id="qbe-btn-add-table" aria-expanded="false" aria-controls="qbe-table-popover">+ Таблиця ▾</button>
                                        <div class="qbe-popover" id="qbe-table-popover" hidden>
                                            <div class="qbe-popover-title">Додати таблицю на схему</div>
                                            <div class="qbe-table-menu-list" id="qbe-table-menu-list"></div>
                                        </div>
                                    </div>

                                    <div class="qbe-dropdown-wrap" id="qbe-join-dropdown-wrap" hidden>
                                        <button type="button" class="qbe-tool-btn" id="qbe-btn-add-join" aria-expanded="false" aria-controls="qbe-join-popover" hidden>+ Зв'язок</button>
                                        <div class="qbe-popover qbe-join-popover" id="qbe-join-popover" hidden>
                                            <div id="qbe-join-popover-body"></div>
                                        </div>
                                    </div>

                                    <button type="button" class="qbe-tool-btn" id="qbe-btn-totals" aria-pressed="false" title="Увімкнути рядок «Групова операція» (GROUP BY / SUM / COUNT)">Σ Підсумки</button>
                                    <button type="button" class="qbe-tool-btn" id="qbe-btn-distinct" aria-pressed="false" title="Виводити лише унікальні рядки (DISTINCT)">Унікальні</button>

                                    <label class="qbe-limit-group" for="qbe-limit-input">
                                        <span>Перші:</span>
                                        <input type="text" inputmode="numeric" id="qbe-limit-input" class="qbe-limit-input" placeholder="усі" maxlength="4" aria-label="Обмеження кількості рядків (LIMIT)">
                                    </label>

                                    <button type="button" class="qbe-clear-link" id="qbe-btn-clear">Очистити бланк</button>
                                </div>

                                <div class="qbe-canvas-shell" id="qbe-canvas-shell">
                                    <div class="qbe-canvas-pane" id="qbe-canvas-pane" aria-label="Схема запиту (таблиці та зв'язки)"></div>
                                </div>
                                <div class="qbe-canvas-scroll-hint" id="qbe-canvas-scroll-hint" hidden><svg class="qbe-scroll-hint-icon" width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M5.5 4.5L2 8l3.5 3.5M10.5 4.5L14 8l-3.5 3.5M2.5 8h11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Гортайте схему, щоб побачити всі таблиці</span></div>

                                <div class="qbe-grid-pane">
                                    <div class="qbe-grid-scroll" id="qbe-grid-scroll" aria-label="Бланк запиту QBE"></div>
                                    <div class="qbe-grid-footer">
                                        <div class="qbe-grid-footer-actions">
                                            <button type="button" class="qbe-add-col-btn" id="qbe-btn-add-col">+ Додати поле</button>
                                            <button type="button" class="qbe-or-toggle-btn" id="qbe-btn-toggle-or">+ Або</button>
                                        </div>
                                        <span class="qbe-grid-tip" id="qbe-grid-tip" hidden>Клік — у бланк · перетягніть поле на поле — зв'язок · клік по лінії — тип / видалити</span>
                                    </div>
                                </div>
                            </div>
                            <div class="qbe-join-edit-popover" id="qbe-join-edit-popover" role="dialog" aria-label="Налаштування зв'язку" hidden></div>

                            <div class="qbe-actions-area">
                                <div class="qbe-action-toolbar sql-actions-bar">
                                    <div class="sql-toolbar-primary">
                                        <button type="button" class="sql-btn sql-btn-check" id="qbe-btn-check">✓ Перевірити</button>
                                        <button type="button" class="sql-btn sql-btn-run" id="qbe-btn-run">Запустити</button>
                                    </div>
                                    <div class="sql-toolbar-links">
                                        <button type="button" class="sql-ghost-link" id="qbe-btn-hint">Підказка</button>
                                        <button type="button" class="sql-ghost-link qbe-sql-toggle-btn" id="qbe-btn-sql" aria-expanded="false" aria-controls="qbe-sql-preview">SQL ▾</button>
                                    </div>
                                </div>

                                <div class="sql-collapsible sql-hint-box" id="qbe-hint-box" hidden>
                                    <strong>Підказка:</strong> <span id="qbe-hint-text"></span>
                                </div>

                                <div class="qbe-sql-panel" id="qbe-sql-preview" hidden>
                                    <pre class="qbe-sql-code-pre"><code id="qbe-sql-preview-code"></code></pre>
                                </div>
                            </div>
                        </div>

                        <div class="sql-mode-pane" id="sql-pane-sql" role="tabpanel">
                            <div class="sql-editor-body">
                                <div class="sql-mobile-kbd-bar" id="sql-mobile-kbd-bar" role="toolbar" aria-label="Швидка вставка SQL-операторів">
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="SELECT ">SELECT</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="FROM ">FROM</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="JOIN ">JOIN</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="ON ">ON</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="WHERE ">WHERE</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="AND ">AND</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="GROUP BY ">GROUP BY</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="HAVING ">HAVING</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="ORDER BY ">ORDER BY</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="DESC">DESC</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="LIMIT ">LIMIT</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="COUNT(*)">COUNT(*)</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="SUM()" data-cursor-back="1">SUM()</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="AVG()" data-cursor-back="1">AVG()</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="LIKE '%%'" data-cursor-back="2">LIKE '%%'</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="IS NULL">IS NULL</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="= ">=</button>
                                    <button type="button" class="sql-mobile-kbd-chip" data-sql-token="*">*</button>
                                </div>
                                <label for="sql-editor" class="sr-only">Поле для введення SQL-запиту</label>
                                <textarea id="sql-editor" class="sql-editor-textarea" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"></textarea>

                                <div class="sql-toolbar sql-actions-bar">
                                    <div class="sql-toolbar-primary">
                                        <button type="button" class="sql-btn sql-btn-check" id="sql-btn-check">✓ Перевірити</button>
                                        <button type="button" class="sql-btn sql-btn-run" id="sql-btn-run">Запустити</button>
                                        <span class="sql-shortcut-hint" title="Запустити запит">Ctrl+Enter</span>
                                    </div>
                                    <div class="sql-toolbar-links">
                                        <button type="button" class="sql-ghost-link" id="sql-btn-hint">Підказка</button>
                                    </div>
                                </div>

                                <div class="sql-collapsible sql-hint-box" id="sql-hint-box" hidden>
                                    <strong>Підказка:</strong> <span id="sql-hint-text"></span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="sql-feedback" id="sql-feedback" role="status" aria-live="polite" hidden></div>

                    <div class="sql-panel" id="sql-results-card" hidden>
                        <div class="sql-panel-head">
                            <h5>Результат запиту</h5>
                            <span class="sql-panel-sub" id="sql-results-meta"></span>
                        </div>
                        <div id="sql-results-wrap"></div>
                    </div>

                    <details class="sql-syntax-tip" id="sql-syntax-tip">
                        <summary class="sql-syntax-tip-summary">Шпаргалка з SQLite</summary>
                        <ul>
                            <li><strong>Шаблони <code>LIKE</code>:</strong> використовуйте <code>%</code> для будь-якої послідовності символів і <code>_</code> для одного символу (наприклад, <code>LIKE '%iPhone%'</code>).</li>
                            <li><strong>Обмеження й дати:</strong> для перших N рядків додавайте <code>LIMIT N</code> наприкінці; рік і місяць витягуйте через <code>strftime('%Y', date)</code> / <code>strftime('%m', date)</code>, а різницю дат у днях — через <code>julianday()</code>.</li>
                            <li><strong>З'єднання та фільтрація:</strong> кілька <code>JOIN</code> поспіль не потребують вкладених дужок; рядки пишіть в одинарних лапках (<code>'значення'</code>), а порожні значення перевіряйте через <code>IS NULL</code> / <code>IS NOT NULL</code>.</li>
                            <li><strong>Повні гайди:</strong> <a href="{root}guides/sql-cheatsheet/">Шпаргалка SQL</a> · <a href="{root}guides/sql-join/">JOIN простими словами</a> · <a href="{root}guides/sql-group-by-having/">GROUP BY і HAVING</a> · <a href="{root}guides/sql-subqueries-cte/">Підзапити та WITH</a>.</li>
                        </ul>
                    </details>
                </div>
            </div>

            <div class="sql-beta-footer-note">
                Тренажер працює в бета-режимі — знайшли помилку або маєте ідеї? Напишіть на <a href="mailto:it@itolymp.com">it@itolymp.com</a>
            </div>
        </div>
    </section>

    <div class="sql-er-modal" id="sql-er-modal" role="dialog" aria-modal="true" aria-labelledby="sql-er-modal-title" hidden>
        <div class="sql-er-modal-backdrop" data-er-modal-close></div>
        <div class="sql-er-modal-dialog">
            <div class="sql-er-modal-head">
                <div class="sql-er-modal-head-info">
                    <h5 class="sql-er-modal-title" id="sql-er-modal-title">Візуальна схема бази даних</h5>
                    <span class="sql-schema-count" id="sql-er-modal-count"></span>
                </div>
                <div class="sql-er-modal-head-actions">
                    <div class="sql-er-zoom-controls" id="sql-er-modal-zoom-controls" role="group" aria-label="Масштаб схеми">
                        <button type="button" class="sql-er-zoom-btn" id="sql-er-modal-zoom-out" title="Зменшити масштаб" aria-label="Зменшити масштаб">−</button>
                        <button type="button" class="sql-er-zoom-pct" id="sql-er-modal-zoom-reset" title="Скинути масштаб до оптимального">100%</button>
                        <button type="button" class="sql-er-zoom-btn" id="sql-er-modal-zoom-in" title="Збільшити масштаб" aria-label="Збільшити масштаб">+</button>
                    </div>
                    <button type="button" class="sql-er-modal-close" id="sql-er-modal-close" data-er-modal-close aria-label="Закрити вікно схеми">× Закрити</button>
                </div>
            </div>
            <div class="sql-er-statusbar sql-er-modal-statusbar">
                <div class="sql-er-hint" id="sql-er-modal-hint">Клік по таблиці — прев'ю даних</div>
                <div class="sql-er-legend" aria-label="Умовні позначення">
                    <span class="sql-er-legend-item"><span class="sql-key-badge pk">PK</span> первинний ключ</span>
                    <span class="sql-er-legend-item"><span class="sql-key-badge fk">FK</span> зовнішній ключ</span>
                    <span class="sql-er-legend-item"><span class="sql-er-card-badge">1 — ∞</span> зв'язок</span>
                </div>
            </div>
            <div class="sql-er-modal-body">
                <div class="sql-er-viewport sql-er-modal-viewport" id="sql-er-modal-viewport"></div>
                <div class="sql-er-preview sql-er-modal-preview" id="sql-er-modal-preview" hidden></div>
            </div>
        </div>
    </div>

    <div class="sql-tour-root" id="sql-tour-root" role="dialog" aria-modal="true" aria-labelledby="sql-tour-title" hidden>
        <div class="sql-tour-click-shield" id="sql-tour-click-shield"></div>
        <div class="sql-tour-spotlight" id="sql-tour-spotlight" aria-hidden="true"></div>
        <div class="sql-tour-card" id="sql-tour-card">
            <div class="sql-tour-card-top">
                <span class="sql-tour-step-pill" id="sql-tour-step-pill">Крок 1 з 5</span>
                <button type="button" class="sql-tour-close-btn" id="sql-tour-close" aria-label="Закрити гід">×</button>
            </div>
            <h5 class="sql-tour-title" id="sql-tour-title"></h5>
            <p class="sql-tour-desc" id="sql-tour-desc"></p>
            <div class="sql-tour-card-footer">
                <button type="button" class="sql-tour-skip-btn" id="sql-tour-skip">Пропустити</button>
                <div class="sql-tour-nav-btns">
                    <button type="button" class="sql-tour-prev-btn" id="sql-tour-prev" hidden>Назад</button>
                    <button type="button" class="sql-tour-next-btn" id="sql-tour-next">Далі →</button>
                </div>
            </div>
        </div>
    </div>

    <script id="sql-trainer-data" type="application/json">{embedded_json}</script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js"></script>
    <script src="{root}assets/js/ai-handoff.js?v={AI_HANDOFF_JS_VERSION}"></script>
    <script src="{root}assets/js/sql-trainer.js?v={SQL_TRAINER_JS_VERSION}"></script>"""

    footer = render_footer(site, root, is_home=False)
    return f"{head}\n<body class=\"page-sql\">\n    <header class=\"header-area\">\n{navbar}\n\n{tool_header}\n    </header>\n\n{content}\n\n{footer}"


def render_inline_md(text: str) -> str:
    """Safely escape text and render inline `code`, **bold**, and *italic* spans (including bold wrapping code)."""
    code_spans: list[str] = []

    def _stash_code(m: re.Match) -> str:
        idx = len(code_spans)
        code_spans.append(f"<code>{esc(m.group(1))}</code>")
        return f"\x00CODE{idx}\x00"

    s = re.sub(r"`([^`]+)`", _stash_code, text)
    s = esc(s)
    s = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"(?<!\*)\*([^*\n]+?)\*(?!\*)", r"<em>\1</em>", s)
    for idx, html in enumerate(code_spans):
        s = s.replace(f"\x00CODE{idx}\x00", html)
    return s


GUIDE_HUB_SCRIPT = """    <script>
    (function () {
        var grid = document.querySelector('[data-guides-grid]');
        if (!grid) return;
        var indexEl = document.getElementById('guides-search-index');
        var indexList = [];
        try { indexList = JSON.parse((indexEl && indexEl.textContent) || '[]'); } catch (e) {}
        var indexBySlug = {};
        indexList.forEach(function (entry) { indexBySlug[entry.slug] = entry; });

        var cards = Array.prototype.slice.call(grid.querySelectorAll('[data-guide-card]'));
        var pills = Array.prototype.slice.call(document.querySelectorAll('[data-guide-cat]'));
        var searchInput = document.querySelector('[data-guide-search]');
        var emptyEl = document.querySelector('[data-guides-empty]');
        var countEl = document.querySelector('[data-guides-visible]');
        var activeCat = 'all';

        function escHtml(s) {
            return String(s)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }

        function escRegExp(s) {
            return s.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');
        }

        function buildSnippet(text, rawPhrase, tokens) {
            var low = text.toLowerCase();
            var pos = rawPhrase.length >= 2 ? low.indexOf(rawPhrase) : -1;
            if (pos === -1) {
                var sorted = tokens.slice().sort(function (a, b) { return b.length - a.length; });
                for (var i = 0; i < sorted.length; i++) {
                    var p = low.indexOf(sorted[i]);
                    if (p !== -1) { pos = p; break; }
                }
            }
            if (pos === -1) pos = 0;
            var start = Math.max(0, pos - 42);
            var end = Math.min(text.length, pos + 115);
            var slice = text.slice(start, end).trim();
            if (start > 0) slice = '…' + slice;
            if (end < text.length) slice = slice + '…';
            var safe = escHtml(slice);
            if (rawPhrase.length >= 2 && low.indexOf(rawPhrase) !== -1) {
                var phraseRe = new RegExp('(' + escRegExp(rawPhrase) + ')', 'gi');
                return safe.replace(phraseRe, '<mark>$1</mark>');
            }
            var hlTokens = tokens.filter(function (t) { return t.length >= 2; });
            if (!hlTokens.length) hlTokens = tokens;
            var re = new RegExp('(' + hlTokens.map(escRegExp).join('|') + ')', 'gi');
            return safe.replace(re, '<mark>$1</mark>');
        }

        function matchGuide(slug, tokens) {
            var entry = indexBySlug[slug];
            if (!entry) return { ok: true, score: 0, section: null };
            var fullLow = entry.full.toLowerCase();
            for (var i = 0; i < tokens.length; i++) {
                if (fullLow.indexOf(tokens[i]) === -1) {
                    return { ok: false, score: 0, section: null };
                }
            }
            var score = 1;
            var titleLow = entry.title.toLowerCase();
            tokens.forEach(function (tok) {
                if (titleLow.indexOf(tok) !== -1) score += 6;
            });
            var bestSec = null;
            var bestSecHits = 0;
            (entry.sections || []).forEach(function (sec) {
                var secLow = (sec.heading + ' ' + sec.text).toLowerCase();
                var hits = 0;
                tokens.forEach(function (tok) {
                    if (secLow.indexOf(tok) !== -1) hits++;
                    if (sec.heading.toLowerCase().indexOf(tok) !== -1) score += 2;
                });
                if (hits > bestSecHits) {
                    bestSecHits = hits;
                    bestSec = sec;
                }
            });
            return { ok: true, score: score, section: bestSec };
        }

        function setCategory(cat) {
            activeCat = cat || 'all';
            pills.forEach(function (p) {
                var on = (p.dataset.guideCat || 'all') === activeCat;
                p.classList.toggle('is-active', on);
                p.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
        }

        function apply() {
            var raw = searchInput ? searchInput.value.trim().toLowerCase() : '';
            var tokens = raw ? raw.split(/\\s+/).filter(Boolean) : [];
            var matched = [];

            cards.forEach(function (card, origIdx) {
                var catOk = activeCat === 'all' || card.dataset.category === activeCat;
                var link = card.querySelector('a.guide-hub-card');
                var hitEl = card.querySelector('[data-search-hit]');
                var slug = card.dataset.slug || '';

                if (!catOk) {
                    card.classList.add('is-hidden');
                    card.hidden = true;
                    if (hitEl) { hitEl.hidden = true; hitEl.innerHTML = ''; }
                    if (link) link.setAttribute('href', slug + '/');
                    return;
                }

                if (!tokens.length) {
                    card.classList.remove('is-hidden');
                    card.hidden = false;
                    if (hitEl) { hitEl.hidden = true; hitEl.innerHTML = ''; }
                    if (link) link.setAttribute('href', slug + '/');
                    matched.push({ card: card, score: 0, origIdx: origIdx });
                    return;
                }

                var res = matchGuide(slug, tokens);
                if (!res.ok) {
                    card.classList.add('is-hidden');
                    card.hidden = true;
                    if (hitEl) { hitEl.hidden = true; hitEl.innerHTML = ''; }
                    if (link) link.setAttribute('href', slug + '/');
                    return;
                }

                card.classList.remove('is-hidden');
                card.hidden = false;
                if (hitEl && res.section) {
                    hitEl.innerHTML = '<span class="guide-search-hit-sec">' + escHtml(res.section.heading) + ':</span> ' + buildSnippet(res.section.text, raw, tokens);
                    hitEl.hidden = false;
                } else if (hitEl) {
                    hitEl.hidden = true;
                    hitEl.innerHTML = '';
                }
                if (link) {
                    link.setAttribute('href', slug + '/' + (res.section && res.section.id ? '#' + res.section.id : ''));
                }
                matched.push({ card: card, score: res.score, origIdx: origIdx });
            });

            // Reorder by relevance when searching, restore natural order when cleared
            if (tokens.length) {
                matched.sort(function (a, b) { return b.score - a.score || a.origIdx - b.origIdx; });
            } else {
                matched.sort(function (a, b) { return a.origIdx - b.origIdx; });
            }
            matched.forEach(function (m) { grid.appendChild(m.card); });

            var visible = matched.length;
            if (emptyEl) emptyEl.hidden = visible !== 0;
            if (countEl) {
                var filtered = activeCat !== 'all' || tokens.length > 0;
                countEl.hidden = !filtered;
                if (filtered) countEl.textContent = 'Знайдено: ' + visible;
            }
        }

        pills.forEach(function (btn) {
            btn.addEventListener('click', function () {
                setCategory(btn.dataset.guideCat || 'all');
                apply();
            });
        });

        if (searchInput) searchInput.addEventListener('input', apply);

        try {
            var params = new URLSearchParams(window.location.search);
            var urlCat = params.get('cat');
            var urlQ = params.get('q');
            if (urlCat && pills.some(function (p) { return p.dataset.guideCat === urlCat; })) {
                setCategory(urlCat);
            }
            if (urlQ && searchInput) {
                searchInput.value = urlQ;
            }
        } catch (e) {}

        apply();
    })();
    </script>"""


GUIDE_COPY_SCRIPT = """    <script>
    (function () {
        document.querySelectorAll('[data-copy-code]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var wrap = btn.closest('.guide-code-block');
                var pre = wrap ? wrap.querySelector('pre code') : null;
                if (!pre) return;
                var text = pre.textContent || '';
                function done() {
                    var orig = btn.dataset.origLabel || btn.textContent;
                    btn.dataset.origLabel = orig;
                    btn.textContent = 'Скопійовано ✓';
                    btn.classList.add('is-copied');
                    setTimeout(function () {
                        btn.textContent = orig;
                        btn.classList.remove('is-copied');
                    }, 1600);
                }
                if (navigator.clipboard && navigator.clipboard.writeText) {
                    navigator.clipboard.writeText(text).then(done, function () {
                        var ta = document.createElement('textarea');
                        ta.value = text;
                        document.body.appendChild(ta);
                        ta.select();
                        try { document.execCommand('copy'); } catch (e) {}
                        document.body.removeChild(ta);
                        done();
                    });
                } else {
                    var ta = document.createElement('textarea');
                    ta.value = text;
                    document.body.appendChild(ta);
                    ta.select();
                    try { document.execCommand('copy'); } catch (e) {}
                    document.body.removeChild(ta);
                    done();
                }
            });
        });

        // Lightweight click-to-play YouTube lesson player & switcher
        var player = document.querySelector('[data-guide-video-player]');
        if (player) {
            var titleEl = document.querySelector('[data-guide-video-title]');
            var extLink = document.querySelector('[data-guide-video-ext]');
            var switches = Array.prototype.slice.call(document.querySelectorAll('[data-guide-video-switch]'));

            function mountIframe(vid, title) {
                var iframe = document.createElement('iframe');
                iframe.src = 'https://www.youtube.com/embed/' + encodeURIComponent(vid) + '?autoplay=1&rel=0';
                iframe.title = title || 'Відеоурок it:olymp';
                iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
                iframe.allowFullscreen = true;
                player.innerHTML = '';
                player.appendChild(iframe);
                player.dataset.loaded = '1';
            }

            player.addEventListener('click', function () {
                if (player.dataset.loaded === '1') return;
                mountIframe(player.dataset.vid, player.dataset.title);
            });
            player.addEventListener('keydown', function (e) {
                if ((e.key === 'Enter' || e.key === ' ') && player.dataset.loaded !== '1') {
                    e.preventDefault();
                    mountIframe(player.dataset.vid, player.dataset.title);
                }
            });

            switches.forEach(function (btn) {
                btn.addEventListener('click', function () {
                    var vid = btn.dataset.vid;
                    var title = btn.dataset.title;
                    var url = btn.dataset.url;
                    switches.forEach(function (b) {
                        var on = b === btn;
                        b.classList.toggle('is-active', on);
                        b.setAttribute('aria-pressed', on ? 'true' : 'false');
                    });
                    player.dataset.vid = vid;
                    player.dataset.title = title;
                    if (titleEl) titleEl.textContent = title;
                    if (extLink && url) extLink.href = url;
                    if (player.dataset.loaded === '1') {
                        mountIframe(vid, title);
                    } else {
                        var img = player.querySelector('img');
                        if (img) {
                            img.src = 'https://i.ytimg.com/vi/' + encodeURIComponent(vid) + '/hqdefault.jpg';
                            img.alt = title;
                        }
                    }
                });
            });
        }
    })();
    </script>"""


def render_guide_block(block: dict) -> str:
    btype = block["type"]
    if btype == "p":
        return f'                        <p class="guide-p">{render_inline_md(block["text"])}</p>'
    if btype == "code":
        label = esc(block.get("label", ""))
        lang = esc(block.get("lang", "text"))
        code = esc(block["code"])
        return f"""                        <div class="guide-code-block">
                            <div class="guide-code-head">
                                <span class="guide-code-label">{label}</span>
                                <button type="button" class="guide-copy-btn" data-copy-code>Копіювати</button>
                            </div>
                            <pre class="guide-pre lang-{lang}"><code>{code}</code></pre>
                        </div>"""
    if btype == "table":
        is_sheet = bool(block.get("spreadsheet"))
        code_cols = set(block.get("code_cols", []))
        cls = "guide-table is-spreadsheet" if is_sheet else "guide-table"
        ths = "".join(f"<th>{esc(h)}</th>" for h in block["headers"])
        rows_html = []
        for r_idx, row in enumerate(block["rows"], start=2):
            tds = []
            if is_sheet:
                tds.append(f'<td class="sheet-row-num">{r_idx}</td>')
            for c_idx, cell in enumerate(row):
                if c_idx in code_cols:
                    tds.append(f'<td><code>{esc(cell)}</code></td>')
                else:
                    tds.append(f"<td>{render_inline_md(cell)}</td>")
            rows_html.append("<tr>" + "".join(tds) + "</tr>")
        head_row = ("<th class=\"sheet-row-num\">#</th>" if is_sheet else "") + ths
        return f"""                        <div class="guide-table-wrap">
                            <table class="{cls}">
                                <thead><tr>{head_row}</tr></thead>
                                <tbody>{"".join(rows_html)}</tbody>
                            </table>
                        </div>"""
    if btype == "shortcuts":
        rows = []
        for item in block["items"]:
            keys_html = '<span class="guide-kbd-plus">+</span>'.join(
                f'<kbd class="guide-kbd">{esc(k)}</kbd>' for k in item["keys"]
            )
            rows.append(
                f'<div class="guide-shortcut-row">'
                f'<div class="guide-shortcut-keys">{keys_html}</div>'
                f'<div class="guide-shortcut-desc">{render_inline_md(item["desc"])}</div>'
                f'</div>'
            )
        return f'                        <div class="guide-shortcuts">{"".join(rows)}</div>'
    if btype == "steps":
        lis = "".join(f"<li>{render_inline_md(it)}</li>" for it in block["items"])
        return f'                        <ol class="guide-steps">{lis}</ol>'
    if btype == "list":
        lis = "".join(f"<li>{render_inline_md(it)}</li>" for it in block["items"])
        return f'                        <ul class="guide-list">{lis}</ul>'
    if btype == "callout":
        kind = "warn" if block.get("kind") == "warn" else "tip"
        return f"""                        <div class="guide-callout guide-callout-{kind}">
                            <div class="guide-callout-title">{esc(block["title"])}</div>
                            <p>{render_inline_md(block["text"])}</p>
                        </div>"""
    return ""


def _strip_md(text: str) -> str:
    s = re.sub(r"`([^`]+)`", r"\1", text)
    s = re.sub(r"\*\*([^*]+)\*\*", r"\1", s)
    s = re.sub(r"(?<!\*)\*([^*\n]+?)\*(?!\*)", r"\1", s)
    return re.sub(r"\s+", " ", s).strip()


def _extract_section_text(sec: dict) -> str:
    parts = []
    for b in sec.get("blocks", []):
        bt = b["type"]
        if bt == "p":
            parts.append(_strip_md(b["text"]))
        elif bt == "code":
            if b.get("label"):
                parts.append(b["label"])
            parts.append(b["code"])
        elif bt == "table":
            parts.append(" ".join(b.get("headers", [])))
            for row in b.get("rows", []):
                parts.append(" ".join(_strip_md(str(c)) for c in row))
        elif bt == "shortcuts":
            for it in b.get("items", []):
                parts.append("+".join(it.get("keys", [])) + " " + _strip_md(it.get("desc", "")))
        elif bt in ("steps", "list"):
            for it in b.get("items", []):
                parts.append(_strip_md(it))
        elif bt == "callout":
            parts.append(b.get("title", "") + " " + _strip_md(b.get("text", "")))
    return re.sub(r"\s+", " ", " ".join(parts)).strip()


def _extract_guide_search_entry(g: dict, cat: dict) -> dict:
    sections = []
    full_parts = [g["h1"], g["subtitle"], g["summary"], cat["label"], cat.get("pill_label", "")]
    full_parts.extend(g.get("keywords", []))
    for sec in g.get("sections", []):
        sec_text = _extract_section_text(sec)
        sections.append({"id": sec["id"], "heading": sec["heading"], "text": sec_text})
        full_parts.append(sec["heading"])
        full_parts.append(sec_text)
    if g.get("faq"):
        faq_text = " ".join(f"{it['q']} {_strip_md(it['a'])}" for it in g["faq"])
        sections.append({"id": "faq", "heading": "Часті запитання", "text": faq_text})
        full_parts.append(faq_text)
    for v in g.get("videos", []):
        full_parts.append(v.get("title", ""))
    return {
        "slug": g["slug"],
        "cat": g["category"],
        "title": g["h1"],
        "sections": sections,
        "full": re.sub(r"\s+", " ", " ".join(full_parts)).strip(),
    }


def build_guides_pages(site: dict, guides_data: dict) -> list[tuple[str, str]]:
    """Build /guides/ hub page (with full-text search) and all individual /guides/<slug>/ SEO guide pages."""
    domain = site["domain"].rstrip("/")
    guides = guides_data["guides"]
    cats = {c["id"]: c for c in guides_data["categories"]}
    generated: list[tuple[str, str]] = []

    # --- 1. Hub page: /guides/ ---
    hub = guides_data["hub"]
    root = "../"
    canonical_hub = "/guides/"
    cat_counts = {c["id"]: sum(1 for g in guides if g["category"] == c["id"]) for c in guides_data["categories"]}

    filter_pills = [
        f'<button type="button" class="guide-cat-pill is-active" data-guide-cat="all" aria-pressed="true">Усі ({len(guides)})</button>'
    ]
    for c in guides_data["categories"]:
        pill_text = c.get("pill_label", c["label"])
        filter_pills.append(
            f'<button type="button" class="guide-cat-pill theme-{esc(c["theme"])}" data-guide-cat="{esc(c["id"])}" aria-pressed="false">'
            f'{esc(pill_text)} ({cat_counts[c["id"]]})</button>'
        )

    search_index = []
    cards_html = []
    for g in guides:
        cat = cats[g["category"]]
        svg = COURSE_SVG_ICONS.get(g.get("icon", "doc"), COURSE_SVG_ICONS["doc"])
        search_index.append(_extract_guide_search_entry(g, cat))
        cards_html.append(f"""                <div class="col-lg-6 guide-hub-col" data-guide-card data-slug="{esc(g['slug'])}" data-category="{esc(g['category'])}">
                    <a class="guide-hub-card theme-{esc(g['theme'])}" href="{esc(g['slug'])}/">
                        <div class="guide-hub-icon" aria-hidden="true">{svg}</div>
                        <div class="guide-hub-body">
                            <div class="guide-hub-meta">
                                <span class="guide-hub-cat">{esc(cat.get('pill_label', cat['label']))}</span>
                                <span class="guide-hub-dot" aria-hidden="true">·</span>
                                <span class="guide-hub-time">{esc(g['read_time'])}</span>
                                <span class="guide-hub-arrow" aria-hidden="true">→</span>
                            </div>
                            <h2 class="guide-hub-title">{esc(g['h1'])}</h2>
                            <p class="guide-hub-summary">{esc(g['summary'])}</p>
                            <div class="guide-search-hit" data-search-hit hidden></div>
                        </div>
                    </a>
                </div>""")

    embedded_index = json.dumps(search_index, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    hub_schema = {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        "name": hub["hero_title"],
        "description": hub["description"],
        "url": f"{domain}{canonical_hub}",
        "inLanguage": "uk",
        "isPartOf": {"@type": "WebSite", "name": "it:olymp", "url": f"{domain}/"},
    }
    hub_crumbs = make_breadcrumb_schema(domain, [("Головна", "/"), ("Шпаргалки", canonical_hub)])
    hub_head = render_head(
        site,
        hub["title"],
        hub["description"],
        canonical_hub,
        root,
        og_image=hub.get("og_image", "assets/images/og/og-guides.png"),
        json_ld=[hub_schema, hub_crumbs],
    )
    hub_nav = render_navbar(site, root, is_home=False, active="guides")
    hub_hdr = render_compact_header(hub["hero_title"], hub["hero_subtitle"])
    hub_crumbs_html = render_breadcrumbs([("Головна", root), ("Шпаргалки та гайди", None)])
    hub_body = f"""    <section class="pricing-area pt-25 pb-80">
        <div class="container">
            {hub_crumbs_html}

            <div class="guide-hub-toolbar">
                <div class="guide-cat-pills" role="group" aria-label="Фільтр за темою">
                    {"".join(filter_pills)}
                </div>
                <div class="guide-hub-search-wrap">
                    <label for="guides-search-input" class="sr-only">Повнотекстовий пошук по шпаргалках</label>
                    <input id="guides-search-input" type="search" class="course-search-input" placeholder="Пошук: IFERROR, IS NULL, ^p, F4…" data-guide-search>
                    <span class="course-visible-count" data-guides-visible hidden></span>
                </div>
            </div>

            <p class="course-empty-state" data-guides-empty hidden>За твоїм запитом шпаргалок не знайдено.</p>

            <div class="row guide-hub-grid" data-guides-grid>
{"".join(cards_html)}
            </div>

            <div class="course-crosslink-card">
                <div class="course-crosslink-body">
                    <h3>Закріпи теорію на практиці</h3>
                    <p>Пиши SQL-запити онлайн у нашому тренажері або переглядай реальні олімпіадні завдання з відеорозборами.</p>
                </div>
                <div class="course-crosslink-actions">
                    <a class="course-cta-btn primary" href="{root}sql/">Тренажер запитів SQL</a>
                    <a class="course-cta-btn secondary" href="{root}olympiads/">Архів олімпіад</a>
                </div>
            </div>
        </div>
    </section>
    <script id="guides-search-index" type="application/json">{embedded_index}</script>
{GUIDE_HUB_SCRIPT}"""
    hub_footer = render_footer(site, root, is_home=False)
    generated.append((
        canonical_hub,
        f"{hub_head}\n<body class=\"page-guides-hub\">\n    <header class=\"header-area\">\n{hub_nav}\n\n{hub_hdr}\n    </header>\n\n{hub_body}\n\n{hub_footer}",
    ))

    # --- 2. Individual guide pages: /guides/<slug>/ ---
    for g in guides:
        g_root = "../../"
        g_path = f"/guides/{g['slug']}/"
        cat = cats[g["category"]]
        theme = g["theme"]
        videos = g.get("videos", [])
        sandbox = g.get("sandbox")

        toc_links = "\n".join(
            f'                            <li><a href="#{esc(sec["id"])}">{esc(sec["heading"])}</a></li>'
            for sec in g["sections"]
        )
        if sandbox:
            toc_links += '\n                            <li><a href="#sandbox">Інтерактивна пісочниця</a></li>'
        if videos:
            toc_links += '\n                            <li><a href="#video">Відеоурок it:olymp</a></li>'
        if g.get("faq"):
            toc_links += '\n                            <li><a href="#faq">Часті запитання</a></li>'

        sections_html = []
        for sec in g["sections"]:
            blocks_html = "\n".join(render_guide_block(b) for b in sec["blocks"])
            sections_html.append(f"""                    <section class="guide-section" id="{esc(sec['id'])}">
                        <h2 class="guide-h2">{esc(sec['heading'])}</h2>
{blocks_html}
                    </section>""")

        sandbox_html = ""
        sandbox_script = ""
        if sandbox:
            sb_json = esc(json.dumps(sandbox, ensure_ascii=False, separators=(",", ":")))
            sandbox_html = f"""                    <section class="guide-section guide-sandbox-section" id="sandbox">
                        <div class="guide-sandbox-head">
                            <span class="guide-sandbox-kicker">Інтерактивна пісочниця</span>
                            <h2 class="guide-h2">{esc(sandbox['title'])}</h2>
                        </div>
                        <div class="guide-sandbox" data-guide-sandbox="{sb_json}"></div>
                    </section>"""
            sandbox_script = f'\n    <script src="{g_root}assets/js/guide-sandboxes.js?v={GUIDE_SANDBOXES_JS_VERSION}"></script>'

        video_html = ""
        video_schema = None
        if videos:
            v0 = videos[0]
            vid0 = esc(v0["id"])
            vtitle0 = esc(v0["title"])
            vurl0 = esc(v0["url"])
            switcher_html = ""
            if len(videos) > 1:
                btns = []
                for idx, v in enumerate(videos):
                    active_cls = " is-active" if idx == 0 else ""
                    pressed = "true" if idx == 0 else "false"
                    btns.append(
                        f'<button type="button" class="guide-video-pill{active_cls}" data-guide-video-switch '
                        f'data-vid="{esc(v["id"])}" data-title="{esc(v["title"])}" data-url="{esc(v["url"])}" '
                        f'aria-pressed="{pressed}"><i class="lni-youtube" aria-hidden="true"></i> {esc(v["title"])}</button>'
                    )
                switcher_html = f'\n                        <div class="guide-video-switcher" role="group" aria-label="Відеоуроки до теми">{"".join(btns)}</div>'
            video_heading = "Відеоуроки it:olymp до теми" if len(videos) > 1 else "Відеоурок it:olymp до теми"
            video_html = f"""                    <section class="guide-section guide-video-section" id="video">
                        <div class="guide-video-top">
                            <h2 class="guide-h2">{video_heading}</h2>
                            <a class="guide-video-ext" href="{vurl0}" target="_blank" rel="noopener" data-guide-video-ext>Відкрити на YouTube ↗</a>
                        </div>
                        <div class="guide-video-player" data-guide-video-player data-vid="{vid0}" data-title="{vtitle0}" role="button" tabindex="0" aria-label="Відтворити відео: {vtitle0}">
                            <img src="https://i.ytimg.com/vi/{vid0}/hqdefault.jpg" alt="{vtitle0}" loading="lazy">
                            <span class="guide-video-play" aria-hidden="true">▶</span>
                        </div>
                        <div class="guide-video-meta-caption" data-guide-video-title>{vtitle0}</div>{switcher_html}
                    </section>"""
            video_schema = {
                "@context": "https://schema.org",
                "@type": "VideoObject",
                "name": f"{v0['title']} — it:olymp",
                "description": g["description"],
                "thumbnailUrl": f"https://i.ytimg.com/vi/{v0['id']}/hqdefault.jpg",
                "embedUrl": f"https://www.youtube.com/embed/{v0['id']}",
                "contentUrl": v0["url"],
                "inLanguage": "uk",
            }

        faq_html = ""
        faq_schema = None
        if g.get("faq"):
            faq_items = "\n".join(
                f"""                        <details class="guide-faq-item">
                            <summary>{esc(item['q'])}</summary>
                            <p>{render_inline_md(item['a'])}</p>
                        </details>"""
                for item in g["faq"]
            )
            faq_html = f"""                    <section class="guide-section guide-faq" id="faq">
                        <h2 class="guide-h2">Часті запитання</h2>
{faq_items}
                    </section>"""
            faq_schema = {
                "@context": "https://schema.org",
                "@type": "FAQPage",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": item["q"],
                        "acceptedAnswer": {"@type": "Answer", "text": item["a"]},
                    }
                    for item in g["faq"]
                ],
            }

        siblings = [other for other in guides if other["category"] == g["category"] and other["slug"] != g["slug"]]
        rel_cards = "\n".join(
            f"""                        <a class="guide-related-card" href="../{esc(other['slug'])}/">
                            <span class="guide-related-title">{esc(other['h1'])}</span>
                            <span class="guide-related-meta">{esc(other['read_time'])} →</span>
                        </a>"""
            for other in siblings[:3]
        )
        related_html = f"""                    <div class="guide-related">
                        <h3 class="guide-related-heading">Інші шпаргалки · {esc(cat['label'])}</h3>
                        <div class="guide-related-grid">
{rel_cards}
                        </div>
                    </div>""" if siblings else ""

        cta = g["cta"]
        sec_btn = ""
        if cta.get("secondary_href") and cta.get("secondary_text"):
            sec_btn = f'<a class="course-cta-btn secondary" href="{g_root}{esc(cta["secondary_href"])}">{esc(cta["secondary_text"])}</a>'

        article_schema = {
            "@context": "https://schema.org",
            "@type": "TechArticle",
            "headline": g["h1"],
            "description": g["description"],
            "url": f"{domain}{g_path}",
            "inLanguage": "uk",
            "author": {"@type": "Organization", "name": "it:olymp", "url": f"{domain}/"},
            "publisher": {"@type": "Organization", "name": "it:olymp", "url": f"{domain}/"},
            "image": f"{domain}/{g['og_image']}",
        }
        schemas = [
            article_schema,
            make_breadcrumb_schema(domain, [("Головна", "/"), ("Шпаргалки", "/guides/"), (g["h1"], g_path)]),
        ]
        if video_schema:
            schemas.append(video_schema)
        if faq_schema:
            schemas.append(faq_schema)

        g_head = render_head(
            site,
            g["title"],
            g["description"],
            g_path,
            g_root,
            og_image=g["og_image"],
            og_type="article",
            json_ld=schemas,
        )
        g_nav = render_navbar(site, g_root, is_home=False, active=f"guides/{g['slug']}")
        g_hdr = render_compact_header(g["h1"], g["subtitle"])
        g_crumbs = render_breadcrumbs([("Головна", g_root), ("Шпаргалки", f"{g_root}guides/"), (cat["label"], None)])
        rel_course = g["related_course"]

        g_body = f"""    <section class="pricing-area pt-25 pb-80">
        <div class="container">
            <div class="guide-top-row">
                {g_crumbs}
                <span class="guide-read-time">{esc(g['read_time'])} читання</span>
            </div>

            <details class="guide-toc-mobile">
                <summary>Зміст шпаргалки</summary>
                <ul>
{toc_links}
                </ul>
            </details>

            <div class="guide-layout">
                <article class="guide-article">
{"".join(sections_html)}
{sandbox_html}
{video_html}
{faq_html}
{related_html}
                    <div class="course-crosslink-card">
                        <div class="course-crosslink-body">
                            <h3>{esc(cta['title'])}</h3>
                            <p>{esc(cta['text'])}</p>
                        </div>
                        <div class="course-crosslink-actions">
                            <a class="course-cta-btn primary" href="{g_root}{esc(cta['primary_href'])}">{esc(cta['primary_text'])}</a>
                            {sec_btn}
                        </div>
                    </div>
                </article>

                <aside class="guide-sidebar" aria-label="Навігація по шпаргалці">
                    <div class="guide-toc-card">
                        <div class="guide-toc-title">Зміст</div>
                        <ul class="guide-toc-list">
{toc_links}
                        </ul>
                        <div class="guide-toc-footer">
                            <a class="guide-toc-back" href="{g_root}guides/">← Усі шпаргалки</a>
                            <a class="guide-toc-course" href="{g_root}{esc(rel_course['href'])}">{esc(rel_course['label'])}</a>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    </section>
{GUIDE_COPY_SCRIPT}{sandbox_script}"""
        g_footer = render_footer(site, g_root, is_home=False)
        generated.append((
            g_path,
            f"{g_head}\n<body class=\"page-course page-guide course-theme-{esc(theme)}\">\n    <header class=\"header-area\">\n{g_nav}\n\n{g_hdr}\n    </header>\n\n{g_body}\n\n{g_footer}",
        ))

    return generated


def main():
    site = json.loads((DATA_DIR / "site.json").read_text(encoding="utf-8"))
    oly_data = json.loads((DATA_DIR / "olympiads.json").read_text(encoding="utf-8"))
    subpages = json.loads((DATA_DIR / "subpages.json").read_text(encoding="utf-8"))
    sql_data = json.loads((DATA_DIR / "sql_trainer.json").read_text(encoding="utf-8"))
    guides_data = json.loads((DATA_DIR / "guides.json").read_text(encoding="utf-8"))

    (ROOT_DIR / "index.html").write_text(build_home(site), encoding="utf-8")
    (ROOT_DIR / "olympiads").mkdir(parents=True, exist_ok=True)
    (ROOT_DIR / "olympiads" / "index.html").write_text(build_olympiads(site, oly_data), encoding="utf-8")
    (ROOT_DIR / "sql").mkdir(parents=True, exist_ok=True)
    (ROOT_DIR / "sql" / "index.html").write_text(build_sql_trainer(site, sql_data), encoding="utf-8")

    routes = ["/", "/olympiads/", "/sql/"]
    for route, html in build_olympiad_slice_pages(site, oly_data):
        out_dir = ROOT_DIR / route.strip("/")
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.html").write_text(html, encoding="utf-8")
        routes.append(route)

    for slug, meta in subpages.items():
        out_dir = ROOT_DIR / slug
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.html").write_text(build_subpage(site, meta, guides_data=guides_data), encoding="utf-8")
        routes.append(f"/{slug}/")

    for route, html in build_guides_pages(site, guides_data):
        out_dir = ROOT_DIR / route.strip("/")
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.html").write_text(html, encoding="utf-8")
        routes.append(route)

    (ROOT_DIR / "404.html").write_text(build_404(site), encoding="utf-8")
    (ROOT_DIR / ".nojekyll").write_text("", encoding="utf-8")

    domain = site["domain"].rstrip("/")
    today_iso = date.today().isoformat()
    _lastmod_cache: dict[tuple[str, ...], str] = {}

    def _git_lastmod(paths: list[str]) -> str:
        key = tuple(paths)
        if key in _lastmod_cache:
            return _lastmod_cache[key]
        try:
            dirty = subprocess.check_output(
                ["git", "status", "--porcelain", "--", *paths],
                cwd=ROOT_DIR,
                text=True,
                stderr=subprocess.DEVNULL,
            ).strip()
            if dirty:
                _lastmod_cache[key] = today_iso
                return today_iso
            out = subprocess.check_output(
                ["git", "log", "-1", "--format=%cs", "--", *paths],
                cwd=ROOT_DIR,
                text=True,
                stderr=subprocess.DEVNULL,
            ).strip()
            res = out or today_iso
        except Exception:
            res = today_iso
        _lastmod_cache[key] = res
        return res

    def _route_lastmod(r: str) -> str:
        if r == "/":
            return _git_lastmod(["src/home.html", "data/site.json", "build.py"])
        if r.startswith("/olympiads/"):
            return _git_lastmod(["data/olympiads.json", "build.py"])
        if r == "/sql/":
            return _git_lastmod(["data/sql_trainer.json", "assets/js/sql-trainer.js", "build.py"])
        if r.startswith("/guides/"):
            return _git_lastmod(["data/guides.json", "assets/js/guide-sandboxes.js", "build.py"])
        slug_key = r.strip("/")
        if slug_key in subpages:
            return _git_lastmod(["data/subpages.json", subpages[slug_key]["partial"], "build.py"])
        return today_iso

    def _prio(r: str) -> str:
        if r == "/":
            return "1.0"
        if r in ("/olympiads/", "/sql/", "/guides/"):
            return "0.9"
        if r.startswith("/olympiads/"):
            return "0.75"
        return "0.85"

    sitemap_urls = "\n".join(
        f"  <url><loc>{domain}{r}</loc><lastmod>{_route_lastmod(r)}</lastmod><priority>{_prio(r)}</priority></url>"
        for r in routes
    )
    (ROOT_DIR / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{sitemap_urls}\n"
        "</urlset>\n",
        encoding="utf-8",
    )
    (ROOT_DIR / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\n\nSitemap: {domain}/sitemap.xml\n",
        encoding="utf-8",
    )
    print(f"Built {len(routes)} routes + 404.html + sitemap.xml + robots.txt")


if __name__ == "__main__":
    main()
