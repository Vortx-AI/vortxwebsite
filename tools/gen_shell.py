#!/usr/bin/env python3
"""Write the one header and the one footer into every page of vortx.ai, so they cannot drift.

Each page carries the shell between marker comments:
    <!-- shell:header --> ... <!-- /shell:header -->
    <!-- shell:footer --> ... <!-- /shell:footer -->
A page that still has an old header or footer (vx-top, vx-foot, top, foot) gets the markers on its
first run. The head of every page also loads /shell.css and the shell's fonts. The current page's nav
link is marked aria-current="page". Styles live in /shell.css under sh-* names, so no page stylesheet
can move the shell.

    python3 tools/gen_shell.py          # rewrite every page in place
    python3 tools/gen_shell.py --check  # exit 1 if any page differs from what this script writes
"""

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = {"research/rlvr/index.html", "log/index.html"}  # a forward and a raw log view: no shell

NAV = [("Story", "/#story"), ("Ladder", "/#ladder"), ("RLVR", "/lab/"), ("Press", "/press/")]
CTA = ("Office hours", "/#build")
FOOT = [
    ("Read", [("RLVR", "/lab/"), ("Whitepaper", "https://doi.org/10.5281/zenodo.20706893"),
              ("Poster", "/research/emem-poster-bifold-esa-2026-10-19.pdf"), ("Press", "/press/"), ("Trust", "/trust/")]),
    ("Products", [("emem", "https://emem.dev"), ("geo.qa", "https://geo.qa"), ("eudr.dev", "https://eudr.dev"),
                  ("propcheck.dev", None)]),  # None: not live yet, shown as text
    ("Build", [("GitHub", "https://github.com/Vortx-AI/emem"), ("Protocol", "https://emem.dev/docs/protocol.html"), ("MCP server", "https://emem.dev/mcp"),
               ("Verify a receipt", "https://emem.dev/verify"), ("llms.txt", "/llms.txt"), ("agents.md", "/agents.md")]),
    # operational: this column stays exactly as it is
    ("Reach", [("Office hours", "/#build"), ("avijeet@vortx.ai", "mailto:avijeet@vortx.ai"), ("Contact", "/contact.html"),
               ("Terms", "/terms.html"), ("Privacy", "/privacy.html"), ("Refunds", "/refund.html"), ("Shipping", "/shipping.html")]),
]
TAGLINE = "AI that proves its answers against reality."
LINKEDIN = "https://www.linkedin.com/company/vortxai/"
FONTS = '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">'
SHELL_CSS = '<link rel="stylesheet" href="/shell.css">'
MARK = ('<picture><source srcset="/assets/vortx-logo.png" media="(prefers-reduced-motion: reduce)">'
        '<img src="/assets/vortx-mark.webp" alt="" width="28" height="28"{lazy}></picture>')


def pages():
    out = []
    for p in sorted(ROOT.rglob("*.html")):
        rel = p.relative_to(ROOT).as_posix()
        if rel.split("/")[0] in ("vendor", "tools", "node_modules") or rel in SKIP:
            continue
        if 'http-equiv="refresh"' in p.read_text(encoding="utf-8")[:2000]:
            continue  # a forward to another page carries no shell
        out.append(rel)
    return out


def url_of(rel):
    return "/" if rel == "index.html" else "/" + (rel[:-len("index.html")] if rel.endswith("index.html") else rel)


def header(rel):
    here = url_of(rel)
    links = "".join(f'<a href="{h}"{" aria-current=\"page\"" if h == here else ""}>{t}</a>' for t, h in NAV)
    return ("<!-- shell:header -->\n"
            '  <header class="sh-top">\n'
            '    <div class="sh-wrap sh-top-in">\n'
            f'      <a class="sh-brand" href="/" aria-label="Vortx AI home">{MARK.format(lazy="")}<span>vortx<b>.ai</b></span></a>\n'
            '      <button class="sh-menu" type="button" aria-expanded="false" aria-controls="nav" data-menu data-nav-toggle>Menu</button>\n'
            f'      <nav id="nav" class="sh-nav" aria-label="Main" data-nav>{links}<a class="sh-cta" href="{CTA[1]}">{CTA[0]}</a></nav>\n'
            '    </div>\n'
            '  </header>\n'
            "  <!-- /shell:header -->")


def footer(rel):
    cols = "".join(
        f'\n        <div class="sh-col"><p class="sh-h">{name}</p>' + "".join(f'<a href="{h}">{t}</a>' if h else f'<span class="sh-soon">{t}<small>in development</small></span>' for t, h in items) + "</div>"
        for name, items in FOOT)
    return ("<!-- shell:footer -->\n"
            '  <footer class="sh-foot">\n'
            '    <div class="sh-wrap">\n'
            '      <div class="sh-cols">\n'
            '        <div class="sh-brandcol">'
            f'<a class="sh-brand" href="/" aria-label="Vortx AI home">{MARK.format(lazy=" loading=\"lazy\"")}<span>vortx<b>.ai</b></span></a>'
            f'<p class="sh-tag">{TAGLINE}</p><p class="sh-follow"><a href="{LINKEDIN}" rel="noopener">LinkedIn</a></p></div>'
            f"{cols}\n"
            "      </div>\n"
            '      <p class="sh-release" data-release hidden>Every file on this site is hashed in its manifest, release <a href="/.well-known/site-manifest.json"><code></code></a>.</p>\n'
            '      <div class="sh-base"><span>© 2026 Vortx AI Private Limited</span><span>CIN U72200JH2024PTC023101</span><span>Bengaluru, India</span></div>\n'
            "    </div>\n"
            "  </footer>\n"
            "  <!-- /shell:footer -->")


def swap(s, kind, block):
    marked = re.compile(rf"<!-- shell:{kind} -->.*?<!-- /shell:{kind} -->", re.S)
    if marked.search(s):
        return marked.sub(lambda m: block, s, count=1)
    tag = "header" if kind == "header" else "footer"
    old = re.compile(rf'<{tag} class="(?:vx-top|top|vx-foot|foot)"[^>]*>.*?</{tag}>', re.S)
    if not old.search(s):
        raise SystemExit(f"no {kind} to replace")
    return old.sub(lambda m: block, s, count=1)


def head(s):
    h_end = s.index("</head>")
    h = s[:h_end]
    if SHELL_CSS not in h:
        links = list(re.finditer(r'<link rel="stylesheet" href="[^"]+">', h))
        at = links[-1].end() if links else h_end
        s = s[:at] + "\n  " + SHELL_CSS + s[at:]
        h_end = s.index("</head>")
        h = s[:h_end]
    if "family=Inter" not in h:
        at = h.index(SHELL_CSS)
        s = s[:at] + FONTS + "\n  " + s[at:]
    return s


def render(rel, s):
    s = head(s)
    s = swap(s, "header", header(rel))
    s = swap(s, "footer", footer(rel))
    return s


def main():
    check = "--check" in sys.argv
    bad = []
    for rel in pages():
        p = ROOT / rel
        s = p.read_text(encoding="utf-8")
        try:
            out = render(rel, s)
        except SystemExit as e:
            bad.append(f"{rel}: {e}")
            continue
        if out != s:
            if check:
                bad.append(f"{rel}: header, footer or head differs from tools/gen_shell.py")
            else:
                p.write_text(out, encoding="utf-8")
    if bad:
        print("\n".join(bad))
        sys.exit(1)
    print(f"shell: {len(pages())} pages share one header and one footer")


if __name__ == "__main__":
    main()
