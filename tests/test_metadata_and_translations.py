"""Validate Hassfest rules, brand assets, HACS config, and 8-language i18n parity."""

from __future__ import annotations

import json
from pathlib import Path
import re

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[1]
COMP_DIR = REPO_ROOT / "custom_components" / "archive_media"
EXPECTED_LANGS = ("en", "zh-Hant", "zh-Hans", "ja", "ko", "de", "fr", "es")
PLACEHOLDER_RE = re.compile(r"\{([a-zA-Z0-9_]+)\}")


def _flatten(obj: object, prefix: str = "") -> dict[str, object]:
    out: dict[str, object] = {}
    if isinstance(obj, dict):
        for k, v in obj.items():
            out.update(_flatten(v, f"{prefix}.{k}" if prefix else k))
    else:
        out[prefix] = obj
    return out


def test_manifest_hassfest_key_order_and_fields() -> None:
    """Ensure manifest.json keys follow Hassfest sorting: domain, name, then alphabetical."""
    manifest = json.loads((COMP_DIR / "manifest.json").read_text(encoding="utf-8"))
    keys = list(manifest.keys())
    assert keys[0] == "domain"
    assert keys[1] == "name"
    assert keys[2:] == sorted(keys[2:]), (
        f"Manifest keys after domain/name must be sorted alphabetically: {keys[2:]}"
    )
    assert manifest["domain"] == "archive_media"
    assert manifest["config_flow"] is True
    assert manifest["single_config_entry"] is True


def test_hacs_and_icons_json_valid() -> None:
    """Ensure hacs.json and icons.json are valid and complete."""
    hacs = json.loads((REPO_ROOT / "hacs.json").read_text(encoding="utf-8"))
    assert hacs["name"] == "Archive Media"

    icons = json.loads((COMP_DIR / "icons.json").read_text(encoding="utf-8"))
    assert set(icons["entity"]["sensor"]) == {
        "configured_folders",
        "cached_archives",
        "cached_thumbnails",
    }
    assert set(icons["entity"]["button"]) == {"clear_cache", "rescan_folders"}
    assert set(icons["services"]) == {"clear_cache", "rescan_folders"}


def test_brand_icons_rgba_and_no_duplicate_logos() -> None:
    """Ensure brand icons have valid dimensions, RGBA alpha=0 corners, and no redundant logo copies."""
    brand_dir = COMP_DIR / "brand"
    expected = {
        "icon.png": (256, 256),
        "icon@2x.png": (512, 512),
        "dark_icon.png": (256, 256),
        "dark_icon@2x.png": (512, 512),
    }
    actual_files = {p.name for p in brand_dir.glob("*.png")}
    assert actual_files == set(expected), (
        f"Unexpected or duplicate brand files (Hassfest rejects identical logo copies): {actual_files}"
    )
    for fname, dims in expected.items():
        with Image.open(brand_dir / fname) as im:
            assert im.size == dims
            assert im.mode == "RGBA"
            assert im.getpixel((0, 0))[3] == 0


def test_all_eight_translations_match_strings_json() -> None:
    """Ensure strings.json and all 8 translations have identical keys, placeholders, and no raw key refs."""
    strings = json.loads((COMP_DIR / "strings.json").read_text(encoding="utf-8"))
    base_flat = _flatten(strings)
    assert len(base_flat) >= 120

    for lang in EXPECTED_LANGS:
        path = COMP_DIR / "translations" / f"{lang}.json"
        assert path.is_file(), f"Missing translation file for {lang}"
        lang_flat = _flatten(json.loads(path.read_text(encoding="utf-8")))
        assert set(lang_flat.keys()) == set(base_flat.keys()), f"Key mismatch in {lang}"
        for key, val in lang_flat.items():
            assert isinstance(val, str) and val.strip(), f"Empty string in {lang}:{key}"
            assert "[%key:" not in val, f"Unresolved reference in {lang}:{key}"
            assert set(PLACEHOLDER_RE.findall(val)) == set(
                PLACEHOLDER_RE.findall(str(base_flat[key]))
            ), f"Placeholder mismatch in {lang}:{key}"
