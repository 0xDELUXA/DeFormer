# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Asynchronous evaluation is opt-in, fails at start-up when it cannot launch, and reports failed launches."""
import shutil
import time

import pytest

from deformer.config import CONFIG_DIR, load_config
from deformer.model import DeFormer, DeFormerConfig
from deformer.train.async_eval import AsyncEvaluator


def test_off_by_default(tmp_path, monkeypatch):
    shutil.copy(CONFIG_DIR / "env.example.yaml", tmp_path / "env.yaml")  # the shipped example: Slurm unset
    monkeypatch.setenv("DEFORMER_ENV", str(tmp_path / "env.yaml"))
    cfg = load_config("deformer_s_pretrain")
    assert cfg.eval.async_eval is False
    assert cfg.eval.async_command.endswith(cfg.eval.set)
    AsyncEvaluator(tmp_path, None).check()                              # disabled: nothing to check


def test_missing_launcher(tmp_path):
    with pytest.raises(RuntimeError, match="not on PATH"):
        AsyncEvaluator(tmp_path, "no-such-launcher-xyz {checkpoint} {output}").check()


def test_unset_slurm_values(tmp_path):
    with pytest.raises(RuntimeError, match="unset values"):
        AsyncEvaluator(tmp_path, "true --partition=None --account=None {checkpoint} {output}").check()


@pytest.mark.parametrize("launcher,failed", [("true", False), ("false", True)])
def test_launch_errors(tmp_path, launcher, failed):
    ev = AsyncEvaluator(tmp_path, f"{launcher} {{checkpoint}} {{output}}")
    ev.check()
    ev.submit(DeFormer(DeFormerConfig(dims=[4, 16, 32], slot_width=32, n_demix_layers=1)), step=10)
    assert (tmp_path / "snapshots" / "step_0000010.pt").exists()
    for _ in range(100):
        if not any(p.poll() is None for _, p, _ in ev.pending):
            break
        time.sleep(0.05)
    errors = ev.launch_errors()
    assert bool(errors) == failed
    assert not ev.pending
