# Local AI Image Studio

A premium, offline-first Windows desktop creative studio for local image generation, image upload and analysis, project management, and modular editing tools.

**Current release stage: foundation / developer preview.** The repository contains a Tauri 2 + React desktop shell and a local Python service. It is not yet a complete production installer: the Python backend still runs through the development launcher, ComfyUI is installed separately, and model-dependent modules are being added incrementally.

## Implemented in the foundation

- Premium dark desktop workspace and navigation
- Local backend health and machine diagnostics
- NVIDIA driver / VRAM detection through nvidia-smi
- CPU-safe profile reporting when no NVIDIA GPU is detected
- ComfyUI local health check, API-format workflow submission, job polling and generated-image preview
- Prompt and negative-prompt placeholder replacement
- SQLite local project creation
- Local image upload with format and dimension validation
- Basic image dimensions, color mode, average RGB and brightness analysis
- Unit tests for workflow placeholder parsing, output metadata and generation ID validation
- Local disk and workspace usage overview
- Windows PowerShell development scripts
- GitHub Actions frontend build and backend syntax validation

## Not yet implemented

The AI chat, local vision assistant, non-destructive photo editor, background removal, upscaler, visual workflow builder, generation gallery/history, and packaged Python sidecar are roadmap items. The interface labels unfinished modules honestly; it does not pretend they are already functional.

## Architecture

- Tauri 2 desktop host
- React + TypeScript + Vite
- FastAPI local orchestration service
- ComfyUI local image engine
- SQLite project and upload metadata
- Local filesystem storage

## Windows development setup

Prerequisites: Node.js LTS, Rust stable, Python 3.11+, Microsoft C++ Build Tools, and WebView2 Runtime.

Run in PowerShell from the repository directory:

    .\scripts\setup.ps1
    .\scripts\dev.ps1

The first run installs development dependencies. No AI model weights are downloaded by these scripts.

## Image generation

Install and start ComfyUI separately at 127.0.0.1:8188. Create a workflow using a compatible locally installed checkpoint and export it in API format. Add the placeholder __PROMPT__ to the positive text input and __NEGATIVE_PROMPT__ to the negative text input. Import that JSON in the app's Generate section.

## Local storage and privacy

The development launcher selects D:\\LocalAIImageStudio when D: exists; otherwise it uses the current user's LocalAppData folder. LOCAL_AI_STUDIO_HOME overrides the path.

No cloud AI provider or image-upload service is included. Model weights are not in Git and are never downloaded automatically. See docs/PRIVACY.md and docs/ROADMAP.md.
