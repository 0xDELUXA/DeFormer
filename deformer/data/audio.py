# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Audio reading and the two waveform augmentations (time stretch, tail silence)."""
from __future__ import annotations

import functools
import math
import typing as tp

import numpy as np
import soundfile as sf
import torch
import torchaudio


@functools.lru_cache(maxsize=8)
def _resampler(src: int, dst: int) -> torchaudio.transforms.Resample:
    """Cached resampling module for one (source, target) rate pair."""
    return torchaudio.transforms.Resample(src, dst)


def read_segment(path: str, start_sec: float, n_samples: int, sample_rate: int, channels: int = 2) -> torch.Tensor:
    """Read `n_samples` (at `sample_rate`) from `start_sec`, zero-padded past the end -> [channels, n_samples].

    The file is read at its own rate and resampled; mono is duplicated, extra channels are dropped.
    """
    info = sf.info(path)
    n_src = math.ceil(n_samples * info.samplerate / sample_rate)
    data, _ = sf.read(path, frames=n_src, start=int(round(start_sec * info.samplerate)),
                      dtype="float32", always_2d=True, fill_value=0.0)
    wav = torch.from_numpy(np.ascontiguousarray(data.T))
    wav = wav.repeat(channels, 1) if wav.shape[0] == 1 else wav[:channels]
    if info.samplerate != sample_rate:
        wav = _resampler(info.samplerate, sample_rate)(wav)
    return torch.nn.functional.pad(wav, (0, max(0, n_samples - wav.shape[-1])))[:, :n_samples]


def time_stretch(x: torch.Tensor, ratio: float, out_len: int, n_fft: int = 2048, hop: int = 512) -> torch.Tensor:
    """Stretch x [..., L_in] by `ratio` (>1 slows down) to exactly `out_len` samples.

    Uses round(out_len / ratio) input samples; their complex STFT frames are
    linearly interpolated onto the output frame grid and inverted.
    """
    n_in = round(out_len / ratio)
    shape = x.shape[:-1]
    window = torch.hann_window(n_fft)
    spec = torch.stft(x[..., :n_in].reshape(-1, n_in), n_fft, hop, window=window, return_complex=True)
    n_out_frames = out_len // hop + 1
    pos = torch.linspace(0, spec.shape[-1] - 1, n_out_frames)
    lo = pos.floor().long()
    hi = (lo + 1).clamp(max=spec.shape[-1] - 1)
    frac = (pos - lo).to(spec.real.dtype)
    spec = spec[..., lo] * (1 - frac) + spec[..., hi] * frac
    y = torch.istft(spec, n_fft, hop, window=window, length=out_len)
    return y.reshape(*shape, out_len)


def silence_tail(x: torch.Tensor, fraction: float) -> torch.Tensor:
    """Zero the last `fraction` of the time axis of x [..., L]."""
    n = x.shape[-1]
    x = x.clone()
    x[..., n - int(round(n * fraction)):] = 0
    return x


def audible_regions(path: str, frame: int = 2048, floor_db: float = -60.0, drop_db: float = 35.0,
                    gap_sec: float = 2.0, min_sec: float = 0.25) -> tp.List[tp.List[float]]:
    """Spans [start, end] (seconds) where a stem is audible, for manifests.

    A frame is audible when its RMS is above max(floor_db, loudest frame - drop_db); gaps
    shorter than `gap_sec` are bridged and spans shorter than `min_sec` dropped.
    """
    audio, sr = sf.read(str(path), dtype="float32", always_2d=True)
    n = len(audio) // frame
    if n == 0:
        return []
    rms_db = 10 * np.log10(np.mean(audio[:n * frame].reshape(n, frame, -1) ** 2, axis=(1, 2)) + 1e-12)
    active = np.append(rms_db > max(floor_db, rms_db.max() - drop_db), False)
    spans, start = [], None
    for i, on in enumerate(active):
        if on and start is None:
            start = i
        elif not on and start is not None:
            spans.append([start * frame / sr, i * frame / sr])
            start = None
    bridged: tp.List[tp.List[float]] = []
    for s, e in spans:
        if bridged and s - bridged[-1][1] < gap_sec:
            bridged[-1][1] = e
        else:
            bridged.append([s, e])
    return [[round(s, 3), round(e, 3)] for s, e in bridged if e - s >= min_sec]
