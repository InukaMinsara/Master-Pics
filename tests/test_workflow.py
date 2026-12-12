from backend.app.main import flatten_output_images, replace_placeholders, validate_prompt_id
from fastapi import HTTPException
import pytest


def test_replaces_prompt_placeholders_recursively():
    workflow = {
        "7": {"class_type": "CLIPTextEncode", "inputs": {"text": "__PROMPT__"}},
        "8": {"class_type": "CLIPTextEncode", "inputs": {"text": "__NEGATIVE_PROMPT__"}},
    }
    hits = replace_placeholders(workflow, "cinematic landscape", "blurry, low quality")
    assert hits == (1, 1)
    assert workflow["7"]["inputs"]["text"] == "cinematic landscape"
    assert workflow["8"]["inputs"]["text"] == "blurry, low quality"


def test_placeholder_replacement_supports_embedded_marker():
    workflow = {"node": {"inputs": {"text": "Prompt: __PROMPT__"}}}
    hits = replace_placeholders(workflow, "quiet forest", "")
    assert hits == (1, 0)
    assert workflow["node"]["inputs"]["text"] == "Prompt: quiet forest"


def test_flatten_output_images_collects_only_image_records():
    record = {
        "outputs": {
            "9": {"images": [{"filename": "result.png", "subfolder": "", "type": "output"}]},
            "10": {"images": ["invalid", {"filename": "detail.webp", "type": "output"}]},
        }
    }
    images = flatten_output_images(record)
    assert [item["filename"] for item in images] == ["result.png", "detail.webp"]


def test_validate_prompt_id_rejects_non_uuid():
    with pytest.raises(HTTPException) as error:
        validate_prompt_id("../../not-an-id")
    assert error.value.status_code == 400


def test_validate_prompt_id_accepts_uuid():
    validate_prompt_id("123e4567-e89b-12d3-a456-426614174000")
