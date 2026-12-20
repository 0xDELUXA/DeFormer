# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""`deformer-separate`: separate audio files into stems from the command line.

    deformer-separate --ckpt deformer_m.pt song.wav other.flac -o separated/

writes separated/<song>/<slot>.wav for every slot (or only --stems).
"""
from __future__ import annotations

import argparse
import contextlib
import sys
from pathlib import Path

import torch

from .inference import load_model, read_audio, write_audio
from .separators import add_separator_args, build_separator
from .utils.progress import progress_line


def parse_args(argv=None) -> argparse.Namespace:
    """Command-line options."""
    p = argparse.ArgumentParser(description="Separate music into 12 instrument stems with DeFormer.")
    p.add_argument("inputs", nargs="+", type=Path, help="audio files to separate")
    p.add_argument("--ckpt", required=True, help="release checkpoint (path or URL)")
    p.add_argument("-o", "--out", type=Path, default=Path("separated"), help="output directory")
    p.add_argument("--stems", default=None, help="comma-separated subset of slots to write")
    p.add_argument("--overlap", type=float, default=0.5, help="window overlap fraction in [0, 1)")
    p.add_argument("--batch-size", type=int, default=1, help="windows per forward pass (memory grows ~linearly)")
    p.add_argument("--device", default="cuda" if torch.cuda.is_available() else "cpu")
    p.add_argument("--format", default="wav", choices=["wav", "flac"], help="output container")
    add_separator_args(p)
    return p.parse_args(argv)


def main(argv=None) -> None:
    """Load the model once and separate every input file."""
    args = parse_args(argv)
    separator = build_separator(args, load_model(args.ckpt, args.device))
    stems = args.stems.split(",") if args.stems else None
    subtype = "FLOAT" if args.format == "wav" else "PCM_24"
    for path in args.inputs:
        wav, sr = read_audio(path)
        with progress_line(separator) if sys.stderr.isatty() else contextlib.nullcontext():
            separated = separator.separate(wav, sr, stems)
        for name, stem in separated.items():
            write_audio(args.out / path.stem / f"{name}.{args.format}", stem, sr, subtype)
        print(f"{path} -> {args.out / path.stem}")


if __name__ == "__main__":
    main()
