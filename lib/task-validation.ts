export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "DONE"] as const;
export type TaskStatusValue = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
export type TaskPriorityValue = (typeof TASK_PRIORITIES)[number];

export function parseTaskStatus(raw: string | null): TaskStatusValue | undefined {
  if (!raw?.trim()) return undefined;
  return TASK_STATUSES.includes(raw as TaskStatusValue) ? (raw as TaskStatusValue) : undefined;
}

export function parseTaskPriority(raw: string | null): TaskPriorityValue | undefined {
  if (!raw?.trim()) return undefined;
  return TASK_PRIORITIES.includes(raw as TaskPriorityValue)
    ? (raw as TaskPriorityValue)
    : undefined;
}
