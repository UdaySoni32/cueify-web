import { formatDueHuman, getLanguageTier, importanceLabel } from './language';
import type { A2uiV1Envelope, CardButtonSpec, CueCardPayload, ExtractionResult, Task } from './types';

function uniqueSurfaceId(prefix: string): string {
  const uid =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 12)
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `${prefix}-${uid}`;
}

export const CUE_CATALOG_ID = 'https://cue.local/catalogs/v1.json';

function surfaceEnvelope(
  surfaceId: string,
  components: Array<Record<string, unknown>>,
  dataModel: Record<string, unknown>
): A2uiV1Envelope[] {
  return [
    {
      version: '1.0',
      createSurface: {
        surfaceId,
        catalogId: CUE_CATALOG_ID,
      },
    },
    {
      version: '1.0',
      updateComponents: {
        surfaceId,
        components,
      },
    },
    {
      version: '1.0',
      updateDataModel: {
        surfaceId,
        path: '/',
        value: dataModel,
      },
    },
  ];
}

export function buildTaskConfirmationCard(draft: ExtractionResult, spokenLine: string): CueCardPayload {
  const surfaceId = uniqueSurfaceId('confirm');
  const tier = getLanguageTier(draft.language);
  const dueFormatted = formatDueHuman(draft.due_at, draft.language);

  const buttons: CardButtonSpec[] = [
    {
      id: 'btn_confirm',
      label: 'Confirm',
      voiceWord: 'haan',
      actionName: 'confirm_task',
      variant: 'primary',
    },
    {
      id: 'btn_cancel',
      label: 'Cancel',
      voiceWord: 'nahi',
      actionName: 'cancel_task',
      variant: 'secondary',
    },
  ];

  const components: Array<Record<string, unknown>> = [
    {
      id: 'root',
      component: 'Card',
      title: { '@path': '/header' },
      badge: { '@path': '/importanceLabel' },
      spokenLine: { '@path': '/spokenLine' },
      children: ['body'],
    },
    {
      id: 'body',
      component: 'Column',
      children: ['title_field', 'due_field', 'imp_row', 'btn_row'],
    },
    {
      id: 'title_field',
      component: 'TextField',
      label: 'Task',
      value: { '@path': '/task/title' },
    },
    {
      id: 'due_field',
      component: 'DateField',
      label: 'Due (IST)',
      value: { '@path': '/task/due_at' },
      displayValue: { '@path': '/dueFormatted' },
    },
    {
      id: 'imp_row',
      component: 'Row',
      children: ['imp_chip', 'lang_chip'],
    },
    {
      id: 'imp_chip',
      component: 'Chip',
      label: { '@path': '/importanceLabel' },
      tone: draft.importance,
    },
    {
      id: 'lang_chip',
      component: 'Chip',
      label: tier === 'beta' ? `${draft.language} (beta)` : draft.language,
      tone: tier === 'beta' ? 'warning' : 'neutral',
    },
    {
      id: 'btn_row',
      component: 'Row',
      children: ['btn_confirm', 'btn_cancel'],
    },
    {
      id: 'btn_confirm',
      component: 'Button',
      label: 'Confirm',
      voiceWord: 'haan',
      variant: 'primary',
      action: {
        event: {
          name: 'confirm_task',
          context: {
            title: { '@path': '/task/title' },
            due_at: { '@path': '/task/due_at' },
            importance: { '@path': '/task/importance' },
          },
        },
      },
    },
    {
      id: 'btn_cancel',
      component: 'Button',
      label: 'Cancel',
      voiceWord: 'nahi',
      variant: 'secondary',
      action: {
        event: {
          name: 'cancel_task',
          context: {},
        },
      },
    },
  ];

  const dataModel = {
    header: 'Confirm task',
    spokenLine,
    dueFormatted,
    importanceLabel: importanceLabel(draft.importance, draft.language),
    task: {
      title: draft.title,
      due_at: draft.due_at ?? '',
      importance: draft.importance,
    },
  };

  return {
    surfaceId,
    cardType: 'task_confirmation',
    spokenLine,
    language: draft.language,
    languageTier: tier,
    messages: surfaceEnvelope(surfaceId, components, dataModel),
    fallbackData: {
      title: draft.title,
      subtitle: 'Edit any field or confirm',
      due_at: draft.due_at,
      importance: draft.importance,
      type: draft.type,
      buttons,
    },
  };
}

