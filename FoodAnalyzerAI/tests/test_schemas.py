"""Тестове на JSON парсването, схемата и изчисляването на макронутриентите."""

import json
import pytest
from app.schemas import SchemaValidationError, parse_nutrition_response
from tests.conftest import SAMPLE_MODEL_JSON


def test_parse_valid_nutrition_json():
    result = parse_nutrition_response(
        SAMPLE_MODEL_JSON, model_used="gemini-2.5-flash", execution_mode="sync"
    )
    data = result.to_dict()
    assert data["dish_name"] == "Пилешко филе със свежи зеленчуци"
    assert data["model_used"] == "gemini-2.5-flash"
    assert data["execution_mode"] == "sync"
    assert len(data["ingredients"]) == 2
    assert data["totals"]["estimated_grams"] == 260.0
    assert data["totals"]["proteins_g"] == 50.5
    assert data["totals"]["fats_g"] == 6.0
    assert data["totals"]["carbs_g"] == 3.9
    # Калории по Атуотър: 4*50.5 + 9*6.0 + 4*3.9 = 202 + 54 + 15.6 = 271.6
    assert data["totals"]["estimated_kcal"] == 271.6


def test_strips_markdown_json_code_fences():
    fenced = f"```json\n{SAMPLE_MODEL_JSON}\n```"
    result = parse_nutrition_response(fenced)
    assert len(result.ingredients) == 2


def test_rejects_negative_grams_or_macros():
    bad_json = json.dumps(
        {
            "dish_name": "Тест",
            "ingredients": [
                {
                    "name": "Ябълка",
                    "estimated_grams": -50,
                    "proteins_g": 0.3,
                    "fats_g": 0.2,
                    "carbs_g": 14.0,
                }
            ],
        }
    )
    with pytest.raises(SchemaValidationError, match="отрицателно"):
        parse_nutrition_response(bad_json)


def test_rejects_missing_ingredients_list():
    with pytest.raises(SchemaValidationError, match="ingredients"):
        parse_nutrition_response('{"dish_name": "Само заглавие"}')


def test_rejects_malformed_json():
    with pytest.raises(SchemaValidationError, match="Невалиден JSON"):
        parse_nutrition_response("{broken json")


def test_parse_allergens():
    data = json.dumps(
        {
            "dish_name": "Сандвич",
            "ingredients": [
                {
                    "name": "Пшеничен хляб",
                    "estimated_grams": 50,
                    "proteins_g": 4,
                    "fats_g": 1,
                    "carbs_g": 24,
                    "allergens": ["Глутен"],
                }
            ],
            "notes": "",
        },
        ensure_ascii=False,
    )

    result = parse_nutrition_response(data)

    assert result.ingredients[0].allergens == ["Глутен"]
    assert result.to_dict()["ingredients"][0]["allergens"] == ["Глутен"]


def test_missing_allergens_defaults_to_empty_list():
    data = json.dumps(
        {
            "dish_name": "Ябълка",
            "ingredients": [
                {
                    "name": "Ябълка",
                    "estimated_grams": 100,
                    "proteins_g": 0.3,
                    "fats_g": 0.2,
                    "carbs_g": 14,
                }
            ],
            "notes": "",
        },
        ensure_ascii=False,
    )

    result = parse_nutrition_response(data)

    assert result.ingredients[0].allergens == []


def test_invalid_allergens_type_is_rejected():
    data = json.dumps(
        {
            "dish_name": "Тест",
            "ingredients": [
                {
                    "name": "Хляб",
                    "estimated_grams": 50,
                    "proteins_g": 4,
                    "fats_g": 1,
                    "carbs_g": 24,
                    "allergens": "Глутен",
                }
            ],
            "notes": "",
        },
        ensure_ascii=False,
    )

    with pytest.raises(SchemaValidationError, match="трябва да бъде списък"):
        parse_nutrition_response(data)
