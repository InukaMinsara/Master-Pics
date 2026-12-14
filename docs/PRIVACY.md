# Privacy and offline operation

- The backend binds only to 127.0.0.1.
- No cloud AI provider or remote inference fallback is included.
- Uploaded images and project metadata are saved locally.
- Model weights are not included and are never downloaded automatically.
- Development dependency installation accesses package registries. Runtime image operations are designed around local services.
- ComfyUI is contacted only at the configured local URL.
- Ollama is contacted only at the configured local URL (127.0.0.1:11434 by default); chat prompts and attached-image previews are sent to that local process only.
- The local model is unloaded after each chat response to release memory for image generation.
- Review third-party ComfyUI workflows and custom nodes before use.
- Do not expose the local API port to untrusted networks.
