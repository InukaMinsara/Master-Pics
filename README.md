# Master-Pics

A local-first Windows desktop **conversational AI image editor**. The primary experience is chatting with a local AI to iteratively edit images, with image-to-image as a first-class workflow and text-to-image as an additional creation mode.

**Current release stage: foundation / developer preview.** The repository contains a Tauri 2 + React desktop shell and a local Python service. Local Ollama chat (including image understanding) and a built-in ComfyUI text-to-image workflow are connected when their local services and model files are installed. It is not yet a complete production installer or a full multi-turn image editor.

## Product priorities

1. **Chat-based image editing:** attach an image, describe an edit in natural language, receive the result in the conversation, and continue refining the latest result in follow-up messages.
2. **Image-to-image:** use a source image, optional separate reference image, prompt, and transformation-strength control to create a new version without overwriting the source.
3. **Text-to-image:** create images from prompts through a local image model.
4. **Editing tools:** inpainting, outpainting, background removal/replacement, variations, upscaling, and restoration.
5. **Project library:** conversations, images, immutable revisions, compare/restore, gallery, and local storage management.

See [Product requirements](docs/PRODUCT_REQUIREMENTS.md), [Architecture](docs/ARCHITECTURE.md), and [Roadmap](docs/ROADMAP.md).

## Implemented in the foundation

- Premium dark desktop workspace and navigation
- Local backend health and machine diagnostics
- NVIDIA driver / VRAM detection through nvidia-smi
- ComfyUI local health check, installed-checkpoint discovery, built-in SD checkpoint workflow, API-format workflow submission, job polling and generated-image preview
- Ollama local chat API with conversation context and attached-image understanding
- Explicit local model status and checkpoint selection; no automatic model downloads
- Prompt and negative-prompt placeholder replacement
- SQLite local project creation
- Local image upload with format and dimension validation
- Persistent on-device chat conversations, text messages, and image attachments
- Chat UI with conversation switching, local assistant replies and a clear notice when the model is unavailable
- Basic image dimensions, color mode, average RGB and brightness analysis
- Unit tests for workflow placeholder parsing, output metadata and generation ID validation
- Local disk and workspace usage overview
- Windows PowerShell development scripts
- GitHub Actions frontend build and backend syntax validation

## Not yet implemented

The local assistant can discuss ideas and inspect attached images, but it does not yet execute pixel edits from Chat or return generated images into the conversation. Multi-turn image editing, image-to-image execution, inpainting, outpainting, background tools, upscaling, immutable image revision history, and the packaged Python sidecar are not yet implemented. The Create page currently runs a basic local text-to-image workflow with a compatible installed checkpoint.

## Planned local architecture

- Tauri 2 desktop host
- React + TypeScript + Vite
- FastAPI local orchestration service
- Ollama local language / vision model for chat and image understanding
- ComfyUI local diffusion checkpoints for image generation
- ComfyUI local image execution engine
- SQLite conversations, messages, projects, and image-revision metadata
- Local filesystem for original images, masks, and edited outputs

No cloud AI provider or image-upload service is part of the product design. Prompts, images, and chat history must remain on-device. Model weights are not stored in Git and are never downloaded automatically; the user must approve model installation.

## Windows development setup

Prerequisites: Node.js LTS, Rust stable, Python 3.11+, Microsoft C++ Build Tools, and WebView2 Runtime.

Run in PowerShell from the repository directory:

    .\scripts\setup.ps1
    .\scripts\dev.ps1

The first run installs development dependencies. No AI model weights are downloaded by these scripts.

### Local Chat AI

Install [Ollama for Windows](https://ollama.com/download/windows). To keep model files on D: rather than filling the Windows system drive, set the model directory before pulling a model:

    New-Item -ItemType Directory -Force D:\LocalAIModels\Ollama
    [Environment]::SetEnvironmentVariable("OLLAMA_MODELS", "D:\LocalAIModels\Ollama", "User")

Completely exit and reopen Ollama so it reads the new environment variable, then run:

    ollama pull qwen3.5:4b

Master-Pics connects to Ollama at http://127.0.0.1:11434. The default model is qwen3.5:4b; set OLLAMA_MODEL to use another installed Ollama model. The selected model is unloaded after each reply to make VRAM available for image generation.

### Local Image Generation

Install and start [ComfyUI](https://www.comfy.org/download) at http://127.0.0.1:8188. Place a compatible Stable Diffusion checkpoint (.safetensors or .ckpt) in ComfyUI's `models/checkpoints` folder, then refresh the model list in Master-Pics. The Create page can run a built-in 512×512, single-image text-to-image workflow without importing workflow JSON. Actual speed and memory use depend on the installed checkpoint, ComfyUI, drivers and other running apps. Imported ComfyUI API workflows remain available for advanced use.
### Universal Local Model Manager

The Models page performs a read-only scan of ComfyUI's live `/object_info` loader choices and common local model folders. It groups discovered files by role, including checkpoints, LoRAs, diffusion models, text encoders, VAEs, ControlNet, upscalers, CLIP Vision, IP-Adapter and style models. Newer or third-party loader nodes are inspected for model dropdowns and shown under the closest detected category or Other.

ComfyUI remains the execution adapter: a model file alone does not guarantee that a generation workflow can load it. Model families may require matching text encoders, VAEs, custom nodes and a family-specific graph. The Models page does not download, move, rename or delete weights. To use a model family that is not handled by the built-in checkpoint workflow, open Create → Advanced workflow → Import JSON and choose a **ComfyUI API-format** workflow. The workflow must include `__PROMPT__` in its positive text input; `__NEGATIVE_PROMPT__` is optional. Export the API-format workflow from ComfyUI, not the regular UI workflow format.

Set `COMFYUI_MODELS_ROOT` to the ComfyUI `models` directory if your installation is not in the default location. Alternatively, set `COMFYUI_HOME` to the ComfyUI root, or `COMFYUI_MODELS_DIR` to its checkpoints directory. Restart the local service after changing environment variables, then use Models → Scan again.

## Current image generation foundation

The Create page includes a basic built-in text-to-image graph for a compatible local checkpoint. Advanced users can still import a ComfyUI API-format workflow that contains __PROMPT__ and __NEGATIVE_PROMPT__ placeholders. Image-to-image and chat-triggered pixel editing are still separate upcoming integrations.

## Local storage and privacy

The development launcher selects D:\\LocalAIImageStudio when D: exists; otherwise it uses the current user's LocalAppData folder. LOCAL_AI_STUDIO_HOME overrides the path.

No AI cloud fallback, hidden image uploads, or telemetry is allowed. No cleanup or model download runs automatically. See docs/PRIVACY.md.
