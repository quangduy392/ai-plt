# Tekverse Flow Execution Engine — Yêu cầu & Thiết kế chi tiết

> Tích hợp điểm mạnh của **Dify** (flow execution, multi-provider, agent tools, feedback loop) và **n8n** (triggers, integration nodes, error handling) vào Tekverse.

Phiên bản: 1.0 · Ngày: 2026-05-30 · Trạng thái: Đề xuất

---

## 1. Bối cảnh & Vấn đề

### 1.1 Hiện trạng

Tekverse đã có:
- UI flow builder (ReactFlow) cho RAG Builder và Agent Builder — **chỉ là UI**, lưu `flow_state` dạng `{nodes, edges}` vào DB.
- Backend chat ([conversations.py](../services/api/app/api/v1/apps.py)) **bỏ qua node graph**, đọc thẳng các field phẳng `flow_state.kb_id`, `flow_state.llm_model`, `flow_state.system_prompt`.
- Self-hosted vLLM, KB/RAG với Qdrant, fine-tuning (stub K8s), Celery workers, multi-tenancy.

### 1.2 Gap so với Dify/n8n

| Gap | Mô tả | Lấy từ |
|---|---|---|
| **Execution engine** | Không có engine parse + chạy node graph theo topology | Dify |
| **Agent tools** | Web Search / Code Interpreter / Calculator chỉ có UI | Dify |
| **Triggers** | Không có webhook / schedule / event trigger | n8n |
| **Integration nodes** | Không connect được DB, email, Slack, HTTP… | n8n |
| **Multi-provider LLM** | Chỉ self-hosted vLLM, không có OpenAI/Anthropic/Azure | Dify |
| **Error handling** | Không có retry / fallback / error branch per-node | n8n |
| **Feedback loop** | Không thu thập good/bad response cho fine-tuning | Dify + lợi thế Tekverse |

### 1.3 Mục tiêu

Xây **một execution engine thống nhất** chạy được cả 3 loại app:
1. **RAG pipeline** (rag_pipeline) — câu hỏi → retrieval → LLM → trả lời
2. **Agent** (agent) — LLM + tools, ReAct loop
3. **Workflow** (workflow) — DAG tổng quát có trigger, integration nodes

---

## 2. Yêu cầu

### 2.1 Yêu cầu chức năng (Functional Requirements)

**FR-1 — Graph Execution**
- FR-1.1: Engine parse `flow_state.{nodes, edges}`, validate là DAG hợp lệ (không cycle với các node phi-loop).
- FR-1.2: Topological sort, chạy node theo thứ tự phụ thuộc; node độc lập có thể chạy song song.
- FR-1.3: Output của node truyền thành input node sau qua edges (variable passing).
- FR-1.4: Hỗ trợ biến template `{{node_id.output_field}}` trong config node.

**FR-2 — Node Types** (xem §4.3 cho danh sách đầy đủ)
- FR-2.1: Core: `start`, `end`, `llm`, `knowledge_retrieval`, `condition`, `template`, `variable_assigner`.
- FR-2.2: Agent: `agent` (ReAct), `tool_*` (web_search, calculator, code_interpreter, http).
- FR-2.3: Integration: `http_request`, `postgres`, `email`, `slack`, `code`.
- FR-2.4: Mỗi node có schema input/output rõ ràng để validate khi nối edge.

**FR-3 — Triggers**
- FR-3.1: `manual` — chạy từ UI playground / chat.
- FR-3.2: `webhook` — endpoint công khai `/v1/triggers/webhook/{token}` nhận POST, kích hoạt run.
- FR-3.3: `schedule` — cron, chạy qua Celery Beat.
- FR-3.4: `event` — on document indexed, on conversation end (internal pub/sub).

**FR-4 — Multi-Provider LLM**
- FR-4.1: Abstraction layer cho LLM provider: `vllm` (self-hosted), `openai`, `anthropic`, `azure_openai`.
- FR-4.2: Credentials lưu mã hóa per-org (qua Vault nếu cấu hình, fallback DB-encrypted).
- FR-4.3: LLM node chỉ định `provider` + `model`; engine route đến provider tương ứng.

**FR-5 — Execution Tracking & Observability**
- FR-5.1: Mỗi lần chạy tạo `WorkflowRun` record với status, input, output, timing.
- FR-5.2: Mỗi node tạo `NodeExecution` record: input, output, status, latency, token usage, error.
- FR-5.3: Stream execution events qua SSE cho UI (node started/finished/error).
- FR-5.4: Trace qua Jaeger (đã có OTLP), log có structure.

