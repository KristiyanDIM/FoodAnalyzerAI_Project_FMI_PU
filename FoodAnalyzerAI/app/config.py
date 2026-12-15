
"""
Конфигурационен модул за приложението FoodAnalyzerAI.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Tuple

from dotenv import load_dotenv

# Зарежда настройките от .env файла в основната папка на проекта.
load_dotenv()


DEFAULT_GEMINI_API_KEY = ""
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"

AVAILABLE_GEMINI_MODELS: Tuple[str, ...] = (
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
)

GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta"


@dataclass(frozen=True)
class AppConfig:
    """Неизменяема конфигурация на приложението."""

    gemini_api_key: str = field(
        default_factory=lambda: os.getenv("GEMINI_API_KEY", DEFAULT_GEMINI_API_KEY)
    )

    default_model: str = field(
        default_factory=lambda: os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL)
    )

    available_models: Tuple[str, ...] = AVAILABLE_GEMINI_MODELS
    api_base_url: str = GEMINI_API_BASE_URL
    request_timeout_seconds: float = 45.0
    max_upload_bytes: int = 10 * 1024 * 1024

    allowed_mime_types: Tuple[str, ...] = (
        "image/jpeg",
        "image/png",
        "image/webp",
    )

    secret_key: str = field(
        default_factory=lambda: os.getenv(
            "FLASK_SECRET_KEY", "fmi-pu-ai-integration-2026"
        )
    )

    testing: bool = False

    def resolve_model(self, requested_model: str | None) -> str:
        """Връща валиден модел или модела по подразбиране."""

        if requested_model:
            cleaned = requested_model.strip()

            if cleaned in self.available_models:
                return cleaned

        return self.default_model
