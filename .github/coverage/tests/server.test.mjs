import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';

test('loopback preview serves exact app bytes, HEAD metadata, and normal errors', async () => {
  process.env.PORT='0';
  process.env.HOST='127.0.0.1';
  const {server}=await import('../../../server.mjs');
  if (!server.listening) await once(server,'listening');
  try {
    const origin='http://127.0.0.1:'+server.address().port;
    for (const [path,file,mime] of [
      ['/','index.html','text/html'], ['/styles.css','styles.css','text/css'],
      ['/src/app.js','src/app.js','text/javascript'],
    ]) {
      const normal=await fetch(origin+path);
      assert.equal(normal.status,200);
      assert.ok(normal.headers.get('content-type').startsWith(mime));
      assert.equal(normal.headers.get('x-content-type-options'),'nosniff');
      assert.deepEqual(Buffer.from(await normal.arrayBuffer()),await readFile(new URL('../../../'+file,import.meta.url)));
      const head=await fetch(origin+path,{method:'HEAD'});
      assert.equal(head.status,200);
      assert.equal(head.headers.get('content-type'),normal.headers.get('content-type'));
      assert.equal(await head.text(),'');
    }
    const license=await fetch(origin+'/LICENSE');
    assert.equal(license.status,200);assert.equal(license.headers.get('content-type'),'application/octet-stream');
    assert.match(await license.text(),/MIT License/);
    for(const target of ['/.private-fixture','/file%00','/file%5C']){
      const rejected=await fetch(origin+target);
      assert.equal(rejected.status,404);assert.equal(await rejected.text(),'Not found');
    }
    const missing=await fetch(origin+'/missing-artwork.png');
    assert.equal(missing.status,404);
    assert.equal(await missing.text(),'Not found');
    const post=await fetch(origin+'/',{method:'POST'});
    assert.equal(post.status,405);
    assert.equal(post.headers.get('allow'),'GET, HEAD');
  } finally { await new Promise((resolve,reject)=> server.close(e=>e?reject(e):resolve())); }
});
