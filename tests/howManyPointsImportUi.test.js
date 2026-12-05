import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../public/how-many-points/index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../public/how-many-points/js/app.js', import.meta.url), 'utf8');

describe('how-many-points safe import wiring', () => {
  it('loads the import plan and flow before the app', () => {
    const order = ['import-plan.js', 'db.js', 'import-watcha.js', 'import-flow.js', 'app.js']
      .map(name => html.indexOf('/how-many-points/js/' + name));
    expect(order.every(index => index > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('keeps the pick buttons, hidden inputs and backup download in one panel', () => {
    ['pick-csv', 'pick-json', 'import-csv', 'import-json', 'import-backup-download', 'btn-export']
      .forEach(id => expect(app).toContain('id="' + id + '"'));
    expect(html).toContain('id="import-status"');
  });

  it('drops the destructive replace dialog', () => {
    expect(html).not.toContain('import-dialog');
    expect(app).not.toContain('value="replace"');
  });

  it('routes both file inputs through the preview, backup and commit flow', () => {
    expect(app).toContain('HowManyPointsImportFlow.open(file, format');
    expect(app).toContain('HowManyPointsImportFlow.downloadLatestBackup');
    expect(app).toContain('bindImportFile("csv")');
    expect(app).toContain('bindImportFile("json")');
    expect(app).not.toContain('HowManyPointsDb.importItems(');
  });
});
