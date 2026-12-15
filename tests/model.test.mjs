import test from 'node:test';import assert from 'node:assert/strict';
import {validateProject,History,pressureSize,interpolate,safeName,safeFilename,clamp,WIDTH,HEIGHT,PRESETS,PALETTES} from '../src/model.js';
const base=()=>({format:'kata-mosslight',version:1,width:WIDTH,height:HEIGHT,name:'Example',active:'layer-1',layers:[{id:'layer-1',name:'Paint',visible:true,opacity:1,blend:'source-over',image:'data:image/png;base64,AAAA'}]});
test('accepts a version-one project and preserves layer settings',()=>assert.deepEqual(validateProject(base()),base()));
test('rejects incorrect format and versions',()=>{for(const value of [null,{}, {...base(),format:'krita'},{...base(),version:2}])assert.throws(()=>validateProject(value));});
test('rejects dimensions outside fixed supported size',()=>assert.throws(()=>validateProject({...base(),width:800})));
test('rejects invalid layer counts',()=>{assert.throws(()=>validateProject({...base(),layers:[]}));assert.throws(()=>validateProject({...base(),layers:Array(9).fill(base().layers[0])}));});
test('rejects duplicate IDs',()=>{const p=base();p.layers.push({...p.layers[0]});assert.throws(()=>validateProject(p));});
test('rejects remote and executable image references',()=>{for(const image of ['https://example.com/a.png','data:image/svg+xml;base64,AAAA','javascript:alert(1)','data:image/png;base64,AAA!']){const p=base();p.layers[0].image=image;assert.throws(()=>validateProject(p));}});
test('validates opacity, visibility and blend values',()=>{for(const patch of [{opacity:-1},{opacity:1.01},{opacity:NaN},{visible:1},{blend:'copy'}]){const p=base();Object.assign(p.layers[0],patch);assert.throws(()=>validateProject(p));}});
test('chooses a valid fallback active layer and limits names',()=>{const p=base();p.active='missing';p.name='x'.repeat(200);const result=validateProject(p);assert.equal(result.active,'layer-1');assert.equal(result.name.length,80);});
test('history supports undo and redo',()=>{const h=new History();h.record('one');h.record('two');assert.equal(h.undo('three'),'two');assert.equal(h.undo('two'),'one');assert.equal(h.undo('one'),null);assert.equal(h.redo('one'),'two');assert.equal(h.redo('two'),'three');});
test('new edits clear the redo branch',()=>{const h=new History();h.record(1);h.undo(2);h.record(3);assert.equal(h.redo(4),null);});
test('history keeps its specified limit and can be cleared',()=>{const h=new History(2);[1,2,3].forEach(x=>h.record(x));assert.deepEqual(h.past,[2,3]);h.clear();assert.equal(h.undo(4),null);});
test('mouse and disabled pressure preserve brush diameter',()=>{assert.equal(pressureSize(40,0,true,'mouse'),40);assert.equal(pressureSize(40,.1,false,'pen'),40);});
test('pen pressure scales within safe bounds',()=>{assert.equal(pressureSize(40,0,true,'pen'),8);assert.equal(pressureSize(40,1,true,'pen'),40);assert.equal(pressureSize(40,20,true,'pen'),40);assert.equal(pressureSize(40,NaN,true,'pen'),24.000000000000004);});
test('interpolation reaches final coordinates and pressure',()=>{const points=interpolate({x:0,y:0,pressure:0},{x:100,y:0,pressure:1},5);assert.equal(points.length,20);assert.deepEqual(points.at(-1),{x:100,y:0,pressure:1});});
test('zero-length strokes remain valid',()=>assert.equal(interpolate({x:2,y:2,pressure:.5},{x:2,y:2,pressure:.5},0).length,1));
test('filenames and names are bounded and safe',()=>{assert.equal(safeName('  '),'Untitled study');assert.equal(safeFilename('../../My art?!'),'my-art');assert.equal(safeFilename('💚'),'mosslight');assert.equal(clamp(50,0,10),10);});
test('five distinct presets and two twelve-color palettes',()=>{assert.equal(new Set(PRESETS.map(x=>x.id)).size,5);Object.values(PALETTES).forEach(colors=>{assert.equal(colors.length,12);colors.forEach(c=>assert.match(c,/^#[0-9a-f]{6}$/));});});

test('legacy empty layer names receive predictable labels without changing the source',()=>{
 const original=base();original.layers[0].name='';
 const restored=validateProject(original);
 assert.equal(restored.layers[0].name,'Layer 1');
 assert.equal(original.layers[0].name,'');
 assert.equal(safeName(null),'Untitled study');
});
