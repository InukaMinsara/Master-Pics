import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity, AlertCircle, ArrowRight, Bookmark, CheckCircle2, Clock3, Cpu,
  FileImage, FolderOpen, HardDrive, Image as ImageIcon, Images, Layers3,
  LayoutDashboard, MessageSquare, Monitor, Plus, RefreshCw, ScanEye, Settings,
  ShieldCheck, Sparkles, Upload, WandSparkles, WifiOff, Workflow, X, Zap, Send, Paperclip,
} from "lucide-react";
import { api } from "./api";
import type { ChatConversation, ChatMessage, ComfyStatus, HardwareInfo, HealthInfo, ImageAnalysis, LocalAsset, LocalProject } from "./types";

type Page = "Dashboard" | "Generate" | "AI Chat" | "Analyze" | "Image Editor" | "Gallery" | "Projects" | "Workflows" | "Models" | "Prompt Library" | "History" | "Storage" | "Settings";
const nav: Array<{ name: Page; group: string; icon: typeof LayoutDashboard }> = [
  { name: "Dashboard", group: "WORKSPACE", icon: LayoutDashboard },
  { name: "Generate", group: "CREATE", icon: WandSparkles },
  { name: "AI Chat", group: "CREATE", icon: MessageSquare },
  { name: "Analyze", group: "CREATE", icon: ScanEye },
  { name: "Image Editor", group: "CREATE", icon: ImageIcon },
  { name: "Gallery", group: "LIBRARY", icon: Images },
  { name: "Projects", group: "LIBRARY", icon: FolderOpen },
  { name: "Workflows", group: "LIBRARY", icon: Workflow },
  { name: "Models", group: "SYSTEM", icon: Layers3 },
  { name: "Prompt Library", group: "SYSTEM", icon: Bookmark },
  { name: "History", group: "SYSTEM", icon: Clock3 },
  { name: "Storage", group: "SYSTEM", icon: HardDrive },
  { name: "Settings", group: "SYSTEM", icon: Settings },
];

function Stat({ icon: Icon, label, value, detail, tone = "" }: { icon: typeof Cpu; label: string; value: string; detail: string; tone?: string }) {
  return <div className="stat"><div className={"stat-icon " + tone}><Icon size={18} /></div><div><small>{label}</small><strong>{value}</strong><span>{detail}</span></div></div>;
}
function bytes(value: unknown): string {
  if (typeof value !== "number") return "—";
  const units = ["B", "KB", "MB", "GB", "TB"]; let n = value; let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return n.toFixed(i > 1 ? 1 : 0) + " " + units[i];
}

