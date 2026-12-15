# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Train or fine-tune DeFormer.

    python scripts/train.py deformer_m_pretrain                 # one GPU
    torchrun --nproc-per-node 4 scripts/train.py deformer_m_pretrain train.batch_size=2
    sbatch scripts/slurm/train.sbatch deformer_m_pretrain       # multi-node, requeue-safe

The first argument is an experiment name (configs/experiment/<name>.yaml) or a path;
the rest are `key=value` overrides. Re-running the same experiment resumes it.
"""
import sys
from pathlib import Path

from deformer.config import check_env, load_config
from deformer.train import TRAINERS


def main() -> None:
    cfg = load_config(sys.argv[1], sys.argv[2:])
    problems = check_env(cfg.env)
    problems += [f"manifest not found: {cfg.data[k]}" for k in ("train_manifest", "valid_manifest")
                 if not Path(cfg.data[k]).exists()]
    if problems:
        sys.exit("env.yaml / data are not ready (see `pixi run setup`):\n  " + "\n  ".join(problems))
    TRAINERS[cfg.train.trainer](cfg).fit()


if __name__ == "__main__":
    main()
