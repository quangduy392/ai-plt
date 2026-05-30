# Tekverse AI Platform

Enterprise AI Platform for Vietnamese businesses. 3-layer architecture: Cloud Platform (K8s/GPU) → Model Hub & MLOps (vLLM/MLflow) → AI Application Platform (RAG Builder, Agent Builder, Workflow).

## Quick Start

```bash
cp .env.example .env
make dev
make migrate
```

Access:
- API: http://localhost:8000/docs
- Frontend: http://localhost:3000
- Grafana: http://localhost:3001 (admin/admin)
- MLflow: http://localhost:5000
- Keycloak: http://localhost:8080 (admin/admin)
- MinIO Console: http://localhost:9001 (minioadmin/minioadmin)
- Qdrant Dashboard: http://localhost:6333/dashboard

## Services

| Service | Port | Description |
|---|---|---|
| api | 8000 | FastAPI backend |
| frontend | 3000 | Next.js UI |
| postgres | 5432 | PostgreSQL 15 |
| redis | 6379 | Redis 7 |
| minio | 9000 | Object storage |
| qdrant | 6333 | Vector database |
| keycloak | 8080 | Identity provider |
| mlflow | 5000 | Experiment tracking |
| vllm-mock | 8001 | LLM inference (mock, use docker-compose.gpu.yml for real) |
| prometheus | 9090 | Metrics |
| grafana | 3001 | Dashboards |
| jaeger | 16686 | Distributed tracing |

## Development

```bash
# Run with GPU (requires NVIDIA Docker runtime)
make dev-gpu

# Run tests
make test

# Create migration
make migrate-create NAME=add_new_table

# Apply migrations
make migrate

# View logs
make logs SERVICE=api

# Lint
make lint
```

## Architecture

See the requirements document for full details.

Branch: claude/sweet-davinci-KQkEF
