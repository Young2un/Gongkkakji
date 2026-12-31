'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Check,
  Cloud,
  CloudOff,
  Download,
  Eraser,
  Grid3x3,
  ImageDown,
  Loader2,
  LogIn,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { createMandalart, deleteMandalart, saveMandalart } from '@/app/actions/mandalart';
import { MandalartGrid } from '@/components/mandalart/mandalart-grid';
import { saveMandalartImage } from '@/lib/mandalart-image';
import { cn } from '@/lib/utils';
import {
  MANDALART_MAX_PER_USER,
  TITLE_MAX,
  clearGuestDraft,
  countProgress,
  displayTitle,
  emptyMandalart,
  isMandalartEmpty,
  loadGuestDraft,
  normalizeMandalart,
  saveGuestDraft,
  type MandalartData,
  type MandalartDraft,
  type MandalartRow,
} from '@/lib/mandalart';

interface Props {
  isLoggedIn: boolean;
  mandalarts: MandalartRow[];
  selectedId: string | null;
}

type SaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

interface Pending {
  id: string | null;
  title: string;
  data: MandalartData;
}

const SAVE_DELAY_MS = 1200;

export function MandalartWorkspace({ isLoggedIn, mandalarts, selectedId }: Props) {
  const router = useRouter();

  const initial = mandalarts.find((m) => m.id === selectedId) ?? null;

  const [list, setList] = useState<MandalartRow[]>(mandalarts);
  const [currentId, setCurrentId] = useState<string | null>(initial?.id ?? null);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [data, setData] = useState<MandalartData>(
    initial ? normalizeMandalart(initial.data) : emptyMandalart()
  );
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(isLoggedIn);
  const [guestImport, setGuestImport] = useState<MandalartDraft | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  // 최신 편집본 캐시(서버 목록이 아직 안 따라왔을 때 전환용) + 저장 대기열
  const currentIdRef = useRef<string | null>(initial?.id ?? null);
  const cacheRef = useRef<Record<string, MandalartDraft>>({});
  const pendingRef = useRef<Pending | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const creatingRef = useRef(false);

  // 서버 목록이 갱신되면 반영하되, 로컬에서 더 최신인 편집본은 유지
  useEffect(() => {
    setList((prev) => {
      const fromServer = mandalarts.map((m) => {
        const cached = cacheRef.current[m.id];
        return cached ? { ...m, title: cached.title, data: cached.data } : m;
      });
      // 방금 만들어 아직 서버 목록에 없는 항목은 그대로 둔다
      const extras = prev.filter((p) => !mandalarts.some((m) => m.id === p.id) && cacheRef.current[p.id]);
      return [...fromServer, ...extras];
    });
  }, [mandalarts]);

  // 비로그인: 브라우저 임시 저장본 불러오기 / 로그인: 가져올 임시본이 있는지 확인
  useEffect(() => {
    const draft = loadGuestDraft();
    if (isLoggedIn) {
      if (draft && !isMandalartEmpty(draft.data)) setGuestImport(draft);
      return;
    }
    if (draft) {
      setTitle(draft.title);
      setData(draft.data);
    }
    setHydrated(true);
  }, [isLoggedIn]);

  const flush = useCallback(async () => {
    const p = pendingRef.current;
    if (!p) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
    setStatus('saving');
    setError(null);

    if (!p.id) {
      // 아직 서버에 없는 새 만다라트 → 생성
      if (creatingRef.current) {
        // 생성이 진행 중이면 잠시 뒤 다시
        pendingRef.current = p;
        timerRef.current = setTimeout(() => void flush(), 500);
        return;
      }
      creatingRef.current = true;
      const res = await createMandalart({ title: p.title, data: p.data });
      creatingRef.current = false;
      if (!res.ok) {
        setStatus('error');
        setError(res.error);
        pendingRef.current = pendingRef.current ?? p;
        return;
      }
      const now = new Date().toISOString();
      cacheRef.current[res.id] = { title: p.title, data: p.data };
      setList((prev) => [
        ...prev,
        { id: res.id, title: p.title, data: p.data, created_at: now, updated_at: now },
      ]);
      // 사용자가 그 사이 다른 걸로 옮기지 않았다면 새 id를 현재로
      if (currentIdRef.current === null) {
        currentIdRef.current = res.id;
        setCurrentId(res.id);
        window.history.replaceState(null, '', `/mandalart?id=${res.id}`);
        // 생성 후 이어서 입력한 내용이 대기 중이면 id를 붙여준다
        // (위에서 null 대입 뒤라 TS가 never로 좁히므로 명시적으로 다시 읽는다)
        const queued = pendingRef.current as Pending | null;
        if (queued && queued.id === null) {
          pendingRef.current = { ...queued, id: res.id };
        }
      }
      router.refresh();
    } else {
      const res = await saveMandalart({ id: p.id, title: p.title, data: p.data });
      if (!res.ok) {
        setStatus('error');
        setError(res.error);
        pendingRef.current = pendingRef.current ?? p;
        return;
      }
    }
    setStatus((s) => (pendingRef.current ? s : 'saved'));
  }, [router]);

  const scheduleSave = useCallback(
    (nextTitle: string, nextData: MandalartData) => {
      const id = currentIdRef.current;
      if (id) cacheRef.current[id] = { title: nextTitle, data: nextData };
      pendingRef.current = { id, title: nextTitle, data: nextData };
      setStatus('dirty');
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush]
  );

  const applyChange = (nextTitle: string, nextData: MandalartData) => {
    setTitle(nextTitle);
    setData(nextData);
    if (!isLoggedIn) {
      const ok = saveGuestDraft({ title: nextTitle, data: nextData });
      setStatus(ok ? 'saved' : 'error');
      if (!ok) setError('이 브라우저에 임시 저장을 할 수 없어요 (시크릿 모드이거나 저장공간이 꽉 찼을 수 있어요)');
      return;
    }
    scheduleSave(nextTitle, nextData);
  };

  // 페이지 떠나기 전에 저장 안 된 게 있으면 경고 + 언마운트 시 타이머 정리
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingRef.current || status === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [status]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // ── 전환 / 새로 만들기 / 삭제 / 비우기 ──

  const switchTo = (id: string) => {
    if (id === currentIdRef.current) return;
    void flush();
    const cached = cacheRef.current[id];
    const row = list.find((m) => m.id === id);
    const src = cached ?? (row ? { title: row.title, data: normalizeMandalart(row.data) } : null);
    if (!src) return;
    currentIdRef.current = id;
    setCurrentId(id);
    setTitle(src.title);
    setData(src.data);
    setStatus('idle');
    setError(null);
    setConfirmDelete(false);
    setConfirmClear(false);
    window.history.replaceState(null, '', `/mandalart?id=${id}`);
  };

  const createNew = () => {
    if (list.length >= MANDALART_MAX_PER_USER) return;
    void flush();
    currentIdRef.current = null;
    setCurrentId(null);
    setTitle('');
    setData(emptyMandalart());
    setStatus('idle');
    setError(null);
    setConfirmDelete(false);
    setConfirmClear(false);
    window.history.replaceState(null, '', '/mandalart');
  };

  const removeCurrent = async () => {
    const id = currentIdRef.current;
    if (!id) return;
    setBusy(true);
    pendingRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    const res = await deleteMandalart({ id });
    setBusy(false);
    setConfirmDelete(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    delete cacheRef.current[id];
    const remaining = list.filter((m) => m.id !== id);
    setList(remaining);
    const next = remaining[0] ?? null;
    currentIdRef.current = next?.id ?? null;
    setCurrentId(next?.id ?? null);
    if (next) {
      const cached = cacheRef.current[next.id];
      setTitle(cached?.title ?? next.title);
      setData(cached?.data ?? normalizeMandalart(next.data));
      window.history.replaceState(null, '', `/mandalart?id=${next.id}`);
    } else {
      setTitle('');
      setData(emptyMandalart());
      window.history.replaceState(null, '', '/mandalart');
    }
    setStatus('idle');
    setError(null);
    router.refresh();
  };

  const exportImage = async () => {
    if (exporting) return;
    setExporting(true);
    setError(null);
    try {
      await saveMandalartImage(title, data);
    } catch {
      setError('이미지를 만드는 중 오류가 발생했어요');
    } finally {
      setExporting(false);
    }
  };

  const clearAll = () => {
    applyChange(title, emptyMandalart());
    setConfirmClear(false);
  };

  // ── 비로그인 때 적어둔 것을 계정으로 가져오기 ──

  const importGuest = async () => {
    if (!guestImport) return;
    if (list.length >= MANDALART_MAX_PER_USER) {
      setError(`만다라트는 최대 ${MANDALART_MAX_PER_USER}개까지 만들 수 있어요`);
      return;
    }
    setBusy(true);
    await flush();
    const res = await createMandalart({ title: guestImport.title, data: guestImport.data });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    const now = new Date().toISOString();
    const row: MandalartRow = {
      id: res.id,
      title: guestImport.title,
      data: guestImport.data,
      created_at: now,
      updated_at: now,
    };
    cacheRef.current[res.id] = { title: row.title, data: row.data };
    setList((prev) => [...prev, row]);
    clearGuestDraft();
    setGuestImport(null);
    currentIdRef.current = res.id;
    setCurrentId(res.id);
    setTitle(row.title);
    setData(row.data);
    setStatus('saved');
    setError(null);
    window.history.replaceState(null, '', `/mandalart?id=${res.id}`);
    router.refresh();
  };

  const discardGuest = () => {
    clearGuestDraft();
    setGuestImport(null);
  };

  const { filled, total, done, checkable } = countProgress(data);
  const canCreateMore = list.length < MANDALART_MAX_PER_USER;

  return (
    <div className="space-y-4">
      {/* 헤더 */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl sm:text-3xl font-black tracking-tight text-white">
            <Grid3x3 className="h-6 w-6 sm:h-7 sm:w-7 text-accent" />
            만다라트
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            핵심 목표 1개 → 세부 목표 8개 → 실천 과제 64개. 칸을 눌러 적고, 끝낸 건 ✓로 체크하세요.
          </p>
        </div>
        <SaveIndicator
          isLoggedIn={isLoggedIn}
          status={status}
          onRetry={() => void flush()}
          filled={filled}
          total={total}
          done={done}
          checkable={checkable}
        />
      </header>

      {/* 비로그인 안내 */}
      {!isLoggedIn && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-white/10 bg-card/50 px-4 py-3 text-sm">
          <div className="flex items-start gap-2 text-foreground/80">
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
            <span>
              로그인하지 않아서 <b>이 브라우저에만 임시 저장</b>돼요. 다른 기기에서는 볼 수 없고, 브라우저 데이터를
              지우면 사라져요. 로그인하면 계정에 보관하고 여러 개를 만들 수 있어요.
            </span>
          </div>
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-accent px-3 py-2 text-xs font-bold text-accent-foreground transition-colors hover:bg-accent-hover"
          >
            <LogIn className="h-3.5 w-3.5" />
            로그인하고 저장하기
          </Link>
        </div>
      )}

      {/* 로그인 전 임시본 가져오기 */}
      {isLoggedIn && guestImport && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
          <div className="flex items-start gap-2">
            <Download className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span>
              로그인 전에 적어둔 만다라트
              <b className="mx-1">“{displayTitle(guestImport.title, guestImport.data)}”</b>
              가 이 브라우저에 있어요. 계정으로 가져올까요?
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void importGuest()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-bold text-accent-foreground transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              가져오기
            </button>
            <button
              type="button"
              onClick={discardGuest}
              disabled={busy}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-white/5 hover:text-white disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              버리기
            </button>
          </div>
        </div>
      )}

      {/* 내 만다라트 목록 (로그인) */}
      {isLoggedIn && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {list.map((m) => {
            const active = m.id === currentId;
            const cached = cacheRef.current[m.id];
            const label = displayTitle(cached?.title ?? m.title, cached?.data ?? normalizeMandalart(m.data));
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => switchTo(m.id)}
                className={cn(
                  'shrink-0 max-w-[12rem] truncate rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'border-accent bg-accent/15 text-white'
                    : 'border-white/10 text-foreground/70 hover:bg-white/5 hover:text-white'
                )}
                title={label}
              >
                {label}
              </button>
            );
          })}
          {currentId === null && list.length > 0 && (
            <span className="shrink-0 rounded-full border border-dashed border-accent/60 bg-accent/10 px-3 py-1.5 text-xs font-medium text-white">
              새 만다라트
            </span>
          )}
          <button
            type="button"
            onClick={createNew}
            disabled={!canCreateMore || (currentId === null && list.length > 0)}
            title={canCreateMore ? '새 만다라트 만들기' : `최대 ${MANDALART_MAX_PER_USER}개까지 만들 수 있어요`}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/10 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/5 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <Plus className="h-3.5 w-3.5" />
            새로 만들기
          </button>
        </div>
      )}

      {/* 제목 + 도구 */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => applyChange(e.target.value, data)}
          maxLength={TITLE_MAX}
          placeholder={displayTitle('', data)}
          aria-label="만다라트 제목"
          className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-base font-bold focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          onClick={() => void exportImage()}
          disabled={exporting || isMandalartEmpty(data)}
          title="9×9 전체를 PNG 이미지로 저장"
          className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/5 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent"
        >
          {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageDown className="h-3.5 w-3.5" />}
          이미지 저장
        </button>
        {confirmClear ? (
          <span className="inline-flex items-center gap-1 text-xs">
            <span className="text-muted-foreground">모든 칸을 비울까요?</span>
            <button
              type="button"
              onClick={clearAll}
              className="rounded-md bg-live/80 px-2 py-1.5 font-bold text-white hover:bg-live"
            >
              비우기
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(false)}
              className="rounded-md px-2 py-1.5 text-muted-foreground hover:bg-white/5 hover:text-white"
            >
              취소
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            disabled={isMandalartEmpty(data)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-white/5 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <Eraser className="h-3.5 w-3.5" />
            비우기
          </button>
        )}
        {isLoggedIn && currentId && (
          confirmDelete ? (
            <span className="inline-flex items-center gap-1 text-xs">
              <span className="text-muted-foreground">정말 삭제할까요?</span>
              <button
                type="button"
                onClick={() => void removeCurrent()}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-md bg-live/80 px-2 py-1.5 font-bold text-white hover:bg-live disabled:opacity-50"
              >
                {busy && <Loader2 className="h-3 w-3 animate-spin" />}
                삭제
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
                className="rounded-md px-2 py-1.5 text-muted-foreground hover:bg-white/5 hover:text-white"
              >
                취소
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/10 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-live/40 hover:bg-live/10 hover:text-live"
            >
              <Trash2 className="h-3.5 w-3.5" />
              삭제
            </button>
          )
        )}
      </div>

      {error && (
        <div className="rounded-md border border-live/50 bg-live/10 p-3 text-sm text-live">{error}</div>
      )}

      {/* 그리드 */}
      <div className={cn('transition-opacity', !hydrated && 'opacity-0')}>
        <MandalartGrid key={currentId ?? 'new'} data={data} onChange={(next) => applyChange(title, next)} />
      </div>
    </div>
  );
}

