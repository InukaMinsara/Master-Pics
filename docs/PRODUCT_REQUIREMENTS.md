# Master-Pics — product requirements

## Experience

A user opens the app and lands in a creative workspace centered on a conversation. They can start a new chat, attach one or more images, and describe the change in natural language. The app returns an edited image as part of the conversation. The user can continue refining the latest result through additional messages.

The product should feel conversational and iterative, not like a form that requires users to manually configure a node graph for every edit.

## Required capabilities

### 1. Chat-based image editing
- Persistent conversation list and chat history.
- Attach images from disk, drag and drop, or pick from the local gallery.
- Show the active source image and the currently selected revision.
- Natural-language requests such as changing the background, adjusting lighting, changing a scene's style, or removing an unwanted object.
- Return the result inline in the chat with progress, errors, and model details.
- Follow-up turns operate on the latest selected revision unless the user chooses a different source.
- Allow regenerate, retry, compare, and restore previous revision.

### 2. Image-to-image
- Select a source image.
- Enter a transformation prompt.
- Optionally add a second reference image.
- Adjust transformation strength / denoise amount.
- Choose supported output dimensions and quality / speed preset.
- Keep the original unchanged and save results as revisions.

### 3. Text-to-image
- Generate an image from a text prompt.
- Support negative prompt, seed, resolution / aspect ratio, and batch count when supported by the model.
- Add generated images to the same conversation or project.

### 4. Supporting tools
- Inpainting / outpainting with masks.
- Background remove / replace.
- Upscaling and restoration.
- Local image understanding and prompt assistance.
- Gallery, projects, favorites, revision compare, and local storage manager.

## Suggested information architecture

- **Studio / Chat:** primary landing experience; conversation list, message thread, image attachments, edit composer, current image preview.
- **Image-to-Image:** focused source + reference + prompt + strength workflow.
- **Create:** text-to-image.
- **Canvas:** masks, layers, inpainting, outpainting, compare.
- **Library:** projects, gallery, revision history.
- **Models:** local model manager, compatibility and memory status.
- **Settings:** privacy, storage, hardware profile, runtime setup.

## Technical behavior

- Local language model interprets chat turns and produces structured edit intents; it does not itself need to render pixels.
- Local vision model is used when image understanding is required and supported by the selected stack.
- ComfyUI executes the selected local image workflow using the current source image and parameters.
- Every edit is an immutable revision with a parent revision, conversation link, prompt, workflow metadata, and output path.
- No result is shown as complete until the local workflow actually returns and the output is validated.
- No image, prompt, or chat history is sent to remote AI services.

## Hardware expectations

The app must detect hardware and select conservative presets. On a 6 GB GPU, prefer memory-efficient models, low batch counts, and conservative dimensions. CPU-only systems may be able to run selected lightweight pipelines slowly, but the UI must clearly communicate when a workflow is impractical or unsupported.
