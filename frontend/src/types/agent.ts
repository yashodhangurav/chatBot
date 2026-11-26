import { AiProvider } from './chat';

export type ChatMode = 'ask' | 'agent';

export type PlanStepStatus = 'pending' | 'in_progress' | 'done' | 'failed' | 'skipped';

export interface AgentPlanStep {
  id: string;
  title: string;
  status: PlanStepStatus;
}

export type ToolCallStatus =
  | 'running'
  | 'awaiting_approval'
  | 'success'
  | 'error'
  | 'rejected';

export interface AgentToolCallRecord {
  callId: string;
  name: string;
  args: Record<string, unknown>;
  requiresApproval: boolean;
  status: ToolCallStatus;
  summary?: string;
  output?: string;
  diff?: string;
  durationMs?: number;
}

export interface PendingApproval {
  approvalId: string;
  runId: string;
  callId: string;
  toolName: string;
  summary: string;
  args: Record<string, unknown>;
  diff?: string;
  command?: string;
}

export type AgentPhase =
  | 'planning'
  | 'executing'
  | 'verifying'
  | 'waiting_approval'
  | 'responding'
  | 'complete'
  | 'error';

export interface AgentExecutionState {
  runId: string;
  phase: AgentPhase;
  statusMessage?: string;
  planSteps: AgentPlanStep[];
  toolCalls: AgentToolCallRecord[];
  pendingApproval?: PendingApproval | null;
}

export type AgentStreamEvent =
  | {
      type: 'run_started';
      runId: string;
      provider: AiProvider;
      model: string;
      workspaceName: string;
    }
  | {
      type: 'status';
      phase: AgentPhase;
      message: string;
    }
  | {
      type: 'plan';
      steps: AgentPlanStep[];
    }
  | {
      type: 'tool_call';
      callId: string;
      name: string;
      args: Record<string, unknown>;
      requiresApproval: boolean;
      summary: string;
    }
  | {
      type: 'approval_required';
      approval: PendingApproval;
    }
  | {
      type: 'tool_result';
      callId: string;
      name: string;
      status: 'success' | 'error' | 'rejected';
      output: string;
      diff?: string;
      durationMs: number;
    }
  | {
      type: 'text_delta';
      delta: string;
    }
  | {
      type: 'error';
      message: string;
    }
  | {
      type: 'done';
      runId: string;
      finalText: string;
      planSteps: AgentPlanStep[];
      toolCalls: AgentToolCallRecord[];
      provider: AiProvider;
      model: string;
    };

export interface UnifiedToolSpec {
  name: string;
  description: string;
  parametersJsonSchema: Record<string, unknown>;
}

export interface UnifiedToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export type AgentTurnMessage =
  | { role: 'system'; content: string }
  | { role: 'user'; content: string }
  | {
      role: 'assistant';
      content?: string;
      toolCalls?: UnifiedToolCall[];
      rawParts?: unknown;
    }
  | {
      role: 'tool';
      toolCallId: string;
      name: string;
      content: string;
    };

export interface AgentTurnResult {
  text: string;
  toolCalls: UnifiedToolCall[];
  rawAssistantParts?: unknown;
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error';
}
