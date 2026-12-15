# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Prepare MoisesDB (https://music.ai/research/) for training and evaluation, from the downloaded file.

    python scripts/prepare_moisesdb.py /downloads/moisesdb.zip          # or an already extracted directory

Unpacks the archive next to itself (skipped when already unpacked), writes
moisesdb_{train,val,test}.jsonl to `manifest_dir` and records the extracted root as
`moisesdb_root` in env.yaml. Each stem file goes to one of the 12 slots by
assets/moisesdb/moisesdb_k12_map.csv; the 32 songs of the bundled test windows
(assets/moisesdb/moisesdb_test_windows.json) form the test split and `--val-fraction` of the
others the validation split.
"""
import argparse
import csv
import json
import random
import re
import shutil
import tarfile
import zipfile
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import soundfile as sf

from deformer.config import ASSETS_DIR, CONFIG_DIR, env_path, load_env
from deformer.data import Stem, Track, audible_regions, write_manifest

MAP = ASSETS_DIR / "moisesdb" / "moisesdb_k12_map.csv"
TEST_WINDOWS = ASSETS_DIR / "moisesdb" / "moisesdb_test_windows.json"


def unpack(archive: Path) -> Path:
    """Extract a .zip / .tar(.gz) next to itself (once) and return the extraction directory."""
    target = archive.parent / re.sub(r"(\.tar)?\.(zip|tar|gz|tgz|bz2|xz)$", "", archive.name)
    if (target / ".unpacked").exists():
        return target
    print(f"unpacking {archive} -> {target}")
    if zipfile.is_zipfile(archive):
        with zipfile.ZipFile(archive) as z:
            z.extractall(target)
    else:
        with tarfile.open(archive) as t:
            t.extractall(target, filter="data")
    (target / ".unpacked").touch()
    return target


def find_root(path: Path) -> Path:
    """The directory whose sub-directories are MoisesDB songs (each holds a data.json), up to 3 levels down."""
    level = [path]
    for _ in range(4):
        for candidate in level:
            if sum(1 for d in candidate.iterdir() if (d / "data.json").exists()) >= 10:
                return candidate
        level = [d for c in level for d in sorted(c.iterdir()) if d.is_dir() and not d.name.startswith(".")]
    raise FileNotFoundError(f"no MoisesDB songs (folders with data.json) under {path}")


def song_stems(root: Path) -> dict:
    """uuid -> [(slot, relative path)] for every mapped stem file present under root."""
    songs = defaultdict(list)
    with open(MAP) as f:
        for row in csv.DictReader(f):
            rel = f"{row['uuid']}/{row['stem_dir']}/{row['track_id']}.wav"
            if (root / rel).exists():
                songs[row["uuid"]].append((row["slot"], rel))
    return songs


def describe(job: tuple) -> tuple:
    """(uuid, [Stem]) for one song: file info and audible regions of each stem."""
    root, uuid, files = job
    stems = []
    for slot, rel in files:
        info = sf.info(str(root / rel))
        regions = audible_regions(str(root / rel))
        if regions:
            stems.append(Stem(slot, rel, info.samplerate, info.channels, info.duration, regions))
    return uuid, stems


def record_root(root: Path) -> None:
    """Set `moisesdb_root` in env.yaml (created from the example if needed), keeping its comments."""
    path = env_path()
    if not path.exists():
        shutil.copy(CONFIG_DIR / "env.example.yaml", path)
    text = path.read_text()
    line = f"moisesdb_root: {root}"
    text = re.sub(r"(?m)^moisesdb_root:[^\n#]*", line + "  ", text) if "moisesdb_root:" in text else text + line + "\n"
    path.write_text(text)
    print(f"{path}: moisesdb_root = {root}")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("source", type=Path, help="downloaded MoisesDB archive, or its extracted directory")
    p.add_argument("--out", type=Path, default=None, help="manifest directory (default: manifest_dir in env.yaml)")
    p.add_argument("--val-fraction", type=float, default=0.05)
    p.add_argument("--workers", type=int, default=8)
    args = p.parse_args()
    out = args.out or load_env().get("manifest_dir")
    if not out:
        p.error("set manifest_dir in env.yaml (pixi run setup) or pass --out")
    # Unpack the download if needed and find the folder that holds the songs.
    root = find_root(unpack(args.source) if args.source.is_file() else args.source).resolve()
    # Splits: the songs of the bundled test windows are the test split; a seeded random
    # `val_fraction` of the others is the validation split; the rest is train.
    test = {item["track"] for item in json.loads(TEST_WINDOWS.read_text())["items"]}
    songs = song_stems(root)                                       # uuid -> [(slot, path)] via the slot map
    rest = sorted(set(songs) - test)
    val = set(random.Random(0).sample(rest, int(len(rest) * args.val_fraction)))
    # Read every stem's audio info and audible regions in parallel (the slow part).
    splits = defaultdict(list)
    with ProcessPoolExecutor(args.workers) as pool:
        for uuid, stems in pool.map(describe, [(root, u, f) for u, f in sorted(songs.items())]):
            split = "test" if uuid in test else "val" if uuid in val else "train"
            if stems:
                splits[split].append(Track(uuid, split, True, stems))
    # One manifest per split, then point env.yaml at the data.
    for split, tracks in sorted(splits.items()):
        write_manifest(tracks, Path(out) / f"moisesdb_{split}.jsonl")
        print(f"{split}: {len(tracks)} songs, {sum(len(t.stems) for t in tracks)} stems")
    record_root(root)


if __name__ == "__main__":
    main()
