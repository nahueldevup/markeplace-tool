import shutil
import subprocess
from pathlib import Path

from app.core.config import Settings
from app.services.exiftool import get_exiftool_version


def test_cors_origins_list_parses_comma_separated() -> None:
    settings = Settings(cors_origins="http://localhost:5173, https://kova.local ,")

    assert settings.cors_origins_list == ["http://localhost:5173", "https://kova.local"]


def test_ai_disabled_without_api_key(tmp_path: Path) -> None:
    settings = Settings(storage_dir=tmp_path, kova_ai_model="modelo")

    assert settings.ai_enabled is False


def test_exiftool_missing(monkeypatch) -> None:
    monkeypatch.setattr(shutil, "which", lambda _name: None)

    assert get_exiftool_version() is None


def test_exiftool_version(monkeypatch) -> None:
    monkeypatch.setattr(shutil, "which", lambda _name: "/usr/bin/exiftool")

    def fake_run(*args, **kwargs):
        return subprocess.CompletedProcess(args, 0, stdout="13.5\n", stderr="")

    monkeypatch.setattr(subprocess, "run", fake_run)

    assert get_exiftool_version() == "13.5"
