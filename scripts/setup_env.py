# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Create configs/env.yaml from the example (if missing) and report what still has to be filled in.

    pixi run setup

Exits non-zero while a required entry is unset, so it can gate the other tasks.
"""
import shutil
import sys

from deformer.config import CONFIG_DIR, check_env, env_path, load_env


def main() -> None:
    path = env_path()
    if not path.exists():
        shutil.copy(CONFIG_DIR / "env.example.yaml", path)
        print(f"created {path} from configs/env.example.yaml")
    env = load_env()
    problems = check_env(env)
    if not (env.get("slurm") or {}).get("partition"):
        print("note: slurm.partition is unset, so scripts/slurm/*.sbatch need --partition/--account "
              "on the command line")
    if problems:
        print(f"fill in {path}:\n  " + "\n  ".join(problems))
        sys.exit(1)
    print(f"{path} is complete")


if __name__ == "__main__":
    main()
