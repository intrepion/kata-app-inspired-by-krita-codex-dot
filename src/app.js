import { WIDTH, HEIGHT, MAX_LAYERS, MAX_FILE_BYTES, PRESETS, PALETTES, clamp, safeName, safeFilename, validateProject, History } from './model.js';
import { createLayer, composite, stamp, stroke, serialize, hydrate } from './engine.js';
import { makeStudy, makeBlank } from './study.js';
const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
const painting = $('#painting'), ctx = painting.getContext('2d', { willReadFrequently: true }), viewport = $('#viewport'), wrap = $('#canvas-wrap');
let state = makeStudy(), history = new History(), dirty = false, busy = false, autosaveTimer, activePointer = null, spaceHeld = false, spaceUsed = false;
let tool = 'brush', preset = 'round', color = '#e9bf81', size = 24, flow = 100, zoom = 1, fitScale = 1, pan = { x: 0, y: 0 }, keyboard = { x: WIDTH / 2, y: HEIGHT / 2, pressure: .5 };
const activeLayer = () => state.layers.find(l => l.id === state.active);
const notify = (t) => { $('#status').textContent = t; };
const snapshot = () => serialize(state);
function record() { history.record(snapshot()); }
function changed(message) { dirty = true; render(); $('#save-state').textContent = 'Saving locally…'; clearTimeout(autosaveTimer); autosaveTimer = setTimeout(autosave, 600); if (message)
    notify(message); }
