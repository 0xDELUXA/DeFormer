# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""A progress line for long separations, without changing `Separator`."""
from __future__ import annotations

import contextlib
import sys
import time
import typing as tp

import torch

from ..inference import Separator


def _clock(seconds: float) -> str:
    """Seconds as m:ss."""
    return "{}:{:02d}".format(*divmod(round(seconds), 60))


@contextlib.contextmanager
def progress_line(separator: Separator) -> tp.Iterator[Separator]:
    """Show the windows done and the time left on stderr while `separator` runs inside the context."""
    separate_tensor = separator.separate_tensor

    def run(wav: torch.Tensor) -> torch.Tensor:
        total = len(separator._window_starts(max(wav.shape[-1], separator.cfg.segment_samples)))
        done, start = 0, time.monotonic()

        def show(text: str) -> None:
            print(f"\r{done}/{total} windows{text:<20}", end="", file=sys.stderr, flush=True)

        def before_batch(module: torch.nn.Module, inputs: tp.Tuple[torch.Tensor, ...]) -> None:
            # The previous batch is back on the CPU here, so the count never runs ahead of the GPU.
            nonlocal done
            show(f", {_clock((time.monotonic() - start) / done * (total - done))} left" if done else "")
            done += inputs[0].shape[0]

        hook = separator.model.register_forward_pre_hook(before_batch)
        try:
            out = separate_tensor(wav)
            show(f" in {_clock(time.monotonic() - start)}")
        finally:
            hook.remove()
            print(file=sys.stderr)
        return out

    separator.separate_tensor = run
    try:
        yield separator
    finally:
        del separator.separate_tensor
