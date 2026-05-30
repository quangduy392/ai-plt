import { create } from 'zustand';
import {
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type Node,
  type Edge,
} from '@xyflow/react';

interface HistoryEntry {
  nodes: Node[];
  edges: Edge[];
}

interface FlowState {
  nodes: Node[];
  edges: Edge[];
  isDirty: boolean;
  history: HistoryEntry[];
  historyIndex: number;
}

interface FlowActions {
  loadFlow: (nodes: Node[], edges: Edge[]) => void;
  setNodes: (nodes: Node[]) => void;
  setEdges: (edges: Edge[]) => void;
  onNodesChange: (changes: NodeChange[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  updateNodeData: (nodeId: string, data: Record<string, unknown>) => void;
  deleteNode: (nodeId: string) => void;
  undo: () => void;
  redo: () => void;
  pushHistory: (nodes: Node[], edges: Edge[]) => void;
  resetDirty: () => void;
}

const MAX_HISTORY = 50;

export const useFlowStore = create<FlowState & FlowActions>()((set, get) => ({
  nodes: [],
  edges: [],
  isDirty: false,
  history: [],
  historyIndex: -1,

  loadFlow: (nodes, edges) => {
    set({
      nodes,
      edges,
      isDirty: false,
      history: [{ nodes, edges }],
      historyIndex: 0,
    });
  },

  setNodes: (nodes) => {
    get().pushHistory(nodes, get().edges);
    set({ nodes, isDirty: true });
  },

  setEdges: (edges) => {
    get().pushHistory(get().nodes, edges);
    set({ edges, isDirty: true });
  },

  onNodesChange: (changes) => {
    const newNodes = applyNodeChanges(changes, get().nodes);
    // Only push history for deletions/additions (not position drags)
    const hasStructuralChange = changes.some(
      (c) => c.type === 'add' || c.type === 'remove',
    );
    if (hasStructuralChange) {
      get().pushHistory(newNodes, get().edges);
    }
    set({ nodes: newNodes, isDirty: true });
  },

  onEdgesChange: (changes) => {
    const newEdges = applyEdgeChanges(changes, get().edges);
    const hasStructuralChange = changes.some(
      (c) => c.type === 'add' || c.type === 'remove',
    );
    if (hasStructuralChange) {
      get().pushHistory(get().nodes, newEdges);
    }
    set({ edges: newEdges, isDirty: true });
  },

  onConnect: (connection) => {
    const newEdges = addEdge(connection, get().edges);
    get().pushHistory(get().nodes, newEdges);
    set({ edges: newEdges, isDirty: true });
  },

  updateNodeData: (nodeId, data) => {
    const newNodes = get().nodes.map((n) =>
      n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n,
    );
    get().pushHistory(newNodes, get().edges);
    set({ nodes: newNodes, isDirty: true });
  },

  deleteNode: (nodeId) => {
    const newNodes = get().nodes.filter((n) => n.id !== nodeId);
    const newEdges = get().edges.filter(
      (e) => e.source !== nodeId && e.target !== nodeId,
    );
    get().pushHistory(newNodes, newEdges);
    set({ nodes: newNodes, edges: newEdges, isDirty: true });
  },

  pushHistory: (nodes, edges) => {
    const { history, historyIndex } = get();
    // Trim forward history on new action
    const trimmed = history.slice(0, historyIndex + 1);
    const next = [...trimmed, { nodes, edges }].slice(-MAX_HISTORY);
    set({ history: next, historyIndex: next.length - 1 });
  },

  undo: () => {
    const { history, historyIndex } = get();
    if (historyIndex <= 0) return;
    const prev = history[historyIndex - 1];
    set({
      nodes: prev.nodes,
      edges: prev.edges,
      historyIndex: historyIndex - 1,
      isDirty: true,
    });
  },

  redo: () => {
    const { history, historyIndex } = get();
    if (historyIndex >= history.length - 1) return;
    const next = history[historyIndex + 1];
    set({
      nodes: next.nodes,
      edges: next.edges,
      historyIndex: historyIndex + 1,
      isDirty: true,
    });
  },

  resetDirty: () => set({ isDirty: false }),
}));
