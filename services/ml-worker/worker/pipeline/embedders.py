from __future__ import annotations

import os

import httpx


class EmbeddingClient:
    """Thin HTTP client for the vLLM-compatible embeddings endpoint."""

    def __init__(
        self,
        base_url: str | None = None,
        model: str | None = None,
        timeout: float = 60.0,
        batch_size: int = 32,
    ):
        self.base_url = base_url or os.environ.get("VLLM_BASE_URL", "http://vllm:8001/v1")
        self.model = model or os.environ.get("DEFAULT_EMBEDDING_MODEL", "BAAI/bge-m3")
        self.timeout = timeout
        self.batch_size = batch_size

    def embed_batch(self, texts: list[str]) -> list[list[float]]:
        """Embed a batch of texts synchronously."""
        response = httpx.post(
            f"{self.base_url}/embeddings",
            json={"model": self.model, "input": texts},
            timeout=self.timeout,
        )
        response.raise_for_status()
        data = response.json()
        # Sort by index to guarantee order
        items = sorted(data["data"], key=lambda x: x["index"])
        return [item["embedding"] for item in items]

    def embed(self, text: str) -> list[float]:
        """Embed a single text."""
        return self.embed_batch([text])[0]

    def embed_all(self, texts: list[str]) -> list[list[float]]:
        """Embed a large list of texts in batches."""
        all_embeddings: list[list[float]] = []
        for i in range(0, len(texts), self.batch_size):
            batch = texts[i:i + self.batch_size]
            all_embeddings.extend(self.embed_batch(batch))
        return all_embeddings
