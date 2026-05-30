import type { ComponentType } from 'react';
import { PdfUploadNode } from './components/nodes/PdfUploadNode';
import { UrlCrawlerNode } from './components/nodes/UrlCrawlerNode';
import { TextSplitterNode } from './components/nodes/TextSplitterNode';
import { EmbedderNode } from './components/nodes/EmbedderNode';
import { HybridRetrieverNode } from './components/nodes/HybridRetrieverNode';
import { LlmNode } from './components/nodes/LlmNode';
import { ChatWidgetNode } from './components/nodes/ChatWidgetNode';

export const RAG_NODE_TYPES = {
  pdf_upload: PdfUploadNode,
  url_crawler: UrlCrawlerNode,
  text_splitter: TextSplitterNode,
  embedder: EmbedderNode,
  hybrid_retriever: HybridRetrieverNode,
  llm: LlmNode,
  chat_widget: ChatWidgetNode,
} as const satisfies Record<string, ComponentType<any>>;
