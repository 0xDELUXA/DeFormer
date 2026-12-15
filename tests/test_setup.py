# Copyright (c) Meta Platforms, Inc. and affiliates.
# All rights reserved.
#
# This source code is licensed under the license found in the
# LICENSE file in the root directory of this source tree.
"""env.yaml checks and the data-preparation helpers."""
import importlib.util
import json
import zipfile
from pathlib import Path

import numpy as np
import soundfile as sf
from omegaconf import OmegaConf

from deformer.config import check_env, resolve_eval_set

SCRIPTS = Path(__file__).resolve().parent.parent / "scripts"


def _script(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_check_env_reports_unset_paths(tmp_path):
    env = OmegaConf.create({"data_root": None, "moisesdb_root": None, "manifest_dir": None, "runs_dir": str(tmp_path)})
    problems = check_env(env)
    assert any("manifest_dir" in p for p in problems) and any("data_root" in p for p in problems)
    env.manifest_dir, env.moisesdb_root = str(tmp_path), str(tmp_path)
    assert check_env(env) == []


def test_bundled_eval_set_resolves(tmp_path):
    path, root = resolve_eval_set(OmegaConf.create({"moisesdb_root": str(tmp_path)}), "moisesdb_test_windows")
    assert Path(path).exists() and root == str(tmp_path)


def test_slot_names_from_file_names():
    slot_of = _script("prepare_stems").slot_of
    assert slot_of("e_guitar_lead") == "e_guitar" and slot_of("vocals") == "vocals" and slot_of("guitar") == ""


def test_moisesdb_archive_is_unpacked_and_found(tmp_path):
    prep = _script("prepare_moisesdb")
    archive = tmp_path / "moisesdb.zip"
    with zipfile.ZipFile(archive, "w") as z:
        for i in range(10):
            z.writestr(f"moisesdb/moisesdb_v0.1/song{i}/data.json", json.dumps({"song": i}))
    root = prep.find_root(prep.unpack(archive))
    assert root.name == "moisesdb_v0.1" and len(list(root.iterdir())) == 10


def test_audible_regions_finds_the_loud_part(tmp_path):
    from deformer.data import audible_regions
    sr = 8000
    audio = np.zeros(sr * 6, dtype=np.float32)
    audio[2 * sr:4 * sr] = 0.3 * np.sin(np.arange(2 * sr) * 0.05)
    sf.write(tmp_path / "x.wav", audio, sr)
    (start, end), = audible_regions(str(tmp_path / "x.wav"))
    assert abs(start - 2.0) < 0.3 and abs(end - 4.0) < 0.3