export function buildClarifyingCard(
  question: string,
  missingField: 'due_at' | 'importance',
  draft: ExtractionResult
): CueCardPayload {
  const surfaceId = uniqueSurfaceId('clarify');
  const tier = getLanguageTier(draft.language);

  const buttons: CardButtonSpec[] =
    missingField === 'due_at'
      ? [
          { id: 'q_tonight', label: 'Tonight 9 pm', voiceWord: 'aaj raat', actionName: 'answer_followup', variant: 'secondary', context: { answer: 'aaj raat' } },
          { id: 'q_tomorrow', label: 'Tomorrow 9 am', voiceWord: 'kal subah', actionName: 'answer_followup', variant: 'primary', context: { answer: 'kal subah' } },
          { id: 'q_skip', label: 'No due date', voiceWord: 'skip', actionName: 'answer_followup', variant: 'secondary', context: { answer: 'no due date' } },
        ]
      : [
          { id: 'q_normal', label: 'Normal', voiceWord: 'normal', actionName: 'answer_followup', variant: 'secondary', context: { answer: 'normal' } },
          { id: 'q_imp', label: 'Important', voiceWord: 'zaroori', actionName: 'answer_followup', variant: 'primary', context: { answer: 'zaroori' } },
          { id: 'q_crit', label: 'Critical', voiceWord: 'bahut zaroori', actionName: 'answer_followup', variant: 'danger', context: { answer: 'bahut zaroori' } },
        ];

  const components: Array<Record<string, unknown>> = [
    {
      id: 'root',
      component: 'Card',
      title: { '@path': '/header' },
      badge: '1 quick question',
      spokenLine: { '@path': '/spokenLine' },
      children: ['body'],
    },
    {
      id: 'body',
      component: 'Column',
      children: ['q_text', 'q_actions'],
    },
    {
      id: 'q_text',
      component: 'Text',
      text: { '@path': '/question' },
    },
    {
      id: 'q_actions',
      component: 'Row',
      children: buttons.map((b) => b.id),
    },
    ...buttons.map((b) => ({
      id: b.id,
      component: 'Button',
      label: b.label,
      voiceWord: b.voiceWord,
      variant: b.variant,
      action: {
        event: {
          name: b.actionName,
          context: b.context ?? {},
        },
      },
    })),
  ];

  return {
    surfaceId,
    cardType: 'clarifying_question',
    spokenLine: question,
    language: draft.language,
    languageTier: tier,
    messages: surfaceEnvelope(surfaceId, components, {
      header: draft.title,
      question,
      spokenLine: question,
    }),
    fallbackData: {
      title: draft.title,
      question,
      buttons,
    },
  };
}

export function buildAgentApprovalCard(
  task: Task,
  agentId: string,
  targetFolder: string,
  spokenLine: string
): CueCardPayload {
  const surfaceId = uniqueSurfaceId(`approve-${task.id}`);
  const tier = getLanguageTier(task.language);

  const buttons: CardButtonSpec[] = [
    {
      id: 'btn_approve',
      label: 'Approve & Run Agent',
      voiceWord: tier === 'tested' ? 'approve' : 'tap only',
      actionName: 'approve_agent',
      variant: 'primary',
      context: { taskId: task.id },
    },
    {
      id: 'btn_reject',
      label: 'Cancel',
      voiceWord: 'cancel',
      actionName: 'reject_agent',
      variant: 'secondary',
      context: { taskId: task.id },
    },
  ];

  const components: Array<Record<string, unknown>> = [
    {
      id: 'root',
      component: 'Card',
      title: 'Agent Hand-off Approval',
      badge: 'Approval required',
      spokenLine: { '@path': '/spokenLine' },
      children: ['body'],
    },
    {
      id: 'body',
      component: 'Column',
      children: ['task_text', 'agent_chip', 'folder_text', 'btn_row'],
    },
    {
      id: 'task_text',
      component: 'Text',
      text: { '@path': '/taskText' },
    },
    {
      id: 'agent_chip',
      component: 'Chip',
      label: { '@path': '/agentLabel' },
      tone: 'important',
    },
    {
      id: 'folder_text',
      component: 'Text',
      text: { '@path': '/folderLabel' },
    },
    {
      id: 'btn_row',
      component: 'Row',
      children: ['btn_approve', 'btn_reject'],
    },
    {
      id: 'btn_approve',
      component: 'Button',
      label: 'Approve & Run Agent',
      voiceWord: tier === 'tested' ? 'approve' : 'tap only',
      variant: 'primary',
      action: { event: { name: 'approve_agent', context: { taskId: task.id } } },
    },
    {
      id: 'btn_reject',
      component: 'Button',
      label: 'Cancel',
      voiceWord: 'cancel',
      variant: 'secondary',
      action: { event: { name: 'reject_agent', context: { taskId: task.id } } },
    },
  ];

  return {
    surfaceId,
    cardType: 'agent_approval',
    spokenLine,
    language: task.language,
    languageTier: tier,
    messages: surfaceEnvelope(surfaceId, components, {
      spokenLine,
      taskText: `Exact task: ${task.note}`,
      agentLabel: `Agent: ${agentId}`,
      folderLabel: `Target folder: ${targetFolder}`,
    }),
    fallbackData: {
      title: task.note,
      subtitle: 'Review before running local agent',
      taskId: task.id,
      agentId,
      targetFolder,
      buttons,
    },
  };
}

