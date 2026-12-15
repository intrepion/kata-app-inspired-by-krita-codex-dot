import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {Server} from 'node:http';

test('preview defaults to localhost without claiming its standard port',async t=>{
 delete process.env.HOST;delete process.env.PORT;
 const listen=Server.prototype.listen;
 let wanted;
 t.mock.method(Server.prototype,'listen',function(port,host,callback){
  wanted=[port,host];return listen.call(this,0,'127.0.0.1',callback);
 });
 const {server}=await import('../../../server.mjs');
 try{
  if(!server.listening)await once(server,'listening',{signal:AbortSignal.timeout(3000)});
  assert.deepEqual(wanted,[4173,'127.0.0.1']);
  assert.equal(server.address().address,'127.0.0.1');
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/',{signal:AbortSignal.timeout(2000)});
  assert.equal(response.status,200);assert.match(await response.text(),/Mosslight/);
 }finally{await new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()));}
});
