import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import vm from 'node:vm';
import { MemoryDocument, settle } from './helpers/howManyPointsHarness.mjs';

for (const name of ['Synthetic long marathon championship', '긴 이름의 합성 마라톤 & 기록 <대회>']) {
  test(`PB renders the complete competition name: ${name}`, async () => {
    const document = new MemoryDocument(readFileSync(new URL('../public/marathon-log/index.html', import.meta.url), 'utf8'));
    const context = {
      document, Date, Math, Promise,
      location: { protocol: 'https:', hostname: 'synthetic.invalid' },
      MarathonDb: {
        getStorageMode: () => Promise.resolve('localstorage'),
        seedIfEmpty: () => Promise.resolve(),
        listRaces: () => Promise.resolve([{
          id: 'synthetic-race', name, distance: 'full', status: 'finished',
          date: '2020-01-01', chipTime: '3:30:00',
        }]),
      },
      MarathonEvents: { suggestEventNames: () => [] },
      MarathonWeather: { getKmaApiKey: () => '' },
    };
    context.window = context;
    for (const script of ['time', 'app']) {
      vm.runInNewContext(readFileSync(new URL(`../public/marathon-log/js/${script}.js`, import.meta.url), 'utf8'), context);
    }
    await settle();
    const expected = name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    assert.ok(document.getElementById('stats-grid').innerHTML.includes(`2020 ${expected}`));
    assert.ok(document.getElementById('stats-grid').innerHTML.includes('3:30:00'));
  });
}
