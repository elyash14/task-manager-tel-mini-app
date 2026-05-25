"use client";

import {
  DndContext,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TaskCard } from "./TaskCard";

export interface BoardTask {
  id: string;
  title: string;
  description?: string;
  status: string;
  priority: string;
  labels: string[];
  dueDate?: string;
  /** Order within column; persisted server-side */
  sortOrder?: number;
  assignee?: {
    id: number;
    firstName: string;
    lastName?: string;
    username?: string;
    photoUrl?: string | null;
  } | null;
  _count?: { comments: number; attachments: number };
}

const COLUMN_DEFS = [
  { status: "TODO", title: "To Do" },
  { status: "IN_PROGRESS", title: "In Progress" },
  { status: "DONE", title: "Done" },
] as const;

type ColumnStatus = (typeof COLUMN_DEFS)[number]["status"];

const COLUMN_STATUSES = COLUMN_DEFS.map((c) => c.status);

const STATUS_TAB_IDS = new Set<string>(COLUMN_STATUSES);

/** Prefer status tabs when pointer is over them — fixes drops getting “stolen” by the list sortables. */
const tabPrioritizedCollision: CollisionDetection = (args) => {
  const tabContainers = args.droppableContainers.filter(({ id }) =>
    STATUS_TAB_IDS.has(String(id))
  );
  if (tabContainers.length > 0) {
    const overTabs = pointerWithin({
      ...args,
      droppableContainers: tabContainers,
    });
    if (overTabs.length > 0) return overTabs;
  }

  const listContainers = args.droppableContainers.filter(
    ({ id }) => !STATUS_TAB_IDS.has(String(id))
  );
  if (listContainers.length === 0) return closestCorners(args);
  return closestCorners({
    ...args,
    droppableContainers: listContainers,
  });
};

function bucketsFromTasks(tasks: BoardTask[]): Record<ColumnStatus, string[]> {
  const out: Record<ColumnStatus, string[]> = {
    TODO: [],
    IN_PROGRESS: [],
    DONE: [],
  };
  const sorted = [...tasks].sort((a, b) => {
    const ao = a.sortOrder ?? 0;
    const bo = b.sortOrder ?? 0;
    if (ao !== bo) return ao - bo;
    return 0;
  });
  for (const t of sorted) {
    const col = t.status as ColumnStatus;
    if (out[col]) out[col].push(t.id);
  }
  return out;
}

function cloneBuckets(
  prev: Record<ColumnStatus, string[]>
): Record<ColumnStatus, string[]> {
  return {
    TODO: [...prev.TODO],
    IN_PROGRESS: [...prev.IN_PROGRESS],
    DONE: [...prev.DONE],
  };
}

function isColumnContainerId(id: string): id is ColumnStatus {
  return COLUMN_STATUSES.includes(id as ColumnStatus);
}

/** Column that owns this id — id may be a status key or a task id */
function resolveColumn(
  buckets: Record<ColumnStatus, string[]>,
  id: string | undefined
): ColumnStatus | null {
  if (!id) return null;
  if (isColumnContainerId(id)) return id;
  for (const c of COLUMN_STATUSES) {
    if (buckets[c].includes(id)) return c;
  }
  return null;
}

function columnContainingTask(
  buckets: Record<ColumnStatus, string[]>,
  taskId: string
): ColumnStatus | null {
  for (const c of COLUMN_STATUSES) {
    if (buckets[c].includes(taskId)) return c;
  }
  return null;
}

/**
 * Apply drag result: reorder within column, drop onto another column (task or status tab).
 */
function applyReorder(
  prev: Record<ColumnStatus, string[]>,
  activeId: string,
  overId: string | undefined
): Record<ColumnStatus, string[]> | null {
  if (!overId || activeId === overId) return null;

  const activeCol = resolveColumn(prev, activeId);
  const overCol = resolveColumn(prev, overId);
  if (!activeCol || !overCol) return null;

  const overIsStatusTab = isColumnContainerId(overId);

  if (activeCol === overCol) {
    const items = [...prev[activeCol]];
    const from = items.indexOf(activeId);
    if (from < 0) return null;

    // Dropped on the status tab for this column → move to end of list
    if (overIsStatusTab && overId === activeCol) {
      if (items.length <= 1 || from === items.length - 1) return null;
      return {
        ...prev,
        [activeCol]: arrayMove(items, from, items.length - 1),
      };
    }

    const to = items.indexOf(overId);
    if (to < 0 || from === to) return null;
    return {
      ...prev,
      [activeCol]: arrayMove(items, from, to),
    };
  }

  const next = cloneBuckets(prev);
  const src = [...next[activeCol]];
  const dest = [...next[overCol]];
  const fromSrc = src.indexOf(activeId);
  if (fromSrc < 0) return null;
  src.splice(fromSrc, 1);

  let insertAt = dest.length;
  if (!overIsStatusTab) {
    const t = dest.indexOf(overId);
    insertAt = t >= 0 ? t : dest.length;
  }

  dest.splice(insertAt, 0, activeId);
  next[activeCol] = src;
  next[overCol] = dest;
  return next;
}

