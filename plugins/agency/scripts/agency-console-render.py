#!/usr/bin/env python3
"""Render a console page from a template and the skill's core script.

  agency-console-render.py agent   --template console/agent.html --name "Ada" --out console/page.html
                                   [--console-url https://claude.ai/artifact/...]
  agency-console-render.py console --template <agency root>/console/console.html --agency "Acme"
                                   --out console/console-page.html

A template holds the look: markup and styles, which the agency or the agent may
have customized. The core script holds the wiring: sending, the doorbell, the
live list. It always comes from the plugin (console-core/, beside this script) and is put in at the
template's "<!-- console:core -->" line, so a fix to the wiring reaches every
page the next time it is rendered, whatever the template looks like.

agent    one agent's own page. --console-url is the link of the agency's
         console; with it the page's Console link works and the Left arrow goes
         back there. Prints the agent's id, which also names its row on the console.
console  the page that lists every agent in an agency.

Both print a version line (core and template fingerprints) to keep with the
published page, so it can be seen later which pages are behind.
"""
import argparse
import hashlib
import html
import json
import os
import re
import sys

CORE_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "console-core")
MARKER = "<!-- console:core -->"


def agent_id(name):
    """A short id made from the name, safe in a link and as a document id.

    Lowercase ASCII letters and digits, everything else turned into "-", then a
    short fingerprint of the exact name. The readable part alone is not unique:
    "Ada Ops" and "Ada-Ops" both give "ada-ops", and a name that is not plain
    ASCII can lose every character. The id names the agent's row on the
    console, so two agents sharing one would overwrite each other there.
    """
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    tail = hashlib.sha256(name.encode("utf-8")).hexdigest()[:6]
    return f"{slug}-{tail}" if slug else f"agent-{tail}"


def fingerprint(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:8]


def build(template_path, core_name, config_name, config, values, out):
    if not os.path.isfile(template_path):
        sys.exit(f"render: no template at {template_path}")
    template = open(template_path, encoding="utf-8").read()
    core = open(os.path.join(CORE_DIR, core_name), encoding="utf-8").read()
    if template.count(MARKER) != 1:
        sys.exit(f"render: {template_path} must contain the line {MARKER} exactly once; "
                 "that is where the skill's script goes")
    if "</script" in core.lower():
        sys.exit(f"render: {core_name} contains a closing script tag")
    versions = {"core": fingerprint(core), "template": fingerprint(template)}
    config = dict(config, **versions)
    # json.dumps gives a safe JS value; "<" is escaped so a name cannot close the script tag.
    config_js = json.dumps(config, ensure_ascii=False).replace("<", "\\u003c")
    page = template
    for key, value in values.items():
        page = page.replace(key, value)
    page = page.replace(MARKER, f"<script>window.{config_name} = {config_js};</script>\n<script>\n{core}</script>")
    out = os.path.abspath(out)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(page)
    return out, len(page), versions


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="what", required=True)
    agent = sub.add_parser("agent")
    agent.add_argument("--template", required=True)
    agent.add_argument("--name", required=True)
    agent.add_argument("--out", required=True)
    agent.add_argument("--console-url", default="")
    console = sub.add_parser("console")
    console.add_argument("--template", required=True)
    console.add_argument("--agency", required=True)
    console.add_argument("--out", required=True)
    args = ap.parse_args()

    if os.path.abspath(args.template) == os.path.abspath(args.out):
        sys.exit("render: --out must not be the template itself")

    if args.what == "agent":
        name = args.name.strip()
        if not name:
            sys.exit("render: --name is empty")
        url = args.console_url.strip()
        if url and not url.startswith("https://"):
            sys.exit("render: --console-url must start with https://")
        aid = agent_id(name)
        # The link names this agent (#agent-<id>), so the console selects it on arrival.
        href = html.escape(url + "#agent-" + aid, quote=True) if url else ""
        out, size, v = build(args.template, "agent.js", "CONSOLE_AGENT", {"name": name, "id": aid},
                             {"__NAME_HTML__": html.escape(name), "__CONSOLE_HREF__": href}, args.out)
        print(f'wrote {out} ({size} characters): page for "{name}"' + (", with a Console link" if url else ""))
        print(f"agent id: {aid}")
    else:
        agency = args.agency.strip()
        if not agency:
            sys.exit("render: --agency is empty")
        out, size, v = build(args.template, "console.js", "CONSOLE", {"agency": agency},
                             {"__AGENCY_HTML__": html.escape(agency)}, args.out)
        print(f'wrote {out} ({size} characters): console for "{agency}"')
    print(f'version: core {v["core"]}, template {v["template"]}')


if __name__ == "__main__":
    main()
