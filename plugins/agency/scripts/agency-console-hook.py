#!/usr/bin/env python3
"""Add the hook the console needs to one session's settings file.

  agency-console-hook.py <path to .claude/settings.json>

Run by the person, not by an agent. It adds one PreToolUse hook whose matcher is
"Artifact" and whose command does nothing. Its presence, when the session
starts, keeps the session on the built-in Artifact tools, which is what lets a
message sent from the agent's console page reach the session.

Everything else in the file is kept. If the file exists, a copy is saved next to
it first. Running it twice changes nothing the second time.
"""
import json
import os
import shutil
import sys
import time

HOOK = {"matcher": "Artifact", "hooks": [{"type": "command", "command": "true"}]}


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    path = os.path.abspath(os.path.expanduser(sys.argv[1]))
    if os.path.basename(path) != "settings.json" or os.path.basename(os.path.dirname(path)) != ".claude":
        sys.exit("agency-console-hook: the path must end in .claude/settings.json")

    settings = {}
    if os.path.exists(path):
        try:
            with open(path, encoding="utf-8") as f:
                settings = json.load(f)
        except ValueError as e:
            sys.exit(f"agency-console-hook: {path} is not valid JSON ({e}); nothing was changed")
        if not isinstance(settings, dict):
            sys.exit(f"agency-console-hook: {path} does not hold a JSON object; nothing was changed")

    hooks = settings.setdefault("hooks", {})
    if not isinstance(hooks, dict):
        sys.exit('agency-console-hook: "hooks" in that file is not an object; nothing was changed')
    pre = hooks.setdefault("PreToolUse", [])
    if not isinstance(pre, list):
        sys.exit('agency-console-hook: "hooks.PreToolUse" in that file is not a list; nothing was changed')

    if any(isinstance(h, dict) and h.get("matcher") == "Artifact" for h in pre):
        print(f"already there: {path} has a PreToolUse hook for Artifact. Nothing changed.")
        return

    if os.path.exists(path):
        backup = f"{path}.bak-{time.strftime('%Y%m%d-%H%M%S')}"
        shutil.copy2(path, backup)
        print(f"saved a copy of the old file as {backup}")
    else:
        os.makedirs(os.path.dirname(path), exist_ok=True)

    pre.append(HOOK)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(settings, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"added the Artifact hook to {path}. Restart that session for it to take effect.")


if __name__ == "__main__":
    main()
