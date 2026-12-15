import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export function mountEditor(stored=null){
  const byId=new Map(), toolButtons=[], downloads=[];
  let saved;
  let unavailable=false, replace=false, sampled=[0,0,0,0], exportBlob=null, hugeImage=false;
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
    click(){if(this.tag==='a') downloads.push(this.download);this.clicks=(this.clicks??0)+1;return this.onclick?.();}
    remove(){this.parent.children=this.parent.children.filter(el=>el!==this);}
    getBoundingClientRect(){return {width:1100,height:850,left:0,top:0};}
    showModal(){this.open=true;}
    close(){this.open=false;}
    closest(selectors){return selectors.split(',').includes(this.tag)?this:null;}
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
    document:{body:new Element('body'),createElement:tag=>new Element(tag),addEventListener(name,fn){keys[name]=fn;},
      querySelector:s=>s==='.canvas-tag'?canvasTag:s==='dialog[open]'?[...byId.values()].find(dialog=>dialog.open)??null:el(s.slice(1)),
      querySelectorAll:s=>({'[data-tool]':toolButtons,'.preset':el('presets').children,'.swatch':el('swatches').children})[s]},
    window:{addEventListener(name,fn){keys[name]=fn;}},
    confirm:()=>replace,
    ResizeObserver:class {observe(){}},
    localStorage:{getItem:()=>stored,setItem:(_key,value)=>{if(unavailable)throw Error('disabled');saved=JSON.parse(value);}},
    Image:class {async decode(){const {WIDTH,HEIGHT}=await import('../../../src/model.js');this.width=this.naturalWidth=hugeImage?6000:WIDTH;this.height=this.naturalHeight=hugeImage?6000:HEIGHT;}},
  });
  return {el,keys,downloads,saved:()=>saved,config(values){
    if('unavailable' in values)unavailable=values.unavailable;
    if('replace' in values)replace=values.replace;
    if('sampled' in values)sampled=values.sampled;
    if('exportBlob' in values)exportBlob=values.exportBlob;
    if('hugeImage' in values)hugeImage=values.hugeImage;
  }};
}
