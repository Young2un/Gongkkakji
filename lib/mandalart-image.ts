/**
 * 만다라트 → PNG 이미지 (브라우저 전용)
 * 화면 DOM을 캡처하지 않고 캔버스에 9×9를 직접 그린다.
 * 모바일(블록 하나만 보이는 화면)에서도 항상 전체 9×9가 나온다.
 */
import {
  CENTER,
  countProgress,
  displayTitle,
  posToGoal,
  type MandalartData,
} from '@/lib/mandalart';

const COLORS = {
  bg: '#0b0b0e',
  blockRing: 'rgba(255,255,255,0.10)',
  centerRing: 'rgba(31,232,158,0.35)',
  centerBg: 'rgba(31,232,158,0.05)',
  core: '#1FE89E',
  coreText: '#0A1F18',
  goal: 'rgba(255,255,255,0.10)',
  item: 'rgba(255,255,255,0.035)',
  text: '#f5f5f7',
  muted: 'rgba(245,245,247,0.45)',
  accent: '#1FE89E',
};

const FONT = `'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;

// 레이아웃 (CSS px 기준, 실제 캔버스는 scale 배)
const CELL = 112;
const CELL_GAP = 6;
const BLOCK_PAD = 8;
const BLOCK_GAP = 14;
const PAGE_PAD = 48;
const HEADER_H = 96;
const FOOTER_H = 40;

const BLOCK = CELL * 3 + CELL_GAP * 2 + BLOCK_PAD * 2;
const GRID = BLOCK * 3 + BLOCK_GAP * 2;
const WIDTH = GRID + PAGE_PAD * 2;
const HEIGHT = HEADER_H + GRID + FOOTER_H + PAGE_PAD * 2;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 한글은 어디서든 줄바꿈 → 글자 단위로 폭에 맞춰 자른다 (단어 경계 우선) */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const lines: string[] = [];
  for (const para of text.replace(/\r/g, '').split('\n')) {
    let line = '';
    for (const ch of Array.from(para)) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        // 공백 뒤에서 끊을 수 있으면 거기서
        const lastSpace = line.lastIndexOf(' ');
        if (lastSpace > 0 && ch !== ' ') {
          lines.push(line.slice(0, lastSpace));
          line = line.slice(lastSpace + 1) + ch;
        } else {
          lines.push(line);
          line = ch === ' ' ? '' : ch;
        }
      } else {
        line = test;
      }
    }
    lines.push(line);
  }
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    let last = cut[maxLines - 1];
    while (last && ctx.measureText(last + '…').width > maxWidth) last = last.slice(0, -1);
    cut[maxLines - 1] = last + '…';
    return cut;
  }
  return lines;
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  opts: { text: string; kind: 'core' | 'goal' | 'item'; done?: boolean }
) {
  const { text, kind, done } = opts;
  roundRect(ctx, x, y, CELL, CELL, 10);
  ctx.fillStyle = kind === 'core' ? COLORS.core : kind === 'goal' ? COLORS.goal : COLORS.item;
  ctx.fill();
  if (done) {
    ctx.strokeStyle = 'rgba(31,232,158,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  if (!text.trim()) return;

  const size = kind === 'item' ? 15 : 16;
  const weight = kind === 'item' ? 500 : 700;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineH = size * 1.35;
  const pad = 10;
  const lines = wrapText(ctx, text.trim(), CELL - pad * 2, Math.floor((CELL - pad * 2) / lineH));
  const totalH = lines.length * lineH;
  const startY = y + CELL / 2 - totalH / 2 + lineH / 2;
  const color = kind === 'core' ? COLORS.coreText : COLORS.text;
  ctx.fillStyle = color;
  ctx.globalAlpha = done ? 0.5 : 1;
  lines.forEach((line, i) => {
    const ly = startY + i * lineH;
    ctx.fillText(line, x + CELL / 2, ly);
    if (done) {
      const w = ctx.measureText(line).width;
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + CELL / 2 - w / 2, ly + 1);
      ctx.lineTo(x + CELL / 2 + w / 2, ly + 1);
      ctx.stroke();
    }
  });
  ctx.globalAlpha = 1;

  // 완료 체크 배지
  if (done) {
    const r = 9;
    const cx = x + CELL - r - 6;
    const cy = y + r + 6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = COLORS.accent;
    ctx.fill();
    ctx.strokeStyle = COLORS.coreText;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy);
    ctx.lineTo(cx - 1, cy + 3);
    ctx.lineTo(cx + 4.5, cy - 3.5);
    ctx.stroke();
  }
}

export async function renderMandalartPng(
  title: string,
  data: MandalartData,
  scale = 2
): Promise<Blob> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * scale;
  canvas.height = HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unsupported');
  ctx.scale(scale, scale);

  // 배경
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 헤더: 제목 + 진행률
  const shownTitle = displayTitle(title, data);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.text;
  ctx.font = `800 34px ${FONT}`;
  let t = shownTitle;
  while (t && ctx.measureText(t).width > GRID - 220) t = t.slice(0, -1);
  if (t !== shownTitle) t += '…';
  ctx.fillText(t, PAGE_PAD, PAGE_PAD + 40);

  const { filled, total, done, checkable } = countProgress(data);
  ctx.textAlign = 'right';
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = COLORS.muted;
  const progress =
    checkable > 0 ? `채움 ${filled}/${total} · 완료 ${done}/${checkable}` : `채움 ${filled}/${total}`;
  ctx.fillText(progress, PAGE_PAD + GRID, PAGE_PAD + 40);

  ctx.textAlign = 'left';
  ctx.font = `500 14px ${FONT}`;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText('만다라트', PAGE_PAD, PAGE_PAD + 66);

  // 그리드
  const gx = PAGE_PAD;
  const gy = PAGE_PAD + HEADER_H;
  for (let b = 0; b < 9; b++) {
    const br = Math.floor(b / 3);
    const bc = b % 3;
    const bx = gx + bc * (BLOCK + BLOCK_GAP);
    const by = gy + br * (BLOCK + BLOCK_GAP);
    const isCenter = b === CENTER;

    roundRect(ctx, bx, by, BLOCK, BLOCK, 16);
    ctx.fillStyle = isCenter ? COLORS.centerBg : 'rgba(255,255,255,0.02)';
    ctx.fill();
    ctx.strokeStyle = isCenter ? COLORS.centerRing : COLORS.blockRing;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    for (let pos = 0; pos < 9; pos++) {
      const cr = Math.floor(pos / 3);
      const cc = pos % 3;
      const x = bx + BLOCK_PAD + cc * (CELL + CELL_GAP);
      const y = by + BLOCK_PAD + cr * (CELL + CELL_GAP);

      if (isCenter) {
        if (pos === CENTER) {
          drawCell(ctx, x, y, { text: data.core, kind: 'core' });
        } else {
          const g = posToGoal(pos);
          drawCell(ctx, x, y, { text: data.goals[g].title, kind: 'goal', done: data.goals[g].done });
        }
      } else {
        const g = posToGoal(b);
        if (pos === CENTER) {
          drawCell(ctx, x, y, { text: data.goals[g].title, kind: 'goal', done: data.goals[g].done });
        } else {
          const idx = posToGoal(pos);
          drawCell(ctx, x, y, {
            text: data.goals[g].items[idx],
            kind: 'item',
            done: data.goals[g].itemsDone[idx],
          });
        }
      }
    }
  }

  // 푸터
  ctx.textAlign = 'right';
  ctx.font = `500 13px ${FONT}`;
  ctx.fillStyle = COLORS.muted;
  ctx.fillText(
    `공깍지 · ${new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })}`,
    PAGE_PAD + GRID,
    HEIGHT - PAGE_PAD + 4
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png');
  });
}

function safeFileName(name: string) {
  return name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '만다라트';
}

/**
 * PNG로 저장. 모바일에서 파일 공유가 되면 공유 시트(사진에 저장 가능)를 띄우고,
 * 아니면 다운로드한다. 반환값: 'shared' | 'downloaded'
 */
export async function saveMandalartImage(title: string, data: MandalartData) {
  const blob = await renderMandalartPng(title, data);
  const base = safeFileName(displayTitle(title, data));
  const fileName = base.includes('만다라트') ? `${base}.png` : `${base} 만다라트.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  if (isTouch && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: fileName });
      return 'shared' as const;
    } catch (e) {
      // 사용자가 공유를 취소한 경우는 조용히 종료
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled' as const;
      // 그 외엔 다운로드로 폴백
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded' as const;
}
