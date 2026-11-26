import {
  buildAgentSystemPrompt,
  buildInitialAgentMessages,
  collectProjectContext,
  compactAgentContext,
} from './contextManager.service.js';
import { runAgentModelTurn } from './providerAdapter.service.js';
import {
  deletePausedAgentRun,
  loadPausedAgentRun,
  savePausedAgentRun,
} from './runStore.service.js';
import { createDefaultToolRegistry } from './tools.service.js';

const MAX_AGENT_TURNS = 10;

function generateId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function processToolQueue(toolCallsQueue, state, registry, toolCtx, emit) {
  for (let i = 0; i < toolCallsQueue.length; i++) {
    const tc = toolCallsQueue[i];
    const tool = registry.get(tc.name);

    if (!tool) {
      const errMsg = `Tool "${tc.name}" is not registered. Available tools: ${registry.listToolNames().join(', ')}.`;
      state.toolCalls.push({
        callId: tc.id,
        name: tc.name,
        args: tc.arguments,
        requiresApproval: false,
        status: 'error',
        summary: tc.name,
        output: errMsg,
        durationMs: 0,
      });
      emit({
        type: 'tool_call',
        callId: tc.id,
        name: tc.name,
        args: tc.arguments,
        requiresApproval: false,
        summary: `Unknown tool: ${tc.name}`,
      });
      emit({
        type: 'tool_result',
        callId: tc.id,
        name: tc.name,
        status: 'error',
        output: errMsg,
        durationMs: 0,
      });
      state.messages.push({ role: 'tool', toolCallId: tc.id, name: tc.name, content: errMsg });
      continue;
    }

    const parsed = tool.schema.safeParse(tc.arguments);
    if (!parsed.success) {
      const validationMsg = `Invalid arguments for "${tool.name}": ${parsed.error.issues
        .map((iss) => `${iss.path.join('.') || 'root'}: ${iss.message}`)
        .join('; ')}`;

      state.toolCalls.push({
        callId: tc.id,
        name: tool.name,
        args: tc.arguments,
        requiresApproval: tool.requiresApproval,
        status: 'error',
        summary: 'Argument validation failed',
        output: validationMsg,
        durationMs: 0,
      });
      emit({
        type: 'tool_call',
        callId: tc.id,
        name: tool.name,
        args: tc.arguments,
        requiresApproval: tool.requiresApproval,
        summary: 'Validation error',
      });
      emit({
        type: 'tool_result',
        callId: tc.id,
        name: tool.name,
        status: 'error',
        output: validationMsg,
        durationMs: 0,
      });
      state.messages.push({
        role: 'tool',
        toolCallId: tc.id,
        name: tool.name,
        content: validationMsg,
      });
      continue;
    }

    const validatedArgs = parsed.data;
    const summary = tool.summarizeArgs(validatedArgs);

    emit({
      type: 'tool_call',
      callId: tc.id,
      name: tool.name,
      args: validatedArgs,
      requiresApproval: tool.requiresApproval,
      summary,
    });

    if (tool.requiresApproval) {
      let previewResult;
      try {
        previewResult = tool.preview ? await tool.preview(validatedArgs, toolCtx) : { summary };
      } catch (previewErr) {
        const errOut = previewErr instanceof Error ? previewErr.message : String(previewErr);
        state.toolCalls.push({
          callId: tc.id,
          name: tool.name,
          args: validatedArgs,
          requiresApproval: true,
          status: 'error',
          summary,
          output: errOut,
          durationMs: 0,
        });
        emit({
          type: 'tool_result',
          callId: tc.id,
          name: tool.name,
          status: 'error',
          output: errOut,
          durationMs: 0,
        });
        state.messages.push({ role: 'tool', toolCallId: tc.id, name: tool.name, content: errOut });
        continue;
      }

      const approval = {
        approvalId: generateId('appr'),
        runId: state.runId,
        callId: tc.id,
        toolName: tool.name,
        summary: previewResult.summary,
        args: validatedArgs,
        diff: previewResult.diff,
        command: previewResult.command,
      };

      const record = {
        callId: tc.id,
        name: tool.name,
        args: validatedArgs,
        requiresApproval: true,
        status: 'awaiting_approval',
        summary: previewResult.summary,
        diff: previewResult.diff,
      };
      state.toolCalls.push(record);

      const remaining = toolCallsQueue.slice(i + 1);
      savePausedAgentRun({
        runId: state.runId,
        userId: state.userId,
        conversationId: state.conversationId,
        provider: state.provider,
        model: state.model,
        workspaceName: state.workspaceName,
        messages: state.messages,
        planSteps: state.planSteps,
        toolCalls: state.toolCalls,
        accumulatedText: state.accumulatedText,
        turnCount: state.turnCount,
        pendingApproval: approval,
        pendingToolCall: { id: tc.id, name: tool.name, arguments: validatedArgs },
        remainingToolCallsInTurn: remaining,
        updatedAt: Date.now(),
      });

      emit({
        type: 'status',
        phase: 'waiting_approval',
        message: `Waiting for approval: ${previewResult.summary}`,
      });
      emit({ type: 'approval_required', approval });
      return { pausedForApproval: true };
    }

    const startedAt = Date.now();
    try {
      const result = await tool.execute(validatedArgs, toolCtx);
      const durationMs = Date.now() - startedAt;
      const status = result.isError ? 'error' : 'success';

      state.toolCalls.push({
        callId: tc.id,
        name: tool.name,
        args: validatedArgs,
        requiresApproval: false,
        status,
        summary,
        output: result.output,
        diff: result.diff,
        durationMs,
      });

      emit({
        type: 'tool_result',
        callId: tc.id,
        name: tool.name,
        status,
        output: result.output,
        diff: result.diff,
        durationMs,
      });

      state.messages.push({ role: 'tool', toolCallId: tc.id, name: tool.name, content: result.output });
    } catch (execErr) {
      const durationMs = Date.now() - startedAt;
      const errOut = execErr instanceof Error ? execErr.message : String(execErr);

      state.toolCalls.push({
        callId: tc.id,
        name: tool.name,
        args: validatedArgs,
        requiresApproval: false,
        status: 'error',
        summary,
        output: errOut,
        durationMs,
      });

      emit({
        type: 'tool_result',
        callId: tc.id,
        name: tool.name,
        status: 'error',
        output: errOut,
        durationMs,
      });

      state.messages.push({ role: 'tool', toolCallId: tc.id, name: tool.name, content: errOut });
    }
  }

  return { pausedForApproval: false };
}

