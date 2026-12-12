# Master-Pics

A local-first Windows desktop **conversational AI image editor**. The primary experience is chatting with a local AI to iteratively edit images, with image-to-image as a first-class workflow and text-to-image as an additional creation mode.

**Current release stage: foundation / developer preview.** The repository contains a Tauri 2 + React desktop shell and a local Python service. It is not yet a complete production installer or a working Gemini-style image editor. The chat editor, image-to-image pipelines, local language-model adapter, and revision history are still being implemented.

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
- ComfyUI local health check, API-format workflow submission, job polling and generated-image preview
- Prompt and negative-prompt placeholder replacement
- SQLite local project creation
- Local image upload with format and dimension validation
- Persistent on-device chat conversations, text messages, and image attachments
- Chat UI with conversation switching and explicit notice when the editing model is not configured
- Basic image dimensions, color mode, average RGB and brightness analysis
- Unit tests for workflow placeholder parsing, output metadata and generation ID validation
- Local disk and workspace usage overview
- Windows PowerShell development scripts
- GitHub Actions frontend build and backend syntax validation

## Not yet implemented

The local conversational UI and persisted message / image attachment history are implemented, but the actual local LLM response, multi-turn image edits, image-to-image execution UI and pipelines, local vision adapter, immutable image revision history, inpainting, outpainting, background tools, upscaling, and packaged Python sidecar are not yet implemented. Existing placeholder pages are not working AI features and do not simulate successful edits.

## Planned local architecture

- Tauri 2 desktop host
- React + TypeScript + Vite
- FastAPI local orchestration service
- Local language model for conversational edit understanding
- Optional local vision model for image understanding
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

## Current image generation foundation

The current Generate page can submit an imported ComfyUI API-format workflow. Install and start ComfyUI separately at 127.0.0.1:8188, create a workflow with a compatible locally installed checkpoint, and include __PROMPT__ in its positive text input and __NEGATIVE_PROMPT__ in its negative text input. This is a developer foundation, not the planned user-facing chat or image-to-image workflow.

## Local storage and privacy

The development launcher selects D:\\LocalAIImageStudio when D: exists; otherwise it uses the current user's LocalAppData folder. LOCAL_AI_STUDIO_HOME overrides the path.

No AI cloud fallback, hidden image uploads, or telemetry is allowed. No cleanup or model download runs automatically. See docs/PRIVACY.md.
