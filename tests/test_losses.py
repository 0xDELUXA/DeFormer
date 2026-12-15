# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""Objective and balancer checks."""
import torch

from deformer.losses import Balancer, SeparationObjective


def test_objective_buckets_and_perfect_estimate():
    torch.manual_seed(0)
    refs = torch.randn(2, 12, 2, 8192) * 0.1
    present = torch.zeros(2, 12, dtype=torch.bool)
    present[:, :3] = True
    refs = refs * present[:, :, None, None]
    mix = refs.sum(1)
    losses = SeparationObjective()(refs.clone(), refs, mix, present, probe=mix.clone())
    assert set(losses) == {"l1", "mel", "cstft", "remix", "absent", "additivity"}
    assert all(v.item() < 1e-4 for v in losses.values())


def test_balancer_gives_weight_shares():
    y = torch.randn(4, 10, requires_grad=True)
    losses = {"a": (y * 100).pow(2).mean(), "b": y.abs().mean()}
    balancer = Balancer({"a": 3.0, "b": 1.0})
    balancer.backward(losses, y)
    grads = [torch.autograd.grad(loss, y, retain_graph=True)[0] for loss in losses.values()]
    na, nb = [g.flatten(1).norm(dim=1).mean() for g in grads]
    expected = 0.75 * grads[0] / na + 0.25 * grads[1] / nb
    assert torch.allclose(y.grad, expected, atol=1e-6)

