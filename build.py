#!/usr/bin/env python3
"""Config-driven static site generator for itolymp.com (GitHub Pages).

Usage:
  python3 build.py
"""
import hashlib
import html as htmllib
import json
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
DB_MODELING_CSS_PATH = ROOT_DIR / "assets" / "css" / "db-modeling.css"
DB_MODELING_CSS_VERSION = (
    hashlib.sha256(DB_MODELING_CSS_PATH.read_bytes()).hexdigest()[:8]
    if DB_MODELING_CSS_PATH.exists()
    else "dev"
)
DB_MODELING_JS_PATH = ROOT_DIR / "assets" / "js" / "db-modeling.js"
DB_MODELING_JS_VERSION = (
    hashlib.sha256(DB_MODELING_JS_PATH.read_bytes()).hexdigest()[:8]
    if DB_MODELING_JS_PATH.exists()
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
) -> str:
    domain = site["domain"].rstrip("/")
    canonical_url = f"{domain}{canonical_path}"
    ga_id = site.get("ga_id", "")
    adsense = site.get("adsense_client", "")
    ga_block = ""
    if ga_id:
        ga_block = f"""    <!-- Global site tag (gtag.js) - Google Analytics -->
    <script async src="https://www.googletagmanager.com/gtag/js?id={esc(ga_id)}"></script>
    <script>
      window.dataLayer = window.dataLayer || [];
      function gtag(){{dataLayer.push(arguments);}}
      gtag('js', new Date());
      gtag('config', '{esc(ga_id)}');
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

    return f"""<!doctype html>
<html lang="uk">
<head>
    <meta charset="utf-8">
    <meta http-equiv="x-ua-compatible" content="ie=edge">
    <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
    <meta name="description" content="{esc(description)}">
    <title>{esc(title)}</title>
    <link rel="canonical" href="{esc(canonical_url)}">

    <meta property="og:url" content="{esc(canonical_url)}">
    <meta property="og:title" content="{esc(title)}">
    <meta property="og:description" content="{esc(description)}">
    <meta property="og:site_name" content="it:olymp - Олімп інформаційних технологій">
    <meta property="og:image" content="{domain}/assets/images/logo.png">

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
    <link rel="stylesheet" href="{root}assets/css/custom.css?v={CUSTOM_CSS_VERSION}">{extra_css_block}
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
    courses_active = " active" if active in course_slugs else ""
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
                                <h3 class="header-title">{title_html}</h3>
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


def render_footer(site: dict, root: str, is_home: bool = False) -> str:
    soc = site["socials"]
    email = site["email"]
    portals_html = "\n".join(
        f'                                <li><a href="{esc(p["url"])}" target="_blank" rel="noopener">{esc(p["label"])}</a></li>'
        for p in site["portals"]
    )
    about_href = "#about" if is_home else f"{root}#about"
    portfolio_href = "#portfolio" if is_home else f"{root}#portfolio"
    news_href = "#news" if is_home else f"{root}#news"

    return f"""    <footer id="footer" class="contact-area">
        <div class="footer-widget pt-70 pb-100">
            <div class="container">
                <div class="row">
                    <div class="col-xl-3 col-lg-4 col-sm-12">
                        <div class="footer-support">
                            <span class="mail"><a href="mailto:{esc(email)}">{esc(email)}</a></span>
                        </div>
                        <ul class="social">
                            <li><a href="{esc(soc['telegram'])}" target="_blank" rel="noopener" title="Telegram"><i class="lni-telegram"></i></a></li>
                            <li><a href="{esc(soc['youtube'])}" target="_blank" rel="noopener" title="YouTube"><i class="lni-youtube"></i></a></li>
                            <li><a href="{esc(soc['facebook'])}" target="_blank" rel="noopener" title="Facebook"><i class="lni-facebook-filled"></i></a></li>
                        </ul>
                    </div>
                    <div class="col-xl-3 col-lg-3 col-sm-5">
                        <div class="footer-link">
                            <h6 class="footer-title">it:olymp</h6>
                            <ul>
                                <li><a href="{root}olympiads/">Архів олімпіад</a></li>
                                <li><a href="{root}sql/">Тренажер запитів</a></li>
                                <li><a href="{about_href}">Про нас</a></li>
                                <li><a href="{portfolio_href}">Проєкти</a></li>
                                <li><a href="{news_href}">Спільнота</a></li>
                            </ul>
                        </div>
                    </div>
                    <div class="col-xl-6 col-lg-5 col-sm-7">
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
</body>
</html>
"""


