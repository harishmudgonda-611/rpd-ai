import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

test('RPD dashboard inline JavaScript parses without syntax errors', () => {
  const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
  const scripts = html.split('<script>').slice(1).map((part) => part.split('</script>')[0]);
  assert.ok(scripts.length > 0, 'dashboard script exists');
  for (const script of scripts) new Script(script);
});
