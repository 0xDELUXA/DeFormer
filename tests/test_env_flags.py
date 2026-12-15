# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""DEFORMER_DISABLE_CUDNN turns cuDNN off when deformer is imported, and only then."""
import os
import subprocess
import sys

import pytest

PROBE = "import deformer, torch; print(torch.backends.cudnn.enabled)"


def _cudnn_enabled_after_import(value: str | None) -> bool:
    """Import deformer in a fresh interpreter and report torch.backends.cudnn.enabled."""
    env = dict(os.environ)
    env.pop("DEFORMER_DISABLE_CUDNN", None)
    if value is not None:
        env["DEFORMER_DISABLE_CUDNN"] = value
    out = subprocess.run([sys.executable, "-c", PROBE], env=env, capture_output=True, text=True, check=True)
    return out.stdout.strip() == "True"


@pytest.mark.parametrize("value", ["1", "true", "YES"])
def test_flag_disables_cudnn(value: str) -> None:
    """A truthy value disables cuDNN."""
    assert not _cudnn_enabled_after_import(value)


@pytest.mark.parametrize("value", [None, "", "0", "false"])
def test_cudnn_stays_on_by_default(value: str | None) -> None:
    """Unset, empty or falsy values leave cuDNN on."""
    assert _cudnn_enabled_after_import(value)
