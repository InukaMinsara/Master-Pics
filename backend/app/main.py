from __future__ import annotations

import base64
import json
import os
import platform
import secrets
import shutil
import sqlite3
import subprocess
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

import httpx
import psutil
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

APP_NAME = "Local AI Image Studio"
APP_VERSION = "0.1.0"
COMFY_URL = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "qwen3.5:4b").strip()
MAX_UPLOAD_BYTES = 20 * 1024 * 1024
ALLOWED_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/bmp": ".bmp",
}


def resolve_data_dir() -> Path:
    configured = os.environ.get("LOCAL_AI_STUDIO_HOME")
    if configured:
        return Path(configured).expanduser().resolve()
    if os.name == "nt" and Path("D:/").exists():
        return Path("D:/LocalAIImageStudio")
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        return Path(local_app_data) / "LocalAIImageStudio"
    return Path.home() / ".local-ai-image-studio"


DATA_DIR = resolve_data_dir()
UPLOAD_DIR = DATA_DIR / "uploads"
OUTPUT_DIR = DATA_DIR / "outputs"
PROJECT_DIR = DATA_DIR / "projects"
DB_PATH = DATA_DIR / "studio.sqlite3"


def ensure_storage() -> None:
    for directory in (DATA_DIR, UPLOAD_DIR, OUTPUT_DIR, PROJECT_DIR):
        directory.mkdir(parents=True, exist_ok=True)