**FR-6 — Error Handling**
- FR-6.1: Per-node retry policy (max retries, backoff).
- FR-6.2: Per-node error strategy: `fail` (dừng run), `continue` (bỏ qua), `fallback` (đi nhánh error edge).
- FR-6.3: Timeout per node.

**FR-7 — Feedback Loop**
- FR-7.1: API cho user vote `thumbs_up`/`thumbs_down` + optional comment trên message.
- FR-7.2: Export feedback dataset (JSONL) → dùng làm input fine-tuning.

### 2.2 Yêu cầu phi chức năng (Non-Functional Requirements)

| ID | Yêu cầu | Mục tiêu |
|---|---|---|
| NFR-1 | Latency overhead của engine (ngoài LLM call) | < 50ms/node |
| NFR-2 | Đồng thời (concurrent runs) | ≥ 100 run/instance |
| NFR-3 | Code node sandbox isolation | gVisor/nsjail, no network mặc định |
| NFR-4 | Tenant isolation | mọi run gắn `org_id`/`ws_id`, không leak cross-tenant |
| NFR-5 | Webhook security | token + HMAC signature, rate limit |
| NFR-6 | Backward compatible | flow_state phẳng cũ vẫn chạy (migration adapter) |
| NFR-7 | Resumability | run dài (workflow) có thể resume sau worker restart |

### 2.3 Ngoài phạm vi (v1)

- Marketplace plugin/node của bên thứ ba.
- Loop/iteration node phức tạp (chỉ hỗ trợ ReAct loop trong agent node).
- Realtime collaborative editing trên canvas.
- 400+ connectors (chỉ ~8 integration nodes thiết yếu).

---

## 3. Kiến trúc tổng thể

```
┌──────────────────────────────────────────────────────────────────┐
│                         Frontend (Next.js)                          │
│  RAG Builder · Agent Builder · Workflow Builder · Playground        │
│  - Canvas (ReactFlow) + flowStore (zustand)                         │
│  - SSE client nhận execution events                                 │
└───────────────────────────────┬────────────────────────────────────┘
                                 │ REST + SSE
┌───────────────────────────────▼────────────────────────────────────┐
│                        API (FastAPI)                                 │
│  ┌────────────┐  ┌─────────────┐  ┌──────────────┐  ┌────────────┐  │
│  │ apps API   │  │ runs API    │  │ triggers API │  │ feedback   │  │
│  │ (CRUD flow)│  │ (execute)   │  │ (webhook/    │  │ API        │  │
│  │            │  │             │  │  schedule)   │  │            │  │
│  └────────────┘  └──────┬──────┘  └──────┬───────┘  └────────────┘  │
│                         │                │                          │
│            ┌────────────▼────────────────▼─────────────┐            │
│            │       FLOW EXECUTION ENGINE (core)          │            │
│            │  GraphParser → Topo Scheduler → NodeRunner  │            │
│            │  - VariablePool (context passing)           │            │
│            │  - NodeRegistry (node type → executor)      │            │
│            │  - EventEmitter (SSE / DB tracking)         │            │
│            └────────────┬────────────────────────────────┘            │
└─────────────────────────┼────────────────────────────────────────────┘
                          │
        ┌─────────────────┼──────────────────┬─────────────────┐
        ▼                 ▼                  ▼                 ▼
  ┌──────────┐     ┌────────────┐     ┌───────────┐    ┌─────────────┐
  │ LLM      │     │ Knowledge  │     │ Tool      │    │ Integration │
  │ Providers│     │ Retrieval  │     │ Executors │    │ Connectors  │
  │ vllm/    │     │ (Qdrant)   │     │ (sandbox) │    │ pg/email/   │
  │ openai/  │     │            │     │           │    │ slack/http  │
  │ anthropic│     │            │     │           │    │             │
  └──────────┘     └────────────┘     └───────────┘    └─────────────┘

  Long-running / async workflow runs → Celery (queue: workflow)
  Schedule triggers → Celery Beat
```

### 3.1 Quyết định: chạy đồng bộ hay async?

