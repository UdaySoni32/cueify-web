import { createAgentJob, updateAgentJob, updateTask } from './store';
import type { AgentJob, Channel, Task } from './types';

export function escapeCardText(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isApprovalAllowedFromChannel(channel: Channel): boolean {
  return channel === 'web' || channel === 'call';
}

export interface HandoffOutcome {
  ok: boolean;
  job: AgentJob;
  task: Task;
  escapedSummary: string;
}

/**
 * Zero-key public demo stub: simulates local bridge unavailability unless
 * connected to private cueify-server.
 */
export async function runApprovedAgentHandoff(params: {
  task: Task;
  approvedByUserId: string;
  approvalChannel: Channel;
  agentId?: string;
  targetFolder?: string;
}): Promise<HandoffOutcome> {
  if (!isApprovalAllowedFromChannel(params.approvalChannel)) {
    throw new Error('Approval is only allowed from the signed-in web or call app.');
  }

  const nowIso = new Date().toISOString();
  const job = createAgentJob({
    task_id: params.task.id,
    agent_id: params.agentId ?? 'study-agent',
    target_folder: params.targetFolder ?? './bridge/sandbox/study-notes',
    approved_by: params.approvedByUserId,
    approved_at: nowIso,
    status: 'failed',
    result_summary: 'Demo mode: private cueify-server + laptop bridge key not set.',
  });

  const waitingTask =
    updateTask(params.task.id, {
      status: 'waiting_for_agent',
    }) ?? params.task;

  const fallbackSummary = escapeCardText(
    'Waiting for agent: running in Zero-Key Local Demo Mode (private server & bridge not configured).'
  );

  return {
    ok: false,
    job: updateAgentJob(job.id, {}) ?? job,
    task: waitingTask,
    escapedSummary: fallbackSummary,
  };
}
