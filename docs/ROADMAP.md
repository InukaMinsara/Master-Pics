# Development roadmap

The product's defining experience is conversational image editing, supported by image-to-image. Text-to-image is an additional creation mode.

## Phase 0 — Foundation (current)
- Tauri 2 + React + TypeScript desktop shell
- Local FastAPI service on loopback
- System and NVIDIA driver diagnostics
- ComfyUI health check and generic API workflow submission
- SQLite local projects
- Local image upload and basic pixel / metadata analysis
- Storage overview and Windows development scripts

## Phase 1 — Core conversational editing
- Chat-first studio UI with persistent conversations
- Image attachments and explicit source-image selection
- Local LLM adapter for interpreting natural-language edit requests
- Local vision adapter for optional image understanding
- Chat message, attachment, edit-job, and image-revision data model
- Multi-turn editing that uses the latest selected revision by default
- Clear capability / model / runtime status; no simulated successful edits

## Phase 2 — Image-to-image and reliable image execution
- Built-in, versioned ComfyUI workflow templates
- Image-to-image source upload and optional reference image
- Denoise / transformation strength and supported resolution controls
- Job progress, cancellation, structured errors, and retry
- Model compatibility checks and VRAM-aware presets
- Compare original and edited revisions; keep source files immutable

## Phase 3 — Editing tools
- Masked inpainting and outpainting
- Background removal and replacement
- Variations, upscaling, and restoration
- Non-destructive editor with masks and layers
- Per-edit revision history and undo / redo

## Phase 4 — Creation and professional workflows
- Text-to-image presets and advanced generation controls
- Project asset library and searchable gallery
- Prompt / conversation search and prompt library
- Visual workflow editor for advanced users
- Backup, restore, and safe storage relocation
- Package the Python backend as a managed sidecar and validate the Windows installer

## Completion criteria

A feature is not complete until its local model/runtime integration, user interface, persistence, error handling, and tests are verified. Model-dependent features must report hardware and model limitations honestly. Model downloads require explicit approval; no cloud AI fallback is allowed.
