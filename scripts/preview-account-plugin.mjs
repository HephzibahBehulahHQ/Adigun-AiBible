// Loopback preview adapter only. Uses the real account Worker for signed guest leases.
// These bindings are intentionally test-only; no production credential is loaded or emitted.
import accountWorker from '../cloudflare/account.mjs';
const bindings={SUPABASE_URL:'https://preview.invalid',SUPABASE_PUBLISHABLE_KEY:'preview-only',ACCOUNT_SECRET:'local-preview-key-not-valid-in-production',ACCOUNT_RPC_PROOF:'preview-only',ACCOUNT_LIMITER:{limit:async()=>({success:true})}};
export function previewAccountPlugin(){
 const install=server=>{server.middlewares.use(async(req,res,next)=>{
  if(req.url?.split('?')[0]!=='/api/account')return next();
  const host=req.headers.host||'';
  if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)){res.statusCode=403;return res.end('Loopback preview only');}
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>16384){res.statusCode=413;return res.end();}chunks.push(chunk);}
  const body=Buffer.concat(chunks).toString();
  let parsed;try{parsed=JSON.parse(body);}catch{res.statusCode=400;return res.end();}
  if(!['guest','sign-out'].includes(parsed?.step)){res.statusCode=503;res.setHeader('content-type','application/json');return res.end(JSON.stringify({error:'preview-email-delivery-disabled'}));}
  const headers=new Headers();for(const [name,value]of Object.entries(req.headers))if(value)headers.set(name,Array.isArray(value)?value.join(','):value);
  // HTTP loopback previews cannot set __Host Secure cookies in every browser engine.
  // Translate only the test transport's cookie name; signature/expiry code stays native.
  headers.set('cookie',(headers.get('cookie')||'').replaceAll('preview-adigunaibible-','__Host-adigunaibible-'));
  const response=await accountWorker.fetch(new Request('http://'+host+'/api/account',{method:req.method,headers,body:req.method==='POST'?body:undefined}),bindings);
  res.statusCode=response.status;for(const [name,value]of response.headers)if(name!=='set-cookie')res.setHeader(name,value);
  const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('set-cookie',cookies.map(cookie=>cookie.replaceAll('__Host-adigunaibible-','preview-adigunaibible-').replace(/; Secure/gi,'')));
  res.end(Buffer.from(await response.arrayBuffer()));
 });};
 return{name:'native-guest-preview-account',configureServer:install,configurePreviewServer:install,generateBundle(_options,bundle){for(const output of Object.values(bundle))if(output.type==='chunk'&&output.code.includes(bindings.ACCOUNT_SECRET))throw Error('Preview account adapter must not ship in a client bundle');}};
}