interface KanbanBoardProps {
  tasks: BoardTask[];
  initData: string;
  onTaskClick: (id: string) => void;
  onRefresh: () => void;
  /** Full-board reorder needs unfiltered ids */
  reorderDisabled?: boolean;
}

async function persistReorder(
  initData: string,
  columns: Record<ColumnStatus, string[]>
): Promise<boolean> {
  const res = await fetch("/api/tasks/reorder", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-telegram-init-data": initData,
    },
    body: JSON.stringify({ columns }),
  });
  return res.ok;
}

/** Tab without @dnd-kit (used when reorder is disabled — no surrounding DndContext). */
function PlainStatusTab({
  title,
  taskCount,
  selected,
  onSelect,
}: {
  title: string;
  taskCount: number;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-3 text-center transition-[transform,colors,box-shadow] min-h-[72px]"
      style={{
        backgroundColor: selected ? "var(--tg-button)" : "transparent",
        color: selected ? "var(--tg-button-text)" : "var(--tg-text)",
        boxShadow: selected
          ? "0 2px 8px color-mix(in srgb, var(--tg-button) 35%, transparent)"
          : undefined,
      }}
      aria-current={selected ? "true" : undefined}
      aria-label={`${title}: ${taskCount} tasks`}
    >
      <span className="text-xs font-semibold leading-tight sm:text-[13px]">{title}</span>
      <span
        className="text-[10px] opacity-85"
        style={{ color: selected ? "inherit" : "var(--tg-hint)" }}
      >
        {taskCount} task{taskCount === 1 ? "" : "s"}
      </span>
    </button>
  );
}

function DroppableStatusTab({
  statusKey,
  title,
  taskCount,
  selected,
  onSelect,
  draggingSourceColumn,
}: {
  statusKey: ColumnStatus;
  title: string;
  taskCount: number;
  selected: boolean;
  onSelect: () => void;
  draggingSourceColumn: ColumnStatus | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: statusKey });

  const highlightAsOtherStatusDrop =
    draggingSourceColumn !== null && statusKey !== draggingSourceColumn;

  const backgroundColor =
    selected
      ? "var(--tg-button)"
      : highlightAsOtherStatusDrop
        ? "color-mix(in srgb, var(--tg-accent) 14%, var(--tg-secondary-bg))"
        : "transparent";

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onSelect}
      className={`relative flex min-h-[76px] flex-1 touch-manipulation flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-center transition-[transform,colors,box-shadow,opacity] active:scale-[0.98] ${
        highlightAsOtherStatusDrop
          ? "border border-dashed border-[color-mix(in_srgb,var(--tg-accent)_50%,transparent)]"
          : "border border-transparent"
      } ${
        isOver && highlightAsOtherStatusDrop
          ? "z-10 scale-[1.02] ring-2 ring-[var(--tg-accent)] ring-offset-2 ring-offset-[var(--tg-bg)]"
          : isOver && !highlightAsOtherStatusDrop
            ? "ring-2 ring-[var(--tg-hint)]/40 ring-offset-2 ring-offset-[var(--tg-bg)]"
            : ""
      } ${draggingSourceColumn !== null && statusKey === draggingSourceColumn ? "opacity-[0.88]" : ""}`}
      style={{
        backgroundColor,
        color: selected ? "var(--tg-button-text)" : "var(--tg-text)",
        boxShadow: selected
          ? "0 2px 8px color-mix(in srgb, var(--tg-button) 35%, transparent)"
          : undefined,
      }}
      aria-current={selected ? "true" : undefined}
      aria-label={`${title}: ${taskCount} tasks`}
    >
      <span className="text-xs font-semibold leading-tight sm:text-[13px]">{title}</span>
      <span
        className="text-[10px] opacity-85"
        style={{ color: selected ? "inherit" : "var(--tg-hint)" }}
      >
        {taskCount} task{taskCount === 1 ? "" : "s"}
      </span>
      <span className="sr-only">Drop a task here to move it into this column</span>
    </button>
  );
}

