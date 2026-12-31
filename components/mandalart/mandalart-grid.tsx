'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, CornerDownRight, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  CELL_MAX,
  CENTER,
  goalProgress,
  goalToPos,
  posToGoal,
  type MandalartData,
} from '@/lib/mandalart';

interface Props {
  data: MandalartData;
  onChange: (next: MandalartData) => void;
}

type CellKind = 'core' | 'goal' | 'item';

interface CellInfo {
  kind: CellKind;
  value: string;
  set: (v: string) => void;
  goal: number; // -1이면 핵심 목표
  placeholder: string;
  label: string;
  /** 완료 여부 (핵심 목표는 체크 대상이 아니라 undefined) */
  done?: boolean;
  toggleDone?: () => void;
}

/**
 * 색은 치지직 그린(accent) 하나만 쓴다.
 * 핵심 목표 = 그린, 세부 목표 = 밝은 회색, 실천 과제 = 어두운 회색, 완료 = 그린 체크 + 취소선.
 */

const BLOCKS = Array.from({ length: 9 }, (_, i) => i);

export function MandalartGrid({ data, onChange }: Props) {
  const [activeBlock, setActiveBlock] = useState(CENTER);

  const setCore = (v: string) => onChange({ ...data, core: v });
  const setGoalTitle = (g: number, v: string) =>
    onChange({
      ...data,
      goals: data.goals.map((goal, i) => (i === g ? { ...goal, title: v } : goal)),
    });
  const setItem = (g: number, idx: number, v: string) =>
    onChange({
      ...data,
      goals: data.goals.map((goal, i) =>
        i === g ? { ...goal, items: goal.items.map((it, j) => (j === idx ? v : it)) } : goal
      ),
    });
  const toggleGoalDone = (g: number) =>
    onChange({
      ...data,
      goals: data.goals.map((goal, i) => (i === g ? { ...goal, done: !goal.done } : goal)),
    });
  const toggleItemDone = (g: number, idx: number) =>
    onChange({
      ...data,
      goals: data.goals.map((goal, i) =>
        i === g
          ? { ...goal, itemsDone: goal.itemsDone.map((d, j) => (j === idx ? !d : d)) }
          : goal
      ),
    });

  const goalCell = (g: number): CellInfo => ({
    kind: 'goal',
    value: data.goals[g].title,
    set: (v) => setGoalTitle(g, v),
    goal: g,
    placeholder: `세부 목표 ${g + 1}`,
    label: `세부 목표 ${g + 1}`,
    done: data.goals[g].done,
    toggleDone: () => toggleGoalDone(g),
  });

  /** 블록 b의 pos 칸이 무엇인지 */
  const cellAt = (b: number, pos: number): CellInfo => {
    if (b === CENTER) {
      if (pos === CENTER) {
        return {
          kind: 'core',
          value: data.core,
          set: setCore,
          goal: -1,
          placeholder: '핵심 목표',
          label: '핵심 목표',
        };
      }
      const g = posToGoal(pos);
      return goalCell(g);
    }
    const g = posToGoal(b);
    if (pos === CENTER) return goalCell(g);
    const idx = posToGoal(pos);
    return {
      kind: 'item',
      value: data.goals[g].items[idx],
      set: (v) => setItem(g, idx, v),
      goal: g,
      placeholder: '',
      label: `세부 목표 ${g + 1}의 실천 과제 ${idx + 1}`,
      done: data.goals[g].itemsDone[idx],
      toggleDone: () => toggleItemDone(g, idx),
    };
  };

  const blockLabel = (b: number) => {
    if (b === CENTER) return data.core.trim() || '핵심 목표';
    const g = posToGoal(b);
    return data.goals[g].title.trim() || `세부 목표 ${g + 1}`;
  };

  const renderBlock = (b: number, big: boolean) => {
    const isCenter = b === CENTER;
    return (
      <div
        key={b}
        className={cn(
          'grid grid-cols-3 rounded-xl ring-1',
          big ? 'gap-1.5 p-1.5' : 'gap-1 p-1',
          isCenter ? 'bg-accent/[0.06] ring-accent/30' : 'bg-card/50 ring-white/10'
        )}
      >
        {BLOCKS.map((pos) => {
          const cell = cellAt(b, pos);
          const checkable = !!cell.toggleDone && cell.value.trim().length > 0;
          return (
            <div
              key={pos}
              className={cn(
                'group relative flex aspect-square items-center overflow-hidden rounded-md ring-1 transition-colors focus-within:ring-2 focus-within:ring-accent',
                cell.kind === 'core' && 'bg-accent text-accent-foreground ring-accent',
                cell.kind === 'goal' && 'bg-white/10 text-white ring-white/15 hover:bg-white/[0.13]',
                cell.kind === 'item' && 'bg-white/[0.03] ring-white/5 hover:bg-white/[0.06]',
                cell.done && 'ring-accent/40'
              )}
            >
              <CellTextarea
                value={cell.value}
                onChange={cell.set}
                placeholder={cell.placeholder}
                ariaLabel={cell.label}
                className={cn(
                  big ? 'px-1.5 text-sm' : 'px-1 text-[11px]',
                  cell.kind !== 'item' && 'font-bold',
                  cell.kind === 'core' && 'placeholder:text-accent-foreground/60',
                  cell.kind === 'item' && 'text-foreground/90',
                  cell.done && 'line-through decoration-accent decoration-2 opacity-50'
                )}
              />
              {/* 완료 체크: 내용이 있는 세부 목표·실천 과제 칸에만 */}
              {checkable && (
                <button
                  type="button"
                  onClick={cell.toggleDone}
                  aria-pressed={cell.done}
                  aria-label={cell.done ? `${cell.label} 완료 해제` : `${cell.label} 완료로 표시`}
                  className={cn(
                    'absolute flex items-center justify-center rounded-full ring-1 transition-all',
                    big ? 'right-1.5 top-1.5 h-6 w-6' : 'right-1 top-1 h-4 w-4',
                    cell.done
                      ? 'bg-accent text-accent-foreground ring-accent'
                      : 'bg-black/40 text-white/60 ring-white/20 opacity-60 hover:opacity-100 hover:text-white'
                  )}
                >
                  <Check className={big ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5'} strokeWidth={3} />
                </button>
              )}
              {/* 모바일 가운데 블록에서 세부 목표 칸 → 해당 실천 블록으로 이동 */}
              {big && isCenter && cell.kind === 'goal' && (
                <button
                  type="button"
                  onClick={() => setActiveBlock(goalToPos(cell.goal))}
                  aria-label={`${cell.label} 실천 과제 적기`}
                  className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/30 text-white/70 transition-colors hover:bg-black/50 hover:text-white"
                >
                  <CornerDownRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const prevBlock = () => setActiveBlock((b) => (b + 8) % 9);
  const nextBlock = () => setActiveBlock((b) => (b + 1) % 9);

  return (
    <div>
      {/* ── 데스크톱: 9×9 전체 ── */}
      <div className="hidden md:grid grid-cols-3 gap-2">{BLOCKS.map((b) => renderBlock(b, false))}</div>

      {/* ── 모바일: 미니맵 + 블록 하나 확대 ── */}
      <div className="md:hidden space-y-3">
        <div className="grid grid-cols-3 gap-1 mx-auto w-full max-w-[220px]" aria-label="블록 선택">
          {BLOCKS.map((b) => {
            const active = b === activeBlock;
            return (
              <button
                key={b}
                type="button"
                onClick={() => setActiveBlock(b)}
                aria-pressed={active}
                className={cn(
                  'relative flex aspect-square items-center justify-center overflow-hidden rounded-md p-1 text-[10px] font-medium leading-tight ring-1 transition-all',
                  active
                    ? 'ring-2 ring-accent text-white'
                    : 'text-foreground/70 ring-white/10 hover:ring-white/30',
                  b === CENTER ? 'bg-accent/20' : 'bg-card/80'
                )}
              >
                <span className="line-clamp-2 break-all text-center">{blockLabel(b)}</span>
                {b !== CENTER && (() => {
                  const p = goalProgress(data.goals[posToGoal(b)]);
                  if (p.checkable === 0) return null;
                  return (
                    <span
                      className={cn(
                        'absolute bottom-0.5 right-1 text-[9px] tabular-nums',
                        p.done === p.checkable ? 'text-accent font-bold' : 'text-muted-foreground'
                      )}
                    >
                      {p.done}/{p.checkable}
                    </span>
                  );
                })()}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={prevBlock}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:bg-white/10 hover:text-white"
            aria-label="이전 블록"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-white">
            {activeBlock === CENTER ? (
              <Target className="h-4 w-4 shrink-0 text-accent" />
            ) : (
              <span className="shrink-0 text-xs font-medium text-muted-foreground">
                목표 {posToGoal(activeBlock) + 1}
              </span>
            )}
            <span className="truncate">{blockLabel(activeBlock)}</span>
          </div>
          <button
            type="button"
            onClick={nextBlock}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 text-muted-foreground transition-colors hover:bg-white/10 hover:text-white"
            aria-label="다음 블록"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {renderBlock(activeBlock, true)}

        <p className="text-center text-xs text-muted-foreground">
          {activeBlock === CENTER
            ? '가운데에 핵심 목표, 주변 8칸에 세부 목표를 적어요. 화살표를 누르면 실천 과제로 이동해요.'
            : '가운데는 세부 목표, 주변 8칸에 실천 과제를 적어요. 끝낸 과제는 오른쪽 위 ✓로 체크해요.'}
        </p>
      </div>
    </div>
  );
}

/** 칸 안에서 내용 높이에 맞춰 늘어나는 textarea (부모가 flex items-center라 세로 가운데 정렬됨) */
function CellTextarea({
  value,
  onChange,
  placeholder,
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  ariaLabel: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const el = ref.current;
    if (!el) return;
    const max = el.parentElement?.clientHeight ?? 0;
    el.style.height = '0px';
    const h = el.scrollHeight;
    el.style.height = `${max > 0 ? Math.min(h, max) : h}px`;
  };

  useLayoutEffect(resize, [value]);

  // 숨김 ↔ 표시 전환(모바일/데스크톱)이나 창 크기 변화에도 다시 맞춘다
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => resize());
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      maxLength={CELL_MAX}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'block w-full max-h-full resize-none overflow-hidden bg-transparent text-center leading-snug outline-none',
        'placeholder:text-white/35 focus:overflow-y-auto',
        className
      )}
    />
  );
}
