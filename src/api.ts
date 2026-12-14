import type { ChatConversation, ChatConversationDetail, ChatMessage, ComfyStatus, HardwareInfo, HealthInfo, ImageAnalysis, LLMStatus, LocalAsset, LocalProject } from "./types";
const API = "http://127.0.0.1:8765";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(API + path, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || body.message || "Local service request failed.");
  return body as T;
}

export const api = {
  health: () => request<HealthInfo>("/api/health"),
  hardware: () => request<HardwareInfo>("/api/system"),
  comfy: () => request<ComfyStatus>("/api/comfy/status"),
  llmStatus: () => request<LLMStatus>("/api/llm/status"),
  models: () => request<{ models: Array<Record<string, unknown>> }>("/api/models"),
  storage: () => request<Record<string, unknown>>("/api/storage"),
  gallery: () => request<{ items: Array<Record<string, unknown>> }>("/api/gallery"),
  projects: () => request<{ projects: LocalProject[] }>("/api/projects"),
  conversations: () => request<{ conversations: ChatConversation[] }>("/api/conversations"),
  createConversation: () => request<ChatConversationDetail>("/api/conversations", {
    method: "POST", body: JSON.stringify({ title: "New conversation" }),
  }),
  conversation: (id: string) => request<ChatConversationDetail>("/api/conversations/" + encodeURIComponent(id)),
  sendMessage: (id: string, content: string, asset_id: string | null) =>
    request<{ conversation: ChatConversation; message: ChatMessage; assistant_message: ChatMessage | null; execution: { state: string; detail: string } }>(
      "/api/conversations/" + encodeURIComponent(id) + "/messages",
      { method: "POST", body: JSON.stringify({ content, asset_id }) },
    ),
  assetUrl: (id: string) => API + "/api/assets/" + encodeURIComponent(id) + "/file",
  createProject: (name: string) => request<LocalProject>("/api/projects", {
    method: "POST", body: JSON.stringify({ name, description: "" }),
  }),
  upload: (file: File) => {
    const form = new FormData(); form.append("file", file);
    return request<LocalAsset>("/api/assets/upload", { method: "POST", body: form });
  },
  analyze: (id: string) => request<ImageAnalysis>("/api/assets/" + encodeURIComponent(id) + "/analyze"),
  generate: (workflow: Record<string, unknown> | null, prompt: string, negative_prompt: string, checkpoint?: string) =>
    request<{ prompt_id: string }>("/api/generate", {
      method: "POST", body: JSON.stringify({ workflow, prompt, negative_prompt, checkpoint, width: 512, height: 512 }),
    }),
  generation: (id: string) => request<{ state: string; images: Array<{ url: string }> }>(
    "/api/generations/" + encodeURIComponent(id),
  ),
  interrupt: () => request<{ interrupted: boolean }>("/api/comfy/interrupt", { method: "POST" }),
};