| Loại app | Execution | Lý do |
|---|---|---|
| `rag_pipeline`, `chat` | **Đồng bộ** trong API request (async/await), stream SSE | Latency thấp, user chờ trực tiếp |
| `agent` | **Đồng bộ** stream SSE (ReAct loop có thể nhiều bước) | Cần stream từng step |
| `workflow` (có trigger/schedule) | **Async qua Celery** (queue `workflow`) | Có thể chạy lâu, nhiều integration I/O |

Engine **dùng chung code path**; chỉ khác nơi gọi (request handler vs Celery task).

---

## 4. Thiết kế chi tiết — Execution Engine

### 4.1 Vị trí code

```
services/api/app/engine/
├── __init__.py
├── graph.py            # GraphParser, validate DAG, topo-sort
├── scheduler.py        # điều phối chạy node (sync + parallel)
├── context.py          # VariablePool, RunContext
├── registry.py         # NodeRegistry: type -> executor class
├── events.py           # EventEmitter (SSE + DB tracking)
├── errors.py           # NodeError, retry policy
├── nodes/
│   ├── base.py         # BaseNode (interface)
│   ├── start.py end.py
│   ├── llm.py
│   ├── knowledge_retrieval.py
│   ├── condition.py
│   ├── template.py
│   ├── agent.py
│   ├── tools/ (web_search.py, calculator.py, code_interpreter.py, http.py)
│   └── integrations/ (postgres.py, email.py, slack.py, http_request.py, code.py)
├── providers/
│   ├── base.py         # LLMProvider interface
│   ├── vllm.py openai.py anthropic.py azure.py
│   └── factory.py
└── runner.py           # entrypoint: execute_flow(app, inputs, emitter)
```

### 4.2 Data model cho graph (flow_state v2)

```jsonc
{
  "version": 2,
  "nodes": [
    {
      "id": "start-1",
      "type": "start",
      "data": {
        "inputs": [{ "name": "query", "type": "string", "required": true }]
      }
    },
    {
      "id": "retr-1",
      "type": "knowledge_retrieval",
      "data": {
        "kb_id": "kb-abc",
        "query": "{{start-1.query}}",
        "top_k": 5,
        "score_threshold": 0.3,
        "retrieval_mode": "hybrid"        // dense | sparse | hybrid
      }
    },
    {
      "id": "llm-1",
      "type": "llm",
      "data": {
        "provider": "vllm",
        "model": "Llama-3.1-8B-Instruct",
        "system_prompt": "You are a helpful assistant.",
        "prompt": "Context:\n{{retr-1.chunks}}\n\nQuestion: {{start-1.query}}",
        "temperature": 0.7,
        "max_tokens": 2048,
        "error": { "strategy": "fail", "retries": 1, "timeout_s": 120 }
      }
    },
    { "id": "end-1", "type": "end", "data": { "output": "{{llm-1.text}}" } }
  ],
  "edges": [
    { "id": "e1", "source": "start-1", "target": "retr-1" },
    { "id": "e2", "source": "retr-1", "target": "llm-1" },
    { "id": "e3", "source": "llm-1", "target": "end-1" }
  ]
}
```

**Backward compat (NFR-6):** nếu `version` thiếu và có field phẳng `kb_id`/`llm_model`, một `LegacyAdapter` tự build graph `start → knowledge_retrieval → llm → end` từ các field cũ.

### 4.3 Node Registry & danh sách node

| Type | Nhóm | Input | Output | Executor |
|---|---|---|---|---|
| `start` | core | (run inputs) | mọi field input | StartNode |
| `end` | core | `output` | run result | EndNode |
| `llm` | core | prompt, system_prompt | `text`, `usage` | LLMNode → provider |
| `knowledge_retrieval` | core | query | `chunks[]`, `scores[]` | RetrievalNode |
| `condition` | core | điều kiện | nhánh `true`/`false` | ConditionNode |
| `template` | core | vars | `text` (Jinja2) | TemplateNode |
| `variable_assigner` | core | mapping | named vars | VarNode |
| `agent` | agent | query, tools[] | `text`, `steps[]` | AgentNode (ReAct) |
| `tool_web_search` | tool | query | `results[]` | WebSearchTool |
| `tool_calculator` | tool | expr | `result` | CalculatorTool |
| `tool_code_interpreter` | tool | code | `stdout`, `result` | CodeTool (sandbox) |
| `http_request` | integration | url, method, body | `status`, `body` | HttpNode |
| `postgres` | integration | query, params | `rows[]` | PostgresNode |
| `email` | integration | to, subject, body | `sent` | EmailNode |
| `slack` | integration | channel, text | `ok` | SlackNode |
| `code` | integration | code, inputs | `outputs` | CodeNode (sandbox) |

