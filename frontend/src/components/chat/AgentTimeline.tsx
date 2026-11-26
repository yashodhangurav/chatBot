'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Loader2,
  XCircle,
  ChevronDown,
  ChevronRight,
  Terminal,
  FileCode2,
  ShieldAlert,
  Check,
  X,
} from 'lucide-react';
import { AgentExecutionState, AgentToolCallRecord } from '@/types/agent';
import { cn } from '@/lib/utils';

interface AgentTimelineProps {
  agentData: AgentExecutionState;
  onApprove?: (runId: string, approvalId: string, decision: 'approve' | 'reject') => void;
  isBusy?: boolean;
}

function DiffPreview({ diffText }: { diffText: string }) {
  const lines = diffText.split('\n');
  return (
    <pre className="mt-2 p-2.5 rounded-lg border border-[var(--code-border)] bg-[var(--code-bg)] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-64">
      {lines.map((line, idx) => {
        const isAdd = line.startsWith('+') && !line.startsWith('+++');
        const isDel = line.startsWith('-') && !line.startsWith('---');
        const isHunk = line.startsWith('@@');
        return (
          <div
            key={idx}
            className={cn(
              'px-1 rounded-xs whitespace-pre',
              isAdd && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
              isDel && 'bg-[var(--danger-soft)] text-[var(--danger)]',
              isHunk && 'text-[var(--accent-primary)]',
              !isAdd && !isDel && !isHunk && 'text-[var(--text-secondary)]'
            )}
          >
            {line}
          </div>
        );
      })}
    </pre>
  );
}

