#!/usr/bin/env python3
# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Check (or add, with --fix) the copyright header at the top of every source file.

    python tools/check_headers.py          # exit status 1 if a file lacks the header
    python tools/check_headers.py --fix    # insert the header where it is missing

Source files are the tracked .py, .sh, .sbatch, .toml, .yaml, .yml and .cff files; the header goes
after a shebang line if there is one.
"""
from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

HEADER = [
    "# Copyright (c) Meta Platforms, Inc. and affiliates.",
    "# All rights reserved.",
    "#",
    "# This source code is licensed under the license found in the",
    "# LICENSE file in the root directory of this source tree.",
]
SUFFIXES = {".py", ".sh", ".sbatch", ".toml", ".yaml", ".yml", ".cff"}
ROOT = Path(__file__).resolve().parent.parent


def source_files() -> list:
    """Tracked files with a source suffix (falls back to a directory walk outside git)."""
    try:
        names = subprocess.run(["git", "ls-files"], cwd=ROOT, check=True, capture_output=True,
                               text=True).stdout.split()
        paths = [ROOT / n for n in names]
    except (OSError, subprocess.CalledProcessError):
        paths = [p for p in ROOT.rglob("*") if not {".git", ".pixi"} & set(p.parts)]
    return sorted(p for p in paths if p.is_file() and p.suffix in SUFFIXES)


def has_header(lines: list) -> bool:
    """Whether the header starts on the first line (or right after a shebang)."""
    start = 1 if lines and lines[0].startswith("#!") else 0
    return lines[start:start + len(HEADER)] == HEADER


def add_header(path: Path) -> None:
    """Insert the header after any shebang."""
    lines = path.read_text().splitlines()
    start = 1 if lines and lines[0].startswith("#!") else 0
    path.write_text("\n".join(lines[:start] + HEADER + lines[start:]) + "\n")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--fix", action="store_true", help="add the header where it is missing")
    args = p.parse_args()
    missing = [f for f in source_files() if not has_header(f.read_text().splitlines())]
    for path in missing:
        if args.fix:
            add_header(path)
        print(f"{'added header to' if args.fix else 'missing header:'} {path.relative_to(ROOT)}")
    print(f"[check_headers] {len(missing)} file(s) without the header")
    return 0 if args.fix or not missing else 1


if __name__ == "__main__":
    sys.exit(main())
