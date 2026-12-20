# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""The progress line counts every window and leaves the separator as it was."""
import pytest
import torch

from deformer.inference import Separator
from deformer.low_memory import LowMemorySeparator
from deformer.model import DeFormer, DeFormerConfig
from deformer.utils.progress import progress_line

SMALL = dict(segment_samples=44100, dims=[4, 16, 32], slot_width=32, n_demix_layers=1)


def is_patched(separator):
    """Whether the separator still has the wrapped separate_tensor or the model a pre-hook."""
    return "separate_tensor" in vars(separator) or bool(separator.model._forward_pre_hooks)


@pytest.mark.parametrize("separator_cls", [Separator, LowMemorySeparator])
@pytest.mark.parametrize("batch_size, counts", [(1, [0, 1, 2, 3]), (2, [0, 2, 3])])
def test_counts_windows(capsys, separator_cls, batch_size, counts):
    """Every window is counted, output goes to stderr only, and the result is unchanged."""
    torch.manual_seed(0)
    separator = separator_cls(DeFormer(DeFormerConfig(**SMALL)), batch_size=batch_size)
    wav = torch.randn(2, 80000) * 0.1
    with progress_line(separator):
        out = separator.separate_tensor(wav)
    assert not is_patched(separator)
    captured = capsys.readouterr()
    assert captured.out == ""
    lines = captured.err.strip().split("\r")
    assert [line.split()[0] for line in lines] == [f"{n}/3" for n in counts]
    assert "left" in lines[1] and " in " in lines[-1]
    assert torch.equal(out, separator.separate_tensor(wav))


def test_separator_is_restored_after_an_error():
    """The separator is restored when separation raises."""
    separator = Separator(DeFormer(DeFormerConfig(**SMALL)))
    with pytest.raises(RuntimeError), progress_line(separator):
        separator.separate_tensor(torch.zeros(5, 60000))
    assert not is_patched(separator)