function ToolCallRow({ tc }: { tc: AgentToolCallRecord }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetails = Boolean(tc.output || tc.diff);

  return (
    <div className="border border-[var(--border-subtle)] rounded-lg bg-[var(--bg-primary)] overflow-hidden">
      <button
        type="button"
        onClick={() => hasDetails && setExpanded((prev) => !prev)}
        disabled={!hasDetails}
        className={cn(
          'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors',
          hasDetails && 'hover:bg-[var(--bg-hover)] cursor-pointer'
        )}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {tc.status === 'running' && (
            <Loader2 className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin flex-shrink-0" />
          )}
          {tc.status === 'awaiting_approval' && (
            <ShieldAlert className="w-3.5 h-3.5 text-[var(--status-warning)] flex-shrink-0" />
          )}
          {tc.status === 'success' && (
            <CheckCircle2 className="w-3.5 h-3.5 text-[var(--status-online)] flex-shrink-0" />
          )}
          {tc.status === 'error' && (
            <XCircle className="w-3.5 h-3.5 text-[var(--danger)] flex-shrink-0" />
          )}
          {tc.status === 'rejected' && (
            <XCircle className="w-3.5 h-3.5 text-[var(--text-muted)] flex-shrink-0" />
          )}

          <span className="font-mono text-[11px] font-medium text-[var(--text-primary)] flex-shrink-0">
            {tc.name}
          </span>

          {tc.summary && (
            <span className="font-mono text-[11px] text-[var(--text-secondary)] truncate">
              {tc.summary}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0">
          {typeof tc.durationMs === 'number' && (
            <span className="font-mono text-[10px] text-[var(--text-muted)]">
              {tc.durationMs}ms
            </span>
          )}
          {hasDetails && (
            expanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
            )
          )}
        </div>
      </button>

      {expanded && hasDetails && (
        <div className="px-2.5 pb-2.5 pt-1 border-t border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
          {tc.diff && <DiffPreview diffText={tc.diff} />}
          {tc.output && (
            <pre className="mt-2 p-2 rounded-lg bg-[var(--code-bg)] border border-[var(--code-border)] font-mono text-[11px] text-[var(--code-text)] overflow-x-auto max-h-48 whitespace-pre-wrap break-words">
              {tc.output}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

export function AgentTimeline({
  agentData,
  onApprove,
  isBusy = false,
}: AgentTimelineProps) {
  const { phase, statusMessage, planSteps, toolCalls, pendingApproval } = agentData;
  const isActive =
    phase !== 'complete' && phase !== 'error' && phase !== 'waiting_approval';

  const hasContent =
    planSteps.length > 0 || toolCalls.length > 0 || Boolean(pendingApproval) || isActive;

  if (!hasContent) return null;

  return (
    <div className="mb-3 space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3 yindra-surface">
      {/* Agent Status Strip */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {isActive ? (
            <Loader2 className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin flex-shrink-0" />
          ) : phase === 'waiting_approval' ? (
            <ShieldAlert className="w-3.5 h-3.5 text-[var(--status-warning)] flex-shrink-0" />
          ) : phase === 'error' ? (
            <XCircle className="w-3.5 h-3.5 text-[var(--danger)] flex-shrink-0" />
          ) : (
            <Terminal className="w-3.5 h-3.5 text-[var(--accent-primary)] flex-shrink-0" />
          )}
          <span className="font-mono text-[11px] font-medium text-[var(--text-primary)] truncate">
            {statusMessage ||
              (phase === 'complete'
                ? `Completed (${toolCalls.length} tool call${toolCalls.length === 1 ? '' : 's'})`
                : 'Agent working...')}
          </span>
        </div>

        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] flex-shrink-0">
          {phase.replace('_', ' ')}
        </span>
      </div>

      {/* Plan Checklist */}
      {planSteps.length > 0 && (
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Execution Plan
          </div>
          {planSteps.map((step) => (
            <div key={step.id} className="flex items-center gap-2 text-xs">
              {step.status === 'done' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--status-online)] flex-shrink-0" />
              )}
              {step.status === 'in_progress' && (
                <Loader2 className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin flex-shrink-0" />
              )}
              {step.status === 'failed' && (
                <XCircle className="w-3.5 h-3.5 text-[var(--danger)] flex-shrink-0" />
              )}
              {(step.status === 'pending' || step.status === 'skipped') && (
                <Circle className="w-3.5 h-3.5 text-[var(--text-muted)] flex-shrink-0" />
              )}
              <span
                className={cn(
                  'text-xs',
                  step.status === 'done' && 'text-[var(--text-secondary)]',
                  step.status === 'in_progress' && 'font-medium text-[var(--text-primary)]',
                  step.status === 'pending' && 'text-[var(--text-secondary)]',
                  step.status === 'failed' && 'text-[var(--danger)]'
                )}
              >
                {step.title}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Tool Calls Log */}
      {toolCalls.length > 0 && (
        <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
          {toolCalls.map((tc) => (
            <ToolCallRow key={tc.callId} tc={tc} />
          ))}
        </div>
      )}

      {/* Human Approval Gate Card */}
      {pendingApproval && onApprove && (
        <div className="mt-2 p-3.5 rounded-lg border border-[var(--accent-border)] bg-[var(--bg-primary)] space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              {pendingApproval.toolName === 'run_command' ? (
                <Terminal className="w-4 h-4 text-[var(--accent-primary)] flex-shrink-0" />
              ) : (
                <FileCode2 className="w-4 h-4 text-[var(--accent-primary)] flex-shrink-0" />
              )}
              <div>
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Approval Required
                </p>
                <p className="font-mono text-[11px] text-[var(--text-secondary)]">
                  {pendingApproval.summary}
                </p>
              </div>
            </div>

            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-secondary)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              {pendingApproval.toolName}
            </span>
          </div>

          {pendingApproval.command && (
            <pre className="p-2.5 rounded-lg border border-[var(--code-border)] bg-[var(--code-bg)] font-mono text-xs text-[var(--code-text)] overflow-x-auto">
              $ {pendingApproval.command}
            </pre>
          )}

          {pendingApproval.diff && <DiffPreview diffText={pendingApproval.diff} />}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onApprove(pendingApproval.runId, pendingApproval.approvalId, 'reject')
              }
              className="yindra-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reject</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onApprove(pendingApproval.runId, pendingApproval.approvalId, 'approve')
              }
              className="yindra-press inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-xs font-medium text-white cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Approve &amp; Execute</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
