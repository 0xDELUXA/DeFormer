# Contributing to DeFormer
We want to make contributing to this project as easy and transparent as
possible.

## Our Development Process
DeFormer is developed in this repository: pull requests are reviewed and merged
here by the maintainers. Changes to the model code (`deformer/model/`) must keep
the released checkpoints loading with `strict=True` and producing the same
outputs; say in the pull request if a change affects them.

## Pull Requests
We actively welcome your pull requests.

1. Fork the repo and create your branch from `main`.
2. If you've added code that should be tested, add tests.
3. If you've changed APIs, update the documentation.
4. Ensure the test suite passes (`pixi run test`).
5. Make sure your code lints, and that `pixi run check-headers` passes.
6. If your change touches the separation path, show that the evaluation scores of the released
   checkpoints are unchanged (see below), and paste the results in the pull request.
7. If you haven't already, complete the Contributor License Agreement ("CLA").

## Checking that the evaluation scores are unchanged
The scores in the README are part of the release: a change must not move them unless that is its
purpose. Run this check when your pull request touches the code that produces the stems or the
scores: `deformer/model/`, `deformer/inference.py`, `deformer/evaluate.py`, `deformer/metrics.py`,
`deformer/data/`, or a new inference option.

1. Prepare MoisesDB once: download it from [music.ai](https://music.ai/research/), then
   `pixi run prepare-moisesdb /path/to/moisesdb.zip`.
2. Download the released checkpoints:
   `hf download facebook/DeFormer config.json deformer_paper.pt deformer_paper_adv.pt deformer_s.pt deformer_m.pt --local-dir checkpoints/`.
3. Evaluate every checkpoint on `main` and on your branch, on the same machine, and on your branch
   with any new option turned on:
   ```bash
   pixi run evaluate --checkpoint checkpoints/deformer_s.pt --set moisesdb_test_windows --output results/<branch>_deformer_s.json
   ```
4. Compare the summaries (per stem, All and No-VDB) with each other and with the MoisesDB table in the
   README. They must match to two decimals. Paste the comparison table into the pull request, together
   with your GPU, PyTorch version and whether you used `pixi install --frozen`.

The README scores were measured on an NVIDIA H100 with the environment pinned by `pixi.lock`; other
hardware can differ in the last digit, which is why `main` is evaluated on your machine too. A change
that is meant to change the outputs (for example, a faster but less precise option) must be opt-in and
off by default, and must report the score change for every checkpoint.

## Contributor License Agreement ("CLA")
In order to accept your pull request, we need you to submit a CLA. You only need
to do this once to work on any of Meta's open source projects.

Complete your CLA here: <https://code.facebook.com/cla>

## Issues
We use GitHub issues to track public bugs. Please ensure your description is
clear and has sufficient instructions to be able to reproduce the issue.

Meta has a [bounty program](https://bugbounty.meta.com/) for the safe
disclosure of security bugs. In those cases, please go through the process
outlined on that page and do not file a public issue.

## Coding Style
* 4 spaces for indentation rather than tabs
* 120 character line length
* Every source file starts with the copyright header (`pixi run check-headers`)
* Type hints on public functions, and a short docstring on every function, class and module

## License
By contributing to DeFormer, you agree that your contributions will be licensed
under the LICENSE file in the root directory of this source tree.