function autosave() { clearTimeout(autosaveTimer); try {
    localStorage.setItem('kata-mosslight-v1', JSON.stringify(snapshot()));
    $('#save-state').textContent = 'Saved in this browser';
}
catch {
    $('#save-state').textContent = 'Download to keep';
    notify('Local storage is full or unavailable. Save a project file to keep this painting.');
} }
function render() { composite(painting, state.layers); renderLayers(); $('#document-name').value = state.name; $('#undo').disabled = busy || !history.past.length; $('#redo').disabled = busy || !history.future.length; $('#active-label').textContent = activeLayer().name; $('#mirror-line').hidden = !$('#mirror').checked; $('.canvas-tag').firstChild.textContent = state.name.toUpperCase() + ' '; }
function renderLayers() {
    const list = $('#layers');
    list.replaceChildren();
    for (const layer of [...state.layers].reverse()) {
        const row = document.createElement('div');
        row.className = 'layer-row' + (layer.id === state.active ? ' active' : '');
        const vis = document.createElement('button');
        vis.className = 'visibility';
        vis.textContent = layer.visible ? '◉' : '○';
        vis.setAttribute('aria-label', `${layer.visible ? 'Hide' : 'Show'} ${layer.name}`);
        vis.setAttribute('aria-pressed', String(layer.visible));
        vis.onclick = () => { if (busy)
            return; record(); layer.visible = !layer.visible; changed(`${layer.name} ${layer.visible ? 'shown' : 'hidden'}.`); };
        const select = document.createElement('button');
        select.className = 'select-layer';
        select.setAttribute('aria-label', `Select ${layer.name}`);
        select.setAttribute('aria-pressed', String(layer.id === state.active));
        const thumb = document.createElement('canvas');
        thumb.width = 78;
        thumb.height = 58;
        thumb.getContext('2d').drawImage(layer.canvas, 0, 0, 78, 58);
        const text = document.createElement('span');
        text.className = 'layer-text';
        const name = document.createElement('b');
        name.textContent = layer.name;
        const detail = document.createElement('small');
        detail.textContent = `PAINT LAYER · ${Math.round(layer.opacity * 100)}%`;
        text.append(name, detail);
        select.append(thumb, text);
        select.onclick = () => { if (busy)
            return; state.active = layer.id; render(); };
        row.append(vis, select);
        list.append(row);
    }
    const l = activeLayer();
    $('#layer-name').value = l.name;
    $('#blend').value = l.blend;
    $('#layer-opacity').value = String(Math.round(l.opacity * 100));
    $('#layer-opacity-value').textContent = Math.round(l.opacity * 100) + '%';
    $('#layer-count').textContent = `${String(state.layers.length).padStart(2, '0')} / 08`;
    $('#add-layer').disabled = state.layers.length >= MAX_LAYERS;
    $('#duplicate-layer').disabled = state.layers.length >= MAX_LAYERS;
    $('#delete-layer').disabled = state.layers.length <= 1;
    const i = state.layers.indexOf(l);
    $('#move-up').disabled = i === state.layers.length - 1;
    $('#move-down').disabled = i === 0;
}
function selectTool(next) { tool = next; all('[data-tool]').forEach(b => { b.classList.toggle('selected', b.dataset.tool === tool); b.setAttribute('aria-pressed', String(b.dataset.tool === tool)); }); $('#current-tool').textContent = tool === 'brush' ? PRESETS.find(p => p.id === preset).name : { eraser: 'Round eraser', picker: 'Color sampler', hand: 'Pan canvas' }[tool]; painting.style.cursor = tool === 'hand' ? 'grab' : tool === 'picker' ? 'copy' : 'crosshair'; }
function choosePreset(id) { const p = PRESETS.find(p => p.id === id); preset = id; size = p.size; flow = p.opacity; $('#size').value = String(size); $('#flow').value = String(flow); updateSettings(); all('.preset').forEach(b => { b.classList.toggle('selected', b.dataset.preset === id); b.setAttribute('aria-pressed', String(b.dataset.preset === id)); }); selectTool('brush'); }
function renderPresets() { for (const p of PRESETS) {
    const b = document.createElement('button');
    b.className = 'preset';
    b.dataset.preset = p.id;
    b.setAttribute('aria-label', p.name);
    const c = document.createElement('canvas');
    c.width = 72;
    c.height = 60;
    const cctx = c.getContext('2d');
    const settings = { size: p.id === 'wash' ? 34 : 12, color: '#c1d9bb', opacity: p.id === 'wash' ? 100 : 85, preset: p.id, tool: 'brush', pressure: false };
    for (let i = 5; i < 65; i++)
        stamp(cctx, { x: i, y: 35 - Math.sin((i - 5) / 60 * Math.PI) * 15, pressure: .5 }, settings);
    const t = document.createElement('span'), title = document.createElement('b'), detail = document.createElement('small');
    title.textContent = p.name;
    detail.textContent = p.detail;
    t.append(title, detail);
    b.append(c, t);
    b.onclick = () => choosePreset(p.id);
    $('#presets').append(b);
} choosePreset('round'); }
function setColor(value) { if (!/^#[a-f0-9]{6}$/i.test(value)) {
    notify('Use a six-digit hex color, such as #E9BF81.');
    $('#hex').value = color.toUpperCase();
    return;
} color = value.toLowerCase(); $('#color').value = color; $('#hex').value = color.toUpperCase(); all('.swatch').forEach(s => s.classList.toggle('selected', s.dataset.color === color)); }
function renderPalette() { const colors = PALETTES[$('#palette').value]; $('#swatches').replaceChildren(); colors.forEach(c => { const b = document.createElement('button'); b.className = 'swatch'; b.style.background = c; b.dataset.color = c; b.setAttribute('aria-label', `Choose color ${c}`); b.title = c; b.onclick = () => setColor(c); $('#swatches').append(b); }); setColor(color); }
function updateSettings() { $('#size-value').textContent = size + ' px'; $('#flow-value').textContent = flow + '%'; }
function fit() { const r = viewport.getBoundingClientRect(); fitScale = Math.min((r.width - 64) / WIDTH, (r.height - 92) / HEIGHT); fitScale = Math.max(.08, fitScale); zoom = 1; pan = { x: 0, y: 0 }; updateView(); }
function updateView() { const scale = fitScale * zoom; wrap.style.width = `${WIDTH * scale}px`; wrap.style.height = `${HEIGHT * scale}px`; wrap.style.transform = `translate(${pan.x}px,${pan.y}px)`; $('#zoom-value').textContent = Math.round(scale * 100) + '%'; $('#zoom-out').disabled = zoom <= .5; $('#zoom-in').disabled = zoom >= 4; }
function point(e) { const r = painting.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * WIDTH, y: (e.clientY - r.top) / r.height * HEIGHT, pressure: e.pointerType === 'pen' && Number.isFinite(e.pressure) ? e.pressure : .5 }; }
function settings(e) { return { tool, preset: tool === 'eraser' ? 'round' : preset, color, size, opacity: flow, pressure: $('#pressure').checked, pointerType: e.pointerType || 'mouse', mirror: $('#mirror').checked }; }
function cursor(p) { const r = painting.getBoundingClientRect(), c = $('#brush-cursor'); c.style.display = ['brush', 'eraser'].includes(tool) ? 'block' : 'none'; c.style.left = (p.x / WIDTH * 100) + '%'; c.style.top = (p.y / HEIGHT * 100) + '%'; c.style.width = c.style.height = Math.max(3, size / WIDTH * r.width) + 'px'; }
function canPaint() { if (!activeLayer().visible) {
    notify('Show the selected layer before painting on it.');
    return false;
} return true; }
painting.addEventListener('pointerdown', e => {
    if (busy || activePointer || e.button !== 0)
        return;
    e.preventDefault();
    painting.focus({ preventScroll: true });
    painting.setPointerCapture(e.pointerId);
    if (tool === 'hand' || spaceHeld) {
        spaceUsed = true;
        activePointer = { id: e.pointerId, pan: true, x: e.clientX, y: e.clientY, start: { ...pan } };
        painting.style.cursor = 'grabbing';
        return;
    }
    const p = point(e);
    keyboard = p;
    if (tool === 'picker') {
        const pixel = ctx.getImageData(clamp(Math.floor(p.x), 0, WIDTH - 1), clamp(Math.floor(p.y), 0, HEIGHT - 1), 1, 1).data;
        if (pixel[3]) {
            setColor('#' + [...pixel].slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join(''));
            notify('Color sampled from the visible painting.');
        }
        else
            notify('That part of the canvas is transparent.');
        return;
    }
    if (!canPaint())
        return;
    record();
    const s = settings(e), target = activeLayer().canvas.getContext('2d');
    stamp(target, p, s);
    if (s.mirror)
        stamp(target, { ...p, x: WIDTH - p.x }, s);
    activePointer = { id: e.pointerId, last: p, settings: s, target };
    composite(painting, state.layers);
    cursor(p);
});
painting.addEventListener('pointermove', e => {
    const p = point(e);
    cursor(p);
    if (!activePointer || activePointer.id !== e.pointerId)
        return;
    e.preventDefault();
    if (activePointer.pan) {
        pan = { x: activePointer.start.x + e.clientX - activePointer.x, y: activePointer.start.y + e.clientY - activePointer.y };
        updateView();
        return;
    }
    const events = e.getCoalescedEvents?.() || [e];
    for (const ev of events.length ? events : [e]) {
        let next = point(ev);
        if ($('#smooth').checked)
            next = { ...next, x: activePointer.last.x + (next.x - activePointer.last.x) * .64, y: activePointer.last.y + (next.y - activePointer.last.y) * .64 };
        stroke(activePointer.target, activePointer.last, next, activePointer.settings);
        activePointer.last = next;
        keyboard = next;
    }
    composite(painting, state.layers);
});
function endPointer(e) { if (!activePointer || activePointer.id !== e.pointerId)
    return; const wasPan = activePointer.pan; activePointer = null; if (painting.hasPointerCapture(e.pointerId))
    painting.releasePointerCapture(e.pointerId); selectTool(tool); if (!wasPan)
    changed('A new mark, a little more yours.'); }
