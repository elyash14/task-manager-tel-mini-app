"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  useDroppable,
  useDraggable,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { TaskCard } from "./TaskCard";

export interface BoardTask {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  labels: string[];
  dueDate?: string;
  assignee?: {
    id: number;
    firstName: string;
    lastName?: string;
    username?: string;
  } | null;
  _count?: { comments: number; attachments: number };
}

const COLUMN_DEFS = [
  { status: "TODO", title: "To Do" },
  { status: "IN_PROGRESS", title: "In Progress" },
  { status: "DONE", title: "Done" },
] as const;

type ColumnStatus = (typeof COLUMN_DEFS)[number]["status"];

interface KanbanBoardProps {
  tasks: BoardTask[];
  initData: string;
  onTaskClick: (id: string) => void;
  onRefresh: () => void;
}

function DroppableColumn({
  columnId,
  title,
  children,
}: {
  columnId: string;
  title: string;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: columnId });
  return (
    <section
      ref={setNodeRef}
      className="flex flex-1 min-w-[min(280px,calc(100vw-48px))] flex-col rounded-2xl transition-colors duration-150"
      style={{
        border: `2px solid color-mix(in srgb, var(--tg-button) ${isOver ? 60 : 14}%, transparent)`,
        backgroundColor: "var(--tg-secondary-bg)",
      }}
    >
      <h2 className="border-b border-[var(--tg-hint)]/15 px-3 py-2.5 text-sm font-semibold text-[var(--tg-text)]">
        {title}
      </h2>
      <div className="flex flex-1 flex-col gap-3 p-2">{children}</div>
    </section>
  );
}

function DraggableTask({
  task,
  onCardClick,
  initData,
}: {
  task: BoardTask;
  onCardClick: () => void;
  initData: string;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  });
  const style = {
    opacity: isDragging ? 0.85 : undefined,
    transform: CSS.Translate.toString(transform),
  };

  return (
    <div ref={setNodeRef} style={style} className="flex gap-2">
      <button
        type="button"
        {...listeners}
        {...attributes}
        className="mt-4 flex shrink-0 items-start rounded-xl p-2 text-[var(--tg-hint)] hover:bg-[var(--tg-bg)]/80 touch-manipulation cursor-grab active:cursor-grabbing"
        aria-label="Drag task"
      >
        <GripVertical size={18} strokeWidth={2} />
      </button>
      <div className="min-w-0 flex-1">
        <TaskCard task={task} onClick={onCardClick} initData={initData} />
      </div>
    </div>
  );
}

export function KanbanBoard({ tasks, initData, onTaskClick, onRefresh }: KanbanBoardProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeTask = useMemo(
    () => (activeId ? tasks.find((t) => t.id === activeId) ?? null : null),
    [activeId, tasks]
  );

  const byStatus = useMemo(() => {
    const groups: Record<ColumnStatus, BoardTask[]> = {
      TODO: [],
      IN_PROGRESS: [],
      DONE: [],
    };
    for (const t of tasks) {
      const s = t.status as ColumnStatus;
      if (groups[s]) groups[s].push(t);
    }
    return groups;
  }, [tasks]);

  async function patchStatus(taskId: string, status: ColumnStatus) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-telegram-init-data": initData,
    };
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      console.error("Could not update task status", await res.text());
      onRefresh();
      return;
    }
    onRefresh();
  }

  function handleDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  function handleDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const taskId = String(active.id);
    const rawOver = String(over.id);
    const newStatus =
      COLUMN_DEFS.find((c) => c.status === rawOver)?.status ?? undefined;
    if (!newStatus) return;
    const task = tasks.find((t) => t.id === taskId);
    if (!task || task.status === newStatus) return;
    void patchStatus(taskId, newStatus);
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="flex w-full gap-4 overflow-x-auto pb-4">
        {COLUMN_DEFS.map(({ status, title }) => (
          <DroppableColumn key={status} columnId={status} title={title}>
            {byStatus[status].length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-[var(--tg-hint)]">
                No tasks
              </p>
            )}
            {byStatus[status].map((task) => (
              <DraggableTask
                key={task.id}
                task={task}
                initData={initData}
                onCardClick={() => onTaskClick(task.id)}
              />
            ))}
          </DroppableColumn>
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: "ease-out" }}>
        {activeTask ? (
          <div className="w-[min(calc(100vw-96px),300px)] scale-[1.02] shadow-2xl">
            <TaskCard task={activeTask} onClick={() => {}} initData={initData} />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
