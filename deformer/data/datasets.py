# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Datasets: on-the-fly training mixtures and fixed evaluation windows.

`MixtureDataset` builds each example from one *anchor* stem:
  1. pick an anchor uniformly over the stems of aligned tracks;
  2. pick an instant uniformly over its audible time, then a window containing it;
  3. add every other stem of the track that is audible in that window, at the same offset;
  4. with prob. `p_complement`, top up a random number of the missing slots with
     stems from other tracks (each cropped at its own audible region);
  5. sum the stems per slot -> targets [K, C, L], mixture = sum of targets.
Augmentations (train only): time stretch of the whole example and zeroing of its tail.

Every example is a pure function of (seed, index); the training sampler hands out
ever-increasing indices, so runs are reproducible and resuming does not replay examples.
"""
from __future__ import annotations

import dataclasses
import json
import random
import typing as tp
import warnings
from pathlib import Path

import torch
from torch.utils.data import Dataset

from .audio import read_segment, silence_tail, time_stretch
from .manifest import Stem, read_manifest

SEED_STRIDE = 1_000_000_007      # a large prime: example seeds are seed * SEED_STRIDE + index


@dataclasses.dataclass
class AugmentConfig:
    """Training augmentations (all off for validation)."""

    p_complement: float = 0.1
    p_time_stretch: float = 0.25
    stretch_ranges: tp.List[tp.List[float]] = dataclasses.field(default_factory=lambda: [[0.8, 0.9], [1.1, 1.2]])
    p_tail_silence: float = 0.1
    tail_silence_range: tp.List[float] = dataclasses.field(default_factory=lambda: [0.05, 0.5])


def _sample_window(stem: Stem, length: float, rng: random.Random) -> float:
    """Start time of a `length`-second window containing a uniformly drawn audible instant of `stem`."""
    t = rng.uniform(0, stem.active_duration)
    for s, e in stem.regions:
        if t <= e - s:
            t += s
            break
        t -= e - s
    lo, hi = max(0.0, t - length), min(t, max(0.0, stem.duration - length))
    return rng.uniform(lo, hi) if hi > lo else max(0.0, min(t, stem.duration - length))


class MixtureDataset(Dataset):
    """Random training/validation mixtures drawn from a manifest.

    Args:
        manifest: path to a JSONL manifest (see `deformer.data.manifest`).
        root: directory the manifest paths are relative to.
        slots: output slot order.
        segment_samples, sample_rate: example length and rate.
        num_samples: dataset length (only used for the fixed validation set).
        augment: augmentations, or None for plain (validation) examples.
        seed: base seed; examples depend on (seed, index) only.
    """

    def __init__(self, manifest: str, root: str, slots: tp.Sequence[str], segment_samples: int,
                 sample_rate: int, num_samples: int, augment: tp.Optional[AugmentConfig] = None,
                 seed: int = 0, max_stems: int = 20):
        self.root = Path(root)
        self.slots = list(slots)
        self.segment, self.sample_rate = segment_samples, sample_rate
        self.num_samples, self.augment, self.seed = num_samples, augment, seed
        self.max_stems = max_stems
        self.tracks = {t.name: t for t in read_manifest(manifest, slots)}
        self.anchors = [s for t in self.tracks.values() if t.aligned for s in t.stems]
        self.by_slot: tp.Dict[str, tp.List[Stem]] = {k: [] for k in self.slots}
        for t in self.tracks.values():
            for s in t.stems:
                self.by_slot[s.slot].append(s)


    def __len__(self) -> int:
        return self.num_samples

    def _read_length(self) -> int:
        """Samples to read: stretching by ratio r needs segment / r input samples."""
        if self.augment is None or self.augment.p_time_stretch == 0:
            return self.segment
        return int(self.segment / min(r[0] for r in self.augment.stretch_ranges)) + 1

    def _co_stems(self, anchor: Stem, start: float, length: float, rng: random.Random) -> tp.List[Stem]:
        """Other stems of the anchor's track audible in [start, start + length)."""
        others = [s for s in self.tracks[anchor.track].stems if s is not anchor and s.overlaps(start, start + length)]
        return rng.sample(others, min(len(others), self.max_stems - 1))

    def _complement(self, present: tp.Set[str], used_tracks: tp.Set[str], rng: random.Random) -> tp.List[Stem]:
        """Stems from other tracks for a random number of the missing slots."""
        missing = [k for k in self.slots if k not in present and self.by_slot[k]]
        if not missing:
            return []
        picks = []
        for slot in rng.sample(missing, rng.randint(1, len(missing))):
            for _ in range(8):
                stem = rng.choice(self.by_slot[slot])
                if stem.track not in used_tracks:
                    picks.append(stem)
                    used_tracks.add(stem.track)
                    break
        return picks

    def _load(self, stem: Stem, start: float, n: int) -> tp.Optional[torch.Tensor]:
        """Read a stem crop; an unreadable file is skipped (with a warning) rather than stopping training."""
        try:
            return read_segment(str(self.root / stem.path), start, n, self.sample_rate)
        except (RuntimeError, OSError, ValueError) as err:
            warnings.warn(f"skipping unreadable {stem.path}: {err}")
            return None

    def _augment(self, targets: torch.Tensor, rng: random.Random) -> torch.Tensor:
        """targets [K, C, L_read] -> [K, C, segment]."""
        aug = self.augment
        if aug is not None and rng.random() < aug.p_time_stretch:
            lo, hi = rng.choice(aug.stretch_ranges)
            targets = time_stretch(targets, rng.uniform(lo, hi), self.segment)
        targets = targets[..., :self.segment]
        if aug is not None and rng.random() < aug.p_tail_silence:
            targets = silence_tail(targets, rng.uniform(*aug.tail_silence_range))
        return targets

    def __getitem__(self, index: int) -> tp.Dict[str, torch.Tensor]:
        """-> {"mix": [C, L], "targets": [K, C, L], "present": [K] bool}."""
        # One private RNG per example, so an example depends only on (seed, index). Multiplying
        # the seed by a large prime keeps the index ranges of different seeds from overlapping.
        rng = random.Random(self.seed * SEED_STRIDE + index)
        # Read enough audio for the strongest slow-down, so time stretching never runs short.
        n_read = self._read_length()
        length = n_read / self.sample_rate
        # 1. Anchor: one stem and a window in which it is audible.
        anchor = rng.choice(self.anchors)
        start = _sample_window(anchor, length, rng)
        # 2. Every other stem of the same song audible in that window, at the same offset.
        parts = [(s, start) for s in [anchor] + self._co_stems(anchor, start, length, rng)]
        # 3. Sometimes fill missing slots with stems from other songs, each at its own audible window.
        if self.augment is not None and rng.random() < self.augment.p_complement:
            for s in self._complement({p.slot for p, _ in parts}, {anchor.track}, rng):
                parts.append((s, _sample_window(s, length, rng)))
        # 4. Sum the stems per slot: several stems of one slot (two guitars) form one target.
        targets = torch.zeros(len(self.slots), 2, n_read)
        present = torch.zeros(len(self.slots), dtype=torch.bool)
        for stem, offset in parts:
            wav = self._load(stem, offset, n_read)
            if wav is not None:
                k = self.slots.index(stem.slot)
                targets[k] += wav
                present[k] = True
        # 5. Augment and cut to the model's window; the mixture is the sum of the targets.
        targets = self._augment(targets, rng)
        return {"mix": targets.sum(0), "targets": targets, "present": present}


