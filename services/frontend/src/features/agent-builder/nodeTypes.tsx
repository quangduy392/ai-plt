import type { ComponentType } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Bot, Globe, Calculator, Code2, Brain, GitBranch, type LucideIcon } from 'lucide-react';

function AgentNode({
  data,
  selected,
  icon: Icon,
  label,
  borderColor,
  bgColor,
  iconColor,
}: NodeProps & {
  icon: LucideIcon;
  label: string;
  borderColor: string;
  bgColor: string;
  iconColor: string;
}) {
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[160px] shadow-sm ${
        selected ? 'border-blue-600' : borderColor
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flex items-center gap-2 mb-1">
        <div
          className={`w-7 h-7 ${bgColor} rounded-lg flex items-center justify-center`}
        >
          <Icon size={14} className={iconColor} />
        </div>
        <span className="text-sm font-semibold text-gray-800">{label}</span>
      </div>
      {!!data.model && (
        <p className="text-xs text-gray-400">{String(data.model)}</p>
      )}
      {!!data.description && (
        <p className="text-xs text-gray-400">{String(data.description)}</p>
      )}
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}

function LlmAgentNode(props: NodeProps) {
  return (
    <AgentNode
      {...props}
      icon={Bot}
      label={String(props.data.label ?? 'LLM Agent')}
      borderColor="border-blue-400"
      bgColor="bg-blue-100"
      iconColor="text-blue-600"
    />
  );
}

function ToolWebSearchNode(props: NodeProps) {
  return (
    <AgentNode
      {...props}
      icon={Globe}
      label={String(props.data.label ?? 'Web Search')}
      borderColor="border-teal-400"
      bgColor="bg-teal-100"
      iconColor="text-teal-600"
    />
  );
}

function ToolCalculatorNode(props: NodeProps) {
  return (
    <AgentNode
      {...props}
      icon={Calculator}
      label={String(props.data.label ?? 'Calculator')}
      borderColor="border-yellow-400"
      bgColor="bg-yellow-100"
      iconColor="text-yellow-600"
    />
  );
}

function ToolCodeInterpreterNode(props: NodeProps) {
  return (
    <AgentNode
      {...props}
      icon={Code2}
      label={String(props.data.label ?? 'Code Interpreter')}
      borderColor="border-gray-400"
      bgColor="bg-gray-100"
      iconColor="text-gray-600"
    />
  );
}

function MemoryNode(props: NodeProps) {
  return (
    <AgentNode
      {...props}
      icon={Brain}
      label={String(props.data.label ?? 'Memory')}
      borderColor="border-purple-400"
      bgColor="bg-purple-100"
      iconColor="text-purple-600"
    />
  );
}

function ConditionNode({ data, selected }: NodeProps) {
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[160px] shadow-sm ${
        selected ? 'border-orange-600' : 'border-orange-400'
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flex items-center gap-2 mb-1">
        <div className="w-7 h-7 bg-orange-100 rounded-lg flex items-center justify-center">
          <GitBranch size={14} className="text-orange-600" />
        </div>
        <span className="text-sm font-semibold text-gray-800">
          {String(data.label ?? 'Condition')}
        </span>
      </div>
      {!!data.condition && (
        <p className="text-xs text-gray-400 font-mono truncate">
          {String(data.condition)}
        </p>
      )}
      <Handle type="source" position={Position.Right} id="true" style={{ top: '30%' }} />
      <Handle type="source" position={Position.Right} id="false" style={{ top: '70%' }} />
    </div>
  );
}

export const AGENT_NODE_TYPES = {
  llm_agent: LlmAgentNode,
  tool_web_search: ToolWebSearchNode,
  tool_calculator: ToolCalculatorNode,
  tool_code_interpreter: ToolCodeInterpreterNode,
  memory: MemoryNode,
  condition: ConditionNode,
} as const satisfies Record<string, ComponentType<any>>;
