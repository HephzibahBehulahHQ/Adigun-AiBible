import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {previewAccountPlugin} from '../scripts/preview-account-plugin.mjs';
test('loopback preview uses the native signed240s guest path without allowing expiry reset or email delivery',async()=>{
 let middleware;previewAccountPlugin().configurePreviewServer({middlewares:{use(fn){middleware=fn;}}});
 const server=http.createServer((req,res)=>{void middleware(req,res,()=>{res.statusCode=404;res.end();});});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const call=(body,cookie)=>fetch(origin+'/api/account',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)});
 try{
  const issuedAt=Date.now();mock.method(Date,'now',()=>issuedAt);
  const first=await call({step:'guest',allowStart:true});assert.equal(first.status,200);assert.equal((await first.json()).remainingMs,240000);
  const cookie=first.headers.get('set-cookie').split(';')[0];assert.match(cookie,/^preview-adigunaibible-trial=/);assert.match(first.headers.get('set-cookie'),/HttpOnly/);
  mock.restoreAll();mock.method(Date,'now',()=>issuedAt+1000);
  const second=await call({step:'guest',allowStart:true},cookie);assert.equal((await second.json()).remainingMs,239000);
  mock.restoreAll();mock.method(Date,'now',()=>issuedAt+240001);
  for(const body of [{step:'guest'},{step:'guest',allowStart:true}]){const expired=await call(body,cookie);assert.deepEqual(await expired.json(),{step:'guest',remainingMs:0,trialAvailable:false});}
  const mail=await call({step:'begin',email:'fictional@example.invalid'});assert.equal(mail.status,503);assert.equal((await mail.json()).error,'preview-email-delivery-disabled');
 }finally{mock.restoreAll();await new Promise(resolve=>server.close(resolve));}
});

test('preview fixture bindings are rejected if accidentally bundled into a client chunk',()=>{
 const plugin=previewAccountPlugin();assert.throws(()=>plugin.generateBundle({}, {unsafe:{type:'chunk',code:'local-preview-key-not-valid-in-production'}}),/must not ship/);assert.doesNotThrow(()=>plugin.generateBundle({}, {safe:{type:'chunk',code:'normal native reader'}}));
});