### 4.4 Interfaces (Python)

```python
# engine/nodes/base.py
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any

@dataclass
class NodeResult:
    outputs: dict[str, Any]              # đẩy vào VariablePool
    edge: str | None = None             # nhánh đi tiếp (condition node)
    usage: dict[str, int] = field(default_factory=dict)  # token usage
    error: str | None = None

class BaseNode(ABC):
    type: str                            # "llm", "knowledge_retrieval", ...

    def __init__(self, node_id: str, data: dict, ctx: "RunContext"):
        self.id = node_id
        self.data = data
        self.ctx = ctx

    @abstractmethod
    async def run(self, inputs: dict[str, Any]) -> NodeResult: ...

    def resolve(self, template: str) -> str:
        """Thay {{node.field}} bằng giá trị từ VariablePool."""
        return self.ctx.variables.render(template)
```

```python
# engine/context.py
@dataclass
class RunContext:
    run_id: str
    org_id: str
    ws_id: str
    user_id: str | None
    variables: "VariablePool"
    emitter: "EventEmitter"
    db: AsyncSession

class VariablePool:
    """Lưu output mọi node theo {node_id: {field: value}}; render template {{...}}."""
    def __init__(self) -> None:
        self._store: dict[str, dict[str, Any]] = {}
    def set(self, node_id: str, outputs: dict) -> None: ...
    def get(self, node_id: str, field: str) -> Any: ...
    def render(self, template: str) -> str: ...   # regex {{node_id.field}}
```

### 4.5 Scheduler (topo-sort + parallel)

```python
# engine/scheduler.py
async def execute_graph(graph: Graph, ctx: RunContext) -> dict:
    in_degree = graph.compute_in_degree()
    ready = [n for n in graph.nodes if in_degree[n.id] == 0]   # start nodes
    completed: set[str] = set()

    while ready:
        # chạy song song các node sẵn sàng (asyncio.gather)
        batch = ready
        ready = []
        results = await asyncio.gather(
            *[run_node(node, ctx) for node in batch],
            return_exceptions=True,
        )
        for node, res in zip(batch, results):
            handle_result(node, res, ctx)        # áp dụng error strategy
            completed.add(node.id)
            # mở khóa node downstream theo edge (tôn trọng condition branch)
            for nxt in graph.successors(node.id, taken_edge=res.edge):
                in_degree[nxt] -= 1
                if in_degree[nxt] == 0:
                    ready.append(graph.node(nxt))

    return graph.collect_end_outputs(ctx)
```

`run_node` bọc retry/timeout theo `data.error` (FR-6), emit event start/finish, ghi `NodeExecution` (FR-5).

### 4.6 LLM Provider abstraction (FR-4)

```python
# engine/providers/base.py
class LLMProvider(ABC):
    @abstractmethod
    async def chat(self, messages: list[dict], model: str,
                   temperature: float, max_tokens: int,
                   stream: bool) -> AsyncIterator[str] | dict: ...

# factory.py
def get_provider(provider: str, org_id: str, db) -> LLMProvider:
    creds = load_org_credentials(org_id, provider, db)   # Vault hoặc DB-encrypted
    return {
        "vllm": VLLMProvider,
        "openai": OpenAIProvider,
        "anthropic": AnthropicProvider,
        "azure_openai": AzureProvider,
    }[provider](creds)
```

- `vllm` provider giữ nguyên hành vi hiện tại (proxy `settings.VLLM_BASE_URL`).
- Credentials cloud provider lưu ở model mới `ProviderCredential` (mã hóa).

---

## 5. Thiết kế Triggers (n8n) — FR-3

### 5.1 Model

```python
class Trigger(Base, TimestampMixin):
    __tablename__ = "triggers"
    id: str (pk)
    app_id: FK apps
    type: str            # manual | webhook | schedule | event
    config: JSONB        # webhook: {token, hmac_secret}; schedule: {cron, timezone}; event: {event_name}
    enabled: bool = True
    last_fired_at: datetime | None
```

### 5.2 Webhook

- Endpoint công khai: `POST /v1/triggers/webhook/{token}` (không cần JWT, dùng token + HMAC — NFR-5).
- Body request → biến input của `start` node.
- Rate limit per token (Redis).
- Trả `run_id` ngay, chạy async qua Celery (queue `workflow`).

### 5.3 Schedule

