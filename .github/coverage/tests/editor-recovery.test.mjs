import test from 'node:test';
import assert from 'node:assert/strict';
import {mountEditor} from './editor-fixture.mjs';

test('a corrupt local project leaves the starter study available', async () => {
  const {el}=mountEditor('{broken');
  await import('../../../src/app.js');
  assert.match(el('status').textContent,/Previous local save could not be restored/);
  assert.equal(el('layer-count').textContent,'04 / 08');
  el('add-layer').click();
  assert.equal(el('layer-count').textContent,'05 / 08');
});
