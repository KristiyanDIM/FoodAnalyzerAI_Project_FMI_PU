
from __future__ import annotations

import asyncio
import hashlib
import time

from flask import Blueprint, current_app, jsonify, render_template, request

from .config import AppConfig
from .gemini_client import GeminiNutritionClient, GeminiServiceError
from .image_utils import ImageValidationError, validate_and_prepare_image


web_bp = Blueprint("web", __name__)


def _get_config() -> AppConfig:
    return current_app.config["APP_SETTINGS"]


def _get_gemini_client() -> GeminiNutritionClient:
    return current_app.config["GEMINI_CLIENT"]


def _get_cache() -> dict:
    """Връща кеша, който се запазва между отделните HTTP заявки."""
    return current_app.extensions.setdefault("nutrition_cache", {})


def _extract_uploaded_image():
    """
    Извлича, валидира и подготвя снимката.
    Връща подготвеното изображение и SHA-256 хеш на оригиналния файл.
    """
    config = _get_config()

    if "image" not in request.files:
        raise ImageValidationError("Не е качена снимка.")

    uploaded = request.files["image"]

    if not uploaded or not (uploaded.filename or "").strip():
        raise ImageValidationError("Не е избран файл със снимка.")

    raw_bytes = uploaded.read()

    image_hash = hashlib.sha256(raw_bytes).hexdigest()

    prepared_img = validate_and_prepare_image(
        raw_bytes,
        allowed_mime_types=config.allowed_mime_types,
        max_bytes=config.max_upload_bytes,
    )

    return prepared_img, image_hash


def _get_cache_key(image_hash: str, model_name: str) -> tuple:
    """Ключът е комбинация от хеша на снимката и името на модела."""
    return image_hash, model_name


def _analyze_sync_cached(image, image_hash: str, model_name: str):
    """Проверява кеша преди синхронна заявка към Gemini."""
    cache = _get_cache()
    key = _get_cache_key(image_hash, model_name)

    if key in cache:
        return cache[key], True

    result = _get_gemini_client().analyze_image_sync(
        image,
        model_name=model_name,
    )

    result_data = result.to_dict()
    cache[key] = result_data

    return result_data, False


async def _analyze_async_cached(image, image_hash: str, model_name: str):
    """Проверява кеша преди асинхронна заявка към Gemini."""
    cache = _get_cache()
    key = _get_cache_key(image_hash, model_name)

    if key in cache:
        return cache[key], True

    result = await _get_gemini_client().analyze_image_async(
        image,
        model_name=model_name,
    )

    result_data = result.to_dict()
    cache[key] = result_data

    return result_data, False


@web_bp.get("/")
def index():
    config = _get_config()

    return render_template(
        "index.html",
        available_models=config.available_models,
        default_model=config.default_model,
    )


@web_bp.get("/api/health")
def health():
    config = _get_config()

    return jsonify({
        "status": "ok",
        "api_key_configured": bool(config.gemini_api_key),
        "available_models": list(config.available_models),

    })


@web_bp.post("/api/analyze")
def analyze_sync():
    try:
        prepared_img, image_hash = _extract_uploaded_image()

        requested_model = request.form.get("model")
        model_name = _get_config().resolve_model(requested_model)

        result_data, cache_hit = _analyze_sync_cached(
            prepared_img,
            image_hash,
            model_name,
        )

        response = jsonify(result_data)
        response.headers["X-Cache"] = "HIT" if cache_hit else "MISS"

        return response

    except ImageValidationError as exc:
        return jsonify({"error": str(exc)}), 400

    except GeminiServiceError as exc:
        return jsonify({"error": str(exc)}), exc.status_code


@web_bp.post("/api/analyze-async")
async def analyze_async():
    try:
        prepared_img, image_hash = _extract_uploaded_image()

        requested_model = request.form.get("model")
        model_name = _get_config().resolve_model(requested_model)

        result_data, cache_hit = await _analyze_async_cached(
            prepared_img,
            image_hash,
            model_name,
        )

        response = jsonify(result_data)
        response.headers["X-Cache"] = "HIT" if cache_hit else "MISS"

        return response

    except ImageValidationError as exc:
        return jsonify({"error": str(exc)}), 400

    except GeminiServiceError as exc:
        return jsonify({"error": str(exc)}), exc.status_code


@web_bp.post("/api/compare-models")
async def compare_models():
    try:
        prepared_img, image_hash = _extract_uploaded_image()

        models = _get_config().available_models[:2]

        if len(models) < 2:
            return jsonify({
                "error": "Необходими са поне два налични Gemini модела."
            }), 400

        async def analyze_with_model(model_name: str):
            start_time = time.perf_counter()

            result_data, cache_hit = await _analyze_async_cached(
                prepared_img,
                image_hash,
                model_name,
            )

            execution_time = time.perf_counter() - start_time

            return {
                "execution_time_seconds": round(execution_time, 3),
                "result": result_data,
                "cached": cache_hit,
            }

        total_start = time.perf_counter()

        results = await asyncio.gather(
            *(analyze_with_model(model) for model in models)
        )

        total_execution_time = time.perf_counter() - total_start

        models_data = {
            model_name: result
            for model_name, result in zip(models, results)
        }

        kcal_values = [
            item["result"]["totals"]["estimated_kcal"]
            for item in results
        ]

        average_kcal = sum(kcal_values) / len(kcal_values)

        return jsonify({
            "comparison_mode": "parallel",
            "total_execution_time_seconds": round(total_execution_time, 3),
            "models": models_data,
            "average_estimated_kcal": round(average_kcal, 1),
        })

    except ImageValidationError as exc:
        return jsonify({"error": str(exc)}), 400

    except GeminiServiceError as exc:
        return jsonify({"error": str(exc)}), exc.status_code