- Celery Beat đọc các `Trigger(type=schedule, enabled=True)`, lên lịch theo cron.
- Mỗi lần fire → enqueue `execute_workflow_run.delay(app_id, trigger_inputs)`.
- Thêm queue `workflow` vào [celery_app.py](../services/api/app/workers/celery_app.py) `task_routes`.

### 5.4 Event

- Pub/sub nội bộ qua Redis. Producer: ví dụ document_tasks emit `document.indexed`.
- EventDispatcher map event → các trigger đăng ký → enqueue run.

---

## 6. Thiết kế Execution Tracking — FR-5

### 6.1 Models

```python
class WorkflowRun(Base, TimestampMixin):
    __tablename__ = "workflow_runs"
    id: str (pk)
    app_id: FK apps
    org_id, ws_id: str (index)
    trigger_type: str
    status: str          # queued | running | succeeded | failed | cancelled
    inputs: JSONB
    outputs: JSONB | None
    error_message: Text | None
    started_at, finished_at: datetime | None
    total_tokens: int = 0

class NodeExecution(Base):
    __tablename__ = "node_executions"
    id: str (pk)
    run_id: FK workflow_runs (index)
    node_id: str
    node_type: str
    status: str          # running | succeeded | failed | skipped
    inputs: JSONB
    outputs: JSONB | None
    error_message: Text | None
    latency_ms: int | None
    tokens: int = 0
    sequence: int        # thứ tự thực thi
```

### 6.2 SSE event stream

`GET /v1/runs/{run_id}/events` (hoặc trả ngay khi POST execute với `stream=true`):

```
event: run.started      data: {"run_id": "..."}
event: node.started     data: {"node_id": "retr-1", "type": "knowledge_retrieval"}
event: node.finished    data: {"node_id": "retr-1", "outputs": {...}, "latency_ms": 120}
event: node.token       data: {"node_id": "llm-1", "delta": "Xin "}   // stream LLM
event: node.error       data: {"node_id": "...", "error": "..."}
event: run.finished     data: {"status": "succeeded", "outputs": {...}}
```

Frontend `flowStore` highlight node đang chạy + hiển thị output panel.

---

## 7. Feedback Loop (Dify + lợi thế Tekverse) — FR-7

### 7.1 Model

```python
class MessageFeedback(Base, TimestampMixin):
    __tablename__ = "message_feedback"
    id: str (pk)
    message_id: FK messages
    conv_id: FK conversations (index)
    org_id: str (index)
    rating: str          # thumbs_up | thumbs_down
    comment: Text | None
    user_id: FK users | None
```

### 7.2 API

- `POST /v1/messages/{message_id}/feedback` — `{rating, comment}`.
- `GET /v1/workspaces/{ws_id}/feedback/export?format=jsonl&rating=thumbs_up` — export thành dataset → nối thẳng vào `Dataset` model có sẵn cho fine-tuning.

> **Đây là điểm khác biệt cốt lõi:** Dify thu feedback nhưng phải export ra ngoài để train. Tekverse có sẵn pipeline fine-tuning → feedback → dataset → LoRA job là vòng khép kín, không đối thủ nào có.

---

## 8. Sandbox cho Code/Code Interpreter — NFR-3

- Tách service riêng `services/sandbox/` (giống Dify sandbox).
- Container hạn chế: no network mặc định, read-only FS, CPU/mem/time limit, gVisor/nsjail.
- API nội bộ: `POST /run` `{language, code, inputs, timeout}` → `{stdout, result, error}`.
- Node `code` / `tool_code_interpreter` gọi service này, không exec trực tiếp trong API pod.

---

## 9. API mới (tổng hợp)

| Method | Path | Mô tả |
|---|---|---|
| POST | `/v1/apps/{app_id}/execute` | Chạy flow (manual), `?stream=true` cho SSE |
| GET | `/v1/runs/{run_id}` | Lấy trạng thái + outputs |
| GET | `/v1/runs/{run_id}/events` | SSE stream events |
| GET | `/v1/apps/{app_id}/runs` | Lịch sử runs |
| POST | `/v1/apps/{app_id}/triggers` | Tạo trigger |
| GET/DELETE | `/v1/apps/{app_id}/triggers/{id}` | Quản lý trigger |
| POST | `/v1/triggers/webhook/{token}` | Webhook công khai (no JWT) |
| POST | `/v1/messages/{message_id}/feedback` | Vote feedback |
| GET | `/v1/workspaces/{ws_id}/feedback/export` | Export dataset |
| GET/POST | `/v1/orgs/{org_id}/provider-credentials` | Quản lý credential LLM provider |

