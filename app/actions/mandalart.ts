'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import {
  CELL_MAX,
  GOAL_COUNT,
  ITEM_COUNT,
  MANDALART_MAX_PER_USER,
  TITLE_MAX,
  type MandalartData,
} from '@/lib/mandalart';

const cellSchema = z.string().max(CELL_MAX);

const dataSchema = z.object({
  core: cellSchema,
  goals: z
    .array(
      z.object({
        title: cellSchema,
        items: z.array(cellSchema).length(ITEM_COUNT),
        done: z.boolean().default(false),
        itemsDone: z.array(z.boolean()).length(ITEM_COUNT).default(Array(ITEM_COUNT).fill(false)),
      })
    )
    .length(GOAL_COUNT),
});

const titleSchema = z.string().max(TITLE_MAX).default('');

type ActionResult<T = {}> = ({ ok: true } & T) | { ok?: false; error: string };

/** 새 만다라트 생성 → id 반환 */
export async function createMandalart(input: {
  title?: string;
  data: MandalartData;
}): Promise<ActionResult<{ id: string }>> {
  const parsed = z.object({ title: titleSchema, data: dataSchema }).safeParse(input);
  if (!parsed.success) return { error: '입력값이 올바르지 않습니다' };

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: '로그인이 필요합니다' };

  const { count } = await supabase
    .from('mandalarts')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id);
  if ((count ?? 0) >= MANDALART_MAX_PER_USER) {
    return { error: `만다라트는 최대 ${MANDALART_MAX_PER_USER}개까지 만들 수 있어요` };
  }

  const { data: created, error } = await supabase
    .from('mandalarts')
    .insert({
      user_id: user.id,
      title: parsed.data.title.trim(),
      data: parsed.data.data,
    })
    .select('id')
    .single();
  if (error || !created) return { error: '만다라트를 만드는 중 오류가 발생했어요' };

  revalidatePath('/mandalart');
  return { ok: true, id: created.id };
}

/** 기존 만다라트 저장 (제목 + 전체 칸) */
export async function saveMandalart(input: {
  id: string;
  title: string;
  data: MandalartData;
}): Promise<ActionResult> {
  const parsed = z
    .object({ id: z.string().uuid(), title: titleSchema, data: dataSchema })
    .safeParse(input);
  if (!parsed.success) return { error: '입력값이 올바르지 않습니다' };

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: '로그인이 필요합니다' };

  const { data: updated, error } = await supabase
    .from('mandalarts')
    .update({
      title: parsed.data.title.trim(),
      data: parsed.data.data,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.data.id)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle();
  if (error) return { error: '저장 중 오류가 발생했어요' };
  if (!updated) return { error: '만다라트를 찾을 수 없어요' };

  revalidatePath('/mandalart');
  return { ok: true };
}

/** 만다라트 삭제 */
export async function deleteMandalart(input: { id: string }): Promise<ActionResult> {
  const parsed = z.object({ id: z.string().uuid() }).safeParse(input);
  if (!parsed.success) return { error: '입력값이 올바르지 않습니다' };

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: '로그인이 필요합니다' };

  const { error } = await supabase
    .from('mandalarts')
    .delete()
    .eq('id', parsed.data.id)
    .eq('user_id', user.id);
  if (error) return { error: '삭제 중 오류가 발생했어요' };

  revalidatePath('/mandalart');
  return { ok: true };
}
