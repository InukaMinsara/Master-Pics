import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Activity, Aperture, ArrowRight, ArrowUpRight, Check, CheckCircle2,
  ChevronDown, ChevronRight, Clock3, CloudOff, Cpu, Film,
  FolderPlus, HardDrive, Image as ImageIcon, ImagePlus, Images, Layers3,
  Maximize2, MessageCircle, MoreHorizontal, MousePointer2,
  Palette, Paperclip, PanelLeftClose, PanelRightClose, Plus, RefreshCw,
  Search, Send, ShieldCheck, SlidersHorizontal, Sparkles,
  SquarePen, Timer, Undo2, Upload, WandSparkles, X, Zap,
  ZoomIn, ZoomOut,
} from "lucide-react";
import { api } from "./api";
import type {
  ChatConversation, ChatMessage, ComfyStatus, HardwareInfo, HealthInfo,
  LocalAsset, LocalProject, LLMStatus,
} from "./types";

type Page = "Studio" | "Create" | "Canvas" | "Scenes" | "Projects" | "Library" | "Styles" | "Workflows" | "Models" | "History" | "Settings";
type CreateMode = "Text to image" | "Image to image" | "Edit image";
type SceneCard = { id: number; title: string; description: string; duration: string; color: string };

const navGroups = [
  { label: "WORKSPACE", items: [
    { id: "Studio" as Page, label: "Chat", icon: MessageCircle },
    { id: "Create" as Page, label: "Create", icon: WandSparkles },
  ] },
  { label: "LOCAL ENGINE", items: [
    { id: "Models" as Page, label: "Models", icon: Cpu },
    { id: "Workflows" as Page, label: "Workflows", icon: Layers3 },
  ] },
];

const stylePresets = [
  { name: "Cinematic", group: "FILM", description: "Atmospheric lighting, rich contrast and depth", background: "linear-gradient(135deg,#25344b,#b56d58 58%,#e7b88b)" },
  { name: "Editorial", group: "PHOTO", description: "Polished art direction with clean composition", background: "linear-gradient(135deg,#d8d0c2,#8995a3 55%,#303c4a)" },
  { name: "Dreamscape", group: "ART", description: "Soft surreal color, glow and dreamy details", background: "linear-gradient(135deg,#8b7cc6,#e5a5c5 55%,#f4d7ba)" },
  { name: "Minimal", group: "DESIGN", description: "Quiet forms, simple color and open space", background: "linear-gradient(135deg,#e6e3dc,#c4cbd0 55%,#8d9ca7)" },
  { name: "Analog film", group: "PHOTO", description: "Natural grain, warm tone and film character", background: "linear-gradient(135deg,#5d6557,#b88961 55%,#d4c1a0)" },
  { name: "Neon future", group: "FUTURE", description: "Electric color, reflective surfaces and night mood", background: "linear-gradient(135deg,#141b46,#6b47ae 55%,#3cbdc9)" },
  { name: "Product studio", group: "PRODUCT", description: "Precise studio light and premium product staging", background: "linear-gradient(135deg,#d7e1e7,#879baa 55%,#243c50)" },
  { name: "Illustration", group: "ART", description: "Expressive shapes and crafted visual texture", background: "linear-gradient(135deg,#e9a77e,#e9d28e 55%,#7a9d8d)" },
];

function formatBytes(value: unknown): string {
  if (typeof value !== "number") return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let amount = value;
  let index = 0;
  while (amount >= 1024 && index < units.length - 1) { amount /= 1024; index += 1; }
  return amount.toFixed(index > 1 ? 1 : 0) + " " + units[index];
}

function PageTitle({ eyebrow, title, detail, action }: { eyebrow: string; title: string; detail?: string; action?: ReactNode }) {
  return <div className="workspace-title"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>{action && <div className="title-action">{action}</div>}</div>;
}

function EmptyArtwork({ icon = "image", title, detail }: { icon?: string; title: string; detail: string }) {
  return <div className="empty-art"><div className="empty-art-icon">{icon === "film" ? <Film size={24}/> : icon === "layers" ? <Layers3 size={24}/> : <ImageIcon size={24}/>}</div><b>{title}</b><span>{detail}</span></div>;
}

