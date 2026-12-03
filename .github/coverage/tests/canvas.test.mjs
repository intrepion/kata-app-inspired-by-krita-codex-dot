import test from 'node:test';
import assert from 'node:assert/strict';
import { composite, createLayer, hydrate, serialize, stamp, stroke } from '../../../src/engine.js';
import { makeBlank, makeStudy } from '../../../src/study.js';
import { WIDTH, HEIGHT } from '../../../src/model.js';

test('studio composes the starter study, paints mirrored strokes, and round-trips layers', async () => {
  const recordings = [];
  const factory = () => {
    const calls = [];
    const ctx = { globalAlpha: 1, globalCompositeOperation: 'source-over' };
    for (const k of ['clearRect','drawImage','save','restore','fillRect','beginPath','arc','fill','translate','rotate','moveTo','lineTo','closePath','bezierCurveTo','quadraticCurveTo','stroke','ellipse']) {
      ctx[k] = (...args) => calls.push([k, ...args, ctx.globalCompositeOperation]);
    }
    for (const k of ['createRadialGradient','createLinearGradient']) {
      ctx[k] = (...args) => {
        calls.push([k,...args]);
        return {addColorStop:(...s)=>calls.push(['stop',...s])};
      };
    }
    recordings.push(calls);
    return { getContext:()=>ctx, toDataURL:()=>'data:image/png;base64,YQ==' };
  };
  globalThis.document = {createElement: name => {assert.equal(name,'canvas');return factory();}};
  globalThis.Image=class {
    async decode() { this.naturalWidth=this.src.endsWith('YQ==')?WIDTH:1;this.naturalHeight=HEIGHT; }
  };
  const study = makeStudy();
  assert.equal(study.layers.length,4);
  assert.equal(study.active,study.layers.at(-1).id);
  assert.ok(recordings[0].filter(x=>x[0]==='fillRect').length>1000);
  const blank = makeBlank();
  const hidden = createLayer('Hidden');
  hidden.visible=false;
  const display=factory();
  composite(display,[...blank.layers,hidden]);
  assert.equal(recordings.at(-1).filter(x=>x[0]==='drawImage').length,2);
  const ctx = display.getContext('2d');
  assert.equal(ctx.globalAlpha,1);
  const brush={ size: 8, opacity: 85, pressure: false, tool:'brush', color:'#123456', preset:'round' };
  const q={x:18,y:21,pressure:.5};
  for(const preset of ['wash','chalk','pencil','flat','round']) stamp(ctx,q,{...brush,preset});
  stamp(ctx,q,{...brush,preset:'wash',tool:'eraser'});
  assert.ok(recordings.at(-1).some(([k,mode])=>k==='fill'&&mode==='destination-out'));
  stroke(ctx,q,{...q,x:22},{...brush,mirror:true});
  assert.ok(recordings.at(-1).some(([kind,x])=>kind==='arc'&&x===WIDTH-22));
  stroke(ctx,q,q,{...brush,preset:'wash'});
  const saved=serialize(blank);
  assert.deepEqual((await hydrate(saved)).layers.map(x=>x.name),blank.layers.map(x=>x.name));
  await assert.rejects(()=>hydrate({...saved,layers:[{...saved.layers[0],image:'data:image/png;base64,Yg=='}]}),/dimensions/);
});
