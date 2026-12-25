#!/usr/bin/env python3
"""Build the offline full-text search index from the rendered notes page.

The synonym/query lexicon stays in search-lexicon.json (data, never rendered).
Only this generated index is loaded by the browser; there is no server.
"""

from __future__ import annotations

import json
import re
from copy import deepcopy
from pathlib import Path

from lxml import html


ROOT = Path(__file__).resolve().parent.parent
NOTES = ROOT / "notes.html"
INDEX = ROOT / "index.html"
LEXICON = ROOT / "scripts" / "search-lexicon.json"
OUTPUT = ROOT / "search-index.js"

BLOCKS = {
    "address", "article", "aside", "blockquote", "br", "caption", "dd", "details",
    "div", "dl", "dt", "figcaption", "figure", "footer", "h1", "h2", "h3", "h4",
    "h5", "h6", "header", "hr", "li", "main", "nav", "ol", "p", "pre", "section",
    "summary", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "ul",
}
DECORATIVE_XPATH = ".//*[self::button or self::svg or contains(@class, 'copy-button') or contains(@class, 'code-lang') or contains(@class, 'sr-only')]"


def squash(value: str) -> str:
    return " ".join(value.split())


def readable_text(node) -> str:
    """Keep inline runs together, but separate block-level pieces (especially table cells)."""
    clone = deepcopy(node)

    def walk(el, pieces):
        tag = el.tag if isinstance(el.tag, str) else ""
        if tag in {"button", "svg"}:
            return
        classes = f" {el.get('class', '')} "
        if any(marker in classes for marker in (" copy-button ", " code-lang ", " sr-only ")):
            return
        is_block = tag in BLOCKS
        if is_block:
            pieces.append("\n")
        if el.text:
            pieces.append(el.text)
        for child in el:
            walk(child, pieces)
            if child.tail:
                pieces.append(child.tail)
        if any(marker in classes for marker in (" chapter-index ", " part-no ")):
            pieces.append(" ")
        if is_block:
            pieces.append("\n")

    pieces: list[str] = []
    walk(clone, pieces)
    return squash("".join(pieces).replace("\u200b", ""))


def class_text(node, cls: str) -> str:
    found = node.xpath(f".//*[contains(concat(' ', normalize-space(@class), ' '), ' {cls} ')]")
    return readable_text(found[0]) if found else ""