function SaveIndicator({
  isLoggedIn,
  status,
  onRetry,
  filled,
  total,
  done,
  checkable,
}: {
  isLoggedIn: boolean;
  status: SaveStatus;
  onRetry: () => void;
  filled: number;
  total: number;
  done: number;
  checkable: number;
}) {
  let body: React.ReactNode;
  if (!isLoggedIn) {
    body = (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <CloudOff className="h-3.5 w-3.5" />
        브라우저 임시 저장
      </span>
    );
  } else if (status === 'saving') {
    body = (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        저장 중…
      </span>
    );
  } else if (status === 'dirty') {
    body = (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Cloud className="h-3.5 w-3.5" />
        잠시 후 자동 저장
      </span>
    );
  } else if (status === 'saved') {
    body = (
      <span className="inline-flex items-center gap-1.5 text-accent">
        <Check className="h-3.5 w-3.5" />
        저장됨
      </span>
    );
  } else if (status === 'error') {
    body = (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-md border border-live/40 px-2 py-1 text-live hover:bg-live/10"
      >
        <CloudOff className="h-3.5 w-3.5" />
        저장 실패 · 다시 시도
      </button>
    );
  } else {
    body = (
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        <Cloud className="h-3.5 w-3.5" />
        계정에 자동 저장
      </span>
    );
  }

  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="text-muted-foreground tabular-nums">
        채움 {filled}/{total}
      </span>
      {checkable > 0 && (
        <span
          className={cn(
            'inline-flex items-center gap-1 tabular-nums',
            done === checkable ? 'text-accent font-bold' : 'text-muted-foreground'
          )}
        >
          <Check className="h-3.5 w-3.5" />
          완료 {done}/{checkable}
        </span>
      )}
      {body}
    </div>
  );
}
