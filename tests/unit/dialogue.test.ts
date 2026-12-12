import { strict as assert } from 'node:assert';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import type { Dialogue } from '../../shared/contract.ts';

test('napisy używają czasu lokalnego klipu i zachowują pełną transkrypcję', () => {
  const dir = new URL('../../web/public/dialogue/', import.meta.url);
  const dialogue: Dialogue = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8'));
  assert.ok(dialogue.lines.length > 1);
  for (const line of dialogue.lines) {
    assert.match(line.audio, /^\/dialogue\/[a-z0-9-]+\.mp3$/);
    assert.ok(statSync(new URL(line.audio.slice('/dialogue/'.length), dir)).size > 0);
    assert.ok(line.cues?.length && line.durationMs);
    assert.equal(line.cues[0]?.atMs, 0);
    let last = -1;
    for (const cue of line.cues) {
      assert.ok(cue.atMs > last && cue.atMs < line.durationMs);
      last = cue.atMs;
    }
    for (const language of ['de', 'pl'] as const) {
      assert.equal(line.cues.map(cue => cue[language]).join(' '), line[language]);
    }
  }
});