def main() -> None:
    tree = html.parse(str(NOTES))
    root = tree.getroot()
    docs = []
    chapters = root.xpath("//section[contains(concat(' ', normalize-space(@class), ' '), ' note-chapter ')]")

    for chapter in chapters:
        heading = chapter.xpath("./h2")[0]
        chapter_id = heading.get("id") or chapter.get("id")
        chapter_title = class_text(heading, "chapter-title") or readable_text(heading)
        chapter_no = class_text(heading, "chapter-index")
        chapter_context = f"{chapter_no} {chapter_title}".strip()
        intro = []
        parts = []
        active = None
        last_part_no = ""
        for child in chapter:
            if child.tag == "h2":
                continue
            if child.tag == "h3" and child.get("id", "").startswith("part-"):
                active = {"heading": child, "body": []}
                parts.append(active)
            elif active is None:
                intro.append(readable_text(child))
            else:
                active["body"].append(readable_text(child))

        # Match the reader's character counts, including code and table contents.
        content = deepcopy(chapter)
        for node in content.xpath(".//button | .//*[@class='code-head' or @class='chapter-index' or @class='part-no']"):
            node.drop_tree()
        characters = len(re.sub(r"\s", "", content.text_content()))
        all_text = " ".join([readable_text(chapter)]).strip()
        docs.append(
            {
                "id": chapter_id,
                "type": "chapter",
                "characters": characters,
                "no": chapter_no,
                "title": chapter_title,
                "context": "章节总览",
                "body": all_text,
            }
        )
        for part in parts:
            h3 = part["heading"]
            full_heading = readable_text(h3)
            name_node = h3.xpath("./*[contains(concat(' ', normalize-space(@class), ' '), ' part-name ')]")
            no_node = h3.xpath("./*[contains(concat(' ', normalize-space(@class), ' '), ' part-no ')]")
            if name_node:
                title = readable_text(name_node[0])
            else:
                title = full_heading
            if no_node:
                no = readable_text(no_node[0])
            else:
                match = re.match(r"^\s*(\d+(?:\.\d+)+)", full_heading)
                if match:
                    no = match.group(1)
                elif "." in last_part_no:
                    major, minor = last_part_no.rsplit(".", 1)
                    no = f"{major}.{int(minor) + 1}"
                else:
                    no = ""
            last_part_no = no
            body = " ".join([full_heading, *part["body"]]).strip()
            docs.append(
                {
                    "id": h3.get("id"),
                    "type": "part",
                    "parent": chapter_id,
                    "no": no,
                    "title": title,
                    "context": chapter_context,
                    "body": body,
                }
            )

    caution = root.xpath("//aside[contains(concat(' ', normalize-space(@class), ' '), ' caution-ribbon ')]")
    if caution:
        docs.append(
            {
                "id": "note-content",
                "type": "note",
                "no": "TIP",
                "title": "使用提醒",
                "context": "笔记正文开头",
                "body": readable_text(caution[0]),
            }
        )

    audit = root.xpath("//*[@id='audit']")
    if audit:
        docs.append(
            {
                "id": "audit",
                "type": "note",
                "no": "REV",
                "title": "校对与时效",
                "context": "文末附录",
                "body": readable_text(audit[0]),
            }
        )

    index_root = html.parse(str(INDEX)).getroot()
    support = index_root.xpath("//*[@id='support-dialog']")
    if support:
        docs.append(
            {
                "id": "support",
                "type": "support",
                "no": "GIVE",
                "title": "给提到的工具项目捐款",
                "context": "上游工具 · 官方支持入口",
                "body": readable_text(support[0]),
            }
        )
    for page_id, title, context in (
        ("overview", "站点与适用范围", "主页概要"),
        ("scope", "风险边界：可以预防与无法解决", "主页边界"),
    ):
        page_node = index_root.xpath(f"//*[@id='{page_id}']")
        if page_node:
            docs.append(
                {
                    "id": page_id,
                    "type": "site",
                    "no": "HOME",
                    "title": title,
                    "context": context,
                    "body": readable_text(page_node[0]),
                }
            )

    lexicon = json.loads(LEXICON.read_text(encoding="utf-8"))
    payload = {
        "version": 2,
        "updated": "2026-12-19",
        "docs": docs,
        "lexicon": lexicon,
    }
    OUTPUT.write_text(
        "/* Generated from notes.html and scripts/search-lexicon.json. */\n"
        "window.PRIVACY_SEARCH_DATA = "
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
        newline="\n",
    )
    ids = [doc["id"] for doc in docs]
    assert len(ids) == len(set(ids)), "duplicate search document ids"
    for doc in docs:
        assert root.xpath(f"//*[@id='{doc['id']}']") or index_root.xpath(f"//*[@id='{doc['id']}']") or doc["id"] in {"note-content", "support"}
        assert doc["body"] and doc["title"]
    missing_no = [doc["id"] for doc in docs if doc["type"] == "part" and not doc["no"]]
    chapter_ids = {doc["id"] for doc in docs if doc["type"] == "chapter"}
    assert all(doc.get("parent") in chapter_ids for doc in docs if doc["type"] == "part"), "part missing chapter parent"
    print(f"indexed {len(docs)} documents: {sum(d['type']=='chapter' for d in docs)} chapters, "
          f"{sum(d['type']=='part' for d in docs)} parts, {sum(d['type']=='note' for d in docs)} notes, "
          f"{sum(d['type']=='support' for d in docs)} support entries, "
          f"{sum(d['type']=='site' for d in docs)} site entries")
    print(f"body characters: {sum(len(d['body']) for d in docs)}; missing part numbers: {missing_no}")
    print(f"lexicon: {len(lexicon['groups'])} groups / {len(lexicon['intents'])} intents")
    print(f"wrote {OUTPUT.name}: {OUTPUT.stat().st_size} bytes")


if __name__ == "__main__":
    main()
