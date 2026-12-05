import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('editor preserves layer metadata across duplicate, reorder, undo and save', async t => {
  const byId=new Map(), toolButtons=[], downloads=[];
  let saved;
  let unavailable=false, replace=false, sampled=[0,0,0,0], exportBlob=null;
  const keys={};
  class Element {
    constructor(tag='div') {
      this.tag=tag; this.children=[]; this.attrs=new Map(); this.dataset={};
      this.style={}; this.listeners={}; this.classList={toggle:()=>{}};
    }
    get firstChild(){return this.children[0];}
    setAttribute(key,value){this.attrs.set(key,value);}
    append(...els){for(const el of els){el.parent=this;this.children.push(el);}}
    replaceChildren(...els){this.children=[];this.append(...els);}
    addEventListener(name,fn){this.listeners[name]=fn;}
    click(){if(this.tag==='a') downloads.push(this.download);return this.onclick?.();}
    remove(){this.parent.children=this.parent.children.filter(el=>el!==this);}
    getBoundingClientRect(){return {width:1100,height:850,left:0,top:0};}
    showModal(){this.open=true;}
    close(){this.open=false;}
    closest(){return null;}
    focus(){document.activeElement=this;}
    setPointerCapture(id){this.pointer=id;}
    hasPointerCapture(id){return this.pointer===id;}
    releasePointerCapture(){this.pointer=null;}
    getContext(){return this.ctx??=new Proxy({getImageData:()=>({data:sampled})}, {get:(obj,p)=>obj[p]??(p.startsWith('create')?()=>({addColorStop(){}}):()=>{})});}
    toBlob(fn){fn(exportBlob);}
    toDataURL(){return 'data:image/png;base64,YQ==';}
  }
  const html=readFileSync(new URL('../../../index.html',import.meta.url),'utf8');
  for(const [_,tag,attrs] of html.matchAll(/<([a-z][\w-]*)\b([^>]+)>/gi)){
    const id=/\bid="([^"]+)"/.exec(attrs)?.[1], tool=/\bdata-tool="([^"]+)"/.exec(attrs)?.[1];
    if(id){const el=new Element(tag);el.checked=/\bchecked\b/.test(attrs);byId.set(id,el);}
    if(tool){const el=new Element(tag);el.dataset.tool=tool;toolButtons.push(el);}
  }
  const el=id=>{assert.ok(byId.has(id),id);return byId.get(id);};
  const canvasTag=new Element();canvasTag.append({textContent:''});
  el('palette').value=/<select\b[^>]*\bid="palette"[^>]*>\s*<option(?:\s[^>]*)?>([^<]+)/.exec(html)?.[1];
  assert.ok(el('palette').value);
  Object.assign(globalThis,{
    document:{body:new Element('body'),createElement:tag=>new Element(tag),addEventListener(){},
      querySelector:s=>s==='.canvas-tag'?canvasTag:s==='dialog[open]'?null:el(s.slice(1)),
      querySelectorAll:s=>({'[data-tool]':toolButtons,'.preset':el('presets').children,'.swatch':el('swatches').children})[s]},
    window:{addEventListener(name,fn){keys[name]=fn;}},
    confirm:()=>replace,
    ResizeObserver:class {observe(){}},
    localStorage:{getItem:()=>null,setItem:(_key,value)=>{if(unavailable)throw Error('disabled');saved=JSON.parse(value);}},
    Image:class {async decode(){const {WIDTH,HEIGHT}=await import('../../../src/model.js');this.naturalWidth=WIDTH;this.naturalHeight=HEIGHT;}},
  });
  t.mock.timers.enable({apis:['setTimeout']});
  await import('../../../src/app.js');
  assert.equal(el('layer-count').textContent,'04 / 08');
  el('add-layer').click();
  const rename=el('layer-name');
  rename.value='Lantern';
  rename.onchange({target:rename});
  const opacity=el('layer-opacity');
  opacity.value='42';
  opacity.oninput({target:opacity});
  opacity.onchange({target:opacity});
  assert.equal(el('layer-opacity-value').textContent,'42%');
  el('duplicate-layer').click();
  assert.equal(el('active-label').textContent,'Lantern copy');
  assert.equal(el('layer-count').textContent,'06 / 08');
  el('move-down').click();
  assert.equal(el('active-label').textContent,'Lantern copy');
  await el('undo').click();
  await el('undo').click();
  assert.equal(el('layer-count').textContent,'05 / 08');
  assert.equal(el('active-label').textContent,'Lantern');
  await el('redo').click();
  assert.equal(el('active-label').textContent,'Lantern copy');
  const painting=el('painting');
  const key=(k,code=k)=>({key:k,code,target:painting,preventDefault(){}});
  const event=(x,y)=>({pointerId:1,pointerType:'pen',pressure:.8,button:0,clientX:x,clientY:y,preventDefault(){}});
  el('layers').children[0].children[0].click();
  painting.listeners.pointerdown(event(200,200));
  assert.match(el('status').textContent,/Show the selected layer/);
  el('layers').children[0].children[0].click();
  painting.listeners.pointerdown(event(200,200));
  painting.listeners.pointermove(event(240,240));
  painting.listeners.pointerup(event(240,240));
  assert.match(el('status').textContent,/A new mark/);
  keys.keydown(key('ArrowRight'));
  keys.keydown(key(' ','Space'));
  keys.keyup(key(' ','Space'));
  assert.match(el('status').textContent,/brush mark with the keyboard/);
  keys.keydown(key('h'));
  painting.listeners.pointerdown(event(200,200));
  painting.listeners.pointermove(event(235,230));
  painting.listeners.pointerup(event(235,230));
  assert.equal(el('canvas-wrap').style.transform,'translate(35px,30px)');
  keys.keydown(key('f'));
  assert.equal(el('canvas-wrap').style.transform,'translate(0px,0px)');
  el('save').click();
  assert.match(downloads.at(-1),/\.mosslight$/);
  assert.deepEqual(saved.layers.slice(-2).map(({name,opacity})=>[name,opacity]),[['Lantern',.42],['Lantern copy',.42]]);
  const savedFile=JSON.stringify(saved);
  el('new').click();
  assert.equal(el('new-dialog').open,true);
  el('blank-project').click();
  assert.equal(el('new-dialog').open,false);
  assert.equal(el('layer-count').textContent,'02 / 08');
  const input=el('project-file');
  async function open(file){
    input.files=file?[file]:[];
    await input.onchange({target:input});
  }
  await open({size:25*1024*1024});
  assert.match(el('status').textContent,/too large/);
  await open({size:5,text:async()=>'{bad'});
  assert.match(el('status').textContent,/Could not open project/);
  await open({size:savedFile.length,text:async()=>savedFile});
  assert.equal(el('layer-count').textContent,'02 / 08');
  replace=true;
  await open({size:savedFile.length,text:async()=>savedFile});
  assert.match(el('status').textContent,/Project opened/);
  assert.equal(el('active-label').textContent,'Lantern copy');
  assert.equal(el('layer-count').textContent,'06 / 08');
  const image=el('image-file');
  image.files=[new File(['not png'],'wrong.txt',{type:'text/plain'})];
  await image.onchange({target:image});
  assert.match(el('status').textContent,/Choose a PNG/);
  assert.equal(el('layer-count').textContent,'06 / 08');
  image.files=[new File(['fixture bytes'],'reference.png',{type:'image/png'})];
  await image.onchange({target:image});
  assert.match(el('status').textContent,/centered paint layer/);
  assert.equal(el('layer-count').textContent,'07 / 08');
  assert.equal(el('active-label').textContent,'reference.png');
  const palette=el('palette');
  palette.value='Dusk';
  palette.onchange();
  el('swatches').children[0].click();
  const hex=el('hex');
  assert.equal(hex.value,'#24273D');
  hex.value='invalid';
  hex.onchange({target:hex});
  assert.equal(hex.value,'#24273D');
  assert.match(el('status').textContent,/six-digit hex/);
  keys.keydown(key('i'));
  painting.listeners.pointerdown(event(200,200));
  assert.match(el('status').textContent,/transparent/);
  sampled=[18,52,86,255];
  painting.listeners.pointerdown(event(201,201));
  assert.equal(hex.value,'#123456');
  el('export').click();
  assert.match(el('status').textContent,/export failed/);
  exportBlob=new Blob(['png'],{type:'image/png'});
  el('export').click();
  assert.match(downloads.at(-1),/\.png$/);
  el('add-layer').click();
  assert.equal(el('layer-count').textContent,'08 / 08');
  assert.equal(el('add-layer').disabled,true);
  el('import-image').click();
  assert.match(el('status').textContent,/Remove one before importing/);
  el('duplicate-layer').click();
  assert.equal(el('layer-count').textContent,'08 / 08');
  el('delete-layer').click();
  assert.equal(el('layer-count').textContent,'07 / 08');


  const blend=el('blend');
  blend.value='multiply';
  blend.onchange({target:blend});
  el('save').click();
  assert.equal(saved.layers.at(-1).blend,'multiply');
  unavailable=true;
  el('save').click();
  assert.equal(el('save-state').textContent,'Download to keep');
  assert.match(downloads.at(-1),/\.mosslight$/);
  for(let i=0;i<12;i++)el('zoom-in').click();
  assert.equal(el('zoom-in').disabled,true);
  for(let i=0;i<20;i++)el('zoom-out').click();
  assert.equal(el('zoom-out').disabled,true);
  const panning=event(0,0);
  keys.keydown(key('h'));
  painting.listeners.pointerdown(panning);
  painting.listeners.pointermove({...panning,pointerId:999,clientX:40,clientY:40});
  assert.equal(el('canvas-wrap').style.transform,'translate(0px,0px)');
  painting.listeners.pointercancel(panning);
  assert.equal(painting.style.cursor,'grab');
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  keys.keydown({...key('z'),ctrlKey:true}); await flush();
  assert.notEqual(blend.value,'multiply');
  keys.keydown({...key('z'),ctrlKey:true,shiftKey:true}); await flush();
  assert.equal(blend.value,'multiply');
  keys.keydown({...key('z'),ctrlKey:true}); await flush();
  keys.keydown({...key('y'),ctrlKey:true}); await flush();
  assert.equal(blend.value,'multiply');
  const count=downloads.length;
  keys.keydown({...key('s'),metaKey:true});
  assert.equal(downloads.length,count+1);

  // Keyboard and pointer gestures must not save or mutate layers mid-stroke.
  keys.keydown(key('e'));
  const initialSize=Number(el('size').value);
  keys.keydown(key('['));
  assert.equal(Number(el('size').value),initialSize-4);
  keys.keydown(key(']'));
  assert.equal(Number(el('size').value),initialSize);
  const normalPointer=event(300,200);
  painting.listeners.pointerdown({...normalPointer,button:2,preventDefault(){assert.fail('secondary button began a stroke');}});
  painting.listeners.pointerdown({...normalPointer,pointerType:''});
  painting.listeners.pointerdown({...normalPointer,pointerId:2,preventDefault(){assert.fail('second pointer began a stroke');}});
  const downloadCount=downloads.length;
  const layerCount=el('layer-count').textContent;
  const selectedLayer=el('active-label').textContent;
  el('add-layer').click();
  el('save').click();
  el('export').click();
  await el('undo').click();
  assert.equal(downloads.length,downloadCount);
  assert.equal(el('layer-count').textContent,layerCount);
  assert.equal(el('active-label').textContent,selectedLayer);
  painting.listeners.pointerleave();
  assert.equal(el('brush-cursor').style.display,'block');
  painting.listeners.pointerup({...normalPointer,pointerId:2});
  painting.listeners.pointermove({...normalPointer,getCoalescedEvents:()=>[]});
  painting.listeners.lostpointercapture(normalPointer);
  assert.match(el('status').textContent,/A new mark/);
  painting.listeners.pointerleave();
  assert.equal(el('brush-cursor').style.display,'none');
  keys.keydown(key('ArrowLeft'));
  const left=parseFloat(el('brush-cursor').style.left);
  keys.keydown({...key('ArrowLeft'),shiftKey:true});
  const farLeft=parseFloat(el('brush-cursor').style.left);
  assert.ok(farLeft<left);
  keys.keydown(key('ArrowDown'));
  const below=parseFloat(el('brush-cursor').style.top);
  keys.keydown(key('ArrowUp'));
  assert.ok(parseFloat(el('brush-cursor').style.top)<below);

  // A dirty painting warns on navigation; saving clears the warning.
  let warnings=0;
  const leave={preventDefault(){warnings++;}};
  keys.beforeunload(leave);
  assert.equal(warnings,1);
  el('save').click();
  keys.beforeunload(leave);
  assert.equal(warnings,1);

});