export default function App() {
  const [page, setPage] = useState<Page>("Dashboard");
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [hardware, setHardware] = useState<HardwareInfo | null>(null);
  const [comfy, setComfy] = useState<ComfyStatus | null>(null);
  const [projects, setProjects] = useState<LocalProject[]>([]);
  const [models, setModels] = useState<Array<Record<string, unknown>>>([]);
  const [galleryItems, setGalleryItems] = useState<Array<Record<string, unknown>>>([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [storage, setStorage] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<ChatConversation | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatAttachment, setChatAttachment] = useState<LocalAsset | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [chatNotice, setChatNotice] = useState("");

  const [prompt, setPrompt] = useState("");
  const [negative, setNegative] = useState("");
  const [workflow, setWorkflow] = useState("");
  const [workflowName, setWorkflowName] = useState("");
  const [newProject, setNewProject] = useState("");
  const [asset, setAsset] = useState<LocalAsset | null>(null);
  const [preview, setPreview] = useState("");
  const [analysis, setAnalysis] = useState<ImageAnalysis | null>(null);
  const [generationId, setGenerationId] = useState("");
  const [generationState, setGenerationState] = useState("idle");
  const [generationImages, setGenerationImages] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const workflowRef = useRef<HTMLInputElement>(null);
  const chatFileRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    setError("");
    try {
      const [h, hw, c, p, m, s] = await Promise.all([
        api.health(), api.hardware(), api.comfy(), api.projects(), api.models(), api.storage(),
      ]);
      setHealth(h); setHardware(hw); setComfy(c); setProjects(p.projects); setModels(m.models); setStorage(s);
    } catch (e) { setError(e instanceof Error ? e.message : "Local service is unavailable."); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (page !== "Gallery") return;
    let active = true;
    setGalleryLoading(true);
    api.gallery().then((result) => { if (active) setGalleryItems(result.items); })
      .catch((e) => { if (active) setToast(e instanceof Error ? e.message : "Could not load gallery."); })
      .finally(() => { if (active) setGalleryLoading(false); });
    return () => { active = false; };
  }, [page, generationState]);

  useEffect(() => {
    if (page !== "AI Chat") return;
    let active = true;
    api.conversations().then(async (result) => {
      if (!active) return;
      setConversations(result.conversations);
      if (result.conversations.length) {
        const detail = await api.conversation(result.conversations[0].id);
        if (!active) return;
        setActiveConversation(detail.conversation);
        setChatMessages(detail.messages);
      } else {
        setActiveConversation(null);
        setChatMessages([]);
      }
    }).catch((e) => {
      if (active) setChatNotice(e instanceof Error ? e.message : "Could not load local conversations.");
    });
    return () => { active = false; };
  }, [page]);

  useEffect(() => {
    if (page === "AI Chat") chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [page, chatMessages, chatBusy]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(""), 4200);
    return () => window.clearTimeout(id);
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
        if (!stopped) setToast(e instanceof Error ? e.message : "Could not refresh generation status.");
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 2500);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [generationId, generationState]);

  async function uploadFile(file?: File) {
    if (!file) return;
    try {
      setBusy(true);
      if (preview) URL.revokeObjectURL(preview);
      setPreview(URL.createObjectURL(file));
      const saved = await api.upload(file);
      setAsset(saved); setAnalysis(null); setToast("Image saved to your local workspace.");
    } catch (e) { setToast(e instanceof Error ? e.message : "Image upload failed."); }
    finally { setBusy(false); }
  }

  async function loadConversation(id: string) {
    try {
      const detail = await api.conversation(id);
      setActiveConversation(detail.conversation);
      setChatMessages(detail.messages);
      setChatAttachment(null);
      setChatNotice("");
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Could not open conversation.");
    }
  }

  async function createChat() {
    try {
      const detail = await api.createConversation();
      setActiveConversation(detail.conversation);
      setChatMessages([]);
      setChatDraft("");
      setChatAttachment(null);
      setChatNotice("");
      setConversations((current) => [detail.conversation, ...current]);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Could not create conversation.");
    }
  }

  async function uploadChatFile(file?: File) {
    if (!file) return;
    setChatBusy(true);
    try {
      const saved = await api.upload(file);
      setChatAttachment(saved);
      setChatNotice("Image attached. Add an instruction and send it to save the request in this chat.");
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Could not attach image.");
    } finally {
      setChatBusy(false);
    }
  }

  async function sendChatMessage() {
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
      setChatMessages((current) => [...current, result.message]);
      setActiveConversation(result.conversation);
      setConversations((current) => [
        result.conversation,
        ...current.filter((item) => item.id !== result.conversation.id),
      ]);
      setChatDraft("");
      setChatAttachment(null);
      setChatNotice(result.execution.detail);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Could not save chat message.");
    } finally {
      setChatBusy(false);
    }
  }

  async function analyze() {
    if (!asset) return;
    setBusy(true);
    try { setAnalysis(await api.analyze(asset.id)); }
    catch (e) { setToast(e instanceof Error ? e.message : "Analysis failed."); }
    finally { setBusy(false); }
  }

  async function generate() {
    if (!prompt.trim() || !workflow.trim()) { setToast("Add a prompt and import a ComfyUI API workflow."); return; }
    if (!comfy?.available) { setToast("ComfyUI is offline. Start the local ComfyUI server first."); return; }
    try {
      setBusy(true);
      const result = await api.generate(JSON.parse(workflow) as Record<string, unknown>, prompt, negative);
      setGenerationId(result.prompt_id);
      setGenerationState("queued");
      setGenerationImages([]);
      setToast("Generation queued. Job: " + result.prompt_id.slice(0, 12));
    } catch (e) { setToast(e instanceof Error ? e.message : "Could not queue generation."); }
    finally { setBusy(false); }
  }

  async function cancelGeneration() {
    try { await api.interrupt(); setToast("ComfyUI interrupt requested."); }
    catch (e) { setToast(e instanceof Error ? e.message : "Could not interrupt the job."); }
  }

  async function createProject() {
    if (!newProject.trim()) return;
    try {
      const result = await api.createProject(newProject.trim());
      setProjects((current) => [result, ...current]); setNewProject(""); setToast("Project created locally.");
    } catch (e) { setToast(e instanceof Error ? e.message : "Could not create project."); }
  }

  async function importWorkflow(file?: File) {
    if (!file) return;
    try {
      const text = await file.text(); JSON.parse(text);
      setWorkflow(text); setWorkflowName(file.name); setToast("ComfyUI API workflow imported.");
    } catch { setToast("Invalid JSON workflow file."); }
  }

  const groups = [...new Set(nav.map((item) => item.group))];

  function unavailable(name: string, description: string, Icon: typeof ImageIcon) {
    return <div className="coming"><div className="coming-icon"><Icon size={28} /></div><small>MODULAR FEATURE</small><h2>{name}</h2><p>{description}</p><span className="warning-label"><AlertCircle size={14} /> Not implemented yet — no simulated feature.</span></div>;
  }

  function dashboard() {
    return <>
      <section className="hero">
        <div className="hero-copy"><small>✦ YOUR PRIVATE CREATIVE WORKSPACE</small><h2>Make something<br /><em>remarkable.</em></h2><p>Local image creation, exploration and editing — with your files staying on your device.</p><button className="primary" onClick={() => setPage("Generate")}><WandSparkles size={16} /> Open image studio <ArrowRight size={15} /></button></div>
        <div className="hero-art"><div className="art-card back" /><div className="art-card front"><i /></div><span><Sparkles size={13} /> Local AI workspace</span></div>
      </section>
      {error && <div className="notice"><AlertCircle size={18} /><div><b>Local service not connected</b><span>{error} Start scripts/dev.ps1 from the project folder.</span></div><button className="secondary" onClick={() => void refresh()}>Retry</button></div>}
      <div className="section-title"><div><small>SYSTEM OVERVIEW</small><h2>Your workspace</h2></div><button className="icon-button" onClick={() => void refresh()}><RefreshCw size={16} /></button></div>
      <div className="stats">
        <Stat icon={Cpu} label="PROCESSOR" value={hardware?.cpu || "Detecting…"} detail={hardware ? hardware.logical_cores + " logical cores" : "Waiting for service"} />
        <Stat icon={Monitor} label="GRAPHICS" value={hardware?.gpu_name || "CPU mode"} detail={hardware?.cuda_available ? "CUDA available" : hardware?.gpu_name ? "NVIDIA driver found; runtime not validated" : "No NVIDIA GPU detected"} tone="purple" />
        <Stat icon={Activity} label="MEMORY" value={hardware ? hardware.ram_available_gb.toFixed(1) + " GB free" : "—"} detail={hardware ? hardware.ram_total_gb.toFixed(1) + " GB installed" : "Waiting for diagnostics"} tone="green" />
        <Stat icon={Zap} label="IMAGE ENGINE" value={comfy?.available ? "Connected" : "Offline"} detail={comfy?.base_url || "ComfyUI not detected"} tone="amber" />
      </div>
      <div className="columns">
        <section className="panel"><div className="panel-head"><div><h3>Quick actions</h3><p>Jump into your creative workflow.</p></div><Sparkles size={18} /></div>
          {[["Generate image","Turn a prompt into an image",WandSparkles,"Generate"],["Analyze an image","Inspect image properties",ScanEye,"Analyze"],["Manage projects","Organize local work",FolderOpen,"Projects"]].map(([label,detail,Icon,target]) => {
            const I = Icon as typeof ImageIcon;
            return <button className="quick" key={String(label)} onClick={() => setPage(target as Page)}><span><I size={17} /></span><div><b>{String(label)}</b><small>{String(detail)}</small></div><ArrowRight size={15} /></button>;
          })}
        </section>
        <section className="panel"><div className="panel-head"><div><h3>Privacy status</h3><p>Local-first by design.</p></div><ShieldCheck className="green-text" size={19} /></div>
          {["Images stored on this device","No cloud AI fallback","Model downloads require approval"].map((item) => <div className="privacy-row" key={item}><CheckCircle2 size={15} /><span>{item}</span><b>LOCAL</b></div>)}
          <div className="privacy-row"><WifiOff size={15} /><span>Offline image engine</span><b>{comfy?.available ? "READY" : "SETUP NEEDED"}</b></div>
        </section>
      </div>
      <section className="panel hardware"><div className="panel-head"><div><h3>Hardware profile</h3><p>Detected on the computer running this app.</p></div><span className="pill">{hardware ? "DETECTED" : "WAITING"}</span></div>
        {hardware ? <div className="details">
          <div><small>Operating system</small><b>{hardware.platform} {hardware.platform_version}</b></div>
          <div><small>CPU cores</small><b>{hardware.logical_cores}</b></div>
          <div><small>Installed RAM</small><b>{hardware.ram_total_gb.toFixed(1)} GB</b></div>
          <div><small>GPU memory</small><b>{hardware.gpu_vram_total_mb ? (hardware.gpu_vram_total_mb / 1024).toFixed(1) + " GB" : "Not detected"}</b></div>
          <div><small>Recommended profile</small><b>{hardware.profile === "nvidia" ? "NVIDIA GPU" : "CPU Safe Mode"}</b></div>
          <div><small>CUDA</small><b>{hardware.cuda_available ? "Available" : hardware.gpu_name ? "Not validated yet" : "No NVIDIA GPU"}</b></div>
        </div> : <div className="empty">Connect the local service to detect this computer.</div>}
      </section>
    </>;
  }

  function generatePage() {
    return <div className="work-grid">
      <section className="panel form-panel"><div className="panel-head"><div><h3>Text to image</h3><p>Send an API-format workflow to your local ComfyUI engine.</p></div><span className={"pill " + (comfy?.available ? "good" : "")}>{comfy?.available ? "ENGINE ONLINE" : "ENGINE OFFLINE"}</span></div>
        <label>PROMPT</label><textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={5} placeholder="Describe the image you want to create…" />
        <label>NEGATIVE PROMPT</label><textarea value={negative} onChange={(e) => setNegative(e.target.value)} rows={3} placeholder="Elements or qualities to avoid…" />
        <div className="workflow-import"><div><b>ComfyUI API workflow</b><small>Import an API-format JSON. Put __PROMPT__ in the positive text node and __NEGATIVE_PROMPT__ in the negative text node.</small></div><input ref={workflowRef} hidden type="file" accept=".json,application/json" onChange={(e) => void importWorkflow(e.target.files?.[0])} /><button className="secondary" onClick={() => workflowRef.current?.click()}><Upload size={15} /> Import JSON</button></div>
        {workflowName && <div className="file-chip"><FileImage size={14} />{workflowName}</div>}
        <div className="hint"><AlertCircle size={15} /> Checkpoint, sampler, VAE and resolution come from your imported workflow. This avoids guessing model-specific settings.</div>
        <div className="button-row"><button className="primary" disabled={busy || !comfy?.available || !workflow || !prompt.trim()} onClick={() => void generate()}><WandSparkles size={16} /> Queue generation</button><button className="secondary" onClick={() => { setPrompt(""); setNegative(""); }}>Clear</button></div>
      </section>
      <section className="panel canvas"><div className="panel-head"><div><h3>Preview canvas</h3><p>Generated outputs are streamed from your local ComfyUI instance.</p></div><ImageIcon size={18} /></div>{generationImages.length ? <div className="generated-grid">{generationImages.map((url, index) => <img key={url + index} src={url} alt={"Generated result " + (index + 1)} />)}</div> : <div className="empty-canvas"><div><ImageIcon size={28} /></div><b>{generationId ? "Generation " + generationState : "Your next creation starts here"}</b><span>{generationId ? "The local image engine is processing your workflow." : "Import a ComfyUI API workflow to enable generation."}</span></div>}{generationId && generationState !== "completed" && <button className="secondary cancel-job" onClick={() => void cancelGeneration()}>Cancel current job</button>}<footer><span><ShieldCheck size={14} /> Local processing</span><span><HardDrive size={14} /> Local output</span></footer></section>
    </div>;
  }

  function chatPage() {
    return <div className="chat-layout">
      <aside className="panel chat-history">
        <div className="chat-history-head"><div><h3>Conversations</h3><p>Saved on this device</p></div><button className="icon-button" onClick={() => void createChat()} title="New chat"><Plus size={17} /></button></div>
        <button className="primary full chat-new" onClick={() => void createChat()}><Plus size={15} /> New chat</button>
        <div className="chat-history-list">
          {conversations.length ? conversations.map((item) => <button key={item.id} className={"chat-history-item " + (activeConversation?.id === item.id ? "selected" : "")} onClick={() => void loadConversation(item.id)}>
            <MessageSquare size={15} /><span><b>{item.title}</b><small>{new Date(item.updated_at).toLocaleString()}</small></span>
          </button>) : <div className="chat-history-empty">Your saved conversations will appear here.</div>}
        </div>
      </aside>
      <section className="panel chat-main">
        <div className="chat-main-head">
          <div><h3>{activeConversation?.title || "New image editing chat"}</h3><p>Describe edits naturally and keep each request in its conversation.</p></div>
          <span className={"pill " + (comfy?.available ? "good" : "")}>{comfy?.available ? "IMAGE ENGINE ONLINE" : "IMAGE ENGINE OFFLINE"}</span>
        </div>
        <div className="chat-thread">
          {chatMessages.length ? chatMessages.map((message) => <article className={"chat-bubble " + message.role} key={message.id}>
            <div className="chat-bubble-role">{message.role === "user" ? "YOU" : "LOCAL AI"}</div>
            {message.asset_url && <img className="chat-attachment-image" src={api.assetUrl(message.asset_id || "")} alt="Attached reference" />}
            {message.content && <p>{message.content}</p>}
            <time>{new Date(message.created_at).toLocaleString()}</time>
          </article>) : <div className="chat-welcome">
            <div><Sparkles size={25} /></div><h2>What would you like to create?</h2>
            <p>Attach an image and describe the changes you want. Your conversation and image references are saved locally.</p>
            <div className="chat-suggestions"><span>Change the background</span><span>Make it cinematic</span><span>Improve the lighting</span></div>
          </div>}
          <div ref={chatEndRef} />
        </div>
        {chatNotice && <div className="chat-status-note"><AlertCircle size={15} /><span>{chatNotice}</span><button onClick={() => setChatNotice("")} aria-label="Dismiss notice"><X size={14} /></button></div>}
        {chatAttachment && <div className="chat-pending-attachment"><img src={api.assetUrl(chatAttachment.id)} alt="Pending attachment" /><div><b>{chatAttachment.filename}</b><small>{bytes(chatAttachment.size_bytes)} · Saved locally</small></div><button className="icon-button" onClick={() => setChatAttachment(null)} title="Remove attachment"><X size={15} /></button></div>}
        <div className="chat-composer">
          <input ref={chatFileRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp" onChange={(e) => void uploadChatFile(e.target.files?.[0])} />
          <button className="secondary chat-attach" disabled={chatBusy} onClick={() => chatFileRef.current?.click()} title="Attach image"><Paperclip size={17} /></button>
          <textarea value={chatDraft} onChange={(e) => setChatDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void sendChatMessage(); } }} rows={2} placeholder="Describe how you want to edit the image…" />
          <button className="primary chat-send" disabled={chatBusy || (!chatDraft.trim() && !chatAttachment)} onClick={() => void sendChatMessage()} title="Send message">{chatBusy ? <RefreshCw size={17} className="spin" /> : <Send size={17} />}</button>
        </div>
        <div className="chat-privacy"><ShieldCheck size={13} /> Local conversation storage · No cloud AI calls</div>
      </section>
    </div>;
  }

  function analyzePage() {
    return <div className="columns analyze-grid">
      <section className="panel"><div className="panel-head"><div><h3>Image analyzer</h3><p>Upload an image for local file and visual-property analysis.</p></div><ScanEye size={19} /></div>
        <div className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void uploadFile(e.dataTransfer.files[0]); }} onClick={() => fileRef.current?.click()}>
          <input ref={fileRef} hidden type="file" accept="image/png,image/jpeg,image/webp,image/bmp" onChange={(e) => void uploadFile(e.target.files?.[0])} />
          {preview ? <img src={preview} alt="Local uploaded preview" /> : <><Upload size={25} /><b>Drop an image here</b><span>or browse · PNG, JPG, WEBP, BMP</span></>}
        </div>
        {asset && <div className="asset-row"><FileImage size={16} /><span>{asset.filename}</span><small>{bytes(asset.size_bytes)}</small></div>}
        <button className="primary full" disabled={!asset || busy} onClick={() => void analyze()}><ScanEye size={16} /> Analyze locally</button>
      </section>
      <section className="panel"><div className="panel-head"><div><h3>Analysis report</h3><p>Metadata and pixel statistics do not require a vision model.</p></div><ShieldCheck className="green-text" size={18} /></div>
        {analysis ? <><div className="analysis-main"><b>{analysis.width} × {analysis.height}</b><span>Image dimensions</span></div><div className="details">
          <div><small>Format</small><b>{analysis.format}</b></div><div><small>Color mode</small><b>{analysis.mode}</b></div><div><small>Megapixels</small><b>{analysis.megapixels.toFixed(2)} MP</b></div><div><small>Brightness estimate</small><b>{analysis.brightness_estimate.toFixed(1)} / 255</b></div>
        </div><div className="color-line"><span>Average RGB</span><i style={{ background: "rgb(" + analysis.average_rgb.join(",") + ")" }} /></div></> : <div className="empty-canvas"><div><ScanEye size={27} /></div><b>No analysis yet</b><span>Upload an image and run local analysis.</span></div>}
        <div className="hint"><AlertCircle size={15} /> AI captions, object recognition and semantic scene understanding require a separate local vision model. They are not enabled in this foundation.</div>
      </section>
    </div>;
  }

  function projectsPage() {
    return <section className="panel"><div className="panel-head"><div><h3>Your projects</h3><p>Project metadata is stored in a local SQLite database.</p></div><FolderOpen size={18} /></div>
      <div className="create-row"><input value={newProject} onChange={(e) => setNewProject(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void createProject(); }} placeholder="New project name…" /><button className="primary" disabled={!newProject.trim()} onClick={() => void createProject()}><Plus size={16} /> Create project</button></div>
      {projects.length ? projects.map((p) => <div className="project-row" key={p.id}><FolderOpen size={18} /><div><b>{p.name}</b><small>{p.description || "No description"}</small></div><small>{new Date(p.updated_at).toLocaleDateString()}</small></div>) : <div className="empty">No projects yet. Create your first local project.</div>}
    </section>;
  }

  function modelsPage() {
    return <section className="panel"><div className="panel-head"><div><h3>Local model manager</h3><p>Model discovery only — no model download happens automatically.</p></div><Layers3 size={18} /></div>
      <div className="model-callout"><Layers3 size={24} /><div><b>Realistic Vision V5.1 Hyper</b><small>Target checkpoint · Stable Diffusion 1.5 family</small><span className="pill">INSTALLATION NOT VERIFIED</span></div></div>
      <p className="muted">Checkpoint discovery scans common ComfyUI checkpoint folders. Configure COMFYUI_HOME or COMFYUI_MODELS_DIR for other locations.</p>
      <label>DETECTED CHECKPOINTS</label>{models.length ? models.map((m, i) => <div className="project-row" key={String(m.path || i)}><FileImage size={17} /><div><b>{String(m.name)}</b><small>{String(m.path)}</small></div><small>{bytes(m.size_bytes)}</small></div>) : <div className="empty">No checkpoints detected in configured folders.</div>}
    </section>;
  }

  function galleryPage() {
    return <section className="panel">
      <div className="panel-head"><div><h3>Your local image library</h3><p>Uploaded references and generated previews saved on this computer.</p></div><Images size={18} /></div>
      {galleryLoading ? <div className="empty">Loading local images…</div> : galleryItems.length ? <div className="gallery-grid">
        {galleryItems.map((item) => {
          const url = "http://127.0.0.1:8765" + String(item.url || "");
          return <article className="gallery-card" key={String(item.id)}>
            <a href={url} target="_blank" rel="noreferrer"><img src={url} alt={String(item.filename || "Local image")} loading="lazy" /></a>
            <div><b title={String(item.filename)}>{String(item.filename)}</b><small>{String(item.kind || "image").toUpperCase()} · {bytes(item.size_bytes)}</small></div>
          </article>;
        })}
      </div> : <div className="empty">Your gallery is empty. Upload an image in Analyze or generate an image with ComfyUI.</div>}
    </section>;
  }

  function storagePage() {
    return <section className="panel"><div className="panel-head"><div><h3>Local storage</h3><p>Disk capacity and workspace usage.</p></div><HardDrive size={18} /></div>
      {storage ? <div className="details"><div className="wide"><small>Workspace</small><b>{String(storage.data_dir)}</b></div><div><small>Disk free</small><b>{bytes(storage.disk_free_bytes)}</b></div><div><small>Disk total</small><b>{bytes(storage.disk_total_bytes)}</b></div><div><small>Uploads</small><b>{bytes(storage.uploads_bytes)}</b></div><div><small>Generated outputs</small><b>{bytes(storage.outputs_bytes)}</b></div></div> : <div className="empty">Storage information unavailable until the service connects.</div>}
      <div className="hint"><ShieldCheck size={15} /> No cleanup or deletion runs automatically. Storage relocation will require explicit approval and verification.</div>
    </section>;
  }

  const render = () => {
    switch (page) {
      case "Dashboard": return dashboard();
      case "Generate": return generatePage();
      case "Analyze": return analyzePage();
      case "Projects": return projectsPage();
      case "Models": return modelsPage();
      case "Storage": return storagePage();
      case "AI Chat": return chatPage();
      case "Image Editor": return unavailable("Image editing studio", "Non-destructive layers, masks, inpainting, outpainting and local editing workflows are planned.", ImageIcon);
      case "Gallery": return galleryPage();
      case "Workflows": return unavailable("Workflow studio", "Reusable ComfyUI pipelines and a visual workflow editor are planned. API workflows can already be imported in Generate.", Workflow);
      case "Prompt Library": return unavailable("Prompt library", "Save, tag, search and reuse prompt templates and negative prompts.", Bookmark);
      case "History": return unavailable("Generation history", "Persistent generation history with model, prompt, seed, output and retry support is planned.", Clock3);
      case "Settings": return unavailable("Settings", "Hardware profiles, storage paths, local service configuration, themes and privacy options are planned.", Settings);
    }
  };

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div><Sparkles size={19} /></div><span><b>LOCAL AI</b><small>IMAGE STUDIO</small></span></div>
      <button className="new-button" onClick={() => setPage("Generate")}><Plus size={16} /> New creation</button>
      <nav>{groups.map((group) => <div className="nav-group" key={group}><small>{group}</small>{nav.filter((n) => n.group === group).map((item) => {
        const Icon = item.icon;
        return <button key={item.name} className={page === item.name ? "active" : ""} onClick={() => setPage(item.name)}><Icon size={17} />{item.name}</button>;
      })}</div>)}</nav>
      <div className="sidebar-bottom"><ShieldCheck size={17} /><div><b>Private workspace</b><small>Local-first · No cloud AI</small></div><small className="version">v0.1.0 · FOUNDATION</small></div>
    </aside>
    <main className="main"><header><div className="crumb">Workspace <ArrowRight size={13} /> <b>{page}</b></div><div className="top-actions"><span className="connection"><i className={health ? "on" : ""} />{health ? "LOCAL SERVICE READY" : "SERVICE OFFLINE"}</span><button className="icon-button" onClick={() => void refresh()} title="Refresh status"><RefreshCw size={16} /></button><div className="avatar">IA</div></div></header>
      <div className="content"><div className="page-heading"><div><small>LOCAL AI CREATIVE WORKSPACE</small><h1>{page}</h1></div>{page === "Dashboard" && <span className="offline-badge"><WifiOff size={14} /> OFFLINE-FIRST BY DESIGN</span>}</div>
        {render()}
        <footer><span>LOCAL AI IMAGE STUDIO</span><span><ShieldCheck size={13} /> Your content stays on your device</span></footer>
      </div>
    </main>
    {toast && <div className="toast"><CheckCircle2 size={16} />{toast}<button onClick={() => setToast("")}><X size={14} /></button></div>}
  </div>;
}