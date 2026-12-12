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


def esc(val: str) -> str:
    return htmllib.escape(str(val or ""), quote=True)


def render_head(
    site: dict,
    title: str,
    description: str,
    canonical_path: str,
    root: str,
    extra_head_html: str = "",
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
    extra_block = f"\n{extra_head_html}" if extra_head_html else ""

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
    <link rel="stylesheet" href="{root}assets/css/custom.css?v={CUSTOM_CSS_VERSION}">{extra_block}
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

    def stage_level(year_str: str, stage_str: str, comp_str: str) -> str:
        if not comp_str.startswith("Олімпіада"):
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
                "І": "шкільний",
                "ІІ": "міський/районний",
                "ІІІ": "обласний/міський",
                "IV": "всеукраїнський",
            }
        return mapping.get(base, "")

    def render_archive_section(sec_id: str, title: str, subtitle: str, sec_rows: list, nested: bool = False) -> str:
        if not sec_rows:
            return ""
        rows_html = []
        years_ordered = []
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
            level = stage_level(year, stage, comp)
            city = row.get("city", "—")
            note_html = f'<span class="comp-note">{esc(note)}</span>' if note else ""
            if stage and stage != "—":
                level_html = f'<span class="stage-level">{esc(level)}</span>' if level else ""
                stage_html = f'<div class="stage-cell"><span class="stage-name">{esc(stage)}</span>{level_html}</div>'
            else:
                stage_html = '<span class="archive-empty">—</span>'
            rows_html.append(f"""                        <tr class="archive-data-row" data-year="{esc(year)}">
                            <td class="col-comp"><div class="comp-info"><span class="comp-name">{esc(comp)}</span>{note_html}</div></td>
                            <td class="col-stage">{stage_html}</td>
                            <td class="col-city">{esc(city)}</td>
                            <td class="col-links">{render_cell_links(row.get('tasks', []), 'doc', 'lni-files')}</td>
                            <td class="col-links">{render_cell_links(row.get('solutions', []), 'doc', 'lni-check-mark-circle')}</td>
                            <td class="col-video">{render_cell_links(row.get('videos', []), 'video', 'lni-youtube')}</td>
                        </tr>""")

        year_options = "\n".join(
            f'                            <option value="{esc(y)}">{esc(y)}</option>'
            for y in years_ordered
        )
        select_id = f"{sec_id}-year-filter"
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
                        <div class="filter-group">
                            <label class="filter-label" for="{esc(select_id)}">Навчальний рік:</label>
                            <select id="{esc(select_id)}" class="archive-select" data-archive-year-filter>
                                <option value="all">Усі роки</option>
{year_options}
                            </select>
                        </div>
                        <span class="archive-count" data-archive-count>Показано: {len(sec_rows)}</span>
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
                                    <td colspan="6" class="text-center archive-no-results">За вибраним роком нічого не знайдено.</td>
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
            var rows = section.querySelectorAll('tbody tr.archive-data-row');
            var groups = section.querySelectorAll('tbody tr.year-group-row');
            var emptyRow = section.querySelector('[data-archive-empty]');
            var countEl = section.querySelector('[data-archive-count]');

            function applyFilters() {
                var year = yearSelect ? yearSelect.value : 'all';
                var visibleByYear = {};
                var total = 0;
                rows.forEach(function (tr) {
                    var show = (year === 'all' || tr.dataset.year === year);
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
                if (countEl) countEl.textContent = 'Показано: ' + total;
            }

            if (yearSelect) {
                yearSelect.addEventListener('change', applyFilters);
            }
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


def build_tasks(site: dict, tasks_data: dict) -> str:
    root = "../"
    soc = site["socials"]
    tasks_css_path = ROOT_DIR / "assets" / "css" / "tasks.css"
    tasks_js_path = ROOT_DIR / "assets" / "js" / "tasks.js"
    tasks_css_ver = hashlib.sha256(tasks_css_path.read_bytes()).hexdigest()[:8] if tasks_css_path.exists() else "1"
    tasks_js_ver = hashlib.sha256(tasks_js_path.read_bytes()).hexdigest()[:8] if tasks_js_path.exists() else "1"

    head = render_head(
        site,
        tasks_data["title"],
        tasks_data["description"],
        "/tasks/",
        root,
        extra_head_html=f'    <link rel="stylesheet" href="{root}assets/css/tasks.css?v={tasks_css_ver}">',
    )
    navbar = render_navbar(site, root, is_home=False, active="tasks")
    hero_btns = f"""                                <div class="header-actions">
                                    <div class="header-btn rounded-buttons">
                                        <a class="main-btn rounded-one page-scroll" href="#tasks-catalog">До каталогу задач</a>
                                    </div>
                                    <div class="header-btn rounded-buttons">
                                        <a class="main-btn rounded-one btn-outline-white" href="{root}olympiads/">Архів олімпіад</a>
                                    </div>
                                </div>"""
    hero = render_hero(esc(tasks_data["hero_title"]), tasks_data["hero_subtitle"], hero_btns, root)

    stats = tasks_data.get("stats", {})
    total_tasks = stats.get("total_tasks", len(tasks_data.get("tasks", [])))
    total_rounds = stats.get("total_rounds", 0)
    years = stats.get("years", [])
    years_span = f"{years[-1][:4]}–{years[0][-4:]}" if len(years) >= 2 else (years[0] if years else "")
    sol_count = sum(1 for t in tasks_data.get("tasks", []) if t.get("solution_url"))
    vid_count = sum(1 for t in tasks_data.get("tasks", []) if t.get("video_url"))

    year_options = "\n".join(
        f'                                    <option value="{esc(y)}">{esc(y)}</option>'
        for y in years
    )

    # Safe inline JSON embedding (escape </ to prevent premature script close)
    embedded_json = json.dumps(
        {
            "taxonomy": tasks_data.get("taxonomy", {}),
            "tasks": tasks_data.get("tasks", []),
        },
        ensure_ascii=False,
        separators=(",", ":"),
    ).replace("</", "<\\/")

    content = f"""    <section id="tasks-catalog" class="tasks-catalog-section pt-80 pb-100">
        <div class="container">
            <div class="tasks-stats-bar" aria-label="Статистика каталогу">
                <div class="tasks-stat-item">
                    <div class="tasks-stat-value">{total_tasks}</div>
                    <div class="tasks-stat-label">олімпіадних задач у каталозі</div>
                </div>
                <div class="tasks-stat-item">
                    <div class="tasks-stat-value">{total_rounds}</div>
                    <div class="tasks-stat-label">турів ({esc(years_span)})</div>
                </div>
                <div class="tasks-stat-item">
                    <div class="tasks-stat-value">{sol_count}</div>
                    <div class="tasks-stat-label">із авторськими розв'язками</div>
                </div>
                <div class="tasks-stat-item">
                    <div class="tasks-stat-value">{vid_count}</div>
                    <div class="tasks-stat-label">із відеорозборами YouTube</div>
                </div>
            </div>

            <div class="tasks-filter-panel" role="region" aria-label="Фільтри каталогу задач">
                <div class="tasks-filter-row">
                    <div class="tasks-filter-group">
                        <span class="tasks-filter-title">Програма:</span>
                        <div class="tasks-pills" id="tasks-app-pills" role="group" aria-label="Фільтр за програмою"></div>
                    </div>
                    <div class="tasks-search-wrap">
                        <i class="lni-search" aria-hidden="true"></i>
                        <input
                            type="search"
                            id="tasks-search-input"
                            class="tasks-search-input"
                            placeholder="Пошук: ATAN2, VLOOKUP, тригери, 2026..."
                            aria-label="Пошук задач за назвою, тегами, функціями або роком"
                            autocomplete="off"
                        >
                        <button type="button" id="tasks-search-clear" class="tasks-search-clear" aria-label="Очистити пошук">&times;</button>
                    </div>
                </div>

                <div class="tasks-filter-row">
                    <div class="tasks-filter-group">
                        <span class="tasks-filter-title">Складність:</span>
                        <div class="tasks-pills" id="tasks-level-pills" role="group" aria-label="Фільтр за складністю"></div>
                    </div>
                    <div class="tasks-filter-group">
                        <div class="tasks-checks">
                            <label class="tasks-check-label">
                                <input type="checkbox" id="tasks-chk-sol">
                                З авторським розв'язком
                            </label>
                            <label class="tasks-check-label">
                                <input type="checkbox" id="tasks-chk-video">
                                З відеорозбором
                            </label>
                            <label class="tasks-check-label">
                                <input type="checkbox" id="tasks-chk-criteria">
                                З критеріями
                            </label>
                        </div>
                        <select id="tasks-year-select" class="archive-select" aria-label="Фільтр за навчальним роком">
                            <option value="all">Усі роки</option>
{year_options}
                        </select>
                    </div>
                </div>

                <div class="tasks-filter-row">
                    <div class="tasks-tags-block">
                        <div class="tasks-tags-header">
                            <span class="tasks-filter-title">Теми та навички:</span>
                            <span class="tasks-tags-hint" id="tasks-tags-hint">Оберіть одну або кілька навичок</span>
                        </div>
                        <div class="tasks-tag-chips" id="tasks-tag-chips" role="group" aria-label="Фільтр за навичками"></div>
                    </div>
                </div>
            </div>

            <div class="tasks-toolbar">
                <div class="tasks-results-meta">
                    <span id="tasks-results-count">Знайдено: {total_tasks} із {total_tasks} задач</span>
                    <button type="button" id="tasks-reset-btn" class="tasks-reset-btn" style="display:none;">Скинути фільтри</button>
                </div>
                <div class="tasks-share-wrap">
                    <button type="button" id="tasks-share-btn" class="tasks-share-btn">
                        <i class="lni-link" aria-hidden="true"></i> Скопіювати посилання на добірку
                    </button>
                </div>
            </div>

            <div class="tasks-grid" id="tasks-grid" aria-live="polite"></div>

            <div class="tasks-empty-state" id="tasks-empty-state" style="display:none;">
                <h5>За вибраними фільтрами задач не знайдено</h5>
                <p>Спробуйте зняти частину тегів, змінити рівень складності або очистити пошуковий запит.</p>
                <button type="button" id="tasks-empty-reset" class="main-btn rounded-one">Скинути всі фільтри</button>
            </div>

            <noscript>
                <div class="tasks-empty-state">
                    <h5>Потрібен JavaScript</h5>
                    <p>Для інтерактивної фільтрації каталогу задач увімкніть JavaScript у браузері або перейдіть до <a href="{root}olympiads/">зведеного архіву олімпіад</a>.</p>
                </div>
            </noscript>

            <div class="tg-callout">
                <div>
                    <h4>Потрібна допомога з розбором задач?</h4>
                    <p>У Telegram-каналі it:olymp публікуємо свіжі умови, авторські розв'язки, шпаргалки з формул Excel та анонси відеорозборів.</p>
                </div>
                <div class="rounded-buttons">
                    <a class="main-btn rounded-one" href="{esc(soc['telegram'])}" target="_blank" rel="noopener"><i class="lni-telegram"></i> Підписатися в Telegram</a>
                </div>
            </div>
        </div>
    </section>

    <div class="tasks-toast" id="tasks-toast" role="status" aria-live="polite"></div>
    <script id="tasks-catalog-data" type="application/json">{embedded_json}</script>
    <script src="{root}assets/js/tasks.js?v={tasks_js_ver}"></script>"""

    footer = render_footer(site, root, is_home=False)
    return f"{head}\n<body>\n    <header class=\"header-area\">\n{navbar}\n\n{hero}\n    </header>\n\n{content}\n\n{footer}"


def main():
    site = json.loads((DATA_DIR / "site.json").read_text(encoding="utf-8"))
    oly_data = json.loads((DATA_DIR / "olympiads.json").read_text(encoding="utf-8"))
    subpages = json.loads((DATA_DIR / "subpages.json").read_text(encoding="utf-8"))

    (ROOT_DIR / "index.html").write_text(build_home(site), encoding="utf-8")
    (ROOT_DIR / "olympiads").mkdir(parents=True, exist_ok=True)
    (ROOT_DIR / "olympiads" / "index.html").write_text(build_olympiads(site, oly_data), encoding="utf-8")

    routes = ["/", "/olympiads/"]
    tasks_json_path = DATA_DIR / "tasks_catalog.json"
    if tasks_json_path.exists():
        tasks_data = json.loads(tasks_json_path.read_text(encoding="utf-8"))
        (ROOT_DIR / "tasks").mkdir(parents=True, exist_ok=True)
        (ROOT_DIR / "tasks" / "index.html").write_text(build_tasks(site, tasks_data), encoding="utf-8")
        routes.append("/tasks/")

    for slug, meta in subpages.items():
        out_dir = ROOT_DIR / slug
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "index.html").write_text(build_subpage(site, meta), encoding="utf-8")
        routes.append(f"/{slug}/")

    (ROOT_DIR / "404.html").write_text(build_404(site), encoding="utf-8")
    (ROOT_DIR / ".nojekyll").write_text("", encoding="utf-8")

    domain = site["domain"].rstrip("/")
    sitemap_urls = "\n".join(
        f"  <url><loc>{domain}{r}</loc><priority>{'1.0' if r == '/' else '0.9' if r in ('/olympiads/', '/tasks/') else '0.8'}</priority></url>"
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
