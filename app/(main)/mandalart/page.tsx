import { createClient } from '@/lib/supabase/server';
import { MandalartWorkspace } from '@/components/mandalart/mandalart-workspace';
import { normalizeMandalart, type MandalartRow } from '@/lib/mandalart';

export const metadata = { title: '만다라트' };

export default async function MandalartPage({
  searchParams,
}: {
  searchParams: { id?: string };
}) {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let mandalarts: MandalartRow[] = [];
  if (user) {
    const { data } = await supabase
      .from('mandalarts')
      .select('id, title, data, created_at, updated_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: true });
    mandalarts = (data ?? []).map((row) => ({
      ...row,
      data: normalizeMandalart(row.data),
    }));
  }

  const requested = searchParams.id;
  const selectedId =
    requested && mandalarts.some((m) => m.id === requested)
      ? requested
      : mandalarts[0]?.id ?? null;

  return (
    <MandalartWorkspace
      key={user?.id ?? 'guest'}
      isLoggedIn={!!user}
      mandalarts={mandalarts}
      selectedId={selectedId}
    />
  );
}
