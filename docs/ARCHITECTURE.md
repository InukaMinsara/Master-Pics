# Product architecture and trust boundaries

## Product goal

Master-Pics is a local-first, conversational AI image studio. Its primary experience is editing images through a natural-language conversation, with image-to-image editing as a first-class workflow. It is not only a text-to-image generator.

The user should be able to:
1. Attach or open a source image and ask for an edit in ordinary language.
2. Receive an edited image in the conversation, then request follow-up changes without restarting from the original.
3. Use image-to-image with a source image, an optional separate visual reference, a prompt, and a controllable transformation strength.
4. Compare revisions, reopen earlier results, and choose which revision becomes the current working image.
5. Use text-to-image generation as another creation mode.

## Runtime components

- Tauri 2 provides the Windows desktop shell and installer.
- React + TypeScript provides the interface.
- FastAPI runs locally on 127.0.0.1:8765.
- ComfyUI is the local image execution engine, normally at 127.0.0.1:8188.
- Ollama at 127.0.0.1:11434 provides the local chat and vision-language API.
- ComfyUI at 127.0.0.1:8188 executes local image workflows and checkpoint models.
- The current Ollama chat adapter carries recent conversation context and up to three recent image attachments; it helps plan edits but does not claim to perform pixel editing.
- SQLite stores projects, conversations, messages, model metadata, and image revision relationships.
- The filesystem stores uploaded source images, generated outputs, masks, and revision metadata.

The frontend calls only the local FastAPI service. AI orchestration and image execution must remain on-device. No cloud AI API fallback, hidden uploads, telemetry, or automatic model downloads are permitted. Model installation and any optional network-based update must require explicit user approval.

## Core workflows

### Conversational editing (primary)

- A conversation can contain text messages, image attachments, edit requests, and generated image results.
- An edit turn must identify the selected source revision, preserve conversation context, and produce a new revision rather than overwrite the source.
- Follow-up requests should use the latest selected revision by default. The user can explicitly choose an earlier revision as the source.
- Each result must retain its parent revision, prompt, workflow parameters, selected model, seed when available, and timestamp.
- The assistant must report when an operation is unsupported or unavailable; it must not fabricate a successful edit.

### Image-to-image

- Accept a source image plus a natural-language prompt.
- Support an optional second reference image where the selected pipeline/model supports it.
- Expose transformation strength / denoise amount and relevant resolution controls.
- Preserve the original image and save every result as a separate revision.
- The UI must explain that composition and identity preservation depend on the selected model and settings; never imply a guarantee.

### Focused image tools

Build on the same revision and conversation system:
- Inpainting with a user mask and prompt.
- Outpainting / canvas expansion.
- Background removal and replacement.
- Upscaling and restoration.
- Variations from a selected image.
These are local model-backed operations and must be individually verified before being marked complete.

### Text-to-image

- Generate from a prompt through a local image workflow.
- Provide seed, aspect ratio / resolution, batch count, and negative prompt where supported by the active pipeline.
- Outputs enter the same project, gallery, and revision system.

## Image execution contract

ComfyUI is the initial local execution adapter. The app should provide versioned, tested workflow templates for supported operations instead of requiring ordinary users to hand-import API JSON. The generic workflow import can remain available under an advanced/developer area.

Each template declares required models, node inputs, supported dimensions, VRAM expectations, and operation type. Validate the template and model availability before queueing. Keep workflow-specific parameters separate from chat history, then store both with the resulting revision.

## Data and privacy

- Bind the local API to loopback only.
- Do not send image content, prompts, conversation history, or diagnostics to a cloud service.
- Model weights are never stored in Git.
- Keep user originals immutable; editing creates new outputs.
- Do not delete source files or old revisions automatically.
- Show model downloads, storage paths, and large operations before they begin.
- LOCAL_AI_STUDIO_HOME overrides the data directory. On Windows, the development launcher chooses D:\LocalAIImageStudio when D: exists; otherwise it uses %LOCALAPPDATA%\LocalAIImageStudio.

## Hardware profiles

Hardware detection must distinguish driver presence from a validated inference runtime. Recommend conservative workflows based on available RAM and VRAM. A 6 GB GPU profile should prioritize memory-efficient workflows, small batches, and conservative image dimensions. CPU-only devices should expose a compatibility mode with clear performance expectations rather than promising interactive generation speed.

## Feature status

A feature is complete only after its local model/runtime integration, error handling, revision persistence, and tests have been verified on supported hardware. A visual screen or placeholder is not evidence that the underlying AI capability works.
