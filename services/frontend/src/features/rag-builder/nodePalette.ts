export interface PaletteItem {
  type: string;
  label: string;
  description: string;
  category: 'Data Source' | 'Processing' | 'Retrieval' | 'LLM' | 'Output';
  defaultData: Record<string, unknown>;
}

export const RAG_PALETTE: PaletteItem[] = [
  {
    type: 'pdf_upload',
    label: 'PDF Upload',
    description: 'Upload PDF files',
    category: 'Data Source',
    defaultData: { label: 'PDF Upload', files: [] },
  },
  {
    type: 'url_crawler',
    label: 'Web Crawler',
    description: 'Crawl web pages',
    category: 'Data Source',
    defaultData: { label: 'Web Crawler', urls: [], maxDepth: 2 },
  },
  {
    type: 'text_splitter',
    label: 'Text Splitter',
    description: 'Split documents into chunks',
    category: 'Processing',
    defaultData: {
      label: 'Text Splitter',
      strategy: 'recursive',
      chunkSize: 512,
      chunkOverlap: 64,
    },
  },
  {
    type: 'embedder',
    label: 'Embedder',
    description: 'Generate vector embeddings',
    category: 'Processing',
    defaultData: { label: 'Embedder', modelId: 'model-bge-m3' },
  },
  {
    type: 'hybrid_retriever',
    label: 'Hybrid Retriever',
    description: 'Dense + sparse search',
    category: 'Retrieval',
    defaultData: { label: 'Hybrid Retriever', topK: 5, alpha: 0.5 },
  },
  {
    type: 'llm',
    label: 'LLM',
    description: 'Generate response',
    category: 'LLM',
    defaultData: {
      label: 'LLM',
      modelId: 'model-llama31-8b',
      temperature: 0.1,
    },
  },
  {
    type: 'chat_widget',
    label: 'Chat Widget',
    description: 'Embeddable chat UI',
    category: 'Output',
    defaultData: { label: 'Chat Widget' },
  },
];
