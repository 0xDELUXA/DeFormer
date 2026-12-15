#!/bin/bash
# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
# Evaluate one checkpoint (launched asynchronously by the trainer, or by hand):
#   sbatch scripts/slurm/eval.sbatch <checkpoint> <output.json> [set name]
#SBATCH --job-name=deformer-eval
#SBATCH --gpus=1
#SBATCH --cpus-per-task=48
#SBATCH --mem=256G
#SBATCH --time=06:00:00
#SBATCH --requeue
#SBATCH --output=logs/%x-%j.out
set -euo pipefail
cd "${SLURM_SUBMIT_DIR}"
python scripts/evaluate.py --checkpoint "$1" --output "$2" --set "${3:-moisesdb_test_windows}" --workers 44
