# Local AI Image Studio

A premium, offline-first Windows desktop creative studio for local image generation, editing, analysis, and project management.

## Project status

This repository is the initial foundation. The desktop shell, system diagnostics, local Python service, ComfyUI adapter, and setup documentation are being built in modular phases. Features that require model weights are explicitly marked as requiring a compatible local model.

## Planned architecture

- Tauri 2 desktop host
- React + TypeScript + Vite frontend
- Python local orchestration service
- ComfyUI integration for image workflows
- SQLite project and generation metadata
- Local-only image and model storage

## Development

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

## Privacy

No cloud inference is included. Model downloads and updates must always be user-initiated. User images and projects remain local.