@contextmanager
def database() -> Iterator[sqlite3.Connection]:
    ensure_storage()
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        connection.execute("""
            CREATE TABLE IF NOT EXISTS assets (
                id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                stored_name TEXT NOT NULL,
                content_type TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                width INTEGER NOT NULL,
                height INTEGER NOT NULL,
                created_at TEXT NOT NULL
            )
        """)
        connection.execute("""
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
        """)
        connection.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
                content TEXT NOT NULL DEFAULT '',
                asset_id TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY(conversation_id) REFERENCES conversations(id),
                FOREIGN KEY(asset_id) REFERENCES assets(id)
            )
        """)
        connection.execute("CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, created_at)")
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


app = FastAPI(title=APP_NAME, version=APP_VERSION, docs_url="/api/docs")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:1420",
        "http://localhost:1420",
        "http://tauri.localhost",
        "https://tauri.localhost",
        "tauri://localhost",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=1000)


class GenerateRequest(BaseModel):
    workflow: dict[str, Any] | None = None
    prompt: str = Field(min_length=1, max_length=12000)
    negative_prompt: str = Field(default="", max_length=12000)
    checkpoint: str | None = Field(default=None, max_length=240)
    width: int = Field(default=512, ge=256, le=768)
    height: int = Field(default=512, ge=256, le=768)
    seed: int | None = Field(default=None, ge=0, le=9007199254740991)

class ConversationCreate(BaseModel):
    title: str = Field(default="New conversation", min_length=1, max_length=120)


class MessageCreate(BaseModel):
    content: str = Field(default="", max_length=12000)
    asset_id: str | None = None


def read_nvidia_smi() -> dict[str, Any] | None:
    executable = shutil.which("nvidia-smi")
    if not executable:
        return None
    try:
        result = subprocess.run(
            [executable, "--query-gpu=name,memory.total,memory.used", "--format=csv,noheader,nounits"],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
        if result.returncode != 0 or not result.stdout.strip():
            return None
        parts = [part.strip() for part in result.stdout.strip().splitlines()[0].split(",")]
        if len(parts) < 3:
            return None
        return {
            "name": parts[0],
            "vram_total_mb": int(float(parts[1])),
            "vram_used_mb": int(float(parts[2])),
        }
    except (OSError, ValueError, subprocess.TimeoutExpired):
        return None


@app.get("/api/health")
def health() -> dict[str, Any]:
    ensure_storage()
    return {"status": "ok", "app": APP_NAME, "version": APP_VERSION, "data_dir": str(DATA_DIR)}


@app.get("/api/system")
def system_info() -> dict[str, Any]:
    memory = psutil.virtual_memory()
    gpu = read_nvidia_smi()
    return {
        "platform": platform.system(),
        "platform_version": platform.version(),
        "architecture": platform.machine(),
        "cpu": platform.processor() or platform.machine() or "Unknown CPU",
        "logical_cores": psutil.cpu_count(logical=True) or 1,
        "ram_total_gb": round(memory.total / (1024**3), 2),
        "ram_available_gb": round(memory.available / (1024**3), 2),
        "gpu_name": gpu["name"] if gpu else None,
        "gpu_vram_total_mb": gpu["vram_total_mb"] if gpu else None,
        "gpu_vram_used_mb": gpu["vram_used_mb"] if gpu else None,
        "cuda_available": False,
        "cuda_runtime": None,
        "profile": "nvidia" if gpu else "cpu",
        "gpu_note": "NVIDIA driver detected; inference runtime compatibility is checked when an AI engine is configured." if gpu else "No NVIDIA GPU detected; CPU-safe mode is recommended.",
    }


@app.get("/api/llm/status")
async def llm_status() -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=4) as client:
            response = await client.get(f"{OLLAMA_URL}/api/tags")
            response.raise_for_status()
            payload = response.json()
        installed = [
            str(item.get("name", ""))
            for item in payload.get("models", [])
            if isinstance(item, dict) and item.get("name")
        ]
        return {
            "available": True,
            "base_url": OLLAMA_URL,
            "model": OLLAMA_MODEL,
            "model_installed": OLLAMA_MODEL in installed,
            "models": installed,
        }
    except (httpx.HTTPError, ValueError) as error:
        return {
            "available": False,
            "base_url": OLLAMA_URL,
            "model": OLLAMA_MODEL,
            "model_installed": False,
            "models": [],
            "error": str(error),
        }


@app.get("/api/comfy/status")
async def comfy_status() -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            response = await client.get(f"{COMFY_URL}/system_stats")
            response.raise_for_status()
            return {"available": True, "base_url": COMFY_URL, "system_stats": response.json()}
    except (httpx.HTTPError, ValueError) as error:
        return {"available": False, "base_url": COMFY_URL, "error": str(error)}


@app.get("/api/comfy/queue")
async def comfy_queue() -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.get(f"{COMFY_URL}/queue")
            response.raise_for_status()
            return response.json()
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail=f"ComfyUI is unavailable: {error}") from error


@app.get("/api/comfy/object-info")
async def comfy_object_info() -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(f"{COMFY_URL}/object_info")
            response.raise_for_status()
            return response.json()
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail=f"ComfyUI is unavailable: {error}") from error


@app.post("/api/comfy/interrupt")
async def comfy_interrupt() -> dict[str, bool]:
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            response = await client.post(f"{COMFY_URL}/interrupt")
            response.raise_for_status()
            return {"interrupted": True}
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail=f"ComfyUI is unavailable: {error}") from error


def replace_placeholders(node: Any, prompt: str, negative: str) -> tuple[int, int]:
    prompt_hits = 0
    negative_hits = 0
    if isinstance(node, dict):
        for key, value in list(node.items()):
            if isinstance(value, str):
                prompt_hits += value.count("__PROMPT__")
                negative_hits += value.count("__NEGATIVE_PROMPT__")
                node[key] = value.replace("__PROMPT__", prompt).replace("__NEGATIVE_PROMPT__", negative)
            else:
                p_hits, n_hits = replace_placeholders(value, prompt, negative)
                prompt_hits += p_hits
                negative_hits += n_hits
    elif isinstance(node, list):
        for item in node:
            p_hits, n_hits = replace_placeholders(item, prompt, negative)
            prompt_hits += p_hits
            negative_hits += n_hits
    return prompt_hits, negative_hits

async def fetch_comfy_checkpoint_names() -> list[str]:
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            response = await client.get(f"{COMFY_URL}/object_info/CheckpointLoaderSimple")
            response.raise_for_status()
            payload = response.json()
        node = payload.get("CheckpointLoaderSimple", {})
        required = node.get("input", {}).get("required", {})
        options = required.get("ckpt_name", [[]])
        names = options[0] if isinstance(options, list) and options else []
        return [str(name) for name in names if isinstance(name, str)]
    except (httpx.HTTPError, ValueError, AttributeError):
        return []


def build_basic_workflow(checkpoint: str, prompt: str, negative_prompt: str, width: int, height: int, seed: int) -> dict[str, Any]:
    return {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": checkpoint}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": negative_prompt, "clip": ["1", 1]}},
        "4": {"class_type": "EmptyLatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
        "5": {"class_type": "KSampler", "inputs": {
            "seed": seed, "steps": 24, "cfg": 6.5, "sampler_name": "dpmpp_2m",
            "scheduler": "karras", "denoise": 1.0, "model": ["1", 0],
            "positive": ["2", 0], "negative": ["3", 0], "latent_image": ["4", 0],
        }},
        "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage", "inputs": {"filename_prefix": "MasterPics", "images": ["6", 0]}},
    }


@app.post("/api/generate")
async def generate(request: GenerateRequest) -> dict[str, Any]:
    if request.workflow is not None:
        workflow = json.loads(json.dumps(request.workflow))
    else:
        checkpoints = await fetch_comfy_checkpoint_names()
        checkpoint = request.checkpoint or (checkpoints[0] if checkpoints else None)
        if not checkpoints:
            raise HTTPException(
                status_code=503,
                detail="ComfyUI did not report any installed checkpoint models. Add a compatible .safetensors checkpoint to its models/checkpoints folder and refresh the model list.",
            )
        if checkpoint not in checkpoints:
            raise HTTPException(status_code=422, detail="The selected checkpoint is not currently available in ComfyUI. Refresh the model list and choose an installed model.")
        seed = request.seed if request.seed is not None else secrets.randbelow(2**32)
        workflow = build_basic_workflow(
            checkpoint, request.prompt, request.negative_prompt,
            request.width, request.height, seed,
        )

    prompt_hits, _ = replace_placeholders(workflow, request.prompt, request.negative_prompt)
    if prompt_hits == 0 and request.workflow is not None:
        raise HTTPException(
            status_code=422,
            detail="Workflow must contain __PROMPT__ in a text input. Add __NEGATIVE_PROMPT__ to the negative text input if needed.",
        )
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(f"{COMFY_URL}/prompt", json={"prompt": workflow})
            response.raise_for_status()
            return response.json()
    except httpx.HTTPStatusError as error:
        detail = error.response.text[:1200]
        raise HTTPException(status_code=422, detail=f"ComfyUI rejected the workflow: {detail}") from error
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail=f"ComfyUI is unavailable: {error}") from error


def _loader_choices(info: dict[str, Any], node_name: str, input_name: str) -> list[str]:
    node = info.get(node_name, {})
    required = node.get("input", {}).get("required", {})
    optional = node.get("input", {}).get("optional", {})
    value = required.get(input_name, optional.get(input_name, []))
    choices = value[0] if isinstance(value, list) and value else []
    return [str(item) for item in choices if isinstance(item, str)] if isinstance(choices, list) else []


@app.get("/api/models")
async def list_models() -> dict[str, Any]:
    """Return a read-only inventory of model files and model loaders exposed by ComfyUI."""
    category_nodes: dict[str, list[tuple[str, str]]] = {
        "Checkpoint": [("CheckpointLoaderSimple", "ckpt_name")],
        "LoRA": [("LoraLoader", "lora_name")],
        "VAE": [("VAELoader", "vae_name")],
        "Diffusion model": [("UNETLoader", "unet_name")],
        "Text encoder": [("CLIPLoader", "clip_name"), ("DualCLIPLoader", "clip_name1"), ("DualCLIPLoader", "clip_name2")],
        "ControlNet": [("ControlNetLoader", "control_net_name")],
        "Upscaler": [("UpscaleModelLoader", "model_name")],
        "CLIP Vision": [("CLIPVisionLoader", "clip_name")],
        "IP-Adapter": [("IPAdapterModelLoader", "ipadapter_file")],
        "Style model": [("StyleModelLoader", "style_model_name")],
    }
    category_dirs = {
        "Checkpoint": "checkpoints",
        "LoRA": "loras",
        "VAE": "vae",
        "Diffusion model": "diffusion_models",
        "Text encoder": "text_encoders",
        "ControlNet": "controlnet",
        "Upscaler": "upscale_models",
        "CLIP Vision": "clip_vision",
        "IP-Adapter": "ipadapter",
        "Style model": "style_models",
        "Other": "other",
    }
    extensions = {".safetensors", ".ckpt", ".pt", ".pth", ".bin", ".gguf"}
    categories: dict[str, list[dict[str, Any]]] = {name: [] for name in [*category_nodes, "Other"]}
    engine_nodes: list[str] = []
    engine_available = False
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.get(f"{COMFY_URL}/object_info")
            response.raise_for_status()
            object_info = response.json()
        engine_available = True
        for category, loaders in category_nodes.items():
            for node_name, input_name in loaders:
                if node_name in object_info and node_name not in engine_nodes:
                    engine_nodes.append(node_name)
                for name in _loader_choices(object_info, node_name, input_name):
                    if not any(str(item["name"]).lower() == name.lower() for item in categories[category]):
                        categories[category].append({
                            "name": name, "category": category, "source": "ComfyUI",
                            "path": None, "size_bytes": None, "available_in_loader": True,
                        })

        # Discover extra model choices exposed by newer or third-party ComfyUI loader nodes.
        for node_name, node_data in object_info.items():
            if not isinstance(node_data, dict) or "loader" not in str(node_name).lower():
                continue
            if node_name not in engine_nodes:
                engine_nodes.append(str(node_name))
            inputs = node_data.get("input", {})
            for section in ("required", "optional"):
                values = inputs.get(section, {}) if isinstance(inputs, dict) else {}
                if not isinstance(values, dict):
                    continue
                for input_name, spec in values.items():
                    if not (str(input_name).lower().endswith(("_name", "_file")) and isinstance(spec, list) and spec):
                        continue
                    choices = spec[0]
                    if not isinstance(choices, list):
                        continue
                    hint = (str(node_name) + " " + str(input_name)).lower()
                    if "lora" in hint:
                        category = "LoRA"
                    elif "vae" in hint:
                        category = "VAE"
                    elif "checkpoint" in hint or "ckpt" in hint:
                        category = "Checkpoint"
                    elif "unet" in hint or "diffusion" in hint:
                        category = "Diffusion model"
                    elif "clip" in hint or "text_encoder" in hint:
                        category = "Text encoder"
                    elif "controlnet" in hint:
                        category = "ControlNet"
                    elif "upscale" in hint:
                        category = "Upscaler"
                    elif "ipadapter" in hint:
                        category = "IP-Adapter"
                    else:
                        category = "Other"
                    for name in choices:
                        if isinstance(name, str) and not any(str(item["name"]).lower() == name.lower() for item in categories[category]):
                            categories[category].append({
                                "name": name, "category": category, "source": "ComfyUI",
                                "path": None, "size_bytes": None, "available_in_loader": True,
                            })
    except (httpx.HTTPError, ValueError, AttributeError):
        pass

    model_roots: list[Path] = []
    configured_root = os.environ.get("COMFYUI_MODELS_ROOT")
    if configured_root:
        model_roots.append(Path(configured_root).expanduser())
    comfy_home = os.environ.get("COMFYUI_HOME")
    if comfy_home:
        model_roots.append(Path(comfy_home).expanduser() / "models")
    configured_checkpoints = os.environ.get("COMFYUI_MODELS_DIR")
    if configured_checkpoints:
        model_roots.append(Path(configured_checkpoints).expanduser().parent)
    model_roots.append(Path.home() / "ComfyUI" / "models")

    for category, folder_name in category_dirs.items():
        seen = {str(item["name"]).lower() for item in categories[category]}
        for root in model_roots:
            folder = root if root.name.lower() == folder_name.lower() else root / folder_name
            if not folder.is_dir():
                continue
            try:
                for path in folder.rglob("*"):
                    if not path.is_file() or path.suffix.lower() not in extensions:
                        continue
                    relative_name = str(path.relative_to(folder)).replace("\\", "/")
                    if relative_name.lower() in seen:
                        continue
                    seen.add(relative_name.lower())
                    try:
                        size = path.stat().st_size
                    except OSError:
                        size = None
                    categories[category].append({
                        "name": relative_name, "category": category, "source": "filesystem",
                        "path": str(path.resolve()), "size_bytes": size,
                        "available_in_loader": False,
                    })
            except OSError:
                continue

    models = [item for category_items in categories.values() for item in category_items]
    return {
        "models": models,
        "categories": categories,
        "engine_available": engine_available,
        "engine_nodes": engine_nodes,
        "model_root_candidates": [str(path) for path in model_roots if path.exists()],
        "note": "Inventory is read-only. Models not exposed by a loader may need a compatible workflow or custom nodes.",
    }

@app.get("/api/storage")
def storage_info() -> dict[str, Any]:
    ensure_storage()
    usage = shutil.disk_usage(DATA_DIR)

    def directory_size(folder: Path) -> int:
        total = 0
        if folder.exists():
            for item in folder.rglob("*"):
                try:
                    if item.is_file():
                        total += item.stat().st_size
                except OSError:
                    continue
        return total

    return {
        "data_dir": str(DATA_DIR),
        "disk_total_bytes": usage.total,
        "disk_free_bytes": usage.free,
        "uploads_bytes": directory_size(UPLOAD_DIR),
        "outputs_bytes": directory_size(OUTPUT_DIR),
    }


@app.get("/api/projects")
def get_projects() -> dict[str, list[dict[str, Any]]]:
    with database() as connection:
        rows = connection.execute(
            "SELECT id, name, description, created_at, updated_at FROM projects ORDER BY updated_at DESC"
        ).fetchall()
    return {"projects": [dict(row) for row in rows]}


@app.post("/api/projects")
def create_project(project: ProjectCreate) -> dict[str, Any]:
    project_id = str(uuid.uuid4())
    timestamp = now_iso()
    record = {
        "id": project_id,
        "name": project.name.strip(),
        "description": project.description.strip(),
        "created_at": timestamp,
        "updated_at": timestamp,
    }
    with database() as connection:
        connection.execute(
            "INSERT INTO projects (id, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            (record["id"], record["name"], record["description"], timestamp, timestamp),
        )
    return record


@app.post("/api/assets/upload")
async def upload_asset(file: UploadFile = File(...)) -> dict[str, Any]:
    content_type = (file.content_type or "").lower()
    suffix = ALLOWED_TYPES.get(content_type)
    if not suffix:
        guessed = Path(file.filename or "").suffix.lower()
        suffix = guessed if guessed in set(ALLOWED_TYPES.values()) else None
    if not suffix:
        raise HTTPException(status_code=415, detail="Supported formats: PNG, JPG, WEBP and BMP.")
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds the 20 MB upload limit.")
    try:
        from io import BytesIO
        from PIL import Image
        image = Image.open(BytesIO(data))
        image.verify()
        image = Image.open(BytesIO(data))
        width, height = image.size
        if width < 1 or height < 1 or width * height > 40_000_000:
            raise ValueError("Image dimensions exceed the supported safety limit.")
        detected_format = (image.format or "").upper()
        if detected_format not in {"PNG", "JPEG", "WEBP", "BMP"}:
            raise ValueError("Unsupported image content.")
    except Exception as error:
        raise HTTPException(status_code=422, detail=f"Invalid image file: {error}") from error

    ensure_storage()
    asset_id = str(uuid.uuid4())
    stored_name = asset_id + suffix
    (UPLOAD_DIR / stored_name).write_bytes(data)
    timestamp = now_iso()
    safe_name = Path(file.filename or ("image" + suffix)).name[:180]
    with database() as connection:
        connection.execute(
            "INSERT INTO assets (id, filename, stored_name, content_type, size_bytes, width, height, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (asset_id, safe_name, stored_name, content_type or "application/octet-stream", len(data), width, height, timestamp),
        )
    return {
        "id": asset_id, "filename": safe_name, "content_type": content_type,
        "size_bytes": len(data), "width": width, "height": height, "created_at": timestamp,
    }


def get_asset(asset_id: str) -> sqlite3.Row:
    with database() as connection:
        row = connection.execute("SELECT * FROM assets WHERE id = ?", (asset_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Asset not found.")
    return row


def conversation_record(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row["title"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def message_record(row: sqlite3.Row) -> dict[str, Any]:
    asset_id = row["asset_id"]
    return {
        "id": row["id"],
        "conversation_id": row["conversation_id"],
        "role": row["role"],
        "content": row["content"],
        "asset_id": asset_id,
        "asset_url": f"/api/assets/{asset_id}/file" if asset_id else None,
        "created_at": row["created_at"],
    }


@app.get("/api/conversations")
def list_conversations() -> dict[str, list[dict[str, Any]]]:
    with database() as connection:
        rows = connection.execute(
            "SELECT * FROM conversations ORDER BY updated_at DESC"
        ).fetchall()
    return {"conversations": [conversation_record(row) for row in rows]}


@app.post("/api/conversations")
def create_conversation(request: ConversationCreate) -> dict[str, Any]:
    conversation_id = str(uuid.uuid4())
    timestamp = now_iso()
    record = {
        "id": conversation_id,
        "title": request.title.strip() or "New conversation",
        "created_at": timestamp,
        "updated_at": timestamp,
    }
    with database() as connection:
        connection.execute(
            "INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (record["id"], record["title"], timestamp, timestamp),
        )
    return {"conversation": record, "messages": []}


@app.get("/api/conversations/{conversation_id}")
def get_conversation(conversation_id: str) -> dict[str, Any]:
    with database() as connection:
        conversation = connection.execute(
            "SELECT * FROM conversations WHERE id = ?", (conversation_id,)
        ).fetchone()
        if conversation is None:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        rows = connection.execute(
            "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at, rowid",
            (conversation_id,),
        ).fetchall()
    return {
        "conversation": conversation_record(conversation),
        "messages": [message_record(row) for row in rows],
    }


@app.post("/api/conversations/{conversation_id}/messages")
async def add_conversation_message(
    conversation_id: str, request: MessageCreate
) -> dict[str, Any]:
    content = request.content.strip()
    if not content and not request.asset_id:
        raise HTTPException(status_code=422, detail="Write a message or attach an image.")
    if request.asset_id:
        get_asset(request.asset_id)
    message_id = str(uuid.uuid4())
    timestamp = now_iso()
    with database() as connection:
        conversation = connection.execute(
            "SELECT * FROM conversations WHERE id = ?", (conversation_id,)
        ).fetchone()
        if conversation is None:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        connection.execute(
            "INSERT INTO messages (id, conversation_id, role, content, asset_id, created_at) VALUES (?, ?, 'user', ?, ?, ?)",
            (message_id, conversation_id, content, request.asset_id, timestamp),
        )
        title = conversation["title"]
        if title == "New conversation":
            title_source = content or "Image editing"
            title = title_source[:52] + ("…" if len(title_source) > 52 else "")
        connection.execute(
            "UPDATE conversations SET title = ?, updated_at = ? WHERE id = ?",
            (title, timestamp, conversation_id),
        )
        user_row = connection.execute(
            "SELECT * FROM messages WHERE id = ?", (message_id,)
        ).fetchone()
        updated = connection.execute(
            "SELECT * FROM conversations WHERE id = ?", (conversation_id,)
        ).fetchone()

    assistant_message = None
    execution_detail = "Your message was saved locally. The configured local chat model is not available; no AI response was generated."
    execution_state = "unavailable"
    try:
        with database() as connection:
            history = connection.execute(
                """
                SELECT m.*, a.stored_name
                FROM messages AS m
                LEFT JOIN assets AS a ON a.id = m.asset_id
                WHERE m.conversation_id = ?
                ORDER BY m.created_at DESC, m.rowid DESC
                LIMIT 12
                """,
                (conversation_id,),
            ).fetchall()

        ollama_messages: list[dict[str, Any]] = [{
            "role": "system",
            "content": (
                "You are Master-Pics, a helpful local creative image assistant. "
                "You can discuss ideas, inspect attached images, explain visual details, "
                "and write clear image-generation or editing prompts. You cannot directly "
                "change image pixels or generate an image in this chat endpoint. Never claim "
                "that an image was edited, generated, saved, or changed. When the user asks "
                "for an image edit, explain the edit briefly and provide a polished prompt "
                "they can use in the Create workspace. Be honest when a feature is not yet "
                "connected. Keep answers clear, friendly, and reasonably concise. "
                "Do not identify yourself by the underlying model or provider."
            ),
        }]
        image_count = 0
        for row in reversed(history):
            message_text = row["content"] or ("Please inspect the attached image." if row["stored_name"] else "")
            item: dict[str, Any] = {"role": row["role"], "content": message_text}
            if row["stored_name"] and image_count < 3:
                image_path = UPLOAD_DIR / row["stored_name"]
                if image_path.is_file():
                    from io import BytesIO
                    from PIL import Image
                    with Image.open(image_path) as source:
                        preview = source.convert("RGB")
                        preview.thumbnail((1280, 1280))
                        buffer = BytesIO()
                        preview.save(buffer, format="JPEG", quality=82, optimize=True)
                    item["images"] = [base64.b64encode(buffer.getvalue()).decode("ascii")]
                    image_count += 1
            ollama_messages.append(item)

        async with httpx.AsyncClient(timeout=httpx.Timeout(300.0, connect=5.0)) as client:
            response = await client.post(
                f"{OLLAMA_URL}/api/chat",
                json={
                    "model": OLLAMA_MODEL,
                    "messages": ollama_messages,
                    "stream": False,
                    "keep_alive": 0,
                    "options": {"num_ctx": 4096, "num_predict": 512, "temperature": 0.55},
                },
            )
            response.raise_for_status()
            payload = response.json()
        assistant_content = str(payload.get("message", {}).get("content", "")).strip()
        if not assistant_content:
            raise ValueError("The local model returned an empty response.")

        assistant_id = str(uuid.uuid4())
        assistant_timestamp = now_iso()
        with database() as connection:
            connection.execute(
                "INSERT INTO messages (id, conversation_id, role, content, asset_id, created_at) VALUES (?, ?, 'assistant', ?, NULL, ?)",
                (assistant_id, conversation_id, assistant_content, assistant_timestamp),
            )
            connection.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?",
                (assistant_timestamp, conversation_id),
            )
            assistant_row = connection.execute(
                "SELECT * FROM messages WHERE id = ?", (assistant_id,)
            ).fetchone()
            updated = connection.execute(
                "SELECT * FROM conversations WHERE id = ?", (conversation_id,)
            ).fetchone()
        assistant_message = message_record(assistant_row)
        execution_state = "completed"
        execution_detail = f"Local AI replied using {OLLAMA_MODEL}. Image generation and pixel editing still run through the separate local image engine."
    except httpx.HTTPStatusError as error:
        if error.response.status_code == 404:
            execution_detail = (
                f"Your message was saved locally, but model {OLLAMA_MODEL} is not installed. "
                f"Run 'ollama pull {OLLAMA_MODEL}' in PowerShell to download it. No model was downloaded automatically."
            )
        else:
            execution_detail = f"Your message was saved locally, but Ollama returned an error: {error.response.text[:300]}"
    except httpx.ConnectError:
        execution_detail = (
            "Your message was saved locally, but Ollama is not running. Start Ollama for Windows and send the message again."
        )
    except (httpx.HTTPError, ValueError, OSError) as error:
        execution_detail = f"Your message was saved locally, but the local model could not answer: {str(error)[:300]}"

    return {
        "conversation": conversation_record(updated),
        "message": message_record(user_row),
        "assistant_message": assistant_message,
        "execution": {"state": execution_state, "detail": execution_detail},
    }


@app.get("/api/assets/{asset_id}/file")
def get_asset_file(asset_id: str) -> FileResponse:
    row = get_asset(asset_id)
    path = UPLOAD_DIR / row["stored_name"]
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Stored image is missing.")
    return FileResponse(path, media_type=row["content_type"], filename=row["filename"])


@app.get("/api/assets/{asset_id}/analyze")
def analyze_asset(asset_id: str) -> dict[str, Any]:
    row = get_asset(asset_id)
    path = UPLOAD_DIR / row["stored_name"]
    try:
        from PIL import Image, ImageStat
        with Image.open(path) as source:
            width, height = source.size
            image_format, mode = source.format or "Unknown", source.mode
            source.thumbnail((512, 512))
            image = source.convert("RGB")
            stats = ImageStat.Stat(image)
            average = [round(value, 1) for value in stats.mean]
    except Exception as error:
        raise HTTPException(status_code=422, detail=f"Could not analyze image: {error}") from error
    return {
        "asset_id": asset_id, "filename": row["filename"], "width": width, "height": height,
        "format": image_format, "mode": mode, "megapixels": round(width * height / 1_000_000, 2),
        "average_rgb": average, "brightness_estimate": round(sum(average) / 3, 1),
    }


def validate_prompt_id(prompt_id: str) -> None:
    try:
        uuid.UUID(prompt_id)
    except (ValueError, AttributeError) as error:
        raise HTTPException(status_code=400, detail="Invalid generation ID.") from error


async def fetch_generation_record(prompt_id: str) -> dict[str, Any] | None:
    validate_prompt_id(prompt_id)
    async with httpx.AsyncClient(timeout=8) as client:
        response = await client.get(f"{COMFY_URL}/history/{prompt_id}")
        response.raise_for_status()
        payload = response.json()
    return payload.get(prompt_id)


def flatten_output_images(record: dict[str, Any]) -> list[dict[str, str]]:
    images: list[dict[str, str]] = []
    outputs = record.get("outputs", {})
    if not isinstance(outputs, dict):
        return images
    for node_output in outputs.values():
        if not isinstance(node_output, dict):
            continue
        node_images = node_output.get("images", [])
        if not isinstance(node_images, list):
            continue
        for image in node_images:
            if isinstance(image, dict) and isinstance(image.get("filename"), str):
                images.append({
                    "filename": image["filename"],
                    "subfolder": str(image.get("subfolder", "")),
                    "type": str(image.get("type", "output")),
                })
    return images


@app.get("/api/generations/{prompt_id}")
async def generation_status(prompt_id: str) -> dict[str, Any]:
    try:
        record = await fetch_generation_record(prompt_id)
        if record is None:
            async with httpx.AsyncClient(timeout=5) as client:
                response = await client.get(f"{COMFY_URL}/queue")
                response.raise_for_status()
                queue = response.json()
            state = "queued"
            for item in queue.get("queue_running", []):
                if isinstance(item, list) and len(item) > 1 and item[1] == prompt_id:
                    state = "running"
                    break
            return {"prompt_id": prompt_id, "state": state, "images": []}
        status = record.get("status", {})
        completed = bool(status.get("completed")) if isinstance(status, dict) else False
        status_text = str(status.get("status_str", "")) if isinstance(status, dict) else ""
        state = "completed" if completed else "failed" if status_text.lower() == "error" else "running"
        images = flatten_output_images(record)
        return {
            "prompt_id": prompt_id,
            "state": state,
            "images": [
                {"url": f"/api/generations/{prompt_id}/images/{index}"}
                for index, _ in enumerate(images)
            ],
        }
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail=f"Could not read ComfyUI generation status: {error}") from error


@app.get("/api/generations/{prompt_id}/images/{image_index}")
async def generation_image(prompt_id: str, image_index: int) -> Response:
    try:
        record = await fetch_generation_record(prompt_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Generation output is not ready.")
        images = flatten_output_images(record)
        if image_index < 0 or image_index >= len(images):
            raise HTTPException(status_code=404, detail="Generated image not found.")
        image = images[image_index]
        filename = image["filename"]
        subfolder = image["subfolder"]
        if Path(filename).name != filename or ".." in Path(subfolder).parts:
            raise HTTPException(status_code=422, detail="ComfyUI returned an unsafe output path.")
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.get(
                f"{COMFY_URL}/view",
                params={"filename": filename, "subfolder": subfolder, "type": image["type"]},
            )
            response.raise_for_status()
            content_type = response.headers.get("content-type", "application/octet-stream")
            if not content_type.startswith("image/"):
                raise HTTPException(status_code=422, detail="ComfyUI output is not an image.")
            extension = Path(filename).suffix.lower()
            if extension not in {".png", ".jpg", ".jpeg", ".webp", ".bmp"}:
                extension = {
                    "image/png": ".png",
                    "image/jpeg": ".jpg",
                    "image/webp": ".webp",
                    "image/bmp": ".bmp",
                }.get(content_type, ".png")
            ensure_storage()
            output_path = OUTPUT_DIR / f"{prompt_id}_{image_index}{extension}"
            if not output_path.exists():
                output_path.write_bytes(response.content)
            return FileResponse(output_path, media_type=content_type, filename=output_path.name)
    except httpx.HTTPError as error:
        raise HTTPException(status_code=503, detail=f"Could not retrieve generated image: {error}") from error


@app.get("/api/gallery")
def gallery_items() -> dict[str, list[dict[str, Any]]]:
    items: list[dict[str, Any]] = []
    with database() as connection:
        assets = connection.execute(
            "SELECT id, filename, size_bytes, created_at FROM assets ORDER BY created_at DESC"
        ).fetchall()
    for asset in assets:
        items.append({
            "id": asset["id"],
            "filename": asset["filename"],
            "kind": "upload",
            "size_bytes": asset["size_bytes"],
            "created_at": asset["created_at"],
            "url": f"/api/assets/{asset['id']}/file",
        })
    ensure_storage()
    for path in OUTPUT_DIR.iterdir():
        if path.is_file() and path.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".bmp"}:
            try:
                stat = path.stat()
            except OSError:
                continue
            items.append({
                "id": path.name,
                "filename": path.name,
                "kind": "generated",
                "size_bytes": stat.st_size,
                "created_at": datetime.fromtimestamp(stat.st_mtime, timezone.utc).isoformat(),
                "url": f"/api/outputs/{path.name}",
            })
    items.sort(key=lambda item: item["created_at"], reverse=True)
    return {"items": items}


@app.get("/api/outputs/{filename}")
def get_generated_output(filename: str) -> FileResponse:
    if Path(filename).name != filename or Path(filename).suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp", ".bmp"}:
        raise HTTPException(status_code=400, detail="Invalid output filename.")
    path = OUTPUT_DIR / filename
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Generated output not found.")
    return FileResponse(path, filename=path.name)


@app.get("/api/jobs")
async def jobs_status() -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            response = await client.get(f"{COMFY_URL}/queue")
            response.raise_for_status()
            return response.json()
    except httpx.HTTPError:
        return {"queue_running": [], "queue_pending": [], "available": False}
