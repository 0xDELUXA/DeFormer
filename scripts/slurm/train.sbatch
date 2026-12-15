#!/bin/bash
# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
# Multi-node DeFormer training, one task per GPU, requeue-safe.
#   sbatch --nodes=8 --partition=<p> --account=<a> --qos=<q> scripts/slurm/train.sbatch deformer_m_pretrain [key=value ...]
# Five minutes before the time limit slurm signals this script (USR1); it creates a stop
# file that the trainer polls, the trainer saves a checkpoint and exits, and the job is
# requeued and resumes. On preemption the trainer gets SIGTERM, saves and exits; --requeue
# makes slurm restart it.
#SBATCH --job-name=deformer
#SBATCH --gpus-per-node=4
#SBATCH --ntasks-per-node=4
#SBATCH --cpus-per-task=24
#SBATCH --mem=360G
#SBATCH --time=3-00:00:00
#SBATCH --signal=B:USR1@300
#SBATCH --requeue
#SBATCH --open-mode=append
#SBATCH --output=logs/%x-%j.out
set -uo pipefail
cd "${SLURM_SUBMIT_DIR}"
export MASTER_ADDR=$(scontrol show hostnames "$SLURM_JOB_NODELIST" | head -n 1)
export MASTER_PORT=$((20000 + SLURM_JOB_ID % 20000))
export OMP_NUM_THREADS=4 PYTORCH_ALLOC_CONF=expandable_segments:True
export DEFORMER_STOP_FILE="${SLURM_SUBMIT_DIR}/logs/.stop-${SLURM_JOB_ID}"
rm -f "$DEFORMER_STOP_FILE"
trap 'touch "$DEFORMER_STOP_FILE"' USR1
echo "$(date) job=$SLURM_JOB_ID restart=${SLURM_RESTART_COUNT:-0} nodes=$SLURM_JOB_NODELIST args=$*"
srun --kill-on-bad-exit=1 python scripts/train.py "$@" &
SRUN=$!
while true; do                       # `wait` returns early when USR1 arrives; keep waiting for srun
  wait $SRUN; STATUS=$?
  kill -0 $SRUN 2>/dev/null || break
done
if [ -e "$DEFORMER_STOP_FILE" ]; then
  rm -f "$DEFORMER_STOP_FILE"
  scontrol requeue "$SLURM_JOB_ID"
  exit 0
fi
exit $STATUS                         # a crash fails the job, so `afterok` dependents do not start