function SortableTask({
  task,
  displayStatus,
  initData,
  onCardClick,
  onStatusPatch,
}: {
  task: BoardTask;
  displayStatus: ColumnStatus;
  initData: string;
  onCardClick: () => void;
  onStatusPatch: (status: ColumnStatus) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
    zIndex: isDragging ? 10 : undefined,
    position: "relative" as const,
  };

  const grip = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...listeners}
      {...attributes}
      aria-label="Drag to reorder or drop on another status"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="touch-none rounded-lg px-1.5 py-2 text-[var(--tg-hint)] outline-none hover:bg-[var(--tg-secondary-bg)] active:bg-[var(--tg-secondary-bg)]"
    >
      <GripVertical size={18} aria-hidden strokeWidth={2} />
    </button>
  );

  const taskForUi = task.status === displayStatus ? task : { ...task, status: displayStatus };

  return (
    <div ref={setNodeRef} style={style}>
      <TaskCard
        task={taskForUi}
        onClick={onCardClick}
        initData={initData}
        dragHandle={grip}
        onStatusChange={(s) => onStatusPatch(s as ColumnStatus)}
      />
    </div>
  );
}

function StatusTabs(props: {
  counts: Record<ColumnStatus, number>;
  column: ColumnStatus;
  setColumn: (s: ColumnStatus) => void;
  /** When false, must not render useDroppable tabs (outside DndContext). */
  droppableTabs: boolean;
  /** While dragging — highlights other statuses as drop zones */
  draggingSourceColumn?: ColumnStatus | null;
}) {
  const elevate = props.droppableTabs && props.draggingSourceColumn != null;

  return (
    <div
      className={
        elevate
          ? "relative z-[100] rounded-2xl shadow-[0_12px_32px_-8px_rgba(0,0,0,0.35)]"
          : "relative rounded-2xl"
      }
    >
      <div
        className="flex gap-1 rounded-2xl p-1"
        style={{ backgroundColor: "var(--tg-secondary-bg)" }}
      >
        {COLUMN_DEFS.map(({ status, title }) => {
          const key = status as ColumnStatus;
          const n = props.counts[key];
          const selected = props.column === key;

          if (!props.droppableTabs) {
            return (
              <PlainStatusTab
                key={status}
                title={title}
                taskCount={n}
                selected={selected}
                onSelect={() => props.setColumn(key)}
              />
            );
          }

          return (
            <DroppableStatusTab
              key={status}
              statusKey={key}
              title={title}
              taskCount={n}
              selected={selected}
              onSelect={() => props.setColumn(key)}
              draggingSourceColumn={props.draggingSourceColumn ?? null}
            />
          );
        })}
      </div>
    </div>
  );
}

