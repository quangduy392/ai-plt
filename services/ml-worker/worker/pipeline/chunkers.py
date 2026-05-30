from __future__ import annotations

from abc import ABC, abstractmethod


class BaseChunker(ABC):
    @abstractmethod
    def split(self, text: str) -> list[str]:
        ...


class RecursiveChunker(BaseChunker):
    """Recursively splits text using a hierarchy of separators.

    Similar to LangChain's RecursiveCharacterTextSplitter but implemented
    inline without external dependencies.
    """

    def __init__(self, chunk_size: int = 512, chunk_overlap: int = 64):
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap
        self.separators = ["\n\n", "\n", ".", "!", "?", " ", ""]

    def split(self, text: str) -> list[str]:
        return self._split_recursive(text, self.separators)

    def _split_recursive(self, text: str, separators: list[str]) -> list[str]:
        if len(text) <= self.chunk_size:
            return [text] if text.strip() else []

        separator = ""
        new_separators: list[str] = []
        for i, sep in enumerate(separators):
            if sep == "" or sep in text:
                separator = sep
                new_separators = separators[i + 1:]
                break

        chunks: list[str] = []
        splits = text.split(separator) if separator else list(text)
        current: list[str] = []
        current_len = 0

        for split_part in splits:
            split_len = len(split_part)
            if current_len + split_len + len(separator) > self.chunk_size and current:
                chunk_text = separator.join(current)
                if chunk_text.strip():
                    chunks.append(chunk_text)
                # Build overlap from the end of current
                overlap_text = ""
                overlap_len = 0
                for part in reversed(current):
                    if overlap_len + len(part) > self.chunk_overlap:
                        break
                    overlap_text = part + separator + overlap_text
                    overlap_len += len(part) + len(separator)
                current = [overlap_text.strip()] if overlap_text.strip() else []
                current_len = len(overlap_text)

            current.append(split_part)
            current_len += split_len + len(separator)

        if current:
            chunk_text = separator.join(current)
            if chunk_text.strip():
                chunks.append(chunk_text)

        return chunks


class TokenChunker(BaseChunker):
    """Approximate token-based chunker (1 token ≈ 4 characters)."""

    def __init__(self, chunk_size: int = 512, chunk_overlap: int = 64):
        # Convert token counts to approximate character counts
        self.char_size = chunk_size * 4
        self.char_overlap = chunk_overlap * 4

    def split(self, text: str) -> list[str]:
        chunks: list[str] = []
        start = 0
        while start < len(text):
            end = start + self.char_size
            chunks.append(text[start:end])
            start += self.char_size - self.char_overlap
        return [c for c in chunks if c.strip()]


class SentenceChunker(BaseChunker):
    """Splits text at sentence boundaries."""

    def __init__(self, chunk_size: int = 512, chunk_overlap: int = 64):
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap

    def split(self, text: str) -> list[str]:
        import re

        sentences = re.split(r"(?<=[.!?])\s+", text)
        chunks: list[str] = []
        current_parts: list[str] = []
        current_len = 0

        for sentence in sentences:
            s_len = len(sentence)
            if current_len + s_len > self.chunk_size and current_parts:
                chunks.append(" ".join(current_parts))
                # Overlap: keep last N chars worth of sentences
                overlap_parts: list[str] = []
                overlap_len = 0
                for part in reversed(current_parts):
                    if overlap_len + len(part) > self.chunk_overlap:
                        break
                    overlap_parts.insert(0, part)
                    overlap_len += len(part)
                current_parts = overlap_parts
                current_len = overlap_len

            current_parts.append(sentence)
            current_len += s_len

        if current_parts:
            chunks.append(" ".join(current_parts))

        return [c for c in chunks if c.strip()]


def get_chunker(chunker_type: str, chunk_size: int = 512, chunk_overlap: int = 64) -> BaseChunker:
    """Factory function for chunker instances."""
    mapping = {
        "recursive": RecursiveChunker,
        "token": TokenChunker,
        "sentence": SentenceChunker,
    }
    cls = mapping.get(chunker_type, RecursiveChunker)
    return cls(chunk_size=chunk_size, chunk_overlap=chunk_overlap)
