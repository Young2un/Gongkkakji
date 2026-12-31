/**
 * 만다라트 공통 타입/유틸 (서버·클라이언트 공용)
 *
 * 9×9 = 3×3 블록 9개. 가운데 블록(4)에 핵심 목표(가운데 칸) + 세부 목표 8칸,
 * 바깥 블록 8개는 각 세부 목표의 실천 과제 8칸 (가운데 칸은 세부 목표가 거울처럼 복사됨).
 *
 * 블록/칸 인덱스는 행 우선 0..8. 세부 목표 g(0..7)는
 *   - 가운데 블록에서 위치 pos(g) = g < 4 ? g : g + 1
 *   - 자기 실천 블록 인덱스도 동일하게 pos(g)
 */

export const GOAL_COUNT = 8;
export const ITEM_COUNT = 8;
export const CELL_MAX = 100;
export const TITLE_MAX = 60;
export const MANDALART_MAX_PER_USER = 20;
export const CENTER = 4;

export const GUEST_STORAGE_KEY = 'gongkkakji:mandalart:guest-draft:v1';

export interface MandalartGoal {
  title: string;
  items: string[];
}

export interface MandalartData {
  core: string;
  goals: MandalartGoal[];
}

export interface MandalartRow {
  id: string;
  title: string;
  data: MandalartData;
  created_at: string;
  updated_at: string;
}

export interface MandalartDraft {
  title: string;
  data: MandalartData;
}

export function emptyMandalart(): MandalartData {
  return {
    core: '',
    goals: Array.from({ length: GOAL_COUNT }, () => ({
      title: '',
      items: Array.from({ length: ITEM_COUNT }, () => ''),
    })),
  };
}

function clampCell(v: unknown): string {
  return typeof v === 'string' ? v.slice(0, CELL_MAX) : '';
}

/** DB/localStorage에서 온 값을 항상 올바른 모양으로 맞춘다 (깨진 값은 빈칸 처리) */
export function normalizeMandalart(input: unknown): MandalartData {
  const base = emptyMandalart();
  if (!input || typeof input !== 'object') return base;
  const src = input as Partial<MandalartData>;
  base.core = clampCell(src.core);
  if (Array.isArray(src.goals)) {
    for (let g = 0; g < GOAL_COUNT; g++) {
      const goal = src.goals[g];
      if (!goal || typeof goal !== 'object') continue;
      base.goals[g].title = clampCell((goal as MandalartGoal).title);
      const items = (goal as MandalartGoal).items;
      if (Array.isArray(items)) {
        for (let i = 0; i < ITEM_COUNT; i++) {
          base.goals[g].items[i] = clampCell(items[i]);
        }
      }
    }
  }
  return base;
}

export function isMandalartEmpty(d: MandalartData): boolean {
  if (d.core.trim()) return false;
  return d.goals.every((g) => !g.title.trim() && g.items.every((i) => !i.trim()));
}

/** 채운 칸 수 (총 73칸: 핵심 1 + 세부 8 + 실천 64) */
export function countFilled(d: MandalartData): { filled: number; total: number } {
  let filled = d.core.trim() ? 1 : 0;
  for (const g of d.goals) {
    if (g.title.trim()) filled++;
    for (const i of g.items) if (i.trim()) filled++;
  }
  return { filled, total: 1 + GOAL_COUNT + GOAL_COUNT * ITEM_COUNT };
}

/** 제목이 비어 있으면 핵심 목표를, 그것도 없으면 기본 문구를 쓴다 */
export function displayTitle(title: string, data: MandalartData): string {
  const t = title.trim();
  if (t) return t;
  const core = data.core.trim();
  if (core) return core.slice(0, TITLE_MAX);
  return '내 만다라트';
}

/** 블록(또는 가운데 블록 내 칸) 위치 → 세부 목표 인덱스. 가운데(4)는 -1 */
export function posToGoal(pos: number): number {
  if (pos === CENTER) return -1;
  return pos < CENTER ? pos : pos - 1;
}

/** 세부 목표 인덱스 → 블록(또는 가운데 블록 내 칸) 위치 */
export function goalToPos(goal: number): number {
  return goal < CENTER ? goal : goal + 1;
}

// ───────── 비로그인 임시 저장 (브라우저 전용) ─────────

export function loadGuestDraft(): MandalartDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MandalartDraft>;
    return {
      title: typeof parsed.title === 'string' ? parsed.title.slice(0, TITLE_MAX) : '',
      data: normalizeMandalart(parsed.data),
    };
  } catch {
    return null;
  }
}

export function saveGuestDraft(draft: MandalartDraft): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearGuestDraft() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(GUEST_STORAGE_KEY);
  } catch {
    // ignore
  }
}