export function KanbanBoard({
  tasks,
  initData,
  onTaskClick,
  onRefresh,
  reorderDisabled = false,
}: KanbanBoardProps) {
  const [column, setColumn] = useState<ColumnStatus>("TODO");
  const columnRef = useRef(column);
  columnRef.current = column;

  const [dragSourceColumn, setDragSourceColumn] = useState<ColumnStatus | null>(null);
  const [containers, setContainers] = useState<Record<ColumnStatus, string[]>>(() =>
    bucketsFromTasks(tasks)
  );
  const containersRef = useRef(containers);
  containersRef.current = containers;

  const dragLock = useRef(false);
  const tasksSignature = useMemo(
    () =>
      [...tasks]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((t) => `${t.id}:${t.status}:${t.sortOrder ?? 0}`)
        .join("|"),
    [tasks]
  );

  useEffect(() => {
    if (dragLock.current) return;
    setContainers(bucketsFromTasks(tasks));
  }, [tasksSignature]);

  const counts = useMemo(
    () => ({
      TODO: containers.TODO.length,
      IN_PROGRESS: containers.IN_PROGRESS.length,
      DONE: containers.DONE.length,
    }),
    [containers]
  );

  const tasksById = useMemo(() => {
    const m = new Map<string, BoardTask>();
    for (const t of tasks) m.set(t.id, t);
    return m;
  }, [tasks]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const [overlayId, setOverlayId] = useState<string | null>(null);

  const patchStatus = useCallback(
    async (taskId: string, status: ColumnStatus) => {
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
      }
      onRefresh();
    },
    [initData, onRefresh]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setOverlayId(null);
      setDragSourceColumn(null);
      dragLock.current = false;
      const { active, over } = event;
      if (!active || reorderDisabled) return;

      const activeId = String(active.id);
      const overId = over?.id != null ? String(over.id) : undefined;
      const rollback = cloneBuckets(containersRef.current);
      const next = applyReorder(rollback, activeId, overId);
      if (!next) return;

      const fromCol = columnContainingTask(rollback, activeId);
      const toCol = columnContainingTask(next, activeId);

      setContainers(next);
      if (fromCol && toCol && fromCol !== toCol) {
        setColumn(toCol);
      }

      void (async () => {
        const ok = await persistReorder(initData, next);
        if (!ok) {
          setContainers(rollback);
          if (fromCol && toCol && fromCol !== toCol) {
            setColumn(fromCol);
          }
          console.error("Could not reorder tasks");
        } else {
          onRefresh();
        }
      })();
    },
    [initData, onRefresh, reorderDisabled]
  );

  const overlayTask =
    overlayId && tasksById.get(overlayId) ? tasksById.get(overlayId)! : null;

  const listIds = containers[column];

  const listPlain = reorderDisabled ? (
    <div className="flex flex-col gap-3 pb-8">
      {listIds.length === 0 ? (
        <p className="rounded-2xl border border-[var(--tg-hint)]/15 bg-[var(--tg-secondary-bg)]/60 px-4 py-10 text-center text-sm text-[var(--tg-hint)]">
          No tasks in this column yet.
        </p>
      ) : (
        listIds.map((id) => {
          const task = tasksById.get(id);
          if (!task) return null;
          const taskForUi = task.status === column ? task : { ...task, status: column };
          return (
            <TaskCard
              key={id}
              task={taskForUi}
              onClick={() => onTaskClick(id)}
              initData={initData}
              onStatusChange={(s) => void patchStatus(id, s as ColumnStatus)}
            />
          );
        })
      )}
    </div>
  ) : (
    <>
      <p className="text-center text-[11px] text-[var(--tg-hint)]">
        Grab ··· — reorder here, or drop onto a status above.
      </p>
      <div className="flex flex-col gap-3 pb-8">
        {listIds.length === 0 ? (
          <div className="rounded-2xl border border-[var(--tg-hint)]/15 bg-[var(--tg-secondary-bg)]/60 px-4 py-10 text-center">
            <p className="text-sm text-[var(--tg-hint)]">No tasks here yet.</p>
          </div>
        ) : null}
        <SortableContext items={listIds} strategy={verticalListSortingStrategy}>
          {listIds.map((id) => {
            const task = tasksById.get(id);
            if (!task) return null;
            return (
              <SortableTask
                key={id}
                task={task}
                displayStatus={column}
                initData={initData}
                onCardClick={() => onTaskClick(id)}
                onStatusPatch={(st) => void patchStatus(id, st)}
              />
            );
          })}
        </SortableContext>
      </div>
    </>
  );

  return (
    <div className="flex w-full flex-col gap-4">
      {reorderDisabled && (
        <p className="rounded-xl border border-[var(--tg-hint)]/20 bg-[var(--tg-secondary-bg)]/60 px-3 py-2 text-center text-xs text-[var(--tg-hint)]">
          Drag reorder is paused while filters are on. Clear filters or use the status menu on each card.
        </p>
      )}

      {!reorderDisabled ? (
        <DndContext
          sensors={sensors}
          collisionDetection={tabPrioritizedCollision}
          onDragStart={({ active }: DragStartEvent) => {
            dragLock.current = true;
            const id = String(active.id);
            setOverlayId(id);
            const src =
              columnContainingTask(containersRef.current, id) ?? columnRef.current;
            setDragSourceColumn(src);
          }}
          onDragCancel={() => {
            dragLock.current = false;
            setOverlayId(null);
            setDragSourceColumn(null);
          }}
          onDragEnd={handleDragEnd}
        >
          <StatusTabs
            counts={counts}
            column={column}
            setColumn={setColumn}
            droppableTabs
            draggingSourceColumn={dragSourceColumn}
          />
          {listPlain}

          <DragOverlay dropAnimation={null}>
            {overlayTask ? (
              <div className="pointer-events-none w-full max-w-xl rotate-[-1deg] scale-[1.02] shadow-lg">
                <TaskCard task={overlayTask} onClick={() => {}} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <>
          <StatusTabs
            counts={counts}
            column={column}
            setColumn={setColumn}
            droppableTabs={false}
          />
          {listPlain}
        </>
      )}
    </div>
  );
}