async function continueAgentLoop(state, registry, toolCtx, emit, signal) {
  const toolSpecs = registry.listSpecs();

  while (state.turnCount < MAX_AGENT_TURNS) {
    if (signal?.aborted) {
      deletePausedAgentRun(state.runId);
      return;
    }

    state.turnCount++;
    emit({
      type: 'status',
      phase: state.turnCount === 1 ? 'planning' : 'executing',
      message:
        state.turnCount === 1
          ? 'Analyzing request and planning...'
          : `Reasoning (step ${state.turnCount}/${MAX_AGENT_TURNS})...`,
    });

    state.messages = compactAgentContext(state.messages);

    const turnResult = await runAgentModelTurn({
      provider: state.provider,
      model: state.model,
      messages: state.messages,
      tools: toolSpecs,
      onTextDelta: (delta) => {
        state.accumulatedText += delta;
        emit({ type: 'text_delta', delta });
      },
      signal,
    });

    if (signal?.aborted) {
      deletePausedAgentRun(state.runId);
      return;
    }

    state.messages.push({
      role: 'assistant',
      content: turnResult.text,
      toolCalls: turnResult.toolCalls.length > 0 ? turnResult.toolCalls : undefined,
      rawParts: turnResult.rawAssistantParts,
    });

    if (turnResult.toolCalls.length === 0) {
      deletePausedAgentRun(state.runId);
      emit({
        type: 'done',
        runId: state.runId,
        finalText: state.accumulatedText.trim() || turnResult.text.trim(),
        planSteps: state.planSteps,
        toolCalls: state.toolCalls,
        provider: state.provider,
        model: state.model,
      });
      return;
    }

    if (turnResult.text.trim() !== '') {
      state.accumulatedText += '\n\n';
      emit({ type: 'text_delta', delta: '\n\n' });
    }

    const { pausedForApproval } = await processToolQueue(
      turnResult.toolCalls,
      state,
      registry,
      toolCtx,
      emit
    );

    if (pausedForApproval) {
      return;
    }
  }

  deletePausedAgentRun(state.runId);
  const maxTurnNote =
    '\n\n[Reached maximum step budget for this agent run. Review the steps and results above or continue with a follow-up prompt.]';
  state.accumulatedText += maxTurnNote;
  emit({ type: 'text_delta', delta: maxTurnNote });
  emit({
    type: 'done',
    runId: state.runId,
    finalText: state.accumulatedText,
    planSteps: state.planSteps,
    toolCalls: state.toolCalls,
    provider: state.provider,
    model: state.model,
  });
}

