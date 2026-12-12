#!/usr/bin/env python3
"""Deterministic 2-layer OIT Tasks Catalog indexer for itolymp.com.

Reads olympiad round metadata & Drive URLs directly from data/olympiads.json,
optionally downloads/unpacks Drive archives into /tmp/proto_tasks/ via `gdrive`,
runs objective file-format inspection on Excel (.xlsx), Word (.docx/.doc),
PowerPoint (.pptx), and Access (.accdb) files + task statements, maps findings
onto a controlled skill taxonomy with transparent 3-level difficulty scoring,
and writes data/tasks_catalog.json.

Usage:
  python3 scripts/build_tasks_catalog.py
  python3 scripts/build_tasks_catalog.py --download
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import zipfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import docx

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
OLYMPIADS_JSON = DATA_DIR / "olympiads.json"
OUTPUT_JSON = DATA_DIR / "tasks_catalog.json"
DEFAULT_CACHE_DIR = Path("/tmp/proto_tasks")

# ---------------------------------------------------------------------------
# Controlled Fixed Tag Taxonomy (8-10 clean Ukrainian skill tags per app)
# ---------------------------------------------------------------------------
TAXONOMY: dict[str, list[str]] = {
    "Excel": [
        "Пошук і посилання",
        "Логіка й умови",
        "Математика і тригонометрія",
        "Робота з текстом",
        "Зведені таблиці і зрізи",
        "Діаграми та інфопанелі",
        "Елементи керування",
        "Умовне форматування",
        "Аналіз даних і статистика",
        "Моделювання й симуляція",
    ],
    "Word": [
        "Стилі та структура",
        "Колонки та верстка",
        "Колонтитули й нумерація",
        "Таблиці та формули",
        "Графіка, фігури та WordArt",
        "Списки та інфографіка",
        "Зміст, закладки та посилання",
        "Фон і водяні знаки",
    ],
    "PowerPoint": [
        "Тригери та інтерактивність",
        "Шляхи переміщення",
        "Складна анімація",
        "Векторне моделювання",
        "Навігація та меню",
        "Медіа та звук",
        "Інженерні та фізичні моделі",
        "Творча візуалізація",
    ],
    "Access": [
        "Проєктування таблиць і ключів",
        "Зв'язки між таблицями",
        "Імпорт даних",
        "Запити з параметрами",
        "Агрегація та групування",
        "Фільтрація, LIKE і TOP",
        "Форми та інтерфейс",
        "Звіти та підсумки",
    ],
}

# Known real Excel worksheet functions (filters out structured-ref / sheet names)
EXCEL_KNOWN_FUNCS = {
    "SUM", "SUMIF", "SUMIFS", "AVERAGE", "AVERAGEIF", "AVERAGEIFS",
    "COUNT", "COUNTA", "COUNTBLANK", "COUNTIF", "COUNTIFS",
    "MIN", "MAX", "MINIFS", "MAXIFS", "MEDIAN", "RANK", "LARGE", "SMALL",
    "IF", "IFS", "AND", "OR", "NOT", "XOR", "IFERROR", "IFNA", "ISNA",
    "ISERROR", "ISNUMBER", "ISBLANK", "ISTEXT", "SWITCH", "CHOOSE",
    "VLOOKUP", "HLOOKUP", "XLOOKUP", "XMATCH", "INDEX", "MATCH",
    "OFFSET", "INDIRECT", "ROW", "ROWS", "COLUMN", "COLUMNS", "TRANSPOSE",
    "FILTER", "SORT", "SORTBY", "UNIQUE", "GETPIVOTDATA", "HYPERLINK",
    "LEFT", "RIGHT", "MID", "LEN", "FIND", "SEARCH", "SUBSTITUTE", "REPLACE",
    "TRIM", "LOWER", "UPPER", "PROPER", "TEXT", "VALUE", "TEXTJOIN", "CONCAT",
    "CONCATENATE", "CHAR", "CODE", "REPT",
    "SIN", "COS", "TAN", "ASIN", "ACOS", "ATAN", "ATAN2", "RADIANS", "DEGREES",
    "PI", "SQRT", "ABS", "SIGN", "POWER", "MOD", "INT", "ROUND", "ROUNDUP",
    "ROUNDDOWN", "LOG", "LOG10", "LN", "EXP", "RAND", "RANDBETWEEN",
    "NOW", "TODAY", "DATE", "YEAR", "MONTH", "DAY", "HOUR", "MINUTE", "SECOND",
    "NA",
}

# ---------------------------------------------------------------------------
# Pilot Rounds Registry (matched dynamically against data/olympiads.json)
# ---------------------------------------------------------------------------
PILOT_ROUNDS: list[dict[str, Any]] = [
    {
        "slug": "2026_1_yedyni",
        "match": {"year": "2026/2027", "stage": "І", "city": "Єдині завдання", "note": "1 листопада 2026"},
        "theme": "Механізми",
        "tasks": [
            {
                "id": "2026-1-yedyni-excel",
                "app": "Excel",
                "title": "Моделювання дволанкового маніпулятора",
                "summary": "Пряма й обернена кінематика механічної руки в Excel: обчислення координат ланок і робочих зон, перевірка досяжності точки, керування повзунками та інтерактивна точкова діаграма.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/Excel _author.xlsx",
                    "solutions/Excel_розбір_/Roboarm.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/1етап_unpacked/Учаснику/Excel/Інструкція Excel.docx",
                ],
                "video_label": "Excel",
                "solution_label": "Авторські",
            },
            {
                "id": "2026-1-yedyni-word",
                "app": "Word",
                "title": "Офіційний посібник Mark LXXXV (Лабораторія Stark Industries)",
                "summary": "Відновлення технічної документації з неформатованого тексту: стилі заголовків, WordArt-буквиця, списки з рисунком, градієнтний блок «УВАГА», таблиця з формулою =SUM(ABOVE) та водяний знак.",
                "inspect_files": [
                    "solutions/Word_розбір_/Word.docx",
                ],
                "statement_files": [
                    "tasks/Умови/1етап_unpacked/Учаснику/Word/Інструкція Word.docx",
                ],
                "video_label": "Word",
                "solution_label": "Word (розбір)",
            },
            {
                "id": "2026-1-yedyni-powerpoint",
                "app": "PowerPoint",
                "title": "Інтерактивна модель тягового ліфта з противагою",
                "summary": "Однослайдова керована модель роботи ліфта: рух кабіни й противаги за траєкторіями, анімація відкривання дверей та перемикання поверхів за тригерами строго за відеозразком.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/Power Point _author.pptx",
                ],
                "statement_files": [
                    "tasks/Умови/1етап_unpacked/Учаснику/Power Point/Інструкція Power Point.docx",
                ],
                "video_label": None,
                "solution_label": "Авторські",
            },
            {
                "id": "2026-1-yedyni-access",
                "app": "Access",
                "title": "Еволюція механізмів: від Архімеда до промислових роботів",
                "summary": "Імпорт таблиць із Excel, первинні та складені ключі, 8 зв'язків включно із самозв'язком еволюції механізмів і 5 запитів (параметричні, групування, TOP 5, пошук за шаблоном LIKE).",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/Mechanism - Author.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/1етап_unpacked/Учаснику/Access/Інструкція Access.docx",
                ],
                "video_label": "Access",
                "solution_label": "Авторські",
            },
        ],
    },
    {
        "slug": "2026_1_chernivtsi",
        "match": {"year": "2026/2027", "stage": "І", "city": "Чернівецька обл.", "note": "8 листопада 2026"},
        "theme": "Регіональний І етап",
        "tasks": [
            {
                "id": "2026-1-chernivtsi-excel",
                "app": "Excel",
                "title": "Аналіз роботи інтернет-магазину",
                "summary": "Опрацювання трьох таблиць замовлень, товарів і клієнтів: підстановка даних через XLOOKUP, шкала знижок формулою IF, фільтрування, умовне форматування та підсумкова діаграма.",
                "inspect_files": [
                    "tasks/Умови/Умови_unpacked/Для учасників Excel/Олімпіада_Excel_І_етап_завдання.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Для учасників Excel/Олімпіада_Excel_І_етап_умова_та_критерії.docx",
                ],
            },
            {
                "id": "2026-1-chernivtsi-word",
                "app": "Word",
                "title": "Брошура до 225-річчя Михайла Остроградського",
                "summary": "Оформлення 4-сторінкової брошури зі змішаною орієнтацією сторінок (альбомна та книжкова), гіперпосиланнями для навігації з титульної сторінки й напівпрозорим водяним знаком.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Для учасника Word/zavdannya.doc",
                ],
            },
            {
                "id": "2026-1-chernivtsi-powerpoint",
                "app": "PowerPoint",
                "title": "Інтелектуальна система керування дорожнім рухом",
                "summary": "Інтерактивна модель чотиристороннього перехрестя з векторними авто, світлофорами та пішоходами: 5-фазний 18-секундний цикл, рух за траєкторіями та вибір режиму роботи.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Для учасників Power_Point/Завдання Power_Point.docx",
                ],
            },
            {
                "id": "2026-1-chernivtsi-access",
                "app": "Access",
                "title": "Справа №47: Таємниця Карти семи брам",
                "summary": "Детективне розслідування крадіжки експоната музею: створення 5 таблиць із нуля, імпорт довідників з Excel і логів CSV, 6 запитів цифрових слідів (зокрема параметричний), форма та звіт слідства.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Для учасників MS Access/Завдання для виконання у MS Access.docx",
                ],
            },
        ],
    },
    {
        "slug": "2026_1_khmelnytskyi",
        "match": {"year": "2026/2027", "stage": "І", "city": "Хмельницька обл.", "note": ""},
        "theme": "Робототехніка та НРК",
        "tasks": [
            {
                "id": "2026-1-khmelnytskyi-excel",
                "app": "Excel",
                "title": "Характеристики та динаміка українських НРК",
                "summary": "Каталог наземних роботизованих комплексів із динамічним вибором зображення за випадаючим списком, розрахунком статистичних показників і побудовою графіка динаміки логістичних місій.",
                "inspect_files": [
                    "tasks/Умови/Умови_unpacked/Завдання/IKT_Excel/Учаснику_Excel/IKT_Excel_with_photo.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Завдання/IKT_Excel/Excel Завдання.docx",
                ],
            },
            {
                "id": "2026-1-khmelnytskyi-word",
                "app": "Word",
                "title": "Сторінка Книги Розумників «Ро́боти та ШІ»",
                "summary": "Верстка ілюстрованої науково-популярної сторінки з набором тексту за зразком, фігурними інфоблоками, діакритичними наголосами та автоматичною нумерацією сторінки у нижньому колонтитулі.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Завдання/ІКТ_Word/Word Завдання.docx",
                ],
            },
            {
                "id": "2026-1-khmelnytskyi-powerpoint",
                "app": "PowerPoint",
                "title": "Модель системи автоматичного поливу рослин",
                "summary": "Однослайдова інтерактивна симуляція IoT-поливу: послідовне підключення кабелю, встановлення датчика вологості в ґрунт, оновлення показників на РК-екрані за тригерами й кнопка завершення.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Завдання/ІКТ_PowerPoint/PowerPoint Завдання.docx",
                ],
            },
            {
                "id": "2026-1-khmelnytskyi-access",
                "app": "Access",
                "title": "RoboCup — чемпіонат світу з роботизованого футболу",
                "summary": "Побудова зв'язків із каскадним оновленням/видаленням між 5 таблицями, рейтингові запити Топ-5 роботів і Топ-5 команд із обчислюваними балами та звіт-дашборд турнірної сітки плей-оф.",
                "inspect_files": [
                    "tasks/Умови/Умови_unpacked/Завдання/ІКТ_Access/Учаснику_Access/Robocup.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Завдання/ІКТ_Access/Access Завдання.docx",
                ],
            },
        ],
    },
    {
        "slug": "2025_2_yedyni_jan23",
        "match": {"year": "2025/2026", "stage": "ІІ", "city": "Єдині завдання", "note": "23 січня 2026"},
        "theme": "Зірки (23 січня)",
        "tasks": [
            {
                "id": "2025-2-jan23-excel-map",
                "app": "Excel",
                "title": "Анімована зоряна мапа небесної сфери",
                "summary": "Побудова стереографічної проєкції зоряного каталогу BrightStar засобами тригонометрії (SIN, COS, TAN, RADIANS), точкових діаграм і 5 елементів керування обертанням та масштабом неба.",
                "inspect_files": [
                    "solutions/Авторські/Excel_Зоряна мапа/Автор Excel Зоряна мапа.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Excel Зоряна мапа/Інструкція Excel Зоряна мапа.docx",
                ],
                "video_label": "Дивитись",
                "solution_label": "Авторські",
            },
            {
                "id": "2025-2-jan23-excel-exo",
                "app": "Excel",
                "title": "Навколо зірки: динамічний каталог екзопланет",
                "summary": "Створення динамічного списку вибору зірки без порожніх рядків, виведення піктограми й характеристик зорі та її екзопланет через OFFSET, SEARCH, VLOOKUP, COUNTIF і діаграми орбіт.",
                "inspect_files": [
                    "solutions/Авторські/Excel_Навколо_зірки/Excel_Навколо_зірки_Author.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Excel Навколо зірки/Інструкція Excel Навколо зірки.docx",
                ],
                "video_label": "Дивитись",
                "solution_label": "Авторські",
            },
            {
                "id": "2025-2-jan23-powerpoint",
                "app": "PowerPoint",
                "title": "Інтерактивна модель топології мережі «Зірка»",
                "summary": "Анімована демонстрація маршрутизації пакетів через центральний комутатор і відмови вузлів: 9 інтерактивних тригерів, 113 анімаційних ефектів, 5 шляхів переміщення та 12 векторних фігур.",
                "inspect_files": [
                    "solutions/Авторські/PowerPoint Топологія мережі Зірка/PowerPoint Топологія мережі Зірка Автор.pptx",
                ],
                "statement_files": [
                    "tasks/Умови/PowerPoint Топологія мережі Зірка/Інструкція PowerPoint Топологія мережі Зірка.docx",
                ],
                "video_label": "Дивитись",
                "solution_label": "Авторські",
            },
            {
                "id": "2025-2-jan23-access",
                "app": "Access",
                "title": "Гід ресторанів Michelin Stars",
                "summary": "Імпорт 100 ресторанів із Excel, зв'язування 4 таблиць, розробка 4 інтерактивних форм (головна, пошук за параметрами, фільтр за локацією, топ-3) та 6 аналітичних звітів із групуванням.",
                "inspect_files": [
                    "solutions/Авторські/Access MichelinStars/MichelinStars_author.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/Access Michelin Stars/Інструкція Access.docx",
                ],
                "video_label": "Дивитись",
                "solution_label": "Авторські",
            },
        ],
    },
    {
        "slug": "2025_2_yedyni_jan11",
        "match": {"year": "2025/2026", "stage": "ІІ", "city": "Єдині завдання", "note": "11 січня 2026"},
        "theme": "Зірки (11 січня)",
        "tasks": [
            {
                "id": "2025-2-jan11-excel-graphs",
                "app": "Excel",
                "title": "Зірки та графи: Петерсон і Дюрер",
                "summary": "Геометричне моделювання графів-зірок, графа Петерсона й графа Дюрера на точкових діаграмах (SIN/COS/PI), перевірка розфарбування ребер і мостів через 32 елементи керування та умовне форматування.",
                "inspect_files": [
                    "solutions/Авторські/Автор Excel star.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Excel Star/Інструкція Excel Зірки та графи.docx",
                ],
                "video_label": "Дивитись",
                "solution_label": "Авторські",
            },
            {
                "id": "2025-2-jan11-excel-projector",
                "app": "Excel",
                "title": "Інтерактивний проєктор зоряного неба",
                "summary": "Симуляція нічного неба на сітці клітинок Excel без макросів: генерація зірок через RAND/RANDBETWEEN і CHOOSE, керування густиною зірок і відтінком фону двома елементами керування та умовним форматуванням.",
                "inspect_files": [
                    "solutions/Авторські/Автор Excel StarProjector.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Excel Проектор зоряного неба/Інструкція Excel Проєктор зоряного неба.docx",
                ],
                "video_label": "Дивитись",
                "solution_label": "Авторські",
            },
            {
                "id": "2025-2-jan11-powerpoint",
                "app": "PowerPoint",
                "title": "Анімована заставка «Різдвяна зірка»",
                "summary": "Векторне моделювання української восьмикутної вертепної зірки зі стрічками та безперервною циклічною анімацією заставки строго за відеозразком.",
                "inspect_files": [
                    "solutions/Авторські/Автор PowerPoint Зірка.pptx",
                ],
                "statement_files": [
                    "tasks/Умови/PowerPoint Різдвяна зірка/Інструкція Різдвяна зірка.docx",
                ],
                "video_label": "Дивитись",
                "solution_label": "Авторські",
            },
            {
                "id": "2025-2-jan11-access",
                "app": "Access",
                "title": "Інформаційна система «100 зірок»",
                "summary": "Імпорт каталогу 100 зірок, налаштування зв'язків і розробка 4 екранних форм з випадаючими списками кольору й спектрального типу, 12 запитів і 5 звітів із групуванням за сузір'ями.",
                "inspect_files": [
                    "solutions/Авторські/Автор Access Stars.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/Access Stars/Інструкція Access.docx",
                ],
                "video_label": "Дивитись",
                "solution_label": "Авторські",
            },
        ],
    },
    {
        "slug": "2025_1_yedyni",
        "match": {"year": "2025/2026", "stage": "І", "city": "Єдині завдання", "note": ""},
        "theme": "Яблуко",
        "tasks": [
            {
                "id": "2025-1-yedyni-excel-apples",
                "app": "Excel",
                "title": "Інформаційна панель «Сорти яблук (Apples)»",
                "summary": "Аналітичний дашборд порівняння сортів яблук за врожайністю, масою, кольором і смаком: 11 діаграм, зведена таблиця, умовне форматування, тригонометричні візуалізації та пошук MATCH.",
                "inspect_files": [
                    "solutions/Авторські/розв'язки_unpacked/Авторські розвязки/Інформаційна панель Apples Бондік/apple_avt.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/завдання_unpacked/Для учасника/Excel/Інформаційна панель/Інструкція Excel Інформаційна панель Apples.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2025-1-yedyni-excel-caterpillar",
                "app": "Excel",
                "title": "Яблунева ненажера: рухома гусінь на діаграмах",
                "summary": "Інтерактивна візуалізація без VBA: керування рухом гусені кнопками лічильника в межах поля, прогризання яблука до середини та побудова сцени за допомогою 4 діаграм і формул RAND/IF/AND.",
                "inspect_files": [
                    "solutions/Авторські/розв'язки_unpacked/Авторські розвязки/Яблунева ненажера Громко/Caterpillar-авторський розв'язок.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/завдання_unpacked/Для учасника/Excel/Яблунева ненажера/Інструкція Excel Яблунева ненажера.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2025-1-yedyni-word",
                "app": "Word",
                "title": "Інформаційна листівка «Два Стіва і яблуко»",
                "summary": "Верстка односторінкової альбомної листівки про засновників Apple суворо за зразком із використанням понад сотні векторних фігур, текстових блоків, зображень і списків без скріншотів.",
                "inspect_files": [
                    "solutions/Авторські/розв'язки_unpacked/Авторські розвязки/Два Стіва і яблуко Журибіда Кузічев/Два Стіва і яблуко Журибіда Кузічев.docx",
                ],
                "statement_files": [
                    "tasks/Умови/завдання_unpacked/Для учасника/Word/Інструкція Word.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2025-1-yedyni-powerpoint",
                "app": "PowerPoint",
                "title": "Керована модель нарізання яблука слайсами",
                "summary": "Однослайдова покрокова симуляція з контролем послідовності станів (яблуко в контейнер → нарізка → висипання слайсів): 9 тригерів, 66 анімацій, 10 шляхів переміщення та блокування одночасних запусків.",
                "inspect_files": [
                    "solutions/Авторські/розв'язки_unpacked/Авторські розвязки/Яблуко/яблуко авт.pptx",
                ],
                "statement_files": [
                    "tasks/Умови/завдання_unpacked/Для учасника/PowerPoint/Інструкція PowerPoint.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2025-1-yedyni-access",
                "app": "Access",
                "title": "Аналіз роздрібних продажів Apple Sales",
                "summary": "Імпорт 5 таблиць із Excel (зокрема масштабної таблиці продажів), побудова 4 зв'язків та 5 аналітичних запитів: групування по країнах і кварталах, Топ-5 товарів, пошук за частиною назви і номером місяця.",
                "inspect_files": [
                    "solutions/Авторські/розв'язки_unpacked/Авторські розвязки/Apple_sales_Authors/Apple_sales_Authors.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/завдання_unpacked/Для учасника/Access/Інструкція Access.docx",
                ],
                "solution_label": "Авторські",
            },
        ],
    },
    {
        "slug": "2025_1_lviv",
        "match": {"year": "2025/2026", "stage": "І", "city": "Львівська обл.", "note": ""},
        "theme": "Інженерія та винахідники",
        "tasks": [
            {
                "id": "2025-1-lviv-excel",
                "app": "Excel",
                "title": "Аналіз інженерних проєктів і зведені діаграми",
                "summary": "Опрацювання 100 інженерних проєктів: підсвічування рядків вибраної галузі умовним форматуванням, піксельна графіка клітинками, зведена таблиця зі слайсером, дві зведені діаграми й динамічна вибірка за країною.",
                "inspect_files": [
                    "tasks/Умови/Умови_unpacked/Для учасника 2025-26/Excel/Engineering.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Для учасника 2025-26/Excel/Інструкція_MS_Excel.doc",
                ],
            },
            {
                "id": "2025-1-lviv-word",
                "app": "Word",
                "title": "Буклет «Жінки в інженерній історії людства»",
                "summary": "Верстка односторінкового буклету формату A4 в альбомній орієнтації за зразком: поля по 1 см, шрифт Aptos, кольорові блоки, точне розміщення тексту й фотографій із початкового документа.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Для учасника 2025-26/Word/Інструкція_MS_Word.doc",
                ],
            },
            {
                "id": "2025-1-lviv-powerpoint",
                "app": "PowerPoint",
                "title": "Винаходи Леонардо да Вінчі",
                "summary": "4-слайдова інтерактивна презентація з головним меню та кнопкою виходу: демонстрація роботи підшипника, обертання рятувального круга й дії домкрата за кліком по відповідних елементах.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Для учасника 2025-26/PowerPoint/Інструкція_MS_PowerPoint.doc",
                ],
            },
            {
                "id": "2025-1-lviv-access",
                "app": "Access",
                "title": "База даних «Винахідники та галузі винаходів»",
                "summary": "Нормалізація таблиці Excel у багатотабличну БД з полями підстановки й каскадними зв'язками, 7 запитів (параметричні, групування, середнє, топ-6 років), звіт за галузями та 3 форми з фото і пошуком.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Умови_unpacked/Для учасника 2025-26/Access/Інструкція_MS_Access.doc",
                ],
            },
        ],
    },
    {
        "slug": "2024_3_yedyni",
        "match": {"year": "2024/2025", "stage": "ІІІ", "city": "Єдині завдання", "note": ""},
        "theme": "Змії",
        "tasks": [
            {
                "id": "2024-3-yedyni-excel-snakes",
                "app": "Excel",
                "title": "Інформаційна панель «Змії світу» з фотогалереєю",
                "summary": "Багатоблочний дашборд за набором даних із вбудованими зображеннями: 5 діаграм, випадаючий список коду змії, динамічна галерея світлин, формули OFFSET/TRANSPOSE/COUNTA та відсоток отруйних змій по країнах.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/авторські розвязки/author Excel/snake_avtor.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/Excel/Інструкція Excel.docx",
                ],
                "statement_before": "Файл «Jungle book»",
                "solution_label": "Авторські",
            },
            {
                "id": "2024-3-yedyni-excel-jungle",
                "app": "Excel",
                "title": "Лексичний аналіз «Книги джунглів» у Excel",
                "summary": "Обробка уривку літературного тексту формулами без VBA: підрахунок слів, символів і входжень ключових слів через LEN, SUBSTITUTE, SEARCH, MID, INDIRECT, TRIM, ISNUMBER та побудова підсумкової діаграми.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/авторські розвязки/author Excel/Jungle book avtor.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/Excel/Інструкція Excel.docx",
                ],
                "statement_after": "Файл «Jungle book»",
                "solution_label": "Авторські",
            },
            {
                "id": "2024-3-yedyni-word",
                "app": "Word",
                "title": "Пізнавальний буклет і кросворд про змій",
                "summary": "Двосторонній макет дитячого буклету: табличний кросворд із пошуком відповідей через закладки Word, 35 фігур і графічних блоків «Це цікаво», 3-колонкова стаття на звороті та колонтитули.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/авторські розвязки/author Word/crossword_author.docx",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/Word/Інструкція Word.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2024-3-yedyni-powerpoint",
                "app": "PowerPoint",
                "title": "Автотренажер «Автовправа Змійка»",
                "summary": "Складна векторна модель салону автомобіля (169 довільних фігур) і синхронізована анімація (229 ефектів, 3 тригери): рух фішки в полі зору водія, обертання керма та підказки на моніторі.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/авторські розвязки/author PowerPoint/author Автовправа ЗМІЙКА.pptx",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/PowerPoint/Інструкція PowerPoint.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2024-3-yedyni-access",
                "app": "Access",
                "title": "База даних «Видатні люди, народжені у рік Змії»",
                "summary": "Імпорт 5 таблиць, зв'язки багато-до-багатьох, 4 форми включно з пошуком у реальному часі за частиною імені та за століттям, 8 запитів і 2 звіти щодо сфер діяльності видатних постатей.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/авторські розвязки/author Access/Famous People Author.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/Access/Інструкція Access.docx",
                ],
                "solution_label": "Авторські",
            },
        ],
    },
    {
        "slug": "2024_2_yedyni",
        "match": {"year": "2024/2025", "stage": "ІІ", "city": "Єдині завдання", "note": ""},
        "theme": "Смартфони",
        "tasks": [
            {
                "id": "2024-2-yedyni-excel",
                "app": "Excel",
                "title": "Інформаційна панель «Еволюція смартфонів»",
                "summary": "Багатоблочний дашборд за 20-річним набором характеристик смартфонів: 4 зведені таблиці, 8 діаграм, 10 елементів керування, випадаючі списки, фільтрація за роками та динамічний пошук моделі.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/Авторські розв'язки/Smartphones History avtor.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/Excel/Інструкція Excel.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2024-2-yedyni-word",
                "app": "Word",
                "title": "Журнальна стаття «Еволюція мобільних телефонів»",
                "summary": "Відтворення двоколонкового макета журнальної статті з 23 зображеннями гаджетів, точним обтіканням, верхнім колонтитулом із номером журналу й поточною датою та нумерацією сторінок за зразком.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/Авторські розв'язки/Evoluthion_author.docx",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/Word/Інструкція Word.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2024-2-yedyni-powerpoint",
                "app": "PowerPoint",
                "title": "Демонстрація жестів смартфона «Magic of touch»",
                "summary": "Керована 4-слайдова презентація функцій «One touch»: скролінг відео проведенням миші без кліку з анімацією пальця, вибір фото за натисканням, 113 анімацій, 10 траєкторій руху та гіперпосилання.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/Авторські розв'язки/Magic of touch Author.pptx",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/Power Point/Інструкція PowerPoint.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2024-2-yedyni-access",
                "app": "Access",
                "title": "Підбір смартфона за технічними характеристиками",
                "summary": "Імпорт характеристик із Excel у 4 таблиці, 3 зв'язки та 8 запитів (зокрема 5 цільових): параметричний підбір за процесором/5G/NFC/батареєю, Топ-3 бренди, частка ОС у %, Топ-10% пам'яті й розбір роздільної здатності.",
                "inspect_files": [
                    "solutions/Авторські/Авторські розв'язки_unpacked/Авторські розв'язки/Smartphones_Author.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/Для учасника_unpacked/Для учасника/Access/Інструкція Access.docx",
                ],
                "solution_label": "Авторські",
            },
        ],
    },
    {
        "slug": "2024_2_poltava",
        "match": {"year": "2024/2025", "stage": "ІІ", "city": "Полтавська обл.", "note": ""},
        "theme": "Штучний інтелект",
        "tasks": [
            {
                "id": "2024-2-poltava-excel",
                "app": "Excel",
                "title": "Інвестиції у штучний інтелект по галузях",
                "summary": "Аналіз таблиці інвестицій у моделі ШІ: обчислення максимуму, середнього, компанії-лідера, підсумків за типом алгоритму/галуззю/роком, діаграма інвестицій та інтерактивне опитування з перемикачами.",
                "inspect_files": [
                    "tasks/Умови/Dlia-uchasnyka_OIT_2024-2025_II-etap_unpacked/Для учасника_ОІТ_2024-2025_ІІ етап/Excel/AITable.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Dlia-uchasnyka_OIT_2024-2025_II-etap_unpacked/Для учасника_ОІТ_2024-2025_ІІ етап/Excel/Завдання 3. Табличний процесор.docx",
                ],
            },
            {
                "id": "2024-2-poltava-word",
                "app": "Word",
                "title": "Інформаційний документ «Генеративний штучний інтелект»",
                "summary": "Очищення тексту від зайвих пробілів, створення власних стилів ГШІ, колір сторінки, динамічні колонтитули з поточною датою і фігурами, водяний знак, підписані зображення та структурна схема.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Dlia-uchasnyka_OIT_2024-2025_II-etap_unpacked/Для учасника_ОІТ_2024-2025_ІІ етап/Word/Завдання 1. Текстовий процесор.docx",
                ],
            },
            {
                "id": "2024-2-poltava-powerpoint",
                "app": "PowerPoint",
                "title": "Інтерактивна шкала часу «Історія розвитку ШІ»",
                "summary": "Таймлайн розвитку ШІ з аудіосупроводом і відеороликом: відображення описів подій при наведенні на позначку року, поява світлин при натисканні та інтерактивна подача історії глибокого навчання.",
                "inspect_files": [],
                "statement_files": [
                    "tasks/Умови/Dlia-uchasnyka_OIT_2024-2025_II-etap_unpacked/Для учасника_ОІТ_2024-2025_ІІ етап/PowerPoint/Завдання 2. Створення презентацій.docx",
                ],
            },
            {
                "id": "2024-2-poltava-access",
                "app": "Access",
                "title": "База даних «Методи, компанії та етика ШІ»",
                "summary": "Проєктування проміжних таблиць для зв'язків багато-до-багатьох між 4 сутностями ШІ, створення 3 форм (головне меню автозавантаження, підформа, кнопки) і параметричних та групувальних запитів.",
                "inspect_files": [
                    "tasks/Умови/Dlia-uchasnyka_OIT_2024-2025_II-etap_unpacked/Для учасника_ОІТ_2024-2025_ІІ етап/Access/ШІ.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/Dlia-uchasnyka_OIT_2024-2025_II-etap_unpacked/Для учасника_ОІТ_2024-2025_ІІ етап/Access/Завдання 4. Системи управління базами даних.docx",
                ],
            },
        ],
    },
    {
        "slug": "2023_3_yedyni",
        "match": {"year": "2023/2024", "stage": "ІІІ", "city": "Єдині завдання", "note": ""},
        "theme": "Відеоігри / Оранжерея",
        "tasks": [
            {
                "id": "2023-3-yedyni-excel-videogames",
                "app": "Excel",
                "title": "Інформаційна панель «Світові продажі відеоігор»",
                "summary": "Аналітика 16 598 ігор Kaggle: 8 зведених таблиць, 8 діаграм, пов'язані зрізи Platform і Year, формули GETPIVOTDATA, OFFSET і VLOOKUP для динамічних KPI та інтерактивний дашборд.",
                "inspect_files": [
                    "solutions/Авторські/videogames_avtor.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Excel/Videogames/Videogames.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2023-3-yedyni-excel-modelario",
                "app": "Excel",
                "title": "Симулятор гри «Modelario» (ітеративні обчислення)",
                "summary": "Ігрова модель платформера в лабіринті за мотивами FMWC All-Star Battle: віртуальний пульт із 5 елементів керування, накопичення балів через ітерації, таймер NOW()/SECOND(), умовне форматування й логіка «Game over».",
                "inspect_files": [
                    "solutions/Авторські/modelario_avtor.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Excel/Modelario/Modelario.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2023-3-yedyni-excel-reels",
                "app": "Excel",
                "title": "Ігрові барабани «A Story About the Reels»",
                "summary": "Моделювання 5-смугового механічного автомата (19 секторів, 10 спроб) за задачами чемпіонату світу з Excel: циклічний зсув через MOD/INDEX/TRANSPOSE, 21 правило умовного форматування та підрахунок комбінацій.",
                "inspect_files": [
                    "solutions/Авторські/reels_avtor.xlsx",
                ],
                "statement_files": [
                    "tasks/Умови/Excel/Reels/A Story About the Reels.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2023-3-yedyni-word",
                "app": "Word",
                "title": "Огляд ігрових новинок із багаторівневим змістом",
                "summary": "Оформлення великого огляду з 26 зображеннями суворо за PDF-зразком: очищення тексту, автоматичний зміст (TOC 1–3), різні колонтитули для парних і непарних сторінок, списки та поля по 2 см.",
                "inspect_files": [
                    "solutions/Авторські/Огляд ігрових новинок_author.docx",
                ],
                "statement_files": [
                    "tasks/Умови/Word/Інструкція Word.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2023-3-yedyni-powerpoint",
                "app": "PowerPoint",
                "title": "Ізометрична модель «Оранжерея» у стилі Minecraft",
                "summary": "Збирання 3D-сцени оранжереї на сітці з власноруч створених модульних блоків PowerPoint та незалежна анімація двох роботів-прибиральників за кнопками-тригерами (6 тригерів, 13 шляхів переміщення).",
                "inspect_files": [
                    "solutions/Авторські/mineCraft оранжерея авт.pptx",
                ],
                "statement_files": [
                    "tasks/Умови/PowerPoint/Інструкція PowerPoint.docx",
                ],
                "solution_label": "Авторські",
            },
            {
                "id": "2023-3-yedyni-access",
                "app": "Access",
                "title": "База даних «Екранізації відеоігор»",
                "summary": "Імпорт 5 таблиць із Excel, 4 зв'язки та 7 запитів (5 цільових): пошук фільму за частиною назви, сумарні збори кіностудій, Топ-3 видавці ігор, 10% найшвидших екранізацій і об'єднаний рейтинг Rotten Tomatoes / Metacritic.",
                "inspect_files": [
                    "solutions/Авторські/video_game_films_author.accdb",
                ],
                "statement_files": [
                    "tasks/Умови/Access/2023-2024 OIT III етап Інструкція Access.docx",
                ],
                "solution_label": "Авторські",
            },
        ],
    },
]


# ---------------------------------------------------------------------------
# Drive Download Helper (optional --download mode)
# ---------------------------------------------------------------------------
def _extract_drive_id(url: str) -> tuple[str | None, str | None]:
    m = re.search(r"/file/d/([^/?]+)", url)
    if m:
        return ("file", m.group(1))
    m = re.search(r"/folders/([^/?]+)", url)
    if m:
        return ("folder", m.group(1))
    return (None, None)


def _run_gdrive(args: list[str]) -> str | None:
    res = subprocess.run(["gdrive"] + args, capture_output=True, text=True)
    if res.returncode != 0:
        return None
    return res.stdout


def _download_file(fid: str, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    raw = _run_gdrive(["readonly", "info", fid, "--json"])
    if not raw:
        return
    info = json.loads(raw)
    name = info.get("name", fid).replace("/", "_")
    mime = info.get("mimeType", "")
    if mime == "application/vnd.google-apps.folder":
        _download_folder(fid, out_dir / name)
        return
    if mime.startswith("application/vnd.google-apps."):
        return
    dest = out_dir / name
    if not dest.exists():
        _run_gdrive(["readonly", "download", fid, "-o", str(dest)])


def _download_folder(fid: str, out_dir: Path, depth: int = 0) -> None:
    if depth > 4:
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    raw = _run_gdrive(["readonly", "ls", fid, "--json"])
    if not raw:
        return
    items = json.loads(raw)
    if isinstance(items, dict):
        items = items.get("files", items.get("items", []))
    for item in items:
        cid = item.get("id")
        cname = item.get("name", cid).replace("/", "_")
        cmime = item.get("mimeType", "")
        if not cid:
            continue
        if cmime == "application/vnd.google-apps.folder":
            _download_folder(cid, out_dir / cname, depth + 1)
        else:
            _download_file(cid, out_dir)


def _unpack_archives(root_dir: Path) -> None:
    for _ in range(3):
        changed = False
        for p in list(root_dir.rglob("*")):
            if not p.is_file():
                continue
            low = p.suffix.lower()
            if low in (".zip", ".rar", ".7z"):
                target = p.parent / (p.stem + "_unpacked")
                if target.exists():
                    continue
                target.mkdir(parents=True, exist_ok=True)
                if low == ".rar":
                    subprocess.run(["unrar", "x", "-o+", "-idq", str(p), str(target) + "/"], capture_output=True)
                else:
                    r = subprocess.run(["7z", "x", "-y", f"-o{target}", str(p)], capture_output=True)
                    if r.returncode != 0 and low == ".zip":
                        subprocess.run(["unzip", "-o", "-q", str(p), "-d", str(target)], capture_output=True)
                changed = True
        if not changed:
            break


def ensure_round_downloaded(row: dict[str, Any], round_dir: Path, force_download: bool) -> None:
    if round_dir.exists() and not force_download:
        return
    print(f"Downloading {round_dir.name} ...")
    for kind in ("tasks", "solutions"):
        for item in row.get(kind, []):
            tp, fid = _extract_drive_id(item["url"])
            if not fid:
                continue
            sub = round_dir / kind / re.sub(r"[^a-zA-Z0-9а-яА-ЯіїєґІЇЄҐ_-]+", "_", item["label"])
            if tp == "file":
                _download_file(fid, sub)
            elif tp == "folder":
                _download_folder(fid, sub)
    _unpack_archives(round_dir)


# ---------------------------------------------------------------------------
# Layer 1: Objective File Inspection
# ---------------------------------------------------------------------------
def read_statement_text(paths: list[Path]) -> str:
    chunks: list[str] = []
    for path in paths:
        if not path.exists():
            continue
        suf = path.suffix.lower()
        try:
            if suf == ".docx":
                doc = docx.Document(str(path))
                chunks.extend(p.text.strip() for p in doc.paragraphs if p.text.strip())
                for tbl in doc.tables[:5]:
                    for row in tbl.rows[:10]:
                        chunks.append(" ".join(c.text.strip() for c in row.cells if c.text.strip()))
            elif suf == ".pdf":
                r = subprocess.run(["pdftotext", str(path), "-"], capture_output=True, text=True, timeout=15)
                chunks.append(r.stdout)
            elif suf == ".doc":
                raw = path.read_bytes().decode("utf-16le", errors="ignore")
                runs = re.findall(r"[А-Яа-яІіЇїЄєҐґA-Za-z0-9 ,.:;!?«»\"()\-\n]{20,}", raw)
                chunks.extend(runs[:60])
        except Exception:
            pass
    return "\n".join(chunks)


def inspect_xlsx_file(path: Path) -> dict[str, Any]:
    info: dict[str, Any] = {
        "sheets": [],
        "formulas": Counter(),
        "charts": 0,
        "pivots": 0,
        "slicers": 0,
        "cf": 0,
        "controls": 0,
        "tables": 0,
        "data_val": 0,
        "hyperlinks": 0,
        "iterative": False,
    }
    if not path.exists():
        return info
    func_re = re.compile(r"(?:_xlfn\.|_xlws\.)?([A-Z][A-Z0-9_.]{1,25})\s*\(")
    with zipfile.ZipFile(str(path), "r") as z:
        names = z.namelist()
        info["charts"] = sum(1 for n in names if n.startswith("xl/charts/chart") and n.endswith(".xml"))
        info["pivots"] = sum(1 for n in names if n.startswith("xl/pivotTables/pivotTable") and n.endswith(".xml"))
        info["slicers"] = sum(1 for n in names if n.startswith("xl/slicers/slicer") and n.endswith(".xml"))
        info["tables"] = sum(1 for n in names if n.startswith("xl/tables/table") and n.endswith(".xml"))
        info["controls"] = sum(1 for n in names if ("xl/ctrlProps/" in n or "xl/activeX/" in n))
        if "xl/workbook.xml" in names:
            wb_xml = z.read("xl/workbook.xml").decode("utf-8", errors="ignore")
            info["sheets"] = re.findall(r'<sheet[^>]+name="([^"]+)"', wb_xml)
            info["iterative"] = 'iterate="1"' in wb_xml or 'iterate="true"' in wb_xml
        for n in names:
            if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"):
                txt = z.read(n).decode("utf-8", errors="ignore")
                info["cf"] += txt.count("<conditionalFormatting")
                info["data_val"] += txt.count("<dataValidation ")
                info["hyperlinks"] += txt.count("<hyperlink ")
                for fm in re.findall(r"<f[^>]*>([^<]+)</f>", txt):
                    for fn in func_re.findall(fm.upper()):
                        if fn in EXCEL_KNOWN_FUNCS:
                            info["formulas"][fn] += 1
            elif n.startswith("xl/drawings/vmlDrawing") and n.endswith(".vml"):
                vml = z.read(n).decode("utf-8", errors="ignore")
                info["controls"] += len(re.findall(r'ObjectType="(?:Scroll|Radio|Check|Drop|Button|Spin|GBox)"', vml))
    return info


def inspect_docx_file(path: Path) -> dict[str, Any]:
    info: dict[str, Any] = {
        "tables": 0,
        "headers": 0,
        "footers": 0,
        "images": 0,
        "shapes": 0,
        "columns": 0,
        "fields": [],
        "toc": False,
        "lists": False,
        "watermark": False,
        "landscape": False,
        "bookmarks": 0,
    }
    if not path.exists():
        return info
    with zipfile.ZipFile(str(path), "r") as z:
        names = z.namelist()
        doc_xml = z.read("word/document.xml").decode("utf-8", errors="ignore") if "word/document.xml" in names else ""
        info["tables"] = doc_xml.count("<w:tbl>") + doc_xml.count("<w:tbl ")
        info["headers"] = sum(1 for n in names if re.match(r"word/header\d+\.xml", n))
        info["footers"] = sum(1 for n in names if re.match(r"word/footer\d+\.xml", n))
        info["images"] = sum(1 for n in names if n.startswith("word/media/"))
        info["shapes"] = (
            doc_xml.count("<wps:wsp")
            + doc_xml.count("<v:textpath")
            + doc_xml.count("w14:textOutline")
            + doc_xml.count("w14:textFill")
        )
        info["columns"] = len(re.findall(r'<w:cols[^>]+w:num="[2-9]"', doc_xml))
        fields = [f.strip() for f in re.findall(r"instrText[^>]*>\s*([^<]{2,50})", doc_xml)]
        info["fields"] = sorted(set(fields))[:12]
        info["toc"] = any("TOC" in f for f in fields) or 'w:val="TOC1"' in doc_xml
        info["lists"] = "<w:numPr>" in doc_xml
        info["landscape"] = 'w:orient="landscape"' in doc_xml
        info["bookmarks"] = len(re.findall(r'<w:bookmarkStart[^>]+w:name="(?!_GoBack|_Toc)([^"]+)"', doc_xml))
        for n in names:
            if re.match(r"word/header\d+\.xml", n):
                hxml = z.read(n).decode("utf-8", errors="ignore")
                if "PowerPlusWaterMarkObject" in hxml or "WaterMark" in hxml or "v:textpath" in hxml:
                    info["watermark"] = True
    return info


def inspect_pptx_file(path: Path) -> dict[str, Any]:
    info: dict[str, Any] = {
        "slides": 0,
        "triggers": 0,
        "animations": 0,
        "motion_paths": 0,
        "transitions": 0,
        "custom_geom": 0,
        "hyperlinks": 0,
        "media_av": [],
    }
    if not path.exists() or path.stat().st_size < 1000:
        return info
    with zipfile.ZipFile(str(path), "r") as z:
        names = z.namelist()
        slides = [n for n in names if re.match(r"ppt/slides/slide\d+\.xml$", n)]
        info["slides"] = len(slides)
        info["media_av"] = [
            n.split("/")[-1]
            for n in names
            if n.startswith("ppt/media/") and n.lower().endswith((".mp3", ".wav", ".m4a", ".mp4", ".wmv", ".avi"))
        ]
        for s in slides:
            xml = z.read(s).decode("utf-8", errors="ignore")
            info["triggers"] += xml.count('evt="onClick"') + xml.count('nodeType="interactiveSeq"')
            info["animations"] += (
                xml.count("<p:animEffect")
                + xml.count("<p:anim ")
                + xml.count("<p:set>")
                + xml.count("<p:animScale")
                + xml.count("<p:animRot")
            )
            info["motion_paths"] += xml.count("<p:animMotion")
            info["transitions"] += xml.count("<p:transition")
            info["custom_geom"] += xml.count("<a:custGeom")
            info["hyperlinks"] += xml.count("ppaction://")
    return info


def inspect_accdb_file(path: Path) -> dict[str, Any]:
    info: dict[str, Any] = {
        "tables": [],
        "relationships": 0,
        "self_join": False,
        "queries": [],
        "forms": [],
        "reports": [],
        "sql_features": set(),
    }
    if not path.exists():
        return info
    r_tbl = subprocess.run(["mdb-tables", "-1", str(path)], capture_output=True, text=True, timeout=15)
    info["tables"] = [t.strip() for t in r_tbl.stdout.splitlines() if t.strip() and not t.startswith("MSys")]

    r_q = subprocess.run(["mdb-queries", "-1", str(path)], capture_output=True, text=True, timeout=15)
    info["queries"] = [q.strip() for q in r_q.stdout.splitlines() if q.strip() and not q.startswith("~")]

    r_f = subprocess.run(["mdb-tables", "-1", "-t", "form", str(path)], capture_output=True, text=True, timeout=15)
    info["forms"] = [f.strip() for f in r_f.stdout.splitlines() if f.strip() and not f.startswith("~")]

    r_r = subprocess.run(["mdb-tables", "-1", "-t", "report", str(path)], capture_output=True, text=True, timeout=15)
    info["reports"] = [rp.strip() for rp in r_r.stdout.splitlines() if rp.strip() and not rp.startswith("~")]

    r_rel = subprocess.run(["mdb-export", str(path), "MSysRelationships"], capture_output=True, text=True, timeout=15)
    rel_pairs: Counter[tuple[str, str]] = Counter()
    rel_count = 0
    for line in r_rel.stdout.splitlines()[1:]:
        if not line.strip() or "MSys" in line:
            continue
        rel_count += 1
        quoted = re.findall(r'"([^"]*)"', line)
        if len(quoted) >= 4:
            rel_pairs[(quoted[1], quoted[3])] += 1
    info["relationships"] = rel_count
    info["self_join"] = any(cnt >= 2 for cnt in rel_pairs.values())

    for qname in info["queries"][:15]:
        sql = subprocess.run(["mdb-queries", str(path), qname], capture_output=True, text=True, timeout=10).stdout
        up = sql.upper()
        if any(tok in up for tok in ("COUNT(", "SUM(", "AVG(", "GROUP BY")):
            info["sql_features"].add("GROUP BY / агрегація")
        if "TOP " in up:
            info["sql_features"].add("TOP N")
        if "PERCENT" in up:
            info["sql_features"].add("TOP %")
        if " LIKE " in up:
            info["sql_features"].add("LIKE")
        if "ORDER BY" in up:
            info["sql_features"].add("ORDER BY")
        if "UNION" in up:
            info["sql_features"].add("UNION")
        # Parameter prompt in WHERE (bracketed token not matching a table name)
        if re.search(r"WHERE[^\n]*\[[^\]\.]+\]", sql, re.I):
            info["sql_features"].add("Параметричні запити")
    return info


# ---------------------------------------------------------------------------
# Layer 2: Deterministic Tagging, Feature Extraction & Difficulty Scoring
# ---------------------------------------------------------------------------
def sentence_case(text: str) -> str:
    """Uppercase only the first letter so acronyms (VBA, XLOOKUP, onClick) stay intact."""
    text = text.strip()
    return (text[0].upper() + text[1:]) if text else ""


def uk_plural(n: int, one: str, few: str, many: str) -> str:
    m10, m100 = n % 10, n % 100
    if m10 == 1 and m100 != 11:
        return f"{n} {one}"
    if 2 <= m10 <= 4 and not (12 <= m100 <= 14):
        return f"{n} {few}"
    return f"{n} {many}"


def analyze_excel_task(spec: dict[str, Any], round_dir: Path, stmt: str) -> dict[str, Any]:
    s_low = stmt.lower()
    merged: dict[str, Any] = {
        "sheets": [], "formulas": Counter(), "charts": 0, "pivots": 0,
        "slicers": 0, "cf": 0, "controls": 0, "tables": 0, "data_val": 0,
        "hyperlinks": 0, "iterative": False,
    }
    for rel in spec.get("inspect_files", []):
        p = round_dir / rel
        if p.exists():
            d = inspect_xlsx_file(p)
            if len(d["sheets"]) > len(merged["sheets"]):
                merged["sheets"] = d["sheets"]
            merged["formulas"].update(d["formulas"])
            for k in ("charts", "pivots", "slicers", "cf", "controls", "tables", "data_val", "hyperlinks"):
                merged[k] = max(merged[k], d[k])
            merged["iterative"] = merged["iterative"] or d["iterative"]

    funcs = merged["formulas"]
    fn_set = set(funcs.keys())

    # Tags (strictly from TAXONOMY["Excel"])
    tags: list[str] = []
    def add_tag(t: str) -> None:
        if t not in tags and t in TAXONOMY["Excel"]:
            tags.append(t)

    has_lookup = bool(fn_set & {"VLOOKUP", "HLOOKUP", "XLOOKUP", "INDEX", "MATCH", "OFFSET", "INDIRECT", "XMATCH"}) or any(
        k in s_low for k in ("довідков", "за кодом", "характеристики обраного", "обрати галузь", "виборі певної країни")
    )
    has_logic = bool(fn_set & {"IF", "IFS", "AND", "OR", "IFERROR", "ISNA", "ISNUMBER", "COUNTIF", "COUNTIFS", "SUMIF", "SUMIFS", "CHOOSE"}) or any(
        k in s_low for k in ("знижк", "менше 100", "якщо", "умов")
    )
    has_trig = bool(fn_set & {"SIN", "COS", "TAN", "ATAN2", "ACOS", "RADIANS", "DEGREES", "PI", "SQRT"})
    has_math = has_trig or bool(fn_set & {"MOD", "LOG", "RAND", "RANDBETWEEN"})
    has_text = bool(fn_set & {"LEFT", "RIGHT", "MID", "LEN", "FIND", "SEARCH", "SUBSTITUTE", "TRIM", "TEXT", "VALUE", "CHAR"}) or "лексичний аналіз" in s_low
    has_pivot = merged["pivots"] > 0 or merged["slicers"] > 0 or any(k in s_low for k in ("зведен", "slicer", "слайсер", "pivot"))
    has_charts = merged["charts"] > 0 or any(k in s_low for k in ("діаграм", "інформаційна панель", "інфопанель", "дашборд", "динамік"))
    has_controls = merged["controls"] > 0 or merged["data_val"] > 0 or any(
        k in s_low for k in ("повзун", "лічильник", "перемикач", "прапорець", "випадаючий список", "випадний список", "розкривний список", "засіб керування", "засоби керування")
    )
    has_cf = merged["cf"] > 0 or "умовне форматування" in s_low or "виділятися жовтим" in s_low
    has_sim = merged["iterative"] or any(
        k in s_low for k in ("кінематик", "маніпулятор", "граф ", "графів", "петерсон", "проєктор", "гусінь", "моделаріо", "барабан", "зоряна мапа", "ітерац")
    )
    has_stats = bool(fn_set & {"SUM", "AVERAGE", "MAX", "MIN", "COUNT", "COUNTA", "COUNTIF", "COUNTIFS"}) or any(
        k in s_low for k in ("середн", "найбільш", "найменш", "інвестиц", "продаж", "замовлен")
    )

    if has_sim:
        add_tag("Моделювання й симуляція")
    if has_pivot:
        add_tag("Зведені таблиці і зрізи")
    if has_trig or (has_math and not has_stats):
        add_tag("Математика і тригонометрія")
    if has_text and len(fn_set & {"LEFT", "RIGHT", "MID", "LEN", "SEARCH", "FIND", "SUBSTITUTE", "TRIM"}) >= 2:
        add_tag("Робота з текстом")
    if has_lookup:
        add_tag("Пошук і посилання")
    if has_controls:
        add_tag("Елементи керування")
    if has_charts:
        add_tag("Діаграми та інфопанелі")
    if has_cf:
        add_tag("Умовне форматування")
    if has_logic:
        add_tag("Логіка й умови")
    if has_stats:
        add_tag("Аналіз даних і статистика")
    tags = tags[:4]

    features: list[str] = []
    priority_fns = [
        "XLOOKUP", "VLOOKUP", "INDEX", "MATCH", "OFFSET", "INDIRECT", "GETPIVOTDATA", "TRANSPOSE",
        "ATAN2", "ACOS", "COS", "SIN", "TAN", "RADIANS", "MOD", "RAND", "RANDBETWEEN",
        "SUBSTITUTE", "SEARCH", "MID", "COUNTIFS", "COUNTIF", "SUMIFS", "IFERROR", "IF", "CHOOSE",
    ]
    shown_fns = [f for f in priority_fns if f in fn_set][:5]
    if shown_fns:
        features.append("/".join(shown_fns[:4]))
    if merged["pivots"] > 0:
        features.append(f"Зведені таблиці ({merged['pivots']})")
    elif "pivot" in s_low or "зведен" in s_low:
        features.append("Зведена таблиця + слайсер" if ("слайсер" in s_low or "slicer" in s_low) else "Зведена таблиця")
    if merged["charts"] > 0:
        features.append(f"Діаграми ({merged['charts']})")
    elif has_charts:
        features.append("Діаграма")
    if merged["controls"] > 0:
        features.append(f"Елементи керування ({merged['controls']})")
    elif "випадаючий список" in s_low or "випадний список" in s_low or "перемикач" in s_low:
        features.append("Списки / перемикачі")
    if merged["cf"] > 0 or has_cf:
        features.append("Умовне форматування")
    if merged["iterative"]:
        features.append("Ітеративні обчислення")
    if merged["tables"] > 0 and len(features) < 4:
        features.append(f"Таблиці Excel ({merged['tables']})")
    features = features[:4]

    # Deterministic complexity score
    score = 1
    reasons: list[str] = []
    if has_trig:
        score += 3
        reasons.append("тригонометричні розрахунки (" + "/".join(sorted(fn_set & {"SIN", "COS", "TAN", "ATAN2", "ACOS"})[:4]) + ")")
    elif has_math:
        score += 2
        reasons.append("математичне моделювання (" + "/".join(sorted(fn_set & {"MOD", "RAND", "RANDBETWEEN", "LOG"})[:3]) + ")")
    if has_sim:
        score += 2
        reasons.append("інтерактивна модель / симуляція без VBA")
    if merged["pivots"] >= 4 or merged["charts"] >= 5:
        score += 3
        pivot_part = f", {uk_plural(merged['pivots'], 'зведена таблиця', 'зведені таблиці', 'зведених таблиць')}" if merged["pivots"] else ""
        reasons.append(f"багатоблочний дашборд ({uk_plural(merged['charts'], 'діаграма', 'діаграми', 'діаграм')}{pivot_part})")
    elif has_pivot:
        score += 2
        reasons.append("зведені таблиці" + (" та зрізи" if ("слайсер" in s_low or "slicer" in s_low or merged["slicers"]) else ""))
    elif has_charts:
        score += 1
        reasons.append("побудова діаграм" if merged["charts"] > 1 else "побудова діаграми")
    if merged["controls"] >= 5:
        score += 2
        reasons.append(uk_plural(merged["controls"], "елемент керування", "елементи керування", "елементів керування"))
    elif has_controls:
        score += 1
        reasons.append("елементи керування / випадаючий список")
    if len(fn_set & {"OFFSET", "INDIRECT", "INDEX", "MATCH", "TRANSPOSE", "GETPIVOTDATA"}) >= 2 or (has_text and len(fn_set) >= 8):
        score += 3
        reasons.append("складні формули пошуку й обробки тексту (" + "/".join(shown_fns[:4]) + ")")
    elif has_lookup:
        score += 1
        lkp = sorted(fn_set & {"XLOOKUP", "VLOOKUP", "INDEX", "MATCH"})[:2]
        reasons.append("підстановка з довідкових таблиць" + (f" ({'/'.join(lkp)})" if lkp else ""))
    if merged["iterative"]:
        score += 2
        reasons.append("ітеративні обчислення")
    if has_cf:
        score += 1
        reasons.append("умовне форматування")
    if len(reasons) < 2 and has_stats:
        reasons.append("базові статистичні обчислення й фільтрація")

    if score <= 4:
        difficulty = "Базова"
    elif score <= 6:
        difficulty = "Середня"
    else:
        difficulty = "Висока"

    difficulty_reason = sentence_case("; ".join(reasons[:3])) + "."
    return {
        "tags": tags,
        "difficulty": difficulty,
        "difficulty_score": score,
        "difficulty_reason": difficulty_reason,
        "detected_features": features,
    }


def analyze_word_task(spec: dict[str, Any], round_dir: Path, stmt: str) -> dict[str, Any]:
    s_low = stmt.lower()
    d: dict[str, Any] = {
        "tables": 0, "headers": 0, "footers": 0, "images": 0, "shapes": 0,
        "columns": 0, "fields": [], "toc": False, "lists": False,
        "watermark": False, "landscape": False, "bookmarks": 0,
    }
    for rel in spec.get("inspect_files", []):
        p = round_dir / rel
        if p.exists():
            d = inspect_docx_file(p)
            break

    has_table_formula = any("=SUM" in f.upper() or "ABOVE" in f.upper() for f in d["fields"]) or "формул" in s_low
    has_tables = d["tables"] > 0 or "таблиц" in s_low or "кросворд" in s_low
    has_cols = d["columns"] > 0 or any(k in s_low for k in ("дві колонки", "три колонки", "альбомної орієнтації", "альбомну орієнтацію", "буклет", "брошур"))
    has_hf = d["headers"] > 0 or d["footers"] > 0 or any(k in s_low for k in ("колонтитул", "нумераці", "номер сторінки"))
    has_shapes = d["shapes"] >= 5 or any(k in s_low for k in ("фігур", "wordart", "схеми", "листівк", "блоками"))
    has_lists = d["lists"] or any(k in s_low for k in ("списк", "кросворд", "фактами"))
    has_toc_links = d["toc"] or d["bookmarks"] > 0 or any(k in s_low for k in ("зміст", "переходу з титульної", "гіперпосилан", "закладк", "загадку"))
    has_bg_wm = d["watermark"] or any(k in s_low for k in ("водяний знак", "підкладку", "колір сторінки", "фону"))

    tags: list[str] = []
    def add_tag(t: str) -> None:
        if t not in tags and t in TAXONOMY["Word"]:
            tags.append(t)

    if has_table_formula or has_tables:
        add_tag("Таблиці та формули")
    if has_toc_links:
        add_tag("Зміст, закладки та посилання")
    if has_cols:
        add_tag("Колонки та верстка")
    if has_shapes:
        add_tag("Графіка, фігури та WordArt")
    if has_hf:
        add_tag("Колонтитули й нумерація")
    if has_bg_wm:
        add_tag("Фон і водяні знаки")
    if has_lists:
        add_tag("Списки та інфографіка")
    add_tag("Стилі та структура")
    tags = tags[:4]

    features: list[str] = []
    if has_table_formula:
        features.append("=SUM(ABOVE)")
    elif d["tables"] > 0:
        features.append(f"Таблиці ({d['tables']})")
    if d["toc"]:
        features.append("Автозміст (TOC)")
    if d["columns"] > 0 or "три колонки" in s_low or "дві колонки" in s_low:
        features.append("Багатоколонкова верстка")
    elif d["landscape"] or "альбомн" in s_low:
        features.append("Альбомна / змішана орієнтація")
    if d["shapes"] >= 10:
        features.append(f"Фігури / WordArt ({d['shapes']})")
    elif has_shapes:
        features.append("Фігури / графічні блоки")
    if d["headers"] > 0 or d["footers"] > 0:
        features.append("Колонтитули й нумерація")
    elif has_hf:
        features.append("Динамічні колонтитули")
    if has_bg_wm:
        features.append("Водяний знак / фон")
    if d["images"] >= 10 and len(features) < 4:
        features.append(f"Ілюстрації ({d['images']})")
    if "переходу з титульної" in s_low and len(features) < 4:
        features.append("Внутрішні посилання")
    if "кросворд" in s_low and len(features) < 4:
        features.append("Закладки + кросворд")
    features = features[:4]

    score = 2
    reasons: list[str] = []
    if has_table_formula:
        score += 2
        reasons.append("обчислювальна формула у таблиці (=SUM(ABOVE))")
    if d["toc"]:
        score += 3
        reasons.append(f"багаторівневий автоматичний зміст (TOC), різні парні/непарні колонтитули та {d['images']} ілюстрацій")
    if d["shapes"] >= 30:
        score += 3
        reasons.append(f"складна графічна композиція ({d['shapes']} векторних фігур і текстових блоків)")
    elif d["shapes"] >= 10:
        score += 2
        reasons.append(f"WordArt та {d['shapes']} графічних фігур")
    elif has_shapes:
        score += 1
        reasons.append("схеми та фігурні інфоблоки")
    if "кросворд" in s_low:
        score += 2
        reasons.append("розгадування кросворду через інструмент закладок і 3-колонковий зворот")
    elif d["columns"] > 0 or "три колонки" in s_low or "дві колонки" in s_low:
        score += 2
        reasons.append("багатоколонкова журнальна верстка")
    elif "змішаною" in s_low or ("альбомн" in s_low and "друга та третя" in s_low):
        score += 2
        reasons.append("змішана орієнтація розділів і внутрішня навігація")
    elif "альбомн" in s_low:
        score += 1
        reasons.append("точна односторінкова верстка за зразком")
    if has_hf and not d["toc"]:
        score += 1
        reasons.append("колонтитули та автоматична нумерація")
    if has_bg_wm:
        score += 1
        reasons.append("водяний знак / кольорове оформлення сторінки")
    if not reasons:
        reasons.append("форматування тексту, стилі та робота із зображеннями за зразком")

    if score <= 4:
        difficulty = "Базова"
    elif score <= 6:
        difficulty = "Середня"
    else:
        difficulty = "Висока"

    difficulty_reason = sentence_case("; ".join(reasons[:3])) + "."
    return {
        "tags": tags,
        "difficulty": difficulty,
        "difficulty_score": score,
        "difficulty_reason": difficulty_reason,
        "detected_features": features,
    }


def analyze_powerpoint_task(spec: dict[str, Any], round_dir: Path, stmt: str) -> dict[str, Any]:
    s_low = stmt.lower()
    d: dict[str, Any] = {
        "slides": 0, "triggers": 0, "animations": 0, "motion_paths": 0,
        "transitions": 0, "custom_geom": 0, "hyperlinks": 0, "media_av": [],
    }
    for rel in spec.get("inspect_files", []):
        p = round_dir / rel
        if p.exists():
            d = inspect_pptx_file(p)
            break

    has_triggers = d["triggers"] > 0 or any(
        k in s_low for k in ("клацанн", "натисканн", "наведен", "тригер", "кнопками на слайді", "виключно на клацання")
    )
    has_motion = d["motion_paths"] > 0 or any(k in s_low for k in ("траєкторі", "рухатися", "переміщен", "політ", "скролінг"))
    has_heavy_anim = d["animations"] >= 40 or any(k in s_low for k in ("цикл", "фазах", "синхронн", "не завершуватись"))
    has_vector = d["custom_geom"] >= 4 or any(
        k in s_low for k in ("векторного редактора", "стандартні фігури", "блока-зразка", "редагованими об’єктами")
    )
    has_nav = d["hyperlinks"] > 0 or any(k in s_low for k in ("перейти на слайд", "повернутися", "виходу", "завершити показ", "вибору режиму"))
    has_media = bool(d["media_av"]) or any(k in s_low for k in (".mp3", "звукового супроводу", "відеоролик"))
    has_eng = any(
        k in s_low for k in ("ліфт", "перехрестя", "світлофор", "полив", "топологія", "підшипник", "домкрат", "автотренажер", "змійка")
    )

    tags: list[str] = []
    def add_tag(t: str) -> None:
        if t not in tags and t in TAXONOMY["PowerPoint"]:
            tags.append(t)

    if has_triggers:
        add_tag("Тригери та інтерактивність")
    if has_motion:
        add_tag("Шляхи переміщення")
    if has_heavy_anim:
        add_tag("Складна анімація")
    if has_vector:
        add_tag("Векторне моделювання")
    if has_nav:
        add_tag("Навігація та меню")
    if has_media:
        add_tag("Медіа та звук")
    if has_eng:
        add_tag("Інженерні та фізичні моделі")
    else:
        add_tag("Творча візуалізація")
    tags = tags[:4]

    features: list[str] = []
    if d["triggers"] > 0:
        features.append(f"Тригери onClick ({d['triggers']})")
    elif has_triggers:
        features.append("Тригери / інтерактив")
    if d["animations"] > 0:
        features.append(f"Анімацій: {d['animations']}")
    elif has_heavy_anim:
        features.append("Багатофазна анімація")
    if d["motion_paths"] > 0:
        features.append(f"Траєкторії руху ({d['motion_paths']})")
    elif has_motion:
        features.append("Шляхи переміщення")
    if d["custom_geom"] >= 4:
        features.append(f"Векторні фігури ({d['custom_geom']})")
    elif has_vector:
        features.append("Векторний редактор")
    if d["hyperlinks"] > 0 or has_nav:
        features.append("Керована навігація")
    if has_media:
        features.append("Аудіо / відео")
    features = features[:4]

    score = 2
    reasons: list[str] = []
    if d["triggers"] >= 6 or ("виключно при наявності" in s_low):
        score += 3
        reasons.append(
            f"складна тригерна логіка станів ({uk_plural(d['triggers'], 'тригер', 'тригери', 'тригерів')} onClick)"
            if d["triggers"] else "багатоетапна тригерна логіка станів"
        )
    elif has_triggers:
        score += 1
        reasons.append("запуск анімацій за тригерами / подіями")
    if d["motion_paths"] >= 10:
        score += 2
        reasons.append(f"{uk_plural(d['motion_paths'], 'синхронізований шлях', 'синхронізовані шляхи', 'синхронізованих шляхів')} переміщення")
    elif has_motion:
        score += 1
        reasons.append("анімація руху за траєкторіями")
    if d["animations"] >= 100 or d["custom_geom"] >= 12:
        score += 3
        geom_part = f", {d['custom_geom']} векторних контурів" if d["custom_geom"] >= 8 else ""
        reasons.append(f"висока деталізація ({uk_plural(d['animations'], 'анімація', 'анімації', 'анімацій')}{geom_part})")
    elif d["animations"] >= 50:
        score += 2
        reasons.append(f"насичений таймлайн ({uk_plural(d['animations'], 'ефект', 'ефекти', 'ефектів')} анімації)")
    elif has_vector:
        score += 1
        reasons.append("моделювання об'єктів у векторному редакторі")
    if "блока-зразка" in s_low:
        score += 2
        reasons.append("ізометричне 3D-складання з модульних блоків")
    if has_media:
        score += 1
        reasons.append("синхронізація з аудіо/відео")
    if has_nav and len(reasons) < 3:
        score += 1
        reasons.append("багатослайдова навігація з меню")

    if score <= 4:
        difficulty = "Базова"
    elif score <= 6:
        difficulty = "Середня"
    else:
        difficulty = "Висока"

    difficulty_reason = sentence_case("; ".join(reasons[:3])) + "."
    return {
        "tags": tags,
        "difficulty": difficulty,
        "difficulty_score": score,
        "difficulty_reason": difficulty_reason,
        "detected_features": features,
    }


def analyze_access_task(spec: dict[str, Any], round_dir: Path, stmt: str) -> dict[str, Any]:
    s_low = stmt.lower()
    d: dict[str, Any] = {
        "tables": [], "relationships": 0, "self_join": False,
        "queries": [], "forms": [], "reports": [], "sql_features": set(),
    }
    for rel in spec.get("inspect_files", []):
        p = round_dir / rel
        if p.exists():
            d = inspect_accdb_file(p)
            break

    n_tbl = len(d["tables"])
    n_q = len(d["queries"])
    n_f = len(d["forms"])
    n_r = len(d["reports"])
    sql_f = d["sql_features"]

    has_import = any(k in s_low for k in (".xlsx", ".csv", "імпортув", "excel"))
    has_forms = n_f > 0 or any(k in s_low for k in ("створити форму", "створіть форми", "створіть форму", "форма «", "f_cardinvestigation"))
    has_reports = n_r > 0 or any(k in s_low for k in ("створіть звіт", "створити звіт", "звіт rdashboard", "r_investigationreport", "звіти"))
    has_params = "Параметричні запити" in sql_f or any(k in s_low for k in ("з клавіатури", "параметричний", "за введеним", "задається користувачем"))
    has_group = "GROUP BY / агрегація" in sql_f or any(k in s_low for k in ("кількість", "сумарн", "середн", "згрупован", "по кварталах"))
    has_like_top = bool(sql_f & {"LIKE", "TOP N", "TOP %"}) or any(k in s_low for k in ("частина назви", "частини імені", "топ", "п’ять", "10%", "найбільш"))
    has_design = any(k in s_low for k in ("ключові поля", "зв’язки", "зв'язки", "багатотабличну", "каскадне", "первинні ключі"))

    tags: list[str] = []
    def add_tag(t: str) -> None:
        if t not in tags and t in TAXONOMY["Access"]:
            tags.append(t)

    if has_forms:
        add_tag("Форми та інтерфейс")
    if has_reports:
        add_tag("Звіти та підсумки")
    if has_design:
        add_tag("Зв'язки між таблицями")
    if has_group:
        add_tag("Агрегація та групування")
    if has_params:
        add_tag("Запити з параметрами")
    if has_like_top:
        add_tag("Фільтрація, LIKE і TOP")
    if has_import:
        add_tag("Імпорт даних")
    if len(tags) < 4:
        add_tag("Проєктування таблиць і ключів")
    tags = tags[:4]

    features: list[str] = []
    if n_tbl > 0:
        tbl_lbl = f"{n_tbl} табл."
        if d["self_join"]:
            tbl_lbl += " · самозв'язок"
        elif d["relationships"] > 0:
            tbl_lbl += f" · {uk_plural(d['relationships'], 'зв’язок', 'зв’язки', 'зв’язків')}"
        features.append(tbl_lbl)
    elif has_import:
        features.append("Проєктування з Excel/CSV")
    if n_q > 0:
        features.append(f"Запитів: {n_q}")
    elif has_params or has_group:
        features.append("Параметричні й підсумкові запити")
    if n_f > 0:
        features.append(f"Форм: {n_f}")
    elif has_forms:
        features.append("Форми / меню")
    if n_r > 0:
        features.append(f"Звітів: {n_r}")
    elif has_reports:
        features.append("Аналітичний звіт")
    if sql_f and len(features) < 4:
        features.append(", ".join(sorted(sql_f)[:2]))
    features = features[:4]

    score = 2
    reasons: list[str] = []
    if d["self_join"] or n_tbl >= 7:
        score += 2
        reasons.append(f"складна схема ({uk_plural(n_tbl, 'таблиця', 'таблиці', 'таблиць')}" + (", самозв'язок)" if d["self_join"] else ")"))
    elif "створіть таблицю" in s_low or "створіть багатотабличну" in s_low or "додаткові таблиці" in s_low:
        score += 2
        reasons.append("проєктування нормалізованої структури таблиць і зв'язків із нуля")
    else:
        reasons.append(f"схема з {n_tbl or 4} таблиць та імпорт даних")

    if n_f >= 3 and n_r >= 2:
        score += 3
        reasons.append(f"повний інтерфейс БД ({uk_plural(n_f, 'форма', 'форми', 'форм')} і {uk_plural(n_r, 'звіт', 'звіти', 'звітів')})")
    elif has_forms and has_reports:
        score += 2
        reasons.append("екранні форми інтерфейсу та аналітичні звіти")
    elif has_forms:
        score += 2
        reasons.append("екранні форми з підформою та головним меню")
    elif has_reports:
        score += 2
        if "турнір" in s_low or "rdashboard" in s_low:
            reasons.append("складний звіт-дашборд турнірної сітки плей-оф")
        else:
            reasons.append("форматований аналітичний звіт")

    if n_q >= 7 or ("UNION" in sql_f) or ("TOP %" in sql_f):
        score += 3
        reasons.append(f"{uk_plural(n_q, 'запит', 'запити', 'запитів')} із підзапитами, агрегацією, параметрами та TOP/LIKE")
    elif n_q >= 5 or (has_params and has_group) or "топ5" in s_low:
        score += 1
        reasons.append("параметричні й підсумкові запити з групуванням та фільтрацією")

    if score <= 4:
        difficulty = "Базова"
    elif score <= 6:
        difficulty = "Середня"
    else:
        difficulty = "Висока"

    difficulty_reason = sentence_case("; ".join(reasons[:3])) + "."
    return {
        "tags": tags,
        "difficulty": difficulty,
        "difficulty_score": score,
        "difficulty_reason": difficulty_reason,
        "detected_features": features,
    }


def find_round_row(archive_table: list[dict[str, Any]], matcher: dict[str, str]) -> dict[str, Any]:
    for row in archive_table:
        if all(row.get(k, "") == v for k, v in matcher.items()):
            return row
    raise KeyError(f"Round not found in data/olympiads.json: {matcher}")


def extract_links(row: dict[str, Any], spec: dict[str, Any]) -> dict[str, str | None]:
    tasks_list = row.get("tasks", [])
    sols_list = row.get("solutions", [])
    vids_list = row.get("videos", [])

    task_url = next((x["url"] for x in tasks_list if "умов" in x["label"].lower()), tasks_list[0]["url"] if tasks_list else None)
    criteria_url = next((x["url"] for x in tasks_list if "критер" in x["label"].lower()), None)

    sol_label = spec.get("solution_label")
    solution_url = None
    if sol_label:
        solution_url = next((x["url"] for x in sols_list if x["label"] == sol_label), None)
    elif sols_list:
        solution_url = next((x["url"] for x in sols_list if "автор" in x["label"].lower()), sols_list[0]["url"])

    vid_label = spec.get("video_label")
    video_url = None
    if vid_label:
        video_url = next((x["url"] for x in vids_list if x["label"] == vid_label), None)

    return {
        "task_url": task_url,
        "criteria_url": criteria_url,
        "solution_url": solution_url,
        "video_url": video_url,
    }


def build_catalog(cache_dir: Path, force_download: bool = False) -> dict[str, Any]:
    oly_data = json.loads(OLYMPIADS_JSON.read_text(encoding="utf-8"))
    archive_table = oly_data["archive_table"]

    analyzers = {
        "Excel": analyze_excel_task,
        "Word": analyze_word_task,
        "PowerPoint": analyze_powerpoint_task,
        "Access": analyze_access_task,
    }

    catalog_tasks: list[dict[str, Any]] = []
    for round_cfg in PILOT_ROUNDS:
        row = find_round_row(archive_table, round_cfg["match"])
        round_dir = cache_dir / round_cfg["slug"]
        ensure_round_downloaded(row, round_dir, force_download=force_download)

        stage_display = f"{row['stage']} етап"
        region_display = row["city"]
        note_short = row.get("note", "")

        for spec in round_cfg["tasks"]:
            app = spec["app"]
            stmt_paths = [round_dir / rel for rel in spec.get("statement_files", [])]
            stmt_text = read_statement_text(stmt_paths)
            if spec.get("statement_before") and spec["statement_before"] in stmt_text:
                stmt_text = stmt_text.split(spec["statement_before"], 1)[0]
            if spec.get("statement_after") and spec["statement_after"] in stmt_text:
                stmt_text = stmt_text.split(spec["statement_after"], 1)[1]

            analysis = analyzers[app](spec, round_dir, stmt_text)
            links = extract_links(row, spec)

            # Strict validation against controlled taxonomy
            for t in analysis["tags"]:
                assert t in TAXONOMY[app], f"Tag {t!r} not in TAXONOMY[{app!r}]"
            assert 2 <= len(analysis["tags"]) <= 4, f"Expected 2-4 tags for {spec['id']}, got {analysis['tags']}"

            catalog_tasks.append({
                "id": spec["id"],
                "app": app,
                "title": spec["title"],
                "year": row["year"],
                "stage": stage_display,
                "region": region_display,
                "round_note": note_short,
                "theme": round_cfg["theme"],
                "summary": spec["summary"],
                "tags": analysis["tags"],
                "difficulty": analysis["difficulty"],
                "difficulty_reason": analysis["difficulty_reason"],
                "detected_features": analysis["detected_features"],
                "task_url": links["task_url"],
                "criteria_url": links["criteria_url"],
                "solution_url": links["solution_url"],
                "video_url": links["video_url"],
            })

    app_counts = Counter(t["app"] for t in catalog_tasks)
    diff_counts = Counter(t["difficulty"] for t in catalog_tasks)
    years = sorted({t["year"] for t in catalog_tasks}, reverse=True)

    return {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "title": "Каталог олімпіадних задач з ІТ за темами та навичками :: it:olymp",
        "description": "Пошук і фільтрація олімпіадних завдань з Excel, Word, PowerPoint та Access за навичками, функціями, складністю й наявністю розв'язків на порталі it:olymp.",
        "hero_title": "Каталог задач за темами та навичками",
        "hero_subtitle": "Обирайте реальні олімпіадні задачі з Excel, Word, PowerPoint та Access за конкретними інструментами, рівнем складності й наявністю відеорозборів — та діліться готовою добіркою з учнями",
        "stats": {
            "total_tasks": len(catalog_tasks),
            "total_rounds": len(PILOT_ROUNDS),
            "years": years,
            "by_app": dict(app_counts),
            "by_difficulty": dict(diff_counts),
        },
        "taxonomy": TAXONOMY,
        "tasks": catalog_tasks,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Build data/tasks_catalog.json from real OIT Drive archives.")
    parser.add_argument("--cache-dir", type=Path, default=DEFAULT_CACHE_DIR, help="Cache dir for unpacked archives")
    parser.add_argument("--download", action="store_true", help="Force re-download from Drive via gdrive CLI")
    args = parser.parse_args()

    catalog = build_catalog(args.cache_dir, force_download=args.download)
    OUTPUT_JSON.write_text(json.dumps(catalog, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    st = catalog["stats"]
    print(f"Generated {OUTPUT_JSON} with {st['total_tasks']} tasks across {st['total_rounds']} rounds.")
    print("  By app:", st["by_app"])
    print("  By difficulty:", st["by_difficulty"])


if __name__ == "__main__":
    main()