export default function App() {
  const [page, setPage] = useState<Page>("Studio");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [hardware, setHardware] = useState<HardwareInfo | null>(null);
  const [comfy, setComfy] = useState<ComfyStatus | null>(null);
  const [llm, setLlm] = useState<LLMStatus | null>(null);
  const [selectedCheckpoint, setSelectedCheckpoint] = useState("");
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [models, setModels] = useState<Array<Record<string, unknown>>>([]);
  const [galleryItems, setGalleryItems] = useState<Array<Record<string, unknown>>>([]);
  const [storage, setStorage] = useState<Record<string, unknown> | null>(null);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatAttachment, setChatAttachment] = useState<LocalAsset | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatNotice, setChatNotice] = useState("");
  const [createMode, setCreateMode] = useState<CreateMode>("Text to image");
  const [prompt, setPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [strength, setStrength] = useState(0.62);
  const [sourceImage, setSourceImage] = useState<LocalAsset | null>(null);
  const [referenceImage, setReferenceImage] = useState<LocalAsset | null>(null);
  const [selectedStyle, setSelectedStyle] = useState("Cinematic");
  const [selectedAsset, setSelectedAsset] = useState<Record<string, unknown> | null>(null);
  const [activeTool, setActiveTool] = useState("Select");
  const [newProjectName, setNewProjectName] = useState("");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showInspector, setShowInspector] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sceneCards, setSceneCards] = useState<SceneCard[]>([
    { id: 1, title: "Opening frame", description: "Establish the world and mood", duration: "04s", color: "scene-indigo" },
    { id: 2, title: "Main subject", description: "Introduce the hero visual", duration: "05s", color: "scene-rose" },
    { id: 3, title: "Detail shot", description: "Focus on the important detail", duration: "03s", color: "scene-amber" },
  ]);
  const [workflowImported, setWorkflowImported] = useState(false);
  const [workflowJson, setWorkflowJson] = useState("");
  const [workflowName, setWorkflowName] = useState("");
  const [generationState, setGenerationState] = useState("idle");
  const [generationId, setGenerationId] = useState("");
  const [generationImages, setGenerationImages] = useState<string[]>([]);

  const chatInputRef = useRef<HTMLInputElement>(null);
  const sourceInputRef = useRef<HTMLInputElement>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);
  const workflowInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((message: string) => setToast(message), []);

  const refreshSystem = useCallback(async () => {
    setError("");
    try {
      const [h, hw, c, l, p, m, s] = await Promise.all([
        api.health(), api.hardware(), api.comfy(), api.llmStatus(), api.projects(), api.models(), api.storage(),
      ]);
      setHealth(h);
      setHardware(hw);
      setComfy(c);
      setLlm(l);
      setProjects(p.projects);
      setModels(m.models);
      setSelectedCheckpoint((current) => current || String(m.models.find((model) => String(model.category || "Checkpoint") === "Checkpoint")?.name || ""));
      setStorage(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The local service is not responding.");
    }
  }, []);

  const loadConversations = useCallback(async () => {
    try {
      const result = await api.conversations();
      setConversations(result.conversations);
      if (!activeConversation && result.conversations.length) {
        const first = await api.conversation(result.conversations[0].id);
        setActiveConversation(first.conversation);
        setMessages(first.messages);
      }
    } catch (e) {
      setChatNotice(e instanceof Error ? e.message : "Could not load local conversations.");
    }
  }, [activeConversation]);

  const loadGallery = useCallback(async () => {
    try {
      const result = await api.gallery();
      setGalleryItems(result.items);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not load local library.");
    }
  }, [notify]);

  useEffect(() => { void refreshSystem(); void loadConversations(); }, [refreshSystem, loadConversations]);
  useEffect(() => {
    if (page === "Library") void loadGallery();
    if (page === "Projects") void refreshSystem();
  }, [page, loadGallery, refreshSystem]);
  useEffect(() => {
    if (page === "Studio") chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [page, messages, chatBusy]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!generationId || generationState === "completed" || generationState === "failed") return;
    let stopped = false;
    const poll = async () => {
      try {
        const status = await api.generation(generationId);
        if (stopped) return;
        setGenerationState(status.state);
        setGenerationImages(status.images.map((item) => "http://127.0.0.1:8765" + item.url));
      } catch (e) {
        if (!stopped) notify(e instanceof Error ? e.message : "Could not refresh generation.");
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [generationId, generationState, notify]);

  async function startNewChat() {
    try {
      const result = await api.createConversation();
      setActiveConversation(result.conversation);
      setMessages([]);
      setChatDraft("");
      setChatAttachment(null);
      setChatNotice("");
      setConversations((items) => [result.conversation, ...items]);
      setPage("Studio");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not start a conversation."); }
  }

  async function openChat(id: string) {
    try {
      const result = await api.conversation(id);
      setActiveConversation(result.conversation);
      setMessages(result.messages);
      setChatAttachment(null);
      setChatNotice("");
      setPage("Studio");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not open conversation."); }
  }

  async function uploadAsset(file: File): Promise<LocalAsset | null> {
    try { return await api.upload(file); }
    catch (e) { notify(e instanceof Error ? e.message : "Image upload failed."); return null; }
  }

  async function attachChatImage(file?: File) {
    if (!file) return;
    setChatBusy(true);
    const saved = await uploadAsset(file);
    if (saved) {
      setChatAttachment(saved);
      setChatNotice("Image attached. The local chat model can inspect it when you send your message.");
    }
    setChatBusy(false);
  }

  async function uploadSource(file?: File, target: "source" | "reference" = "source") {
    if (!file) return;
    setBusy(true);
    const saved = await uploadAsset(file);
    if (saved) {
      if (target === "source") setSourceImage(saved);
      else setReferenceImage(saved);
      setSelectedAsset({ id: saved.id, filename: saved.filename, kind: "upload", size_bytes: saved.size_bytes, url: "/api/assets/" + saved.id + "/file" });
    }
    setBusy(false);
  }

  async function sendMessage() {
    if ((!chatDraft.trim() && !chatAttachment) || chatBusy) return;
    setChatBusy(true);
    try {
      let conversation = activeConversation;
      if (!conversation) {
        const created = await api.createConversation();
        conversation = created.conversation;
        setActiveConversation(conversation);
      }
      const result = await api.sendMessage(conversation.id, chatDraft, chatAttachment?.id || null);
      setMessages((items) => result.assistant_message
        ? [...items, result.message, result.assistant_message]
        : [...items, result.message]);
      setActiveConversation(result.conversation);
      setConversations((items) => [result.conversation, ...items.filter((item) => item.id !== result.conversation.id)]);
      setChatDraft("");
      setChatAttachment(null);
      setChatNotice(result.assistant_message ? "" : result.execution.detail);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not save your message.");
    } finally {
      setChatBusy(false);
    }
  }

  async function createProject() {
    if (!newProjectName.trim()) return;
    try {
      const project = await api.createProject(newProjectName.trim());
      setProjects((items) => [project, ...items]);
      setNewProjectName("");
      notify("Project created on this device.");
    } catch (e) { notify(e instanceof Error ? e.message : "Could not create project."); }
  }

  async function createTextImage() {
    if (!prompt.trim()) { notify("Describe the image you want to create first."); return; }
    if (createMode !== "Text to image") {
      notify("This source-image workflow is not connected yet. Your source and reference files are safely stored locally.");
      return;
    }
    if (!comfy?.available) { notify("The local image engine is offline. Start ComfyUI to continue."); return; }
    const checkpoint = selectedCheckpoint || String(models.find((model) => String(model.category || "Checkpoint") === "Checkpoint")?.name || "");
    if ((!workflowImported || !workflowJson) && !checkpoint) {
      notify("No local image checkpoint was found. Add a compatible checkpoint to ComfyUI/models/checkpoints, then refresh the model list.");
      return;
    }
    try {
      setBusy(true);
      const workflow = workflowImported && workflowJson
        ? JSON.parse(workflowJson) as Record<string, unknown>
        : null;
      const result = await api.generate(workflow, prompt, negativePrompt, checkpoint || undefined);
      setGenerationId(result.prompt_id);
      setGenerationState("queued");
      setGenerationImages([]);
      notify("Local generation queued: " + result.prompt_id.slice(0, 10));
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not queue local generation.");
    } finally {
      setBusy(false);
    }
  }

  function openAsset(item: Record<string, unknown>) {
    setSelectedAsset(item);
    setCreateMode("Edit image"); setPage("Create");
  }

  function addScene() {
    setSceneCards((items) => [...items, {
      id: Math.max(0, ...items.map((item) => item.id)) + 1,
      title: "New scene",
      description: "Describe this scene",
      duration: "04s",
      color: ["scene-indigo", "scene-rose", "scene-amber", "scene-teal"][items.length % 4],
    }]);
  }

  const engineLabel = llm?.model_installed ? "LOCAL CHAT MODEL READY" : "LOCAL CHAT MODEL OFFLINE";
  const imageEngineLabel = comfy?.available ? "LOCAL IMAGE ENGINE READY" : "LOCAL IMAGE ENGINE OFFLINE";
  const pageTitles: Record<Page, { eyebrow: string; title: string; detail: string }> = {
    Studio: { eyebrow: "YOUR CREATIVE SPACE", title: "Chat", detail: "Talk through an idea, attach images, and refine your creative direction." },
    Create: { eyebrow: "IMAGE GENERATION", title: "Create", detail: "Start from a prompt, a source image, or a visual reference." },
    Canvas: { eyebrow: "IMAGE WORKSPACE", title: "Canvas", detail: "Inspect your selected image and prepare precise local edits." },
    Scenes: { eyebrow: "VISUAL STORYTELLING", title: "Scene board", detail: "Arrange visual ideas and plan sequences in one project space." },
    Projects: { eyebrow: "YOUR WORKSPACE", title: "Projects", detail: "Keep creative work organized on this device." },
    Library: { eyebrow: "YOUR ASSETS", title: "Asset library", detail: "Browse uploaded images and locally generated outputs." },
    Styles: { eyebrow: "CREATIVE DIRECTION", title: "Styles & templates", detail: "Choose a visual direction to guide your next prompt." },
    Workflows: { eyebrow: "CREATIVE TOOLKIT", title: "Creative tools", detail: "A home for reusable local image workflows and editing tools." },
    Models: { eyebrow: "LOCAL AI RUNTIME", title: "Model manager", detail: "Scan, organize and connect compatible local models through ComfyUI." },
    History: { eyebrow: "RECENT ACTIVITY", title: "History", detail: "Return to a previous conversation or saved image." },
    Settings: { eyebrow: "PREFERENCES", title: "Settings", detail: "Local hardware, privacy and workspace configuration." },
  };

  function renderStudio() {
    return <div className="studio-layout">
      <aside className="studio-conversations">
        <div className="subhead"><div><span className="tiny-label">YOUR CHATS</span><b>Conversations</b></div><button className="icon-btn" onClick={() => void startNewChat()} title="New conversation"><Plus size={16}/></button></div>
        <button className="new-chat-button" onClick={() => void startNewChat()}><SquarePen size={15}/> New conversation</button>
        <div className="conversation-list">
          {conversations.length ? conversations.map((item) => <button key={item.id} className={"conversation-item " + (activeConversation?.id === item.id ? "active" : "")} onClick={() => void openChat(item.id)}>
            <MessageCircle size={15}/><span><b>{item.title}</b><small>{new Date(item.updated_at).toLocaleDateString()}</small></span><MoreHorizontal size={14}/>
          </button>) : <div className="small-empty">Your conversations will appear here.</div>}
        </div>
        <div className="history-prompt"><Clock3 size={14}/><span>Chat history is stored locally</span></div>
      </aside>
      <section className="studio-chat">
        <div className="studio-topline"><div><span className={"live-dot " + (llm?.model_installed ? "ready" : "")}/><span>{engineLabel}</span><span className="topline-separator">·</span><span>Private session</span></div><div className="studio-top-actions"><button className="icon-btn" onClick={() => setShowInspector((v) => !v)} title="Toggle details"><PanelRightClose size={16}/></button><button className="icon-btn" onClick={() => void startNewChat()} title="New chat"><Plus size={16}/></button></div></div>
        <div className="conversation-body">
          {messages.length ? messages.map((message) => <article className={"message-row " + message.role} key={message.id}>
            <div className="message-avatar">{message.role === "user" ? "YOU" : <Sparkles size={15}/>}</div>
            <div className="message-content"><div className="message-label">{message.role === "user" ? "YOU" : "MASTER-PICS"}</div>
              {message.asset_id && <img className="message-image" src={api.assetUrl(message.asset_id)} alt="Attached reference"/>}
              {message.content && <p>{message.content}</p>}
              <time>{new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
            </div>
          </article>) : <div className="studio-welcome">
            <div className="welcome-mark"><Sparkles size={25}/></div>
            <span className="tiny-label">MASTER-PICS STUDIO</span>
            <h2>What are we creating<br/><em>today?</em></h2>
            <p>Start with an idea, attach an image, or bring a visual reference into your workspace.</p>
            <div className="suggestion-grid">
              {["Create a cinematic portrait","Restyle this image","Design a product campaign","Explore a new visual style"].map((item) => <button key={item} onClick={() => setChatDraft(item)}>{item}<ArrowUpRight size={13}/></button>)}
            </div>
          </div>}
          <div ref={chatEndRef}/>
        </div>
        {chatNotice && <div className="chat-notice"><CloudOff size={14}/><span>{chatNotice}</span><button onClick={() => setChatNotice("")}><X size={13}/></button></div>}
        {chatAttachment && <div className="attached-file"><img src={api.assetUrl(chatAttachment.id)} alt="Pending reference"/><div><b>{chatAttachment.filename}</b><small>{formatBytes(chatAttachment.size_bytes)} · Ready to attach</small></div><button className="icon-btn" onClick={() => setChatAttachment(null)}><X size={14}/></button></div>}
        <div className="composer-wrap">
          <div className="composer-tools"><span>CREATE WITH MASTER-PICS</span><div><button onClick={() => setPage("Create")}><ImagePlus size={13}/> Image</button><button onClick={() => setPage("Create")}><Palette size={13}/> Style</button><button onClick={() => { setCreateMode("Edit image"); setPage("Create"); }}><Aperture size={13}/> Edit</button></div></div>
          <div className="chat-composer">
            <input ref={chatInputRef} type="file" hidden accept="image/png,image/jpeg,image/webp,image/bmp" onChange={(e) => void attachChatImage(e.target.files?.[0])}/>
            <button className="composer-icon" disabled={chatBusy} onClick={() => chatInputRef.current?.click()} title="Attach an image"><Paperclip size={17}/></button>
            <textarea value={chatDraft} onChange={(e) => setChatDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendMessage(); } }} rows={2} placeholder="Describe an image or tell me what to change..."/>
            <button className="send-button" disabled={chatBusy || (!chatDraft.trim() && !chatAttachment)} onClick={() => void sendMessage()} title="Send message">{chatBusy ? <RefreshCw size={16} className="spin"/> : <Send size={16}/>}</button>
          </div>
          <div className="composer-foot"><span><ShieldCheck size={12}/> Your work stays on this device</span><span>Enter to send · Shift + Enter for a new line</span></div>
        </div>
      </section>
      {showInspector && <aside className="studio-inspector">
        <div className="inspector-heading"><span className="tiny-label">WORKSPACE</span><b>Creative context</b></div>
        <div className="inspector-block"><div className="inspector-title"><span>Quick start</span><button className="text-link" onClick={() => setPage("Create")}>Open studio</button></div>
          <button className="quick-tool" onClick={() => { setCreateMode("Text to image"); setPage("Create"); }}><span className="tool-orb orb-purple"><ImageIcon size={15}/></span><div><b>Text to image</b><small>Start with a written idea</small></div><ChevronRight size={14}/></button>
          <button className="quick-tool" onClick={() => { setCreateMode("Image to image"); setPage("Create"); }}><span className="tool-orb orb-blue"><Images size={15}/></span><div><b>Image to image</b><small>Use your image as a reference</small></div><ChevronRight size={14}/></button>
          <button className="quick-tool" onClick={() => { setCreateMode("Edit image"); setPage("Create"); }}><span className="tool-orb orb-coral"><Aperture size={15}/></span><div><b>Edit an image</b><small>Open the image editing workflow</small></div><ChevronRight size={14}/></button>
        </div>
        <div className="inspector-block"><div className="inspector-title"><span>Visual styles</span><button className="text-link" onClick={() => setPage("Create")}>Open Create</button></div>
          <div className="mini-style-grid">{stylePresets.slice(0,4).map((style) => <button key={style.name} className={"mini-style " + (selectedStyle === style.name ? "chosen" : "")} onClick={() => setSelectedStyle(style.name)}><i style={{ background: style.background }}/><span>{style.name}</span></button>)}</div>
        </div>
        <div className="inspector-engine"><div><span className={"status-dot " + (llm?.model_installed ? "ready" : "")}/><b>Local chat model</b></div><p>{llm?.model_installed ? "The local vision-language model is ready for chat and image understanding." : "Install Ollama and the selected local model to enable AI replies."}</p><small>{llm?.model || "qwen3.5:4b"}</small></div>
        <div className="inspector-engine"><div><span className={"status-dot " + (comfy?.available ? "ready" : "")}/><b>Local image engine</b></div><p>{comfy?.available ? "ComfyUI responded on this device." : "Connect ComfyUI and install an image checkpoint to enable generation."}</p><button onClick={() => setPage("Create")}>Open Create <ArrowRight size={13}/></button></div>
      </aside>}
    </div>;
  }

  function renderCreate() {
    return <div className="create-workspace">
      <section className="create-main">
        <div className="mode-tabs">{(["Text to image","Image to image","Edit image"] as CreateMode[]).map((mode) => <button key={mode} className={createMode === mode ? "active" : ""} onClick={() => setCreateMode(mode)}>{mode === "Text to image" ? <WandSparkles size={14}/> : mode === "Image to image" ? <Images size={14}/> : <Aperture size={14}/>} {mode}</button>)}</div>
        <div className="create-prompt-card">
          <div className="prompt-heading"><div><span className="tiny-label">YOUR PROMPT</span><b>{createMode === "Text to image" ? "Describe what you imagine" : createMode === "Image to image" ? "Describe how to transform your image" : "Describe the edit you want"}</b></div><button className="quiet-button" onClick={() => { setPrompt(""); setNegativePrompt(""); }}>Clear</button></div>
          <textarea className="big-prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} placeholder={createMode === "Text to image" ? "A quiet modern house beside a lake at blue hour, cinematic architecture photography..." : createMode === "Image to image" ? "Keep the subject, change the environment to a warm sunset beach..." : "Make the light softer, remove distractions, and give the image a film look..."}/>
          <div className="prompt-bottom"><div><button onClick={() => setSelectedStyle((current) => { const index = stylePresets.findIndex((style) => style.name === current); return stylePresets[(index + 1) % stylePresets.length].name; })}><Palette size={14}/> {selectedStyle}</button><button onClick={() => setNegativePrompt((v) => v || "blurry, low quality, distorted details")}><SlidersHorizontal size={14}/> Negative prompt</button></div><span>{prompt.length}/12000</span></div>
          {negativePrompt && <textarea className="negative-prompt" value={negativePrompt} onChange={(e) => setNegativePrompt(e.target.value)} rows={2} placeholder="What should be avoided?"/>}
        </div>
        {createMode !== "Text to image" && <div className="reference-grid">
          <div className="reference-card"><div className="reference-label"><span>01 / SOURCE IMAGE</span><button onClick={() => sourceInputRef.current?.click()}><Upload size={13}/> Upload</button></div>
            <input ref={sourceInputRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp" onChange={(e) => void uploadSource(e.target.files?.[0],"source")}/>
            {sourceImage ? <div className="reference-preview"><img src={api.assetUrl(sourceImage.id)} alt="Source image"/><div><b>{sourceImage.filename}</b><small>{sourceImage.width} × {sourceImage.height}</small></div><button className="icon-btn" onClick={() => setSourceImage(null)}><X size={14}/></button></div> : <button className="reference-drop" onClick={() => sourceInputRef.current?.click()}><ImagePlus size={22}/><b>Add source image</b><small>Choose an image from your device</small></button>}
          </div>
          {createMode === "Image to image" && <div className="reference-card"><div className="reference-label"><span>02 / STYLE REFERENCE</span><button onClick={() => referenceInputRef.current?.click()}><Upload size={13}/> Upload</button></div>
            <input ref={referenceInputRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp" onChange={(e) => void uploadSource(e.target.files?.[0],"reference")}/>
            {referenceImage ? <div className="reference-preview"><img src={api.assetUrl(referenceImage.id)} alt="Visual reference"/><div><b>{referenceImage.filename}</b><small>{referenceImage.width} × {referenceImage.height}</small></div><button className="icon-btn" onClick={() => setReferenceImage(null)}><X size={14}/></button></div> : <button className="reference-drop" onClick={() => referenceInputRef.current?.click()}><Plus size={22}/><b>Add visual reference</b><small>Optional style or composition reference</small></button>}
          </div>}
        </div>}
        {createMode !== "Text to image" && <div className="strength-card"><div className="strength-head"><div><b>Transformation strength</b><small>Control how much the source image can change.</small></div><strong>{Math.round(strength * 100)}%</strong></div><input type="range" min="0" max="100" value={Math.round(strength * 100)} onChange={(e) => setStrength(Number(e.target.value)/100)}/><div className="range-labels"><span>Preserve source</span><span>More creative freedom</span></div></div>}
        <div className="create-footer"><span className="engine-status"><i className={comfy?.available ? "ready" : ""}/>{imageEngineLabel}</span><button className="primary-action" disabled={!prompt.trim() || busy} onClick={() => void createTextImage()}><Sparkles size={16}/> {createMode === "Text to image" ? "Generate image" : "Apply edit"} <ArrowRight size={14}/></button></div>
        {generationImages.length > 0 && <div className="generation-results"><div className="section-heading"><div><span className="tiny-label">LOCAL OUTPUT</span><b>Generated image</b></div><span className="pill good">COMPLETED</span></div><div className="generated-grid">{generationImages.map((url,index) => <img key={url + index} src={url} alt={"Generated result " + (index + 1)}/>)}</div></div>}
        {generationId && generationState !== "completed" && <div className="generation-progress"><RefreshCw size={14} className="spin"/> Local generation {generationState} · Job {generationId.slice(0,10)}</div>}
        <div className="advanced-workflow"><div><b>Advanced workflow</b><small>{workflowName || "Optional override. The built-in workflow works with an installed checkpoint."}</small></div><input ref={workflowInputRef} hidden type="file" accept=".json,application/json" onChange={(e) => {
          const file = e.target.files?.[0]; if (!file) return;
          void file.text().then((text) => { try { JSON.parse(text); setWorkflowJson(text); setWorkflowImported(true); setWorkflowName(file.name); notify("Workflow file validated and selected."); } catch { notify("That file is not valid workflow JSON."); } });
        }}/><button className="quiet-button" onClick={() => workflowInputRef.current?.click()}><Upload size={13}/> Import JSON</button></div>
      </section>
      <aside className="create-inspector">
        <div className="inspector-heading"><span className="tiny-label">GENERATION SETTINGS</span><b>Fine tune your output</b></div>
        <div className="setting-group"><label>LOCAL IMAGE MODEL</label>
          {models.some((model) => String(model.category || "Checkpoint") === "Checkpoint") ? <select className="model-picker" value={selectedCheckpoint || String(models.find((model) => String(model.category || "Checkpoint") === "Checkpoint")?.name || "")} onChange={(e) => setSelectedCheckpoint(e.target.value)}>
            {models.filter((model) => String(model.category || "Checkpoint") === "Checkpoint").map((model, index) => <option key={String(model.name || index)} value={String(model.name || "")}>{String(model.name || "Local checkpoint")}</option>)}
          </select> : <div className="settings-note"><CloudOff size={14}/><span>No checkpoint detected. Add a compatible .safetensors model to ComfyUI/models/checkpoints and refresh.</span></div>}
        </div>
        <div className="setting-group"><label>VISUAL STYLE</label><button className="select-card" onClick={() => setSelectedStyle((current) => { const index = stylePresets.findIndex((style) => style.name === current); return stylePresets[(index + 1) % stylePresets.length].name; })}><span className="style-swatch" style={{background:stylePresets.find((s) => s.name === selectedStyle)?.background}}/><span><b>{selectedStyle}</b><small>Selected style direction</small></span><ChevronDown size={14}/></button></div>
        <div className="setting-group"><label>ASPECT RATIO</label><div className="ratio-grid">{["1:1","3:2","2:3","16:9","9:16"].map((ratio) => <button key={ratio} className={ratio === "1:1" ? "selected" : ""} onClick={() => notify(ratio + " aspect ratio will be available with the selected local workflow.")}><span className={"ratio-shape ratio-" + ratio.replace(":","-")}/>{ratio}</button>)}</div></div>
        <div className="setting-group"><label>OUTPUT QUALITY</label><div className="choice-row"><button className="selected" onClick={() => notify("Balanced preset selected.")}>Balanced</button><button onClick={() => notify("High quality preset selected.")}>High</button></div></div>
        <div className="setting-group"><label>OUTPUT COUNT</label><div className="choice-row"><button className="selected">1 image</button><button onClick={() => notify("Batch output will be enabled by a compatible workflow.")}>4 images</button></div></div>
        <div className="settings-note"><ShieldCheck size={14}/><span>Settings are shown here. The current local workflow must support a control before it can be applied.</span></div>
      </aside>
    </div>;
  }

  function renderCanvas() {
    const chosenUrl = selectedAsset ? "http://127.0.0.1:8765" + String(selectedAsset.url || "") : sourceImage ? api.assetUrl(sourceImage.id) : "";
    return <div className="canvas-workspace">
      <section className="canvas-stage-panel">
        <div className="canvas-toolbar"><div><button className={activeTool === "Select" ? "active" : ""} onClick={() => setActiveTool("Select")} title="Select"><MousePointer2 size={15}/></button><button className={activeTool === "Brush" ? "active" : ""} onClick={() => setActiveTool("Brush")} title="Brush mask"><Aperture size={15}/></button><button className={activeTool === "Erase" ? "active" : ""} onClick={() => setActiveTool("Erase")} title="Erase mask"><Undo2 size={15}/></button></div><div><button onClick={() => notify("Zoom out preview.")}><ZoomOut size={15}/></button><span>100%</span><button onClick={() => notify("Zoom in preview.")}><ZoomIn size={15}/></button><button onClick={() => setShowInspector((v) => !v)}><PanelRightClose size={15}/></button></div></div>
        <div className="canvas-stage">
          {chosenUrl ? <img src={chosenUrl} alt="Selected canvas asset"/> : <button className="canvas-upload-prompt" onClick={() => sourceInputRef.current?.click()}><div><ImagePlus size={25}/></div><b>Bring an image onto the canvas</b><span>Upload a source image or open one from your asset library.</span><small><Upload size={13}/> Choose image</small></button>}
        </div>
        <div className="canvas-stage-footer"><span><span className="status-dot ready"/> LOCAL CANVAS</span><span>{sourceImage?.width || "—"} × {sourceImage?.height || "—"}</span><button onClick={() => { setCreateMode("Image to image"); setPage("Create"); }}>Open library <ArrowUpRight size={13}/></button></div>
      </section>
      {showInspector && <aside className="canvas-inspector">
        <div className="inspector-heading"><span className="tiny-label">EDIT WORKSPACE</span><b>Tools & layers</b></div>
        <div className="canvas-tool-grid">{[{name:"Select",icon:MousePointer2},{name:"Brush mask",icon:Aperture},{name:"Erase",icon:Undo2},{name:"Restyle",icon:Palette},{name:"Resize",icon:Maximize2},{name:"Background",icon:ImageIcon}].map((tool) => <button key={tool.name} className={activeTool === tool.name ? "active" : ""} onClick={() => {setActiveTool(tool.name); if (tool.name !== "Select") notify(tool.name + " tool UI selected. A compatible local editing workflow is required to apply it.");}}><tool.icon size={17}/><span>{tool.name}</span></button>)}</div>
        <div className="inspector-block"><div className="inspector-title"><span>Selected asset</span><button className="text-link" onClick={() => sourceInputRef.current?.click()}>Replace</button></div>{selectedAsset ? <div className="selected-asset-row"><ImageIcon size={15}/><div><b>{String(selectedAsset.filename || "Image")}</b><small>{formatBytes(selectedAsset.size_bytes)}</small></div></div> : <div className="small-empty">No image selected</div>}</div>
        <div className="layers-panel"><div className="inspector-title"><span>Layers</span><button className="icon-btn" onClick={() => notify("Layer creation becomes available when the local canvas editor is connected.")}><Plus size={14}/></button></div><div className="layer-row selected"><ImageIcon size={15}/><span>Source image</span><Check size={13}/></div><div className="layer-row muted-layer"><Layers3 size={15}/><span>Mask / adjustment</span><small>Not created</small></div></div>
        <div className="settings-note"><CloudOff size={14}/><span>Canvas controls are a workspace shell. Pixel editing is not connected yet.</span></div>
      </aside>}
      <input ref={sourceInputRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp" onChange={(e) => void uploadSource(e.target.files?.[0],"source")}/>
    </div>;
  }

  function renderScenes() {
    return <div className="scenes-workspace">
      <div className="scene-board-head"><div><span className="tiny-label">VISUAL SEQUENCE</span><b>Untitled scene board</b><small>Plan your story with frames, visual ingredients and shot ideas.</small></div><div><button className="secondary-action" onClick={() => { setCreateMode("Image to image"); setPage("Create"); }}><Images size={14}/> Add from library</button><button className="primary-action" onClick={addScene}><Plus size={14}/> Add scene</button></div></div>
      <div className="scene-board-grid">{sceneCards.map((scene, index) => <article className="scene-card" key={scene.id}><div className={"scene-art " + scene.color}><span>SCENE {String(index + 1).padStart(2,"0")}</span><div className="scene-art-shape"/></div><div className="scene-card-content"><div><b>{scene.title}</b><button className="icon-btn" onClick={() => setSceneCards((items) => items.filter((item) => item.id !== scene.id))}><MoreHorizontal size={15}/></button></div><small>{scene.description}</small><footer><span><Timer size={12}/> {scene.duration}</span><span>Draft</span></footer></div></article>)}</div>
      <section className="timeline-panel"><div className="timeline-head"><div><b>Sequence timeline</b><small>Arrange the order of your visual ideas</small></div><span className="pill">STORYBOARD DRAFT</span></div><div className="timeline-track">{sceneCards.map((scene,index) => <div className={"timeline-clip " + scene.color} key={scene.id}><span>{String(index+1).padStart(2,"0")}</span><b>{scene.title}</b><small>{scene.duration}</small></div>)}<button className="timeline-add" onClick={addScene}><Plus size={16}/></button></div><div className="timeline-foot"><span>00:00</span><span>{String(sceneCards.length).padStart(2,"0")} scenes</span><span>00:{String(sceneCards.reduce((total,scene) => total + Number(scene.duration.replace("s","")),0)).padStart(2,"0")}</span></div></section>
      <div className="workflow-banner"><div className="workflow-banner-icon"><Film size={19}/></div><div><b>Scene planning workspace</b><span>This board organizes ideas locally. Video generation and clip sequencing need a separate local video engine.</span></div><button onClick={() => setPage("Create")}>Engine setup <ArrowRight size={13}/></button></div>
    </div>;
  }

  function renderProjects() {
    return <div className="library-page">
      <div className="library-toolbar"><div className="search-field"><Search size={15}/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search projects..."/></div><button className="secondary-action" onClick={() => void refreshSystem()}><RefreshCw size={14}/> Refresh</button></div>
      <div className="new-project-card"><div className="new-project-icon"><FolderPlus size={21}/></div><div><b>Create a new project</b><span>Start a fresh space for a visual idea or campaign.</span></div><div className="new-project-input"><input value={newProjectName} onChange={(e) => setNewProjectName(e.target.value)} onKeyDown={(e) => {if(e.key === "Enter") void createProject();}} placeholder="Project name"/><button className="primary-action" disabled={!newProjectName.trim()} onClick={() => void createProject()}><Plus size={14}/> Create</button></div></div>
      <div className="section-heading"><div><span className="tiny-label">YOUR PROJECTS</span><b>Recent projects</b></div><span>{projects.length} projects</span></div>
      {projects.filter((project) => project.name.toLowerCase().includes(search.toLowerCase())).length ? <div className="project-grid">{projects.filter((project) => project.name.toLowerCase().includes(search.toLowerCase())).map((project,index) => <article className="project-card" key={project.id} onClick={() => setPage("Studio")}><div className={"project-cover cover-" + (index % 4)}><div className="cover-orbit"/><span><Sparkles size={13}/> MASTER-PICS PROJECT</span></div><div className="project-card-body"><div><b>{project.name}</b><button className="icon-btn"><MoreHorizontal size={15}/></button></div><small>Updated {new Date(project.updated_at).toLocaleDateString()}</small></div></article>)}</div> : <EmptyArtwork icon="layers" title="Your project space is ready" detail="Create a project above to organize your visual work."/>}
    </div>;
  }

  function renderLibrary() {
    const visible = galleryItems.filter((item) => String(item.filename || "").toLowerCase().includes(search.toLowerCase()));
    return <div className="library-page">
      <div className="library-toolbar"><div className="search-field"><Search size={15}/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search your images..."/></div><button className="secondary-action" onClick={() => void loadGallery()}><RefreshCw size={14}/> Refresh</button><button className="primary-action" onClick={() => setPage("Create")}><Plus size={14}/> Create image</button></div>
      {visible.length ? <div className="asset-grid">{visible.map((item) => { const url = "http://127.0.0.1:8765" + String(item.url || ""); return <button className="asset-card" key={String(item.id)} onClick={() => openAsset(item)}><div className="asset-thumb"><img src={url} alt={String(item.filename || "Local image")}/><span>{String(item.kind || "ASSET").toUpperCase()}</span></div><div className="asset-card-foot"><b>{String(item.filename || "Image")}</b><small>{formatBytes(item.size_bytes)}</small></div></button>;})}</div> : <EmptyArtwork title="Your library is waiting" detail="Uploaded references and future generated outputs will appear here."/>}
    </div>;
  }

  function renderStyles() {
    return <div className="style-page"><div className="style-intro"><div><span className="tiny-label">CREATIVE STARTING POINTS</span><h2>Find a visual direction.</h2><p>Choose a style to carry into your next prompt. Style presets are local prompt helpers.</p></div><button className="secondary-action" onClick={() => setPage("Create")}><WandSparkles size={14}/> Use selected style</button></div><div className="style-grid">{stylePresets.map((style,index) => <button key={style.name} className={"style-card " + (selectedStyle === style.name ? "selected" : "")} onClick={() => setSelectedStyle(style.name)}><div className="style-preview" style={{background:style.background}}><span>{style.group}</span><div className={"style-preview-shape shape-" + (index%4)}/>{selectedStyle === style.name && <i><Check size={14}/></i>}</div><div><b>{style.name}</b><small>{style.description}</small></div></button>)}</div></div>;
  }

  function renderWorkflows() {
    const tools = [
      {name:"Object removal",description:"Prepare a mask and remove an unwanted element",icon:MousePointer2},
      {name:"Background studio",description:"Separate the subject and plan a new background",icon:ImageIcon},
      {name:"Restyle",description:"Apply a visual direction to a selected image",icon:Palette},
      {name:"Upscale & restore",description:"Prepare image enhancement workflows",icon:Maximize2},
      {name:"Inpaint & outpaint",description:"Edit a masked area or extend the canvas",icon:Aperture},
      {name:"Prompt assistant",description:"Refine the wording of a visual prompt",icon:MessageCircle},
    ];
    return <div className="toolkit-grid">{tools.map((tool) => <button className="toolkit-card" key={tool.name} onClick={() => {setCreateMode("Edit image"); setPage("Create"); setActiveTool(tool.name); notify(tool.name + " workspace selected. A compatible local model is required to execute it.");}}><div className="toolkit-icon"><tool.icon size={19}/></div><b>{tool.name}</b><span>{tool.description}</span><small>OPEN TOOL <ArrowUpRight size={12}/></small></button>)}</div>;
  }

  function renderModels() {
    const categories = ["Checkpoint", "LoRA", "Diffusion model", "Text encoder", "VAE", "ControlNet", "Upscaler", "CLIP Vision", "IP-Adapter", "Style model", "Other"];
    return <div className="models-page">
      <section className="engine-overview"><div className="engine-orb"><Zap size={23}/></div><div><span className="tiny-label">LOCAL EXECUTION ENGINE</span><h2>{comfy?.available ? "ComfyUI connected" : "Connect your local engine"}</h2><p>{comfy?.available ? "ComfyUI is connected. Master-Pics reads its installed model lists and loader capabilities." : "Start your local ComfyUI server to scan model folders and available loader nodes. No cloud AI fallback is used."}</p></div><span className={"pill " + (comfy?.available ? "good" : "")}>{comfy?.available ? "ONLINE" : "OFFLINE"}</span></section>
      <div className="section-heading"><div><span className="tiny-label">HARDWARE PROFILE</span><b>This device</b></div><button className="text-link" onClick={() => void refreshSystem()}>Refresh diagnostics</button></div>
      <div className="hardware-grid"><div><Cpu size={17}/><small>Processor</small><b>{hardware?.cpu || "Detecting..."}</b></div><div><Zap size={17}/><small>Graphics</small><b>{hardware?.gpu_name || "CPU mode"}</b></div><div><Activity size={17}/><small>Memory</small><b>{hardware ? hardware.ram_total_gb.toFixed(1) + " GB RAM" : "—"}</b></div><div><Layers3 size={17}/><small>GPU memory</small><b>{hardware?.gpu_vram_total_mb ? (hardware.gpu_vram_total_mb/1024).toFixed(1) + " GB VRAM" : "Not detected"}</b></div></div>
      <div className="section-heading"><div><span className="tiny-label">UNIVERSAL MODEL LIBRARY</span><b>Installed model files</b></div><div><span>{models.length} detected</span><button className="text-link" onClick={() => void refreshSystem()}> · Scan again</button></div></div>
      {categories.map((category) => {
        const items = models.filter((model) => String(model.category || "Checkpoint") === category);
        return <section className="settings-section" key={category}><div><b>{category}</b><p>{items.length ? items.length + " detected" : "No files detected"}</p></div><div className="model-list">{items.length ? items.map((model,index) => <div className="model-row" key={String(model.path || model.name || index)}><div className="model-icon"><Layers3 size={17}/></div><div><b>{String(model.name || "Unnamed model")}</b><small>{String(model.path || "Listed by ComfyUI")}</small></div><span>{formatBytes(model.size_bytes)}</span></div>) : <span className="small-empty">—</span>}</div></section>;
      })}
      <div className="section-heading"><div><span className="tiny-label">HOW TO ADD A MODEL</span><b>Connect a model later</b></div></div>
      <section className="settings-section"><div><b>1. Put model files in the matching ComfyUI model folder</b><p>Checkpoints → checkpoints · LoRAs → loras · VAEs → vae · Diffusion models → diffusion_models · Text encoders → text_encoders.</p><b>2. Refresh ComfyUI, then scan again</b><p>Master-Pics reads model names from ComfyUI's live loader lists and scans common model folders. It does not download or move large model files.</p><b>3. Use a compatible workflow for advanced model families</b><p>Some architectures need extra text encoders, VAEs, custom nodes or a dedicated workflow. In Create, use Advanced workflow to import a ComfyUI API-format JSON workflow.</p><button className="secondary-action" onClick={() => setPage("Create")}><Layers3 size={14}/> Open Create & workflow import</button></div></section>
      <div className="settings-note"><ShieldCheck size={14}/><span>Read-only scan: no model files are moved, renamed, deleted or downloaded. A listed file is not automatically guaranteed to be compatible with every workflow.</span></div>
    </div>;
  }

  function renderHistory() {
    return <div className="history-page"><div className="section-heading"><div><span className="tiny-label">RECENT CONVERSATIONS</span><b>Pick up where you left off</b></div><button className="primary-action" onClick={() => void startNewChat()}><Plus size={14}/> New chat</button></div>{conversations.length ? <div className="history-list">{conversations.map((item) => <button className="history-row" key={item.id} onClick={() => void openChat(item.id)}><div className="history-icon"><MessageCircle size={17}/></div><div><b>{item.title}</b><small>{new Date(item.updated_at).toLocaleString()}</small></div><ArrowUpRight size={15}/></button>)}</div> : <EmptyArtwork title="No recent conversations" detail="Start in AI Studio to create your first local conversation."/>}<div className="section-heading history-assets-heading"><div><span className="tiny-label">RECENT IMAGES</span><b>Saved image activity</b></div><button className="text-link" onClick={() => { setCreateMode("Image to image"); setPage("Create"); }}>Open library</button></div><div className="history-assets">{galleryItems.slice(0,6).map((item) => <button key={String(item.id)} onClick={() => openAsset(item)}><img src={"http://127.0.0.1:8765" + String(item.url || "")} alt={String(item.filename || "Image")}/></button>)}</div></div>;
  }

  function renderSettings() {
    return <div className="settings-page">
      <section className="settings-section"><div><span className="tiny-label">PRIVACY & SECURITY</span><b>Private by default</b><p>Images and chat messages are stored in the local workspace. Master-Pics does not call cloud AI services.</p></div><div className="privacy-checks"><span><CheckCircle2 size={14}/> Local image storage</span><span><CheckCircle2 size={14}/> No cloud AI fallback</span><span><CheckCircle2 size={14}/> Manual model installation</span></div></section>
      <section className="settings-section"><div><span className="tiny-label">WORKSPACE STORAGE</span><b>Local data location</b><p>{String(storage?.data_dir || "Waiting for local API")}</p></div><button className="secondary-action" onClick={() => notify("Storage relocation will be added with copy, verification and rollback.")}><HardDrive size={14}/> Manage storage</button></section>
      <section className="settings-section"><div><span className="tiny-label">APPLICATION</span><b>Master-Pics developer preview</b><p>Version 0.1.0 · Local-first image workspace</p></div><button className="secondary-action" onClick={() => void refreshSystem()}><RefreshCw size={14}/> Refresh system</button></section>
      {error && <div className="inline-error">{error}</div>}
    </div>;
  }

  const title = pageTitles[page];
  const activeNav = navGroups.flatMap((group) => group.items).find((item) => item.id === page);

  return <div className={"app-shell master-shell " + (sidebarCollapsed ? "sidebar-is-collapsed" : "")}>
    <aside className="main-sidebar">
      <div className="brand-lockup"><div className="brand-symbol"><Aperture size={20}/><i/></div>{!sidebarCollapsed && <div><b>MASTER<span>·</span>PICS</b><small>LOCAL CREATIVE STUDIO</small></div>}</div>
      <button className="new-project-cta" onClick={() => void startNewChat()}><Plus size={15}/>{!sidebarCollapsed && "New chat"}</button>
      <nav className="main-nav">{navGroups.map((group) => <div className="nav-section" key={group.label}><span>{!sidebarCollapsed && group.label}</span>{group.items.map((item) => { const Icon = item.icon; return <button key={item.id} title={sidebarCollapsed ? item.label : undefined} className={page === item.id ? "active" : ""} onClick={() => setPage(item.id)}><Icon size={17}/>{!sidebarCollapsed && <span>{item.label}</span>}{page === item.id && !sidebarCollapsed && <i/>}</button>;})}</div>)}</nav>
      {!sidebarCollapsed && <div className="sidebar-bottom-card"><div className="sidebar-card-icon"><ShieldCheck size={15}/></div><div><b>Private workspace</b><small>Local-first · On-device</small></div><span className="privacy-led"/></div>}
      <button className="collapse-sidebar" onClick={() => setSidebarCollapsed((v) => !v)} title="Collapse sidebar"><PanelLeftClose size={15}/>{!sidebarCollapsed && "Collapse sidebar"}</button>
    </aside>
    <main className="workspace-main">
      <header className="topbar"><div className="breadcrumb"><span>Master-Pics</span><ChevronRight size={13}/><b>{activeNav?.label || page}</b></div><div className="topbar-actions"><span className="topbar-status"><i className={health ? "online" : ""}/>{health ? "LOCAL SERVICE READY" : "CONNECTING"}</span><button className="icon-btn" onClick={() => void refreshSystem()} title="Refresh status"><RefreshCw size={15}/></button><button className="topbar-help" onClick={() => setPage("Studio")} title="Open chat"><MessageCircle size={15}/></button><div className="profile-chip"><span>MP</span></div></div></header>
      <div className="workspace-content">
        <PageTitle eyebrow={title.eyebrow} title={title.title} detail={title.detail} action={page === "Studio" ? <button className="top-create-button" onClick={() => setPage("Create")}><WandSparkles size={14}/> Create image</button> : page === "Library" ? <span className="pill">LOCAL LIBRARY</span> : null}/>
        {error && <div className="service-error"><CloudOff size={16}/><span><b>Local service unavailable</b>{error}</span><button onClick={() => void refreshSystem()}>Retry</button></div>}
        {page === "Studio" && renderStudio()}
        {page === "Create" && renderCreate()}
        {page === "Canvas" && renderCanvas()}
        {page === "Scenes" && renderScenes()}
        {page === "Projects" && renderProjects()}
        {page === "Library" && renderLibrary()}
        {page === "Styles" && renderStyles()}
        {page === "Workflows" && renderWorkflows()}
        {page === "Models" && renderModels()}
        {page === "History" && renderHistory()}
        {page === "Settings" && renderSettings()}
        <div className="workspace-footer"><span>MASTER-PICS · LOCAL CREATIVE STUDIO</span><span><ShieldCheck size={12}/> Your creative files stay on this device</span></div>
      </div>
    </main>
    {toast && <div className="toast master-toast"><CheckCircle2 size={15}/><span>{toast}</span><button onClick={() => setToast("")}><X size={13}/></button></div>}
  </div>;
}
