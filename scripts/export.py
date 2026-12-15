# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Turn a training checkpoint into a release checkpoint (weights + architecture only).

    python scripts/export.py runs/deformer_m_adv/checkpoint.pt deformer_m.pt [--bf16]
"""
import argparse

import torch

from deformer.inference import export_checkpoint
from deformer.model import DeFormer, DeFormerConfig


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("checkpoint", help="training checkpoint (checkpoint.pt / best.pt) or an eval snapshot")
    p.add_argument("output", help="release checkpoint to write")
    p.add_argument("--bf16", action="store_true", help="store weights in bfloat16 (half the size)")
    args = p.parse_args()
    state = torch.load(args.checkpoint, map_location="cpu", weights_only=False)
    release = "format_version" in state  # eval snapshots are already in release format
    model = DeFormer(DeFormerConfig(**(state["config"] if release else state["config"]["model"])))
    model.load_state_dict(state["model"])
    export_checkpoint(model, args.output, torch.bfloat16 if args.bf16 else torch.float32)
    print(f"step {state.get('step', '?')} -> {args.output}")


if __name__ == "__main__":
    main()
