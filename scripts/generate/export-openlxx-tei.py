#!/usr/bin/env python3
"""
Export CC0-1.0 Swete Greek transcriptions from Open LXX (gsb.sqlite) into
TEI XML files compatible with src/io/lxx.ts for works missing from the pinned
First1KGreek text group:
  - 030 Ecclesiastes (eccl)       -> public/lxx/tlg0527.tlg030.openlxx-grc1.xml
  - tobit-s Tobit (Sinaiticus)    -> public/lxx/tlg0527.tobit-s.openlxx-grc1.xml
"""
import hashlib
import sqlite3
from pathlib import Path
from xml.sax.saxutils import escape

REPO_ROOT = Path(__file__).resolve().parents[2]
SQLITE_GZ = REPO_ROOT / '.generate-cache/openlxx/gsb.sqlite.gz'
SQLITE_DB = REPO_ROOT / '.generate-cache/openlxx/gsb.sqlite'
OUT_DIR = REPO_ROOT / 'public/lxx'

EXPORTS = [
    ('eccl', 'tlg0527.tlg030.openlxx-grc1.xml', 'Ecclesiastes (Swete, via Open LXX CC0)'),
    ('tob-s', 'tlg0527.tobit-s.openlxx-grc1.xml', 'Tobit (Sinaiticus, Swete, via Open LXX CC0)'),
]


def main():
    sha256 = hashlib.sha256(SQLITE_GZ.read_bytes()).hexdigest() if SQLITE_GZ.exists() else 'unknown'
    conn = sqlite3.connect(SQLITE_DB)
    cur = conn.cursor()
    updated = dict(cur.execute('SELECT key, value FROM meta WHERE key="updated"').fetchall()).get('updated', 'unknown')
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for book_id, filename, title in EXPORTS:
        rows = cur.execute('''
            SELECT chapter, verse, swete_ref, COALESCE(printed, greek)
            FROM verses
            WHERE book = ? AND COALESCE(printed, greek) != ''
            ORDER BY id
        ''', (book_id,)).fetchall()

        chapters = []
        by_ch = {}
        for ch, v, sw_ref, text in rows:
            ch_label = str(ch)
            v_label = str(v)
            if sw_ref and ':' in sw_ref:
                s_ch, s_v = sw_ref.split(':', 1)
                if s_ch.isdigit():
                    ch_label = s_ch
                if s_v and s_v[0].isdigit():
                    v_label = s_v
            if ch_label not in by_ch:
                by_ch[ch_label] = []
                chapters.append(ch_label)
            by_ch[ch_label].append((v_label, text.strip()))

        lines = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<TEI xmlns="http://www.tei-c.org/ns/1.0">',
            '  <teiHeader>',
            '    <fileDesc>',
            f'      <titleStmt><title>{escape(title)}</title></titleStmt>',
            f'      <publicationStmt><p>CC0-1.0 from Open LXX gsb.sqlite (updated {escape(updated)}, sha256 {sha256})</p></publicationStmt>',
            '      <sourceDesc><p>Henry Barclay Swete, The Old Testament in Greek according to the Septuagint</p></sourceDesc>',
            '    </fileDesc>',
            '  </teiHeader>',
            '  <text><body><div type="edition" xml:lang="grc">',
        ]
        total_verses = 0
        for ch_label in chapters:
            lines.append(f'    <div type="textpart" subtype="chapter" n="{escape(ch_label)}">')
            for v_label, text in by_ch[ch_label]:
                lines.append(f'      <div type="textpart" subtype="verse" n="{escape(v_label)}"><p>{escape(text)}</p></div>')
                total_verses += 1
            lines.append('    </div>')
        lines.append('  </div></body></text>')
        lines.append('</TEI>')

        out_path = OUT_DIR / filename
        out_path.write_text('\n'.join(lines) + '\n', 'utf8')
        print(f'Exported {out_path.name}: {len(chapters)} chapters, {total_verses} verses ({out_path.stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
