import test from 'node:test';
import assert from 'node:assert/strict';
import {mountEditor} from './editor-fixture.mjs';
import {WIDTH,HEIGHT} from '../../../src/model.js';

test('restores the named painting and active layer from local storage', async () => {
  const stored=JSON.stringify({format:'kata-mosslight',version:1,width:WIDTH,height:HEIGHT,
    name:'Moon garden',active:'moon',
    layers:[{id:'moon',name:'Moon',opacity:.75,visible:true,blend:'source-over',image:'data:image/png;base64,YQ=='}]});
  const {el}=mountEditor(stored);
  await import('../../../src/app.js');
  assert.equal(el('document-name').value,'Moon garden');
  assert.equal(el('active-label').textContent,'Moon');
  assert.equal(el('layer-opacity-value').textContent,'75%');
  assert.equal(el('save-state').textContent,'Restored from browser');
  assert.equal(el('delete-layer').disabled,true);
});