Endpoint `/apps/{app_id}/chat` hiện tại → refactor để gọi engine (giữ nguyên contract response).

---

## 10. Thay đổi Frontend

| File / khu vực | Thay đổi |
|---|---|
| `features/workflow-builder/` (mới) | Builder cho workflow app type + trigger config panel |
| `nodePalette.ts` | Thêm integration nodes, trigger nodes, đổi sang flow_state v2 |
| `flowStore.ts` | Thêm execution state: `runningNodeId`, `nodeOutputs`, `runStatus` |
| Editor pages | Nút "Run/Test", panel kết quả per-node, SSE client |
| Chat UI | Nút thumbs up/down (feedback) |
| Settings | Trang "Model Providers" để nhập credential OpenAI/Anthropic |

---

## 11. Migration & tương thích

1. **Alembic migration** mới: bảng `triggers`, `workflow_runs`, `node_executions`, `message_feedback`, `provider_credentials`.
2. `flow_state` cũ: `LegacyAdapter` build graph runtime, **không cần migrate dữ liệu**; khi user save lại trên builder mới sẽ ghi v2.
3. Thêm queue `workflow` vào Celery + Celery Beat service trong [docker-compose.yml](../docker-compose.yml).

---

## 12. Roadmap triển khai

### Phase 1 — Engine Foundation (2-3 tuần)
- [ ] `engine/` core: GraphParser, Scheduler, VariablePool, NodeRegistry, EventEmitter
- [ ] Nodes: start, end, llm, knowledge_retrieval, condition, template
- [ ] LegacyAdapter (backward compat)
- [ ] Models + migration: `workflow_runs`, `node_executions`
- [ ] API: `/apps/{id}/execute` + SSE; refactor `/apps/{id}/chat` dùng engine
- [ ] Frontend: nút Run + node highlight + output panel
- **DoD:** RAG pipeline vẽ trên canvas chạy đúng end-to-end qua engine.

### Phase 2 — Multi-Provider + Agent (2 tuần)
- [ ] Provider abstraction + OpenAI/Anthropic/Azure + `ProviderCredential`
- [ ] Agent node (ReAct) + tools: web_search, calculator
- [ ] Sandbox service + code_interpreter / code node
- [ ] Frontend: trang Model Providers
- **DoD:** Agent dùng tool chạy được; chuyển provider không sửa flow.

### Phase 3 — Triggers + Integrations (n8n) (2-3 tuần)
- [ ] `triggers` model + webhook endpoint + HMAC + rate limit
- [ ] Celery Beat + schedule trigger; event dispatcher
- [ ] Integration nodes: http_request, postgres, email, slack
- [ ] Per-node error handling (retry/fallback/continue)
- [ ] Frontend: Workflow Builder + trigger config
- **DoD:** Workflow chạy theo cron + webhook, có integration node.

### Phase 4 — Feedback Loop + Hoàn thiện (1-2 tuần)
- [ ] `message_feedback` + API vote + export dataset
- [ ] Nối export → Dataset → fine-tuning job
- [ ] Run history UI, retry run, observability hoàn chỉnh
- **DoD:** Vote thumbs → export → tạo fine-tuning job được.

---

## 13. Rủi ro & Giảm thiểu

| Rủi ro | Mức | Giảm thiểu |
|---|---|---|
| Code sandbox bị thoát (RCE) | Cao | Service riêng, gVisor, no-network, resource limit |
| Webhook bị lạm dụng | TB | Token + HMAC + rate limit + tắt được |
| Cycle/infinite loop trong graph | TB | Validate DAG, giới hạn max steps cho agent ReAct |
| flow_state v2 phá vỡ app cũ | TB | LegacyAdapter + test regression |
| Engine latency cao | TB | Chạy song song node độc lập, đo theo NFR-1 |
| Credential provider lộ | Cao | Vault, mã hóa at-rest, không log |

---

## 14. Tổng kết định vị

Sau khi hoàn thành, Tekverse = **Dify (app building) + n8n (automation) + MLOps stack (self-hosted GPU, fine-tuning)** trong một nền tảng on-prem cho doanh nghiệp Việt Nam — một tổ hợp không đối thủ nào có đầy đủ.
</content>
</invoke>
