// ─── Organization & Workspace ────────────────────────────────────────────────

export type OrgPlan = 'free' | 'pro' | 'enterprise';
export type OrgStatus = 'active' | 'suspended';

export interface Organization {
  id: string;
  slug: string;
  name: string;
  plan: OrgPlan;
  logoUrl: string | null;
  gpuQuotaHours: number;
  status: OrgStatus;
  createdAt: string;
}

export interface Workspace {
  id: string;
  slug: string;
  orgId: string;
  name: string;
  description: string | null;
  createdAt: string;
}

// ─── User & Membership ────────────────────────────────────────────────────────

export type OrgRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface OrgMembership {
  id: string;
  orgId: string;
  userId: string;
  role: OrgRole;
  user: User;
  joinedAt: string;
}

// ─── AI Model ─────────────────────────────────────────────────────────────────

export type ModelType =
  | 'llm'
  | 'embedding'
  | 'reranker'
  | 'image_gen'
  | 'speech_to_text'
  | 'text_to_speech';

export type ModelStatus = 'available' | 'deploying' | 'error' | 'deprecated';

export type ModelSource = 'huggingface' | 'openai' | 'tekverse' | 'custom';

export interface AIModel {
  id: string;
  workspaceId: string;
  name: string;
  displayName: string;
  description: string | null;
  type: ModelType;
  status: ModelStatus;
  source: ModelSource;
  huggingfaceRepo: string | null;
  parameterCount: number | null;
  contextLength: number | null;
  vramRequiredGb: number | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

// ─── Inference Endpoint ───────────────────────────────────────────────────────

export type EndpointMode = 'dedicated' | 'serverless';
export type EndpointStatus =
  | 'pending'
  | 'initializing'
  | 'running'
  | 'scaling'
  | 'stopped'
  | 'error';

export interface InferenceEndpoint {
  id: string;
  workspaceId: string;
  modelId: string;
  model?: AIModel;
  name: string;
  mode: EndpointMode;
  status: EndpointStatus;
  replicaCount: number;
  gpuType: string | null;
  acceleratorCount: number;
  baseUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Dataset ──────────────────────────────────────────────────────────────────

export type DatasetFormat =
  | 'jsonl'
  | 'csv'
  | 'parquet'
  | 'text'
  | 'conversation'
  | 'instruction';

export type DatasetStatus = 'uploading' | 'processing' | 'ready' | 'error';

export interface Dataset {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  format: DatasetFormat;
  status: DatasetStatus;
  rowCount: number | null;
  sizeBytes: number | null;
  storagePath: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Fine-tuning Job ──────────────────────────────────────────────────────────

export type JobStatus =
  | 'queued'
  | 'preparing'
  | 'running'
  | 'training'
  | 'evaluating'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface FineTuningJob {
  id: string;
  workspaceId: string;
  name: string;
  baseModelId: string;
  baseModel?: AIModel;
  datasetId: string;
  dataset?: Dataset;
  status: JobStatus;
  hyperparameters: {
    epochs: number;
    learningRate: number;
    batchSize: number;
    loraRank?: number;
    loraAlpha?: number;
  };
  metrics: {
    trainLoss?: number;
    evalLoss?: number;
    step?: number;
    epoch?: number;
  } | null;
  progress?: {
    currentStep: number;
    totalSteps: number;
    currentEpoch?: number;
    totalEpochs?: number;
    trainLoss?: number[];
    evalLoss?: number[];
  } | null;
  config: {
    method?: string;
    loraRank?: number;
    learningRate?: number;
    numEpochs?: number;
    batchSize?: number;
    gpuCount?: number;
    gpuType?: string;
  };
  errorMessage?: string | null;
  outputModelId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Knowledge Base ───────────────────────────────────────────────────────────

export type KBStatus = 'active' | 'indexing' | 'error';
export type DocumentStatus = 'pending' | 'processing' | 'indexed' | 'error';
export type DocumentSourceType = 'upload' | 'url' | 'api';

export interface KnowledgeBase {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  embeddingModelId: string;
  embeddingModel?: AIModel;
  status: KBStatus;
  documentCount: number;
  chunkCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface KBDocument {
  id: string;
  kbId: string;
  name: string;
  sourceType: DocumentSourceType;
  sourceUrl: string | null;
  status: DocumentStatus;
  chunkCount: number | null;
  sizeBytes: number | null;
  mimeType: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── App (RAG / Agent / Workflow) ─────────────────────────────────────────────

export type AppType = 'rag_pipeline' | 'agent' | 'workflow' | 'chatbot';
export type AppStatus = 'draft' | 'published' | 'archived';

export interface FlowNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, unknown>;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

export interface FlowState {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface App {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  type: AppType;
  status: AppStatus;
  flowState: FlowState;
  publishedUrl: string | null;
  apiEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

// ─── Conversation & Chat ──────────────────────────────────────────────────────

export type MessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface Message {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  toolCallId: string | null;
  toolName: string | null;
  toolInput: Record<string, unknown> | null;
  toolOutput: string | null;
  tokenCount: number | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  workspaceId: string;
  appId: string | null;
  title: string | null;
  modelId: string;
  systemPrompt: string | null;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
}

// ─── API Key ──────────────────────────────────────────────────────────────────

export interface ApiKey {
  id: string;
  workspaceId: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  scopes: string[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  // Only set on creation
  plaintext?: string;
}

// ─── Pagination ───────────────────────────────────────────────────────────────

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
