# Windows development setup

## Prerequisites

- Windows 10/11
- Node.js LTS and npm
- Rust stable via rustup
- Python 3.11 or newer
- Microsoft C++ Build Tools
- Microsoft Edge WebView2 Runtime

Run PowerShell from the repository root.

## Verify prerequisites

    .\scripts\setup.ps1

## Start the desktop app

    .\scripts\dev.ps1

The launcher creates a Python virtual environment, installs backend dependencies, starts FastAPI on 127.0.0.1:8765, then starts the Tauri development app. Press Ctrl+C to stop the desktop app and its local backend process.

The first setup requires internet access for development dependencies. No AI model weights are downloaded by these scripts.

## Connect ComfyUI

Install and configure ComfyUI separately, then start its local server at 127.0.0.1:8188. The dashboard detects it through its /system_stats endpoint.

Set COMFYUI_URL before starting the backend to use a different local ComfyUI address.

## Generate an image

1. Build a workflow in ComfyUI using a locally installed checkpoint.
2. Export it in API format.
3. In this app, open Generate and import that JSON.
4. Set the positive text input to __PROMPT__.
5. Set the negative text input to __NEGATIVE_PROMPT__.
6. Enter prompt text and queue the job.

The workflow defines its own checkpoint, sampler, dimensions, VAE, and output nodes. This avoids assuming that all models use identical settings.

## Local data

The launcher uses D:\LocalAIImageStudio when D: exists; otherwise it uses the current user's LocalAppData folder. Set LOCAL_AI_STUDIO_HOME to override it. Do not delete this folder if you want to preserve projects and uploads.