class EvalWindows(Dataset):
    """Fixed evaluation windows from a JSON set (format: assets/moisesdb/moisesdb_test_windows.json).

    Each item: mixture = sum of all its listed stems over the window; references
    only for its scored slots (others are NaN-scored).
    """

    def __init__(self, path: str, root: str, slots: tp.Sequence[str], sample_rate: int):
        blob = json.loads(Path(path).read_text())
        self.items, self.root = blob["items"], Path(root)
        self.slots, self.sample_rate = list(slots), sample_rate

    def __len__(self) -> int:
        return len(self.items)

    def _render(self, paths: tp.List[str], start: float, n: int) -> torch.Tensor:
        """Sum of the given files over the window -> [C, n]."""
        return sum(read_segment(str(self.root / p), start, n, self.sample_rate) for p in paths)

    def __getitem__(self, index: int) -> tp.Dict[str, tp.Any]:
        """-> {"name", "mix": [C, L], "targets": [K, C, L], "scored": [K] bool}."""
        it = self.items[index]
        n = int(round(it["duration_sec"] * self.sample_rate))
        mix = self._render(it["mixture"], it["start_sec"], n)
        targets = torch.zeros(len(self.slots), *mix.shape)
        scored = torch.zeros(len(self.slots), dtype=torch.bool)
        for slot, paths in it["slots"].items():
            k = self.slots.index(slot)
            targets[k] = self._render(paths, it["start_sec"], n)
            scored[k] = True
        return {"name": it["name"], "mix": mix, "targets": targets, "scored": scored}
