# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Training manifests: one JSON line per track.

    {"track": "song_001", "split": "train", "aligned": true,
     "stems": [{"slot": "bass", "path": "song_001/bass.wav",
                "sample_rate": 44100, "channels": 2, "duration": 153.6,
                "regions": [[0.0, 80.0], [96.0, 153.6]]}, ...]}

`path` is relative to the dataset root given in env.yaml (`data_root` or `moisesdb_root`). `regions` are the
time spans (seconds) where the stem is audible; crops are drawn from them so
that sparse stems do not train the model on silence. Stems of an `aligned`
track share one timeline and are mixed at the same offset.
"""
from __future__ import annotations

import dataclasses
import json
import typing as tp
from pathlib import Path


@dataclasses.dataclass
class Stem:
    """One audio file holding a single slot's signal."""

    slot: str
    path: str
    sample_rate: int
    channels: int
    duration: float
    regions: tp.List[tp.Tuple[float, float]]
    track: str = ""

    @property
    def active_duration(self) -> float:
        """Total audible time in seconds."""
        return sum(e - s for s, e in self.regions)

    def overlaps(self, start: float, end: float) -> bool:
        """Whether any audible region intersects [start, end)."""
        return any(s < end and e > start for s, e in self.regions)


@dataclasses.dataclass
class Track:
    """Stems that share one timeline (if `aligned`)."""

    name: str
    split: str
    aligned: bool
    stems: tp.List[Stem]


def write_manifest(tracks: tp.Iterable[Track], path: tp.Union[str, Path]) -> None:
    """Write tracks as JSON lines."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w") as f:
        for t in tracks:
            stems = [{k: v for k, v in dataclasses.asdict(s).items() if k != "track"} for s in t.stems]
            f.write(json.dumps({"track": t.name, "split": t.split, "aligned": t.aligned, "stems": stems}) + "\n")


def read_manifest(path: tp.Union[str, Path], slots: tp.Sequence[str]) -> tp.List[Track]:
    """Read a manifest, keeping only stems whose slot is in `slots` and that have audible regions."""
    keep = set(slots)
    tracks = []
    with open(path) as f:
        for line in f:
            rec = json.loads(line)
            stems = [Stem(**s, track=rec["track"]) for s in rec["stems"]]
            stems = [s for s in stems if s.slot in keep and s.regions]
            if stems:
                tracks.append(Track(rec["track"], rec["split"], rec["aligned"], stems))
    return tracks
