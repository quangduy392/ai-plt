.PHONY: help dev dev-gpu down logs migrate test lint build push helm-lint helm-dry-run setup

COMPOSE = docker-compose
COMPOSE_GPU = docker-compose -f docker-compose.yml -f docker-compose.gpu.yml

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

setup: ## Copy .env.example to .env
	@if [ ! -f .env ]; then cp .env.example .env; echo ".env created"; fi

dev: setup ## Start all services (without GPU)
	$(COMPOSE) up -d

dev-gpu: setup ## Start all services with GPU (requires NVIDIA Docker runtime)
	$(COMPOSE_GPU) up -d

down: ## Stop all services
	$(COMPOSE) down

logs: ## Show logs for all services (or SERVICE=api for specific)
	$(COMPOSE) logs -f $(SERVICE)

migrate: ## Run database migrations
	$(COMPOSE) exec api alembic upgrade head

migrate-create: ## Create a new migration (NAME=my_migration)
	$(COMPOSE) exec api alembic revision --autogenerate -m "$(NAME)"

test: ## Run API tests
	$(COMPOSE) exec api pytest tests/ -v --tb=short

lint: ## Run linters
	$(COMPOSE) exec api ruff check app/
	$(COMPOSE) exec api mypy app/ --ignore-missing-imports

build: ## Build all Docker images
	$(COMPOSE) build

build-api: ## Build API image only
	$(COMPOSE) build api

build-frontend: ## Build frontend image only
	$(COMPOSE) build frontend

push: ## Push images to registry (REGISTRY=registry.example.com TAG=latest)
	docker tag ai-plf-api:latest $(REGISTRY)/ai-platform/api:$(TAG)
	docker tag ai-plf-frontend:latest $(REGISTRY)/ai-platform/frontend:$(TAG)
	docker push $(REGISTRY)/ai-platform/api:$(TAG)
	docker push $(REGISTRY)/ai-platform/frontend:$(TAG)

helm-lint: ## Lint Helm charts
	helm lint infra/helm/ai-platform/
	helm lint infra/helm/api/
	helm lint infra/helm/frontend/
	helm lint infra/helm/vllm/

helm-dry-run: ## Dry run Helm install
	helm install ai-platform infra/helm/ai-platform/ \
		--namespace ai-platform \
		--create-namespace \
		--dry-run

helm-template: ## Render Helm templates
	helm template ai-platform infra/helm/ai-platform/ \
		--namespace ai-platform

seed-models: ## Seed default models (runs automatically in migration)
	$(COMPOSE) exec api python -c "from app.workers.model_tasks import seed_default_models; seed_default_models()"

shell-api: ## Open shell in API container
	$(COMPOSE) exec api bash

shell-db: ## Open psql shell
	$(COMPOSE) exec postgres psql -U aiplatform -d aiplatform

status: ## Show service status
	$(COMPOSE) ps
