import { authenticatedApiFetch } from '@/features/auth';
import type { PlazaSnapshot } from '@/types/plaza';

type PlazaSnapshotResponse = { success: boolean; message: string; data: PlazaSnapshot | null };

export async function getPlazaSnapshot(): Promise<PlazaSnapshot> {
  const response = await authenticatedApiFetch('/plaza/snapshot');
  const result = (await response.json().catch(() => null)) as PlazaSnapshotResponse | null;
  if (!response.ok || !result?.success || !result.data) throw new Error(result?.message || '获取广场快照失败。');
  return result.data;
}
