
"""Тестове на конфигурационния модул и Gemini настройките."""

from app.config import AppConfig, DEFAULT_GEMINI_API_KEY, DEFAULT_GEMINI_MODEL


def test_default_api_key_is_not_embedded():
    assert DEFAULT_GEMINI_API_KEY == ""


def test_api_key_is_loaded_from_environment(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "TEST_API_KEY")

    cfg = AppConfig()

    assert cfg.gemini_api_key == "TEST_API_KEY"


def test_resolve_model_accepts_known_and_rejects_unknown():
    cfg = AppConfig()

    assert cfg.resolve_model("gemini-3.5-flash-lite") == "gemini-3.5-flash-lite"
    assert cfg.resolve_model("  gemini-3.8-flash  ") == "gemini-3.8-flash"
    assert cfg.resolve_model("unknown-model-xyz") == DEFAULT_GEMINI_MODEL
    assert cfg.resolve_model(None) == DEFAULT_GEMINI_MODEL
