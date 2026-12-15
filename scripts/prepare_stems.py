# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Build manifests for your own multi-stem corpus.

Expected layout under `data_root` (env.yaml): one directory per song, one audio file per stem,
named after its slot (several files of one slot: `<slot>_<anything>`), e.g.

    song_001/vocals.wav  song_001/drums.wav  song_001/e_guitar_lead.flac  song_001/e_guitar_rhythm.flac

    python scripts/prepare_stems.py [--splits splits.csv] [--val-fraction 0.05] [--test-fraction 0.05]

`--splits` is a CSV with `song,split` columns (split in train / val / test); without it songs are
split at random. Audible regions are found with an energy gate. Files whose name does not start
with a slot name are reported and skipped.
"""
import argparse
import csv
import random
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import soundfile as sf

from deformer.config import load_env
from deformer.data import Stem, Track, audible_regions, write_manifest
from deformer.model import SLOT_NAMES

AUDIO = {".wav", ".flac", ".aiff", ".aif", ".ogg"}


def slot_of(name: str) -> str:
    """Slot named by a file stem (`e_guitar_lead` -> `e_guitar`), or '' if none matches."""
    for slot in sorted(SLOT_NAMES, key=len, reverse=True):          # longest first: e_guitar before e
        if name == slot or name.startswith(slot + "_"):
            return slot
    return ""


def describe(job: tuple) -> tuple:
    """(song, [Stem], skipped files) for one song directory."""
    root, song = job
    stems, skipped = [], []
    for path in sorted((root / song).iterdir()):
        if path.suffix.lower() not in AUDIO:
            continue
        slot = slot_of(path.stem)
        if not slot:
            skipped.append(str(path.relative_to(root)))
            continue
        info = sf.info(str(path))
        regions = audible_regions(str(path))
        if regions:
            stems.append(Stem(slot, str(path.relative_to(root)), info.samplerate, info.channels,
                              info.duration, regions))
    return song, stems, skipped


def assign_splits(songs: list, splits_csv: Path, val_fraction: float, test_fraction: float) -> dict:
    """song -> split, from the CSV when given, else at random (seeded)."""
    if splits_csv:
        with open(splits_csv) as f:
            return {row["song"]: row["split"] for row in csv.DictReader(f)}
    order = random.Random(0).sample(songs, len(songs))
    n_val, n_test = int(len(songs) * val_fraction), int(len(songs) * test_fraction)
    return {s: "test" if i < n_test else "val" if i < n_test + n_val else "train" for i, s in enumerate(order)}


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--root", type=Path, default=None, help="corpus root (default: data_root in env.yaml)")
    p.add_argument("--out", type=Path, default=None, help="manifest directory (default: manifest_dir in env.yaml)")
    p.add_argument("--splits", type=Path, default=None)
    p.add_argument("--val-fraction", type=float, default=0.05)
    p.add_argument("--test-fraction", type=float, default=0.05)
    p.add_argument("--workers", type=int, default=8)
    args = p.parse_args()
    # Paths come from the command line, else from env.yaml.
    env = load_env()
    root, out = args.root or env.get("data_root"), args.out or env.get("manifest_dir")
    if not root or not out:
        p.error("set data_root and manifest_dir in env.yaml (pixi run setup) or pass --root / --out")
    # Every sub-directory of the root is a song; assign each to train / val / test.
    root = Path(root)
    songs = sorted(d.name for d in root.iterdir() if d.is_dir())
    split_of = assign_splits(songs, args.splits, args.val_fraction, args.test_fraction)
    # Describe every song's stems (slot from the file name, audio info, audible regions) in parallel.
    splits, skipped = defaultdict(list), []
    with ProcessPoolExecutor(args.workers) as pool:
        for song, stems, bad in pool.map(describe, [(root, s) for s in songs if s in split_of]):
            skipped += bad
            if stems:
                splits[split_of[song]].append(Track(song, split_of[song], True, stems))
    # One manifest per split.
    for split, tracks in sorted(splits.items()):
        write_manifest(tracks, Path(out) / f"stems_{split}.jsonl")
        print(f"{split}: {len(tracks)} songs, {sum(len(t.stems) for t in tracks)} stems")
    if skipped:
        print(f"skipped {len(skipped)} files not named after a slot, e.g. {skipped[:3]}")


if __name__ == "__main__":
    main()