painting.addEventListener('pointerup', endPointer);
painting.addEventListener('pointercancel', endPointer);
painting.addEventListener('lostpointercapture', endPointer);
painting.addEventListener('pointerleave', () => { if (!activePointer)
    $('#brush-cursor').style.display = 'none'; });
all('[data-tool]').forEach(b => b.onclick = () => selectTool(b.dataset.tool));
$('#size').oninput = e => { size = +e.target.value; updateSettings(); };
$('#flow').oninput = e => { flow = +e.target.value; updateSettings(); };
$('#color').oninput = e => setColor(e.target.value);
$('#hex').onchange = e => setColor(e.target.value);
$('#palette').onchange = renderPalette;
$('#mirror').onchange = () => { $('#mirror-line').hidden = !$('#mirror').checked; };
$('#fit').onclick = fit;
$('#zoom-in').onclick = () => { zoom = clamp(zoom * 1.25, .5, 4); updateView(); };
$('#zoom-out').onclick = () => { zoom = clamp(zoom / 1.25, .5, 4); updateView(); };
new ResizeObserver(fit).observe(viewport);
async function applyHistory(direction) { if (busy || activePointer)
    return; const current = snapshot(), next = history[direction](current); if (!next)
    return; busy = true; render(); try {
    state = await hydrate(next);
    changed(direction === 'undo' ? 'Undid the last change.' : 'Redid the last change.');
}
catch {
    notify('Unable to restore this history step.');
}
finally {
    busy = false;
    render();
} }
$('#undo').onclick = () => applyHistory('undo');
$('#redo').onclick = () => applyHistory('redo');
function layerChange(action, message) { if (busy || activePointer)
    return; record(); action(); changed(message); }
