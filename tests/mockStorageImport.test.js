import { describe, expect, it } from 'vitest';
import { createMockStorage } from '../src/cloud/mockStorage.js';

describe('mock storage supports the safe ratings merge used by Preview', () => {
  it('reports the preimage snapshot with keys and revisions', async () => {
    const cloud = createMockStorage();
    await cloud.write('how-many-points', 'b', { id: 'b', title: 'B' });
    await cloud.write('how-many-points', 'a', { id: 'a', title: 'A' });
    await cloud.write('settings', 'x', { theme: 'dark' });
    expect(cloud.snapshot('how-many-points').map(row => row.key)).toEqual(['a', 'b']);
    expect(cloud.snapshot('how-many-points')[0]).toMatchObject({ key: 'a', revision: 1, value: { id: 'a' } });
    expect(cloud.snapshot('settings')).toHaveLength(1);
  });

  it('applies merged changes in memory only', async () => {
    const cloud = createMockStorage();
    await cloud.write('how-many-points', 'a', { id: 'a', title: 'Old', rating: 3 });
    const result = await cloud.mergeRatings({
      p_snapshot: cloud.snapshot('how-many-points'),
      p_changes: [{ id: 'a', title: 'New', rating: 4 }, { id: 'c', title: 'C', rating: 5 }],
      p_backup_key: 'backup-1',
      p_overwrite: false,
    });
    expect(result).toEqual({ applied: 2 });
    expect(cloud.list('how-many-points').map(item => [item.id, item.title])).toEqual([['a', 'New'], ['c', 'C']]);
    expect(cloud.mode).toBe('mock');
  });
});
