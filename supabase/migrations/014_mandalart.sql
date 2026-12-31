-- ============================================================
-- 014_mandalart.sql : 만다라트 (개인 목표 계획표)
-- Supabase SQL Editor에 복붙 → Run
--
-- - 로그인 유저는 여러 개의 만다라트를 계정에 저장한다.
-- - 비로그인 유저는 DB를 쓰지 않고 브라우저 임시 저장만 사용한다.
-- - data(jsonb) 구조:
--     { "core": "핵심 목표",
--       "goals": [ { "title": "세부 목표", "items": ["실천 과제" x 8] } x 8 ] }
-- ============================================================

create table if not exists mandalarts (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references profiles(id) on delete cascade not null,
  title text not null default '',
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists mandalarts_user_idx
  on mandalarts(user_id, created_at asc);

-- ============================================================
-- RLS : 본인 것만 읽기/쓰기/삭제
-- ============================================================
alter table mandalarts enable row level security;

drop policy if exists "mandalarts_select_own" on mandalarts;
create policy "mandalarts_select_own" on mandalarts
  for select using (auth.uid() = user_id);

drop policy if exists "mandalarts_insert_own" on mandalarts;
create policy "mandalarts_insert_own" on mandalarts
  for insert with check (auth.uid() = user_id);

drop policy if exists "mandalarts_update_own" on mandalarts;
create policy "mandalarts_update_own" on mandalarts
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "mandalarts_delete_own" on mandalarts;
create policy "mandalarts_delete_own" on mandalarts
  for delete using (auth.uid() = user_id);
