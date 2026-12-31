'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CornerDownRight, Target } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  CELL_MAX,
  CENTER,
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
}

/** 세부 목표 8개 색조 — 포인트(치지직 그린)와 겹치지 않게 초록 계열은 뺐다. Tailwind JIT가 읽도록 전체 클래스 문자열로 둔다 */
const GOAL_TONES = [
  { cell: 'bg-rose-500/25 ring-rose-400/40', ring: 'ring-rose-400/30', dot: 'bg-rose-400' },
  { cell: 'bg-orange-500/25 ring-orange-400/40', ring: 'ring-orange-400/30', dot: 'bg-orange-400' },
  { cell: 'bg-amber-500/25 ring-amber-400/40', ring: 'ring-amber-400/30', dot: 'bg-amber-400' },
  { cell: 'bg-sky-500/25 ring-sky-400/40', ring: 'ring-sky-400/30', dot: 'bg-sky-400' },
  { cell: 'bg-blue-500/25 ring-blue-400/40', ring: 'ring-blue-400/30', dot: 'bg-blue-400' },
  { cell: 'bg-indigo-500/25 ring-indigo-400/40', ring: 'ring-indigo-400/30', dot: 'bg-indigo-400' },
  { cell: 'bg-violet-500/25 ring-violet-400/40', ring: 'ring-violet-400/30', dot: 'bg-violet-400' },
  { cell: 'bg-fuchsia-500/25 ring-fuchsia-400/40', ring: 'ring-fuchsia-400/30', dot: 'bg-fuchsia-400' },
];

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
      return {
        kind: 'goal',
        value: data.goals[g].title,
        set: (v) => setGoalTitle(g, v),
        goal: g,
        placeholder: `세부 목표 ${g + 1}`,
        label: `세부 목표 ${g + 1}`,
      };
    }
    const g = posToGoal(b);
    if (pos === CENTER) {
      return {
        kind: 'goal',
        value: data.goals[g].title,
        set: (v) => setGoalTitle(g, v),
        goal: g,
        placeholder: `세부 목표 ${g + 1}`,
        label: `세부 목표 ${g + 1}`,
      };
    }
    const idx = posToGoal(pos);
    return {
      kind: 'item',
      value: data.goals[g].items[idx],
      set: (v) => setItem(g, idx, v),
      goal: g,
      placeholder: '',
      label: `세부 목표 ${g + 1}의 실천 과제 ${idx + 1}`,
    };
  };

  const blockLabel = (b: number) => {
    if (b === CENTER) return data.core.trim() || '핵심 목표';
    const g = posToGoal(b);
    return data.goals[g].title.trim() || `세부 목표 ${g + 1}`;
  };

  const renderBlock = (b: number, big: boolean) => {
    const isCenter = b === CENTER;
    const tone = isCenter ? null : GOAL_TONES[posToGoal(b)];
    return (
      <div
        key={b}
        className={cn(
          'grid grid-cols-3 rounded-xl ring-1',
          big ? 'gap-1.5 p-1.5' : 'gap-1 p-1',
          isCenter ? 'bg-accent/10 ring-accent/40' : cn('bg-card/60', tone?.ring)
        )}
      >
        {BLOCKS.map((pos) => {
          const cell = cellAt(b, pos);
          const cellTone = cell.goal >= 0 ? GOAL_TONES[cell.goal] : null;
          return (
            <div
              key={pos}
              className={cn(
                'relative flex aspect-square items-center overflow-hidden rounded-md ring-1 transition-colors focus-within:ring-2 focus-within:ring-accent',
                cell.kind === 'core' && 'bg-accent text-accent-foreground ring-accent',
                cell.kind === 'goal' && cn('text-white', cellTone?.cell),
                cell.kind === 'item' && 'bg-white/[0.04] ring-white/5 hover:bg-white/[0.07]'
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
                  cell.kind === 'item' && 'text-foreground/90'
                )}
              />
              {/* 모바일 가운데 블록에서 세부 목표 칸 → 해당 실천 블록으로 이동 */}
              {big && isCenter && cell.kind === 'goal' && (
                <button
                  type="button"
                  onClick={() => setActiveBlock(goalToPos(cell.goal))}
                  aria-label={`${cell.label} 실천 과제 적기`}
                  className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-accent/90 text-accent-foreground transition-colors hover:bg-accent"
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
            const tone = b === CENTER ? null : GOAL_TONES[posToGoal(b)];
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
                  b === CENTER ? 'bg-accent/30' : 'bg-card/80'
                )}
              >
                {tone && (
                  <span className={cn('absolute left-1 top-1 h-1.5 w-1.5 rounded-full', tone.dot)} />
                )}
                <span className="line-clamp-2 break-all text-center">{blockLabel(b)}</span>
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
              <span
                className={cn('h-2.5 w-2.5 shrink-0 rounded-full', GOAL_TONES[posToGoal(activeBlock)].dot)}
              />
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
            : '가운데는 세부 목표, 주변 8칸에 실천 과제를 적어요.'}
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