$('#add-layer').onclick = () => { if (state.layers.length >= MAX_LAYERS)
    return; layerChange(() => { const l = createLayer(`Paint layer ${state.layers.length + 1}`); state.layers.splice(state.layers.indexOf(activeLayer()) + 1, 0, l); state.active = l.id; }, 'Added a fresh paint layer.'); };
$('#duplicate-layer').onclick = () => { if (state.layers.length >= MAX_LAYERS)
    return; layerChange(() => { const old = activeLayer(), l = createLayer(safeName(old.name + ' copy')); l.canvas.getContext('2d').drawImage(old.canvas, 0, 0); l.opacity = old.opacity; l.blend = old.blend; l.visible = old.visible; state.layers.splice(state.layers.indexOf(old) + 1, 0, l); state.active = l.id; }, 'Duplicated the selected layer.'); };
$('#delete-layer').onclick = () => { if (state.layers.length <= 1)
    return; layerChange(() => { const i = state.layers.indexOf(activeLayer()); state.layers.splice(i, 1); state.active = state.layers[Math.min(i, state.layers.length - 1)].id; }, 'Layer removed. Undo will bring it back.'); };
for (const [id, delta] of [['move-up', 1], ['move-down', -1]])
    $('#' + id).onclick = () => { const i = state.layers.indexOf(activeLayer()), j = i + delta; if (j < 0 || j >= state.layers.length)
        return; layerChange(() => { [state.layers[i], state.layers[j]] = [state.layers[j], state.layers[i]]; }, 'Layer order changed.'); };