export async function startAgentRun(input) {
  const runId = generateId('agent_run');
  const registry = createDefaultToolRegistry();
  const projectCtx = await collectProjectContext();
  const systemPrompt = buildAgentSystemPrompt(projectCtx);
  const messages = buildInitialAgentMessages(systemPrompt, input.history);

  const state = {
    runId,
    userId: input.userId,
    conversationId: input.conversationId,
    provider: input.provider,
    model: input.model,
    workspaceName: projectCtx.workspaceName,
    messages,
    planSteps: [],
    toolCalls: [],
    accumulatedText: '',
    turnCount: 0,
  };

  const toolCtx = {
    planSteps: state.planSteps,
    onPlanUpdate: (steps) => {
      input.emit({ type: 'plan', steps });
    },
  };

  input.emit({
    type: 'run_started',
    runId,
    provider: input.provider,
    model: input.model,
    workspaceName: projectCtx.workspaceName,
  });

  await continueAgentLoop(state, registry, toolCtx, input.emit, input.signal);
}

export async function resumeAgentRunAfterApproval(input) {
  const saved = loadPausedAgentRun(input.runId);
  if (!saved) {
    throw new Error(
      `Agent run "${input.runId}" was not found or has expired. Please start a new prompt.`
    );
  }

  if (saved.pendingApproval.approvalId !== input.approvalId) {
    throw new Error(`Approval ID mismatch for run "${input.runId}".`);
  }

  const registry = createDefaultToolRegistry();
  const state = {
    runId: saved.runId,
    userId: saved.userId,
    conversationId: saved.conversationId,
    provider: saved.provider,
    model: saved.model,
    workspaceName: saved.workspaceName,
    messages: saved.messages,
    planSteps: saved.planSteps,
    toolCalls: saved.toolCalls,
    accumulatedText: saved.accumulatedText,
    turnCount: saved.turnCount,
  };

  const toolCtx = {
    planSteps: state.planSteps,
    onPlanUpdate: (steps) => {
      input.emit({ type: 'plan', steps });
    },
  };

  const pendingCall = saved.pendingToolCall;
  const tool = registry.get(pendingCall.name);
  const record = state.toolCalls.find((t) => t.callId === pendingCall.id);

  if (input.decision === 'reject') {
    const rejectionOutput = `User rejected ${pendingCall.name}${input.note ? `: ${input.note}` : '.'}`;
    if (record) {
      record.status = 'rejected';
      record.output = rejectionOutput;
      record.durationMs = 0;
    }
    input.emit({
      type: 'tool_result',
      callId: pendingCall.id,
      name: pendingCall.name,
      status: 'rejected',
      output: rejectionOutput,
      durationMs: 0,
    });
    state.messages.push({
      role: 'tool',
      toolCallId: pendingCall.id,
      name: pendingCall.name,
      content: JSON.stringify({
        rejectedByUser: true,
        reason: input.note || 'User declined this operation. Adjust your approach or explain cleanly.',
      }),
    });
  } else {
    if (!tool) {
      throw new Error(`Tool "${pendingCall.name}" is no longer registered.`);
    }

    input.emit({
      type: 'status',
      phase: 'executing',
      message: `Executing approved operation: ${saved.pendingApproval.summary}`,
    });

    const startedAt = Date.now();
    try {
      const execRes = await tool.execute(pendingCall.arguments, toolCtx);
      const durationMs = Date.now() - startedAt;
      const status = execRes.isError ? 'error' : 'success';

      if (record) {
        record.status = status;
        record.output = execRes.output;
        record.diff = execRes.diff ?? record.diff;
        record.durationMs = durationMs;
      }

      input.emit({
        type: 'tool_result',
        callId: pendingCall.id,
        name: pendingCall.name,
        status,
        output: execRes.output,
        diff: execRes.diff,
        durationMs,
      });

      state.messages.push({
        role: 'tool',
        toolCallId: pendingCall.id,
        name: pendingCall.name,
        content: execRes.output,
      });
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      const errOut = err instanceof Error ? err.message : String(err);
      if (record) {
        record.status = 'error';
        record.output = errOut;
        record.durationMs = durationMs;
      }
      input.emit({
        type: 'tool_result',
        callId: pendingCall.id,
        name: pendingCall.name,
        status: 'error',
        output: errOut,
        durationMs,
      });
      state.messages.push({
        role: 'tool',
        toolCallId: pendingCall.id,
        name: pendingCall.name,
        content: errOut,
      });
    }
  }

  if (saved.remainingToolCallsInTurn.length > 0) {
    const { pausedForApproval } = await processToolQueue(
      saved.remainingToolCallsInTurn,
      state,
      registry,
      toolCtx,
      input.emit
    );
    if (pausedForApproval) {
      return;
    }
  }

  await continueAgentLoop(state, registry, toolCtx, input.emit, input.signal);
}
