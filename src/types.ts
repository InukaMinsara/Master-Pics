export interface HardwareInfo {
  platform: string;
  platform_version: string;
  architecture: string;
  cpu: string;
  logical_cores: number;
  ram_total_gb: number;
  ram_available_gb: number;
  gpu_name: string | null;
  gpu_vram_total_mb: number | null;
  gpu_vram_used_mb: number | null;
  cuda_available: boolean;
  cuda_runtime: string | null;
  profile: "nvidia" | "cpu";
}
export interface ComfyStatus {
  available: boolean;
  base_url: string;
  error?: string;
}
export interface HealthInfo { status: string; app: string; version: string; data_dir: string; }
export interface LocalAsset {
  id: string; filename: string; content_type: string; size_bytes: number;
  width: number; height: number; created_at: string;
}
export interface ImageAnalysis {
  asset_id: string; filename: string; width: number; height: number;
  format: string; mode: string; megapixels: number;
  average_rgb: number[]; brightness_estimate: number;
}
export interface LocalProject {
  id: string; name: string; description: string; created_at: string; updated_at: string;
}
export interface ChatConversation {
  id: string; title: string; created_at: string; updated_at: string;
}
export interface ChatMessage {
  id: string; conversation_id: string; role: "user" | "assistant";
  content: string; asset_id: string | null; asset_url: string | null; created_at: string;
}
export interface ChatConversationDetail {
  conversation: ChatConversation; messages: ChatMessage[];
}


export interface LLMStatus {
  available: boolean;
  base_url: string;
  model: string;
  model_installed: boolean;
  models: string[];
  error?: string;
}
