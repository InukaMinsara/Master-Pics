# Architecture and trust boundaries

- Tauri 2 provides the Windows desktop shell and installer.
- React + TypeScript provides the interface.
- FastAPI runs locally on 127.0.0.1:8765.
- ComfyUI is an optional local image engine, normally at 127.0.0.1:8188.
- SQLite stores project and uploaded-asset metadata.
- The filesystem stores user images and generated outputs.

The frontend calls only the local FastAPI service. FastAPI forwards workflow requests only to the configured local ComfyUI instance. There is no cloud AI API fallback.

## Generation contract

Generation accepts ComfyUI API-format workflow JSON. A positive text input must contain __PROMPT__. The negative text input may contain __NEGATIVE_PROMPT__. The backend replaces these markers before posting to ComfyUI's /prompt endpoint.

Model checkpoint, VAE, sampler, scheduler, and resolution remain part of the imported workflow. The app does not guess model-specific node graphs.

## Data location

LOCAL_AI_STUDIO_HOME overrides the data directory. On Windows, the development launcher chooses D:\LocalAIImageStudio when D: exists; otherwise it uses %LOCALAPPDATA%\LocalAIImageStudio.

Model weights are never stored in Git.