$('#clear-layer').onclick = () => layerChange(() => activeLayer().canvas.getContext('2d').clearRect(0, 0, WIDTH, HEIGHT), 'Layer cleared. Undo will bring it back.');
$('#layer-opacity').oninput = e => { $('#layer-opacity-value').textContent = e.target.value + '%'; };
$('#layer-opacity').onchange = e => { const v = +e.target.value; layerChange(() => { activeLayer().opacity = v / 100; }, 'Layer opacity changed.'); };
$('#blend').onchange = e => { const v = e.target.value; layerChange(() => { activeLayer().blend = v; }, 'Layer blend mode changed.'); };
$('#layer-name').onchange = e => { const name = safeName(e.target.value); layerChange(() => { activeLayer().name = name; }, 'Layer renamed.'); };
$('#document-name').onchange = e => { const name = safeName(e.target.value); layerChange(() => { state.name = name; }, 'Painting renamed.'); };
function download(blob, name) { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
function saveProject() { if (busy || activePointer)
    return; download(new Blob([JSON.stringify(snapshot())], { type: 'application/json' }), safeFilename(state.name) + '.mosslight'); autosave(); dirty = false; notify('Editable project download prepared. Keep the file as your backup.'); }
$('#save').onclick = saveProject;
$('#export').onclick = () => { if (busy || activePointer)
    return; painting.toBlob(blob => { if (blob) {
    download(blob, safeFilename(state.name) + '.png');
    notify('PNG download prepared with the visible layers and transparency.');
}
else
    notify('PNG export failed. Try saving a project instead.'); }, 'image/png'); };
const mayReplace = () => !dirty || confirm('Replace this painting? Download a project first if you want to keep it. Local autosave will be replaced.');
function replaceDocument(next) { if (busy || !mayReplace())
    return; state = next; history.clear(); dirty = true; fit(); changed('Your fresh canvas is ready.'); $('#new-dialog').close(); }
$('#new').onclick = () => $('#new-dialog').showModal();
$('#blank-project').onclick = () => replaceDocument(makeBlank());
$('#study-project').onclick = () => replaceDocument(makeStudy());
$('#load-study').onclick = () => replaceDocument(makeStudy());
$('#help').onclick = () => $('#help-dialog').showModal();
$('#open').onclick = () => { if (!busy)
    $('#project-file').click(); };
$('#project-file').onchange = async (e) => { const file = e.target.files[0]; e.target.value = ''; if (!file)
    return; if (file.size > MAX_FILE_BYTES) {
    notify('Project is too large. The limit is 24 MB.');
    return;
} busy = true; render(); try {
    const data = validateProject(JSON.parse(await file.text())), next = await hydrate(data);
    if (!mayReplace())
        return;
    state = next;
    history.clear();
    dirty = false;
    fit();
    render();
    autosave();
    notify('Project opened. Its layers are ready to edit.');
}
catch (error) {
    notify('Could not open project: ' + error.message);
}
finally {
    busy = false;
    render();
} };
$('#import-image').onclick = () => { if (state.layers.length >= MAX_LAYERS) {
    notify('You have 8 layers. Remove one before importing.');
    return;
} if (!busy)
    $('#image-file').click(); };
$('#image-file').onchange = async (e) => { const file = e.target.files[0]; e.target.value = ''; if (!file)
    return; if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    notify('Choose a PNG, JPEG, or WebP image smaller than 12 MB.');
    return;
} if (state.layers.length >= MAX_LAYERS)
    return; busy = true; const url = URL.createObjectURL(file); try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (img.naturalWidth * img.naturalHeight > 24000000)
        throw Error('Image exceeds 24 megapixels.');
    const l = createLayer(safeName(file.name)), scale = Math.min(WIDTH / img.width, HEIGHT / img.height, 1);
    l.canvas.getContext('2d').drawImage(img, (WIDTH - img.width * scale) / 2, (HEIGHT - img.height * scale) / 2, img.width * scale, img.height * scale);
    record();
    state.layers.push(l);
    state.active = l.id;
    changed('Image imported as a centered paint layer.');
}
catch (error) {
    notify('Could not import image: ' + error.message);
}
finally {
    busy = false;
    URL.revokeObjectURL(url);
    render();
} };
window.addEventListener('keydown', e => {
    if ($('dialog[open]') || e.target.closest('input,select,textarea'))
        return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 's') {
        e.preventDefault();
        saveProject();
        return;
    }
    if (mod && k === 'z') {
        e.preventDefault();
        applyHistory(e.shiftKey ? 'redo' : 'undo');
        return;
    }
    if (mod && k === 'y') {
        e.preventDefault();
        applyHistory('redo');
        return;
    }
    if (mod || e.altKey || busy)
        return;
    if (e.code === 'Space' && !e.target.closest('button')) {
        e.preventDefault();
        spaceHeld = true;
        return;
    }
    if (e.target === painting && e.key.startsWith('Arrow')) {
        e.preventDefault();
        const d = e.shiftKey ? 30 : 6;
        keyboard.x = clamp(keyboard.x + (e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0), 0, WIDTH);
        keyboard.y = clamp(keyboard.y + (e.key === 'ArrowDown' ? d : e.key === 'ArrowUp' ? -d : 0), 0, HEIGHT);
        cursor(keyboard);
        return;
    }
    if (['b', 'e', 'i', 'h'].includes(k))
        selectTool({ b: 'brush', e: 'eraser', i: 'picker', h: 'hand' }[k]);
    if (k === 'f')
        fit();
    if (k === '[' || k === ']') {
        size = clamp(size + (k === '[' ? -4 : 4), 1, 180);
        $('#size').value = String(size);
        updateSettings();
    }
});
window.addEventListener('keyup', e => { if (e.code !== 'Space')
    return; if (spaceHeld && !spaceUsed && document.activeElement === painting && ['brush', 'eraser'].includes(tool) && canPaint() && !busy) {
    record();
    const s = settings({ pointerType: 'keyboard' });
    stamp(activeLayer().canvas.getContext('2d'), keyboard, s);
    if (s.mirror)
        stamp(activeLayer().canvas.getContext('2d'), { ...keyboard, x: WIDTH - keyboard.x }, s);
    changed('Placed a brush mark with the keyboard.');
    cursor(keyboard);
} spaceHeld = false; spaceUsed = false; });
window.addEventListener('blur', () => { spaceHeld = false; spaceUsed = false; });
window.addEventListener('beforeunload', e => { if (dirty) {
    e.preventDefault();
    e.returnValue = '';
} });
document.addEventListener('visibilitychange', () => { if (document.hidden && dirty)
    autosave(); });
renderPresets();
renderPalette();
render();
fit();
try {
    const saved = localStorage.getItem('kata-mosslight-v1');
    if (saved) {
        busy = true;
        state = await hydrate(validateProject(JSON.parse(saved)));
        dirty = true;
        render();
        $('#save-state').textContent = 'Restored from browser';
        notify('Welcome back. Your last local painting is restored.');
    }
}
catch {
    notify('Previous local save could not be restored. The starter study is ready.');
}
finally {
    busy = false;
    render();
}