export function buildAgentResultCard(
  task: Task,
  agentId: string,
  status: 'completed' | 'waiting_for_agent',
  escapedResultText: string,
  spokenLine: string
): CueCardPayload {
  const surfaceId = uniqueSurfaceId(`result-${task.id}`);
  const tier = getLanguageTier(task.language);

  const buttons: CardButtonSpec[] = [
    {
      id: 'btn_done',
      label: 'Mark Done',
      voiceWord: 'done',
      actionName: 'mark_done',
      variant: 'primary',
      context: { taskId: task.id },
    },
  ];

  const components: Array<Record<string, unknown>> = [
    {
      id: 'root',
      component: 'Card',
      title: status === 'completed' ? `Result from ${agentId}` : 'Waiting for agent',
      badge: status === 'completed' ? 'Completed' : 'Waiting for agent',
      spokenLine: { '@path': '/spokenLine' },
      children: ['body'],
    },
    {
      id: 'body',
      component: 'Column',
      children: ['res_text', 'btn_done'],
    },
    {
      id: 'res_text',
      component: 'Text',
      text: { '@path': '/resultText' },
    },
    {
      id: 'btn_done',
      component: 'Button',
      label: 'Mark Done',
      voiceWord: 'done',
      variant: 'primary',
      action: { event: { name: 'mark_done', context: { taskId: task.id } } },
    },
  ];

  return {
    surfaceId,
    cardType: 'agent_result',
    spokenLine,
    language: task.language,
    languageTier: tier,
    messages: surfaceEnvelope(surfaceId, components, {
      spokenLine,
      resultText: escapedResultText,
    }),
    fallbackData: {
      title: status === 'completed' ? `Result from ${agentId}` : 'Waiting for agent',
      taskId: task.id,
      agentId,
      resultText: escapedResultText,
      buttons,
    },
  };
}

export function buildBatchConfirmationCard(
  drafts: ExtractionResult[],
  spokenLine: string
): CueCardPayload {
  const surfaceId = uniqueSurfaceId('batch');
  const language = drafts[0]?.language || 'en-IN';
  const tier = getLanguageTier(language);

  const batchItems = drafts.map((d, idx) => ({
    id: `b_${idx}`,
    title: d.title,
    due_at: d.due_at,
    importance: d.importance,
    language: d.language,
    note: d.note,
    type: d.type,
    selected: true,
  }));

  const buttons: CardButtonSpec[] = [
    {
      id: 'btn_save_batch',
      label: `Save ${batchItems.length} Tasks`,
      voiceWord: 'haan',
      actionName: 'confirm_batch',
      variant: 'primary',
      context: { items: batchItems },
    },
    {
      id: 'btn_cancel_batch',
      label: 'Cancel',
      voiceWord: 'nahi',
      actionName: 'cancel_task',
      variant: 'secondary',
    },
  ];

  const components: Array<Record<string, unknown>> = [
    {
      id: 'root',
      component: 'Card',
      title: `Brain-Dump Review (${batchItems.length} tasks)`,
      badge: 'Batch capture',
      spokenLine: { '@path': '/spokenLine' },
      children: ['body'],
    },
    {
      id: 'body',
      component: 'Column',
      children: ['batch_list', 'btn_row'],
    },
    {
      id: 'batch_list',
      component: 'List',
      items: batchItems.map(
        (b) => `${b.title} (${formatDueHuman(b.due_at, b.language)}, ${b.importance})`
      ),
    },
    {
      id: 'btn_row',
      component: 'Row',
      children: ['btn_save_batch', 'btn_cancel_batch'],
    },
    {
      id: 'btn_save_batch',
      component: 'Button',
      label: `Save ${batchItems.length} Tasks`,
      voiceWord: 'haan',
      variant: 'primary',
      action: { event: { name: 'confirm_batch', context: { items: batchItems } } },
    },
    {
      id: 'btn_cancel_batch',
      component: 'Button',
      label: 'Cancel',
      voiceWord: 'nahi',
      variant: 'secondary',
      action: { event: { name: 'cancel_task', context: {} } },
    },
  ];

  return {
    surfaceId,
    cardType: 'batch_confirmation',
    spokenLine,
    language,
    languageTier: tier,
    messages: surfaceEnvelope(surfaceId, components, { spokenLine }),
    fallbackData: {
      title: `Brain-Dump Review (${batchItems.length} tasks)`,
      subtitle: 'Uncheck any item you do not want saved',
      batchItems,
      buttons,
    },
  };
}

export function buildWeeklySummaryCard(
  items: Array<{ label: string; value: string }>,
  language: string,
  spokenLine: string
): CueCardPayload {
  const surfaceId = uniqueSurfaceId('summary');
  const tier = getLanguageTier(language);

  const components: Array<Record<string, unknown>> = [
    {
      id: 'root',
      component: 'Card',
      title: 'Weekly Summary',
      badge: 'This week',
      spokenLine: { '@path': '/spokenLine' },
      children: ['summary_list'],
    },
    {
      id: 'summary_list',
      component: 'List',
      items: items.map((i) => `${i.label}: ${i.value}`),
    },
  ];

  return {
    surfaceId,
    cardType: 'weekly_summary',
    spokenLine,
    language,
    languageTier: tier,
    messages: surfaceEnvelope(surfaceId, components, {
      spokenLine,
    }),
    fallbackData: {
      title: 'Weekly Summary',
      summaryItems: items,
      buttons: [],
    },
  };
}