def build_home(site: dict) -> str:
    root = "./"
    soc = site["socials"]
    head = render_head(
        site,
        "it:olymp :: Олімп інформаційних технологій :: Олімпіади, навчальні матеріали, відеоуроки",
        "Змагання, навчальні матеріали та відеорозбори олімпіад з інформаційних технологій на порталі it:olymp — вивчаємо інформаційні технології разом!",
        "/",
        root,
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
        f'<img class="itolymp-logo" src="{root}assets/images/header.gif" alt="it:olymp" width="400">',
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


def build_olympiads(site: dict, oly_data: dict) -> str:
    root = "../"
    soc = site["socials"]
    head = render_head(site, oly_data["title"], oly_data["description"], "/olympiads/", root)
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
                            <h4 class="title">{esc(season['heading'])}</h4>
                            <p class="text">{esc(season['subheading'])}</p>
                        </div>
                    </div>
                </div>
                <div class="row" data-label="olympiads">
{chr(10).join(cards)}
                </div>
            </div>""")

    def render_cell_links(items: list, css_cls: str, icon: str) -> str:
        if not items:
            return '<span class="archive-empty">—</span>'
        parts = []
        for x in items:
            external_msg = x.get("external")
            partial_msg = x.get("partial")
            if external_msg:
                cls = f"archive-link {css_cls} external"
                tip_attr = f' data-tooltip="{esc(external_msg)}" title="{esc(external_msg)}"'
            elif partial_msg:
                cls = f"archive-link {css_cls} partial"
                tip_attr = f' data-tooltip="{esc(partial_msg)}" title="{esc(partial_msg)}"'
            else:
                cls = f"archive-link {css_cls}"
                tip_attr = ""
            item_icon = x.get("icon", icon)
            parts.append(
                f'<a class="{cls}" href="{esc(x["url"])}" target="_blank" rel="noopener"{tip_attr}>'
                f'<i class="{esc(item_icon)}"></i> {esc(x["label"])}</a>'
            )
        return f'<div class="archive-links">{" ".join(parts)}</div>'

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

    UK_ALPHABET = "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя"
    UK_ORDER = {ch: idx for idx, ch in enumerate(UK_ALPHABET)}

    def uk_sort_key(text: str) -> tuple:
        return tuple((0, UK_ORDER[ch]) if ch in UK_ORDER else (1, ord(ch)) for ch in text.lower())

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

    def render_archive_section(sec_id: str, title: str, subtitle: str, sec_rows: list, nested: bool = False) -> str:
        if not sec_rows:
            return ""
        rows_html = []
        years_ordered = []
        stages_present = set()
        regions_present = set()
        prev_year = None
        for row in sec_rows:
            year = row["year"]
            if year not in years_ordered:
                years_ordered.append(year)
            if year != prev_year:
                prev_year = year
                year_label = f"{year} навчальний рік" if "/" in year else f"{year} роки"
                rows_html.append(f"""                        <tr class="year-group-row" data-group-year="{esc(year)}">
                            <td colspan="6">{esc(year_label)}</td>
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
            note_html = f'<span class="comp-note">{esc(note)}</span>' if note else ""
            if stage and stage != "—":
                level_html = f'<span class="stage-level">{esc(level)}</span>' if level else ""
                stage_html = f'<div class="stage-cell"><span class="stage-name">{esc(stage)}</span>{level_html}</div>'
            else:
                stage_html = '<span class="archive-empty">—</span>'
            rows_html.append(f"""                        <tr class="archive-data-row" data-year="{esc(year)}" data-stage="{esc(stage_key)}" data-region="{esc(city)}">
                            <td class="col-comp"><div class="comp-info"><span class="comp-name">{esc(comp)}</span>{note_html}</div></td>
                            <td class="col-stage">{stage_html}</td>
                            <td class="col-city">{esc(city)}</td>
                            <td class="col-links">{render_cell_links(row.get('tasks', []), 'doc', 'lni-files')}</td>
                            <td class="col-links">{render_cell_links(row.get('solutions', []), 'doc', 'lni-check-mark-circle')}</td>
                            <td class="col-video">{render_cell_links(row.get('videos', []), 'video', 'lni-youtube')}</td>
                        </tr>""")

        year_options = "\n".join(
            f'                                <option value="{esc(y)}">{esc(y)}</option>'
            for y in years_ordered
        )
        year_select_id = f"{sec_id}-year-filter"
        filter_groups = [f"""                            <div class="filter-group">
                                <label class="filter-label" for="{esc(year_select_id)}">Рік:</label>
                                <select id="{esc(year_select_id)}" class="archive-select" data-archive-year-filter>
                                    <option value="all">Усі роки</option>
{year_options}
                                </select>
                            </div>"""]

        stages_ordered = [
            (key, label) for key, label in STAGE_FILTER_ORDER if key in stages_present
        ]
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

        if len(regions_present) >= 2:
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

        wrap_cls = "archive-nested-subsection" if nested else "archive-subsection"
        hdr_cls = "archive-nested-header" if nested else "archive-subsection-header"
        title_tag = "h6" if nested else "h5"
        title_cls = "archive-nested-title" if nested else "archive-subsection-title"
        sub_cls = "archive-nested-subtitle" if nested else "archive-subsection-subtitle"
        return f"""                <div class="{wrap_cls}" id="{esc(sec_id)}" data-archive-section>
                    <div class="{hdr_cls}">
                        <{title_tag} class="{title_cls}">{esc(title)}</{title_tag}>
                        <p class="{sub_cls}">{esc(subtitle)}</p>
                    </div>
                    <div class="archive-filters">
                        <div class="archive-filters-controls">
{chr(10).join(filter_groups)}
                        </div>
                        <div class="archive-filters-meta">
                            <button type="button" class="archive-reset-btn" data-archive-reset hidden>Скинути</button>
                            <span class="archive-count" data-archive-count>Показано: {len(sec_rows)}</span>
                        </div>
                    </div>
                    <div class="table-responsive olympiad-table-wrap">
                        <table class="table olympiad-archive-table">
                            <thead>
                                <tr>
                                    <th>Змагання</th>
                                    <th>Етап</th>
                                    <th>Регіон</th>
                                    <th>Завдання</th>
                                    <th>Розв'язки</th>
                                    <th>Відеорозбір</th>
                                </tr>
                            </thead>
                            <tbody>
{chr(10).join(rows_html)}
                                <tr class="archive-empty-row" data-archive-empty style="display:none;">
                                    <td colspan="6" class="text-center archive-no-results">За вибраними фільтрами нічого не знайдено. <button type="button" class="archive-empty-reset" data-archive-reset>Скинути фільтри</button></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>"""

    all_rows = oly_data.get("archive_table", [])
    oit_rows = [
        r for r in all_rows
        if r.get("category", "ІТ") == "ІТ" and r["competition"] == "Олімпіада з інформаційних технологій"
    ]
    ioit_all_rows = [
        r for r in all_rows
        if r.get("category", "ІТ") == "ІТ" and r["competition"] != "Олімпіада з інформаційних технологій"
    ]
    web_rows = [
        r for r in ioit_all_rows
        if "Веб-технології" in r.get("note", "")
    ]
    isdb_rows = [
        r for r in ioit_all_rows
        if "Веб-технології" not in r.get("note", "")
    ]
    informatics_rows = [
        r for r in all_rows
        if r.get("category") == "Інформатика"
    ]

    ioit_nested_html = "\n".join(filter(None, [
        render_archive_section(
            "archive-isdb",
            "Інформаційні системи та бази даних",
            "ІОІТ у номінації ІСБД (2015–2018) та Дистанційний турнір з ІТ (2013–2015).",
            isdb_rows,
            nested=True,
        ),
        render_archive_section(
            "archive-web",
            "Веб-технології",
            "ІОІТ у номінації «Веб-технології» (2016–2018).",
            web_rows,
            nested=True,
        ),
    ]))

    ioit_section_html = ""
    if ioit_nested_html:
        ioit_section_html = f"""                <div class="archive-subsection" id="archive-ioit">
                    <div class="archive-subsection-header">
                        <h5 class="archive-subsection-title">Інтернет-олімпіада з інформаційних технологій</h5>
                        <p class="archive-subsection-subtitle">Інтернет-олімпіади з ІТ та Дистанційний турнір з ІТ у двох номінаціях.</p>
                        <div class="archive-subnav" role="navigation" aria-label="Номінації Інтернет-олімпіади">
                            <a class="archive-subnav-btn page-scroll" href="#archive-isdb">Інформаційні системи та бази даних</a>
                            <a class="archive-subnav-btn page-scroll" href="#archive-web">Веб-технології</a>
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
        ),
        ioit_section_html,
        render_archive_section(
            "archive-informatics",
            "Олімпіада з інформатики",
            "Олімпіади та відбіркові тури з інформатики (спортивного програмування).",
            informatics_rows,
        ),
    ]))

    archive_section = ""
    if subsections_html:
        archive_section = f"""
            <div class="olympiad-archive-section" id="archive-table">
                <div class="archive-header text-center">
                    <h4 class="archive-title">Зведений архів олімпіад</h4>
                    <p class="archive-subtitle">Усі етапи та змагання за навчальними роками з прямими посиланнями на умови, розв'язки та відеорозбори.</p>
                </div>
                <div class="archive-nav" role="navigation" aria-label="Розділи архіву олімпіад">
                    <a class="archive-nav-btn page-scroll" href="#archive-oit">Олімпіада з інформаційних технологій</a>
                    <a class="archive-nav-btn page-scroll" href="#archive-ioit">Інтернет-олімпіада з інформаційних технологій</a>
                    <a class="archive-nav-btn page-scroll" href="#archive-informatics">Олімпіада з інформатики</a>
                </div>
{subsections_html}
            </div>"""

    filter_script = """    <script>
    (function () {
        document.querySelectorAll('[data-archive-section]').forEach(function (section) {
            var yearSelect = section.querySelector('[data-archive-year-filter]');
            var stageSelect = section.querySelector('[data-archive-stage-filter]');
            var regionSelect = section.querySelector('[data-archive-region-filter]');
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
                var hasActive = (year !== 'all' || stage !== 'all' || region !== 'all');
                var visibleByYear = {};
                var total = 0;

                if (yearSelect) yearSelect.classList.toggle('is-active', year !== 'all');
                if (stageSelect) stageSelect.classList.toggle('is-active', stage !== 'all');
                if (regionSelect) regionSelect.classList.toggle('is-active', region !== 'all');
                if (toolbarResetBtn) toolbarResetBtn.hidden = !hasActive;

                rows.forEach(function (tr) {
                    var show = (
                        (year === 'all' || tr.dataset.year === year) &&
                        (stage === 'all' || tr.dataset.stage === stage) &&
                        (region === 'all' || tr.dataset.region === region)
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

            [yearSelect, stageSelect, regionSelect].forEach(function (sel) {
                if (sel) sel.addEventListener('change', applyFilters);
            });

            resetBtns.forEach(function (btn) {
                btn.addEventListener('click', function () {
                    if (yearSelect) yearSelect.value = 'all';
                    if (stageSelect) stageSelect.value = 'all';
                    if (regionSelect) regionSelect.value = 'all';
                    applyFilters();
                });
            });
        });
    })();
    </script>"""

    content = f"""    <section id="content" class="pricing-area pricing-one pt-95 pb-100">
        <div class="container">
{chr(10).join(seasons_html)}
{archive_section}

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
{filter_script}"""

    footer = render_footer(site, root, is_home=False)
    return f"{head}\n<body>\n    <header class=\"header-area\">\n{navbar}\n\n{hero}\n    </header>\n\n{content}\n\n{footer}"


def build_subpage(site: dict, meta: dict) -> str:
    slug = meta["slug"]
    root = "../" * meta["depth"]
    head = render_head(site, meta["title"], meta["description"], f"/{slug}/", root)
    navbar = render_navbar(site, root, is_home=False, active=slug)
    btn_href = meta.get("hero_btn_href", "#content")
    btn_class = "main-btn rounded-one page-scroll" if btn_href.startswith("#") else "main-btn rounded-one"
    hero_btns = f"""                                <div class="header-actions">
                                    <div class="header-btn rounded-buttons">
                                        <a class="{btn_class}" href="{esc(btn_href)}">{esc(meta.get('hero_btn_text', 'До матеріалів'))}</a>
                                    </div>
                                </div>"""
    hero = render_hero(esc(meta["hero_title"]), meta["hero_subtitle"], hero_btns, root)
    body = (ROOT_DIR / meta["partial"]).read_text(encoding="utf-8").replace("{{ROOT}}", root)
    footer = render_footer(site, root, is_home=False)
    return f"{head}\n<body>\n    <header class=\"header-area\">\n{navbar}\n\n{hero}\n    </header>\n\n{body}\n\n{footer}"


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


def build_db_modeling(site: dict, dbm_data: dict) -> str:
    root = "../"
    head = render_head(
        site,
        dbm_data["title"],
        dbm_data["description"],
        "/db-design/",
        root,
        extra_css=[
            f"{root}assets/css/ai-handoff.css?v={AI_HANDOFF_CSS_VERSION}",
            f"{root}assets/css/db-modeling.css?v={DB_MODELING_CSS_VERSION}",
        ],
    )
    navbar = render_navbar(site, root, is_home=False, active="tools")
    tool_header = f"""        <div id="home" class="dbm-tool-header">
            <div class="container">
                <h1 class="dbm-tool-title">{esc(dbm_data.get("hero_title", "Конструктор схем БД"))} <span class="dbm-beta-badge">прототип</span></h1>
                <p class="dbm-tool-subtitle">Розбийте таблицю з Excel на нормалізовані таблиці (3НФ), ключі та зв'язки 1–∞</p>
            </div>
        </div>"""

    total_scenarios = len(dbm_data.get("scenarios", []))
    embedded_json = json.dumps(dbm_data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    content = f"""    <section id="dbm-app" class="dbm-section">
        <div class="container">
            <div class="dbm-topbar">
                <div class="dbm-picker">
                    <label for="dbm-scenario-select" class="dbm-picker-label">Задача:</label>
                    <select id="dbm-scenario-select" class="dbm-select" aria-label="Вибір задачі моделювання БД"></select>
                </div>
                <div class="dbm-topbar-right">
                    <button type="button" class="dbm-ghost-btn" id="dbm-btn-excel" aria-expanded="false" aria-controls="dbm-excel-panel">Вихідна таблиця (Excel)</button>
                    <div class="dbm-progress-wrap" aria-label="Прогрес">
                        <span class="dbm-progress-text" id="dbm-progress-text">0 / {total_scenarios}</span>
                        <div class="dbm-progress-track">
                            <div class="dbm-progress-fill" id="dbm-progress-bar" role="progressbar" style="width:0%" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"></div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="dbm-excel-panel" id="dbm-excel-panel" hidden>
                <div class="dbm-excel-head">
                    <div class="dbm-excel-head-left">
                        <h5 class="dbm-excel-title">Вихідні дані (плоска таблиця з Excel)</h5>
                        <span class="dbm-excel-note">Повторювані значення має усунути нормалізація (3НФ)</span>
                    </div>
                    <button type="button" class="dbm-close-icon-btn" id="dbm-excel-close" aria-label="Закрити таблицю">×</button>
                </div>
                <div class="dbm-excel-scroll">
                    <table class="dbm-excel-table">
                        <thead id="dbm-excel-thead"></thead>
                        <tbody id="dbm-excel-tbody"></tbody>
                    </table>
                </div>
            </div>

            <div class="dbm-workspace">
                <aside class="dbm-panel dbm-sidebar">
                    <p class="dbm-task-summary" id="dbm-summary"></p>

                    <div class="dbm-bank-head">
                        <h5 class="dbm-bank-title">Банк полів</h5>
                        <span class="dbm-bank-count" id="dbm-bank-count">0 / 0</span>
                    </div>
                    <div class="dbm-mobile-target" id="dbm-mobile-target">
                        <span class="dbm-mobile-target-label">Додати в:</span>
                        <div class="dbm-mobile-target-pills" id="dbm-mobile-target-pills"></div>
                    </div>
                    <div class="dbm-bank-list" id="dbm-bank-list" aria-label="Банк атрибутів вихідної таблиці"></div>
                </aside>

                <div class="dbm-panel dbm-designer">
                    <div class="dbm-toolbar">
                        <div class="dbm-toolbar-left">
                            <button type="button" class="dbm-tool-btn dbm-tool-btn-soft" id="dbm-btn-add-table">+ Таблиця</button>
                            <div class="dbm-dropdown-wrap">
                                <button type="button" class="dbm-tool-btn" id="dbm-btn-add-rel" aria-expanded="false" aria-controls="dbm-add-rel-popover">+ Зв'язок 1–∞</button>
                                <div class="dbm-popover" id="dbm-add-rel-popover" hidden>
                                    <h6 class="dbm-popover-title">Створити зв'язок «один до багатьох» (1–∞)</h6>
                                    <div class="dbm-popover-field">
                                        <label for="dbm-rel-parent">Батьківська таблиця (сторона 1 · PK):</label>
                                        <select id="dbm-rel-parent" class="dbm-popover-select"></select>
                                    </div>
                                    <div class="dbm-popover-field">
                                        <label for="dbm-rel-child">Дочірня таблиця (сторона ∞ · отримає FK):</label>
                                        <select id="dbm-rel-child" class="dbm-popover-select"></select>
                                    </div>
                                    <p class="dbm-popover-err" id="dbm-rel-err" hidden></p>
                                    <div class="dbm-popover-actions">
                                        <button type="button" class="dbm-link-btn" id="dbm-rel-cancel">Скасувати</button>
                                        <button type="button" class="dbm-tool-btn dbm-tool-btn-soft" id="dbm-rel-confirm">Додати зв'язок</button>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div class="dbm-toolbar-right">
                            <button type="button" class="dbm-link-btn" id="dbm-btn-reset">Очистити</button>
                        </div>
                    </div>

                    <div class="dbm-canvas-shell" id="dbm-canvas-shell" aria-label="Візуальний конструктор схеми БД">
                        <div class="dbm-canvas-inner" id="dbm-canvas-inner"></div>
                    </div>
                    <div class="dbm-canvas-scroll-hint">Гортайте схему горизонтально · клік по «1–∞» змінює напрямок або видаляє зв'язок</div>

                    <div class="dbm-actions-bar">
                        <div class="dbm-actions-left">
                            <button type="button" class="dbm-btn-primary" id="dbm-btn-check">✓ Перевірити схему</button>
                            <button type="button" class="dbm-btn-primary" id="dbm-btn-next" hidden>Наступна задача →</button>
                            <div id="dbm-ai-slot" hidden></div>
                        </div>
                        <div class="dbm-actions-right">
                            <button type="button" class="dbm-link-btn" id="dbm-btn-hint">Підказка</button>
                            <button type="button" class="dbm-link-btn" id="dbm-btn-ddl" aria-expanded="false" aria-controls="dbm-ddl-box">SQL DDL ▾</button>
                        </div>
                    </div>

                    <div class="dbm-hint-box" id="dbm-hint-box" hidden>
                        <strong>Підказка:</strong> <span id="dbm-hint-text"></span>
                    </div>

                    <div class="dbm-ddl-box" id="dbm-ddl-box" hidden>
                        <div class="dbm-ddl-head">
                            <span class="dbm-ddl-label">SQL DDL</span>
                            <button type="button" class="dbm-ddl-copy-btn" id="dbm-ddl-copy">Копіювати</button>
                        </div>
                        <pre><code id="dbm-ddl-code"></code></pre>
                    </div>

                    <div class="dbm-results" id="dbm-results" hidden aria-live="polite"></div>
                </div>
            </div>

            <p class="dbm-footer-note">Прототип конструктора схем БД · перевірка працює локально у браузері</p>
        </div>
    </section>

    <div class="dbm-rel-popover" id="dbm-rel-edit-popover" role="dialog" aria-label="Редагування зв'язку" hidden></div>

    <script id="dbm-data" type="application/json">{embedded_json}</script>
    <script src="{root}assets/js/ai-handoff.js?v={AI_HANDOFF_JS_VERSION}"></script>
    <script src="{root}assets/js/db-modeling.js?v={DB_MODELING_JS_VERSION}"></script>"""

    footer = render_footer(site, root, is_home=False)
    return f"{head}\n<body class=\"page-dbm\">\n    <header class=\"header-area\">\n{navbar}\n\n{tool_header}\n    </header>\n\n{content}\n\n{footer}"


def main():
    site = json.loads((DATA_DIR / "site.json").read_text(encoding="utf-8"))
    oly_data = json.loads((DATA_DIR / "olympiads.json").read_text(encoding="utf-8"))
    subpages = json.loads((DATA_DIR / "subpages.json").read_text(encoding="utf-8"))
    sql_data = json.loads((DATA_DIR / "sql_trainer.json").read_text(encoding="utf-8"))
    dbm_data = json.loads((DATA_DIR / "db_modeling.json").read_text(encoding="utf-8"))

    (ROOT_DIR / "index.html").write_text(build_home(site), encoding="utf-8")
    (ROOT_DIR / "olympiads").mkdir(parents=True, exist_ok=True)
    (ROOT_DIR / "olympiads" / "index.html").write_text(build_olympiads(site, oly_data), encoding="utf-8")
    (ROOT_DIR / "sql").mkdir(parents=True, exist_ok=True)
    (ROOT_DIR / "sql" / "index.html").write_text(build_sql_trainer(site, sql_data), encoding="utf-8")
    (ROOT_DIR / "db-design").mkdir(parents=True, exist_ok=True)
    (ROOT_DIR / "db-design" / "index.html").write_text(build_db_modeling(site, dbm_data), encoding="utf-8")

    routes = ["/", "/olympiads/", "/sql/", "/db-design/"]
    for slug, meta in subpages.items():
        out_dir = ROOT_DIR / slug
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.html").write_text(build_subpage(site, meta), encoding="utf-8")
        routes.append(f"/{slug}/")

    (ROOT_DIR / "404.html").write_text(build_404(site), encoding="utf-8")
    (ROOT_DIR / ".nojekyll").write_text("", encoding="utf-8")

    domain = site["domain"].rstrip("/")
    sitemap_urls = "\n".join(
        f"  <url><loc>{domain}{r}</loc><priority>{'1.0' if r == '/' else '0.9' if r in ('/olympiads/', '/sql/') else '0.8'}</priority></url>"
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
