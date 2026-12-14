from io import BytesIO

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

import backend.app.main as main
from backend.app.main import build_basic_workflow, flatten_output_images, replace_placeholders, validate_prompt_id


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


def configure_test_storage(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "DATA_DIR", tmp_path)
    monkeypatch.setattr(main, "UPLOAD_DIR", tmp_path / "uploads")
    monkeypatch.setattr(main, "OUTPUT_DIR", tmp_path / "outputs")
    monkeypatch.setattr(main, "PROJECT_DIR", tmp_path / "projects")
    monkeypatch.setattr(main, "DB_PATH", tmp_path / "studio.sqlite3")


def test_local_conversation_messages_persist(tmp_path, monkeypatch):
    configure_test_storage(tmp_path, monkeypatch)
    monkeypatch.setattr(main, "OLLAMA_URL", "http://127.0.0.1:1")
    with TestClient(main.app) as client:
        created = client.post("/api/conversations", json={"title": "New conversation"})
        assert created.status_code == 200
        conversation_id = created.json()["conversation"]["id"]

        saved = client.post(
            f"/api/conversations/{conversation_id}/messages",
            json={"content": "Make the lighting warmer", "asset_id": None},
        )
        assert saved.status_code == 200
        assert saved.json()["message"]["content"] == "Make the lighting warmer"
        assert saved.json()["execution"]["state"] == "unavailable"
        assert saved.json()["assistant_message"] is None

        reopened = client.get(f"/api/conversations/{conversation_id}")
        assert reopened.status_code == 200
        assert reopened.json()["messages"][0]["content"] == "Make the lighting warmer"
        assert reopened.json()["conversation"]["title"] == "Make the lighting warmer"


def test_local_conversation_can_store_image_attachment(tmp_path, monkeypatch):
    configure_test_storage(tmp_path, monkeypatch)
    image_bytes = BytesIO()
    Image.new("RGB", (24, 24), (80, 120, 160)).save(image_bytes, format="PNG")
    image_bytes.seek(0)

    with TestClient(main.app) as client:
        uploaded = client.post(
            "/api/assets/upload",
            files={"file": ("reference.png", image_bytes, "image/png")},
        )
        assert uploaded.status_code == 200
        asset_id = uploaded.json()["id"]

        created = client.post("/api/conversations", json={"title": "New conversation"})
        conversation_id = created.json()["conversation"]["id"]
        saved = client.post(
            f"/api/conversations/{conversation_id}/messages",
            json={"content": "Please use this as the source image", "asset_id": asset_id},
        )
        assert saved.status_code == 200
        message = saved.json()["message"]
        assert message["asset_id"] == asset_id
        assert message["asset_url"] == f"/api/assets/{asset_id}/file"



def test_basic_workflow_uses_selected_checkpoint_and_placeholders():
    workflow = build_basic_workflow(
        checkpoint="realisticVision.safetensors",
        prompt="__PROMPT__",
        negative_prompt="__NEGATIVE_PROMPT__",
        width=512,
        height=512,
        seed=12345,
    )
    assert workflow["1"]["inputs"]["ckpt_name"] == "realisticVision.safetensors"
    assert workflow["2"]["inputs"]["text"] == "__PROMPT__"
    assert workflow["3"]["inputs"]["text"] == "__NEGATIVE_PROMPT__"
    assert workflow["4"]["inputs"]["width"] == 512
    assert workflow["5"]["inputs"]["seed"] == 12345
    assert workflow["5"]["inputs"]["steps"] == 24
    assert workflow["5"]["inputs"]["cfg"] == 6.5
    assert workflow["5"]["inputs"]["sampler_name"] == "dpmpp_2m"
    assert workflow["5"]["inputs"]["scheduler"] == "karras"
    assert workflow["7"]["class_type"] == "SaveImage"



def test_loader_choices_reads_comfyui_model_dropdowns():
    info = {
        "LoraLoader": {
            "input": {
                "required": {
                    "lora_name": [["portrait/style.safetensors"], {"tooltip": "LoRA file"}]
                }
            }
        }
    }
    assert main._loader_choices(info, "LoraLoader", "lora_name") == ["portrait/style.safetensors"]


def test_model_catalog_scans_multiple_local_model_folders(tmp_path, monkeypatch):
    model_root = tmp_path / "models"
    checkpoint = model_root / "checkpoints" / "sample.safetensors"
    lora = model_root / "loras" / "portrait" / "style.safetensors"
    checkpoint.parent.mkdir(parents=True)
    lora.parent.mkdir(parents=True)
    checkpoint.write_bytes(b"checkpoint")
    lora.write_bytes(b"lora")
    monkeypatch.setattr(main, "COMFY_URL", "http://127.0.0.1:1")
    monkeypatch.setenv("COMFYUI_MODELS_ROOT", str(model_root))
    monkeypatch.delenv("COMFYUI_HOME", raising=False)
    monkeypatch.delenv("COMFYUI_MODELS_DIR", raising=False)

    with TestClient(main.app) as client:
        response = client.get("/api/models")

    assert response.status_code == 200
    payload = response.json()
    assert any(item["name"] == "sample.safetensors" for item in payload["categories"]["Checkpoint"])
    assert any(item["name"] == "portrait/style.safetensors" for item in payload["categories"]["LoRA"])
