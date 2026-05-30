FROM python:3.11-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1

RUN pip install --no-cache-dir uv
COPY pyproject.toml .
RUN uv pip install --system -e .

COPY . .
CMD ["celery", "-A", "worker.celery_app", "worker", "--loglevel=info", "-Q", "document,model,sync"]
