import assert from "node:assert/strict";
import { test, mock } from "node:test";
import worker,{activeProductAccess} from "../cloudflare/account.mjs";
import productWorker from "../cloudflare/index.mjs";

const origin = "https://preview.example.com";
const email = "reader@example.com";
const password = "A AiBible-only password";
const env = {
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "test-key",
  ACCOUNT_SECRET: "test-encryption-key",
  ACCOUNT_RPC_PROOF: "test-rpc-proof",
  ACCOUNT_LIMITER: { limit: async () => ({ success: true }) },
};

function post(data, cookie = "", from = origin) {
  return worker.fetch(
    new Request(origin + "/api/account", {
      method: "POST",
      headers: {
        Origin: from,
        Cookie: cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    }),
    env,
  );
}
const begin = (mode, value = password) =>
  post({ step: "begin", mode, email, password: value });
const verify = (cookie, code = "123456") =>
  post({ step: "verify", code }, cookie);
const cookieFrom = (response) =>
  response.headers.get("Set-Cookie").split(";")[0];

test("product registration and every sign-in require email OTP before releasing a session", async () => {
  let account;
  let sent = 0;
  const mocked = mock.method(globalThis, "fetch", async (url, init) => {
    if(url.pathname==='/auth/v1/user')return Response.json({id:'11111111-1111-4111-8111-111111111111',email,email_confirmed_at:'now',is_anonymous:false});
    if(url.pathname.endsWith('_has_verified_product_session')||url.pathname.endsWith('_revoke_product_session')){assert.equal(init.headers.Authorization,'Bearer auth-access');return Response.json(true)}
    const payload = JSON.parse(init.body);
    if (url.pathname === "/auth/v1/otp") {
      assert.equal(url.searchParams.get("redirect_to"), origin);
      assert.equal(payload.email, email);
      assert.equal(payload.create_user, !account);
      sent++;
      return Response.json({});
    }
    if (url.pathname === "/auth/v1/verify") {
      assert.equal(payload.email, email);
      if (payload.token !== "123456") return Response.json({}, { status: 403 });
      return Response.json({
        access_token: "auth-access",
        refresh_token: "auth-refresh",expires_in:3600,
        user: { id: "11111111-1111-4111-8111-111111111111", email, email_confirmed_at: "2026-11-22" },
      });
    }
    assert.equal(init.headers["Content-Profile"], "public");
    assert.equal(payload.worker_proof, env.ACCOUNT_RPC_PROOF);
    assert.match(payload.password_proof, /^[a-f0-9]{64}$/);
    if (url.pathname.endsWith("/adigunaibible_check_product_password")) {
      assert.equal(init.headers.Authorization, undefined);
      return Response.json(account === payload.password_proof);
    }
    assert.equal(init.headers.Authorization, "Bearer auth-access");
    if (url.pathname.endsWith("/adigunaibible_activate_product_account")) {
      account = payload.password_proof;
      return Response.json(true);
    }
    if (url.pathname.endsWith("/adigunaibible_reset_product_password")) {
      account = payload.password_proof;
      return Response.json(true);
    }
    assert.ok(url.pathname.endsWith("/adigunaibible_verify_product_session"));
    return Response.json(account === payload.password_proof);
  });
  try {
    assert.equal(
      (await post({ step: "begin" }, "", "https://another-product.example.com"))
        .status,
      403,
    );
    assert.equal((await begin("sign-in")).status, 401);
    assert.equal(sent, 0);
    assert.equal((await verify("")).status, 400);

    const crossOrigin = await post(
      { step: "begin", mode: "register", email, password },
      "",
      "https://other.example.com",
    );
    assert.equal(crossOrigin.status, 403);
    const registration = await begin("register");
    assert.deepEqual(await registration.json(), { step: "verify" });
    assert.match(
      registration.headers.get("Set-Cookie"),
      /Secure; HttpOnly; SameSite=Lax/,
    );
    assert.equal(account, undefined);
    const challenge = cookieFrom(registration);
    const tampered =
      challenge.slice(0, -1) + (challenge.endsWith("0") ? "1" : "0");
    assert.equal((await verify(tampered)).status, 400);
    assert.equal((await verify(challenge, "000000")).status, 401);
    const activated = await verify(challenge);
    assert.deepEqual(await activated.json(), { step: "registered" });
    assert.ok(account);

    assert.equal((await begin("sign-in", "An unrelated password")).status, 401);
    assert.equal(sent, 1);
    const login = await begin("sign-in");
    assert.deepEqual(await login.json(), { step: "verify" });
    assert.equal(sent, 2);
    const signedIn = await verify(cookieFrom(login));
    assert.equal(signedIn.headers.get("Cache-Control"), "private, no-store");
    assert.match(signedIn.headers.get("Set-Cookie"), /Max-Age=0/);
    const identity=await signedIn.json();assert.equal(identity.step,'signed-in');assert.equal(identity.userID,'11111111-1111-4111-8111-111111111111');assert.match(identity.identityEpoch,/^[a-f0-9-]{36}$/i);assert.ok(identity.remainingMs>0&&identity.remainingMs<=3600000);assert.equal(JSON.stringify(identity).includes('auth-access'),false);
    const sessionCookie = signedIn.headers.getSetCookie()[1].split(";")[0];
    assert.match(sessionCookie, /^__Host-adigunaibible-session=/);
    assert.equal((await (await post({ step: "guest" }, sessionCookie)).json()).step, "signed-in");
    const expiredTrial=cookieFrom(await post({step:'guest',allowStart:true}));
    const afterTrial=Date.now()+240001;
    const signedClock=mock.method(Date,'now',()=>afterTrial);
    try{const priority=await(await post({step:'guest',allowStart:true},sessionCookie+'; '+expiredTrial)).json();assert.equal(priority.step,'signed-in');assert.ok(priority.remainingMs>0);assert.equal((await activeProductAccess(new Request(origin,{headers:{Cookie:sessionCookie+'; '+expiredTrial}}),env)).kind,'session');}finally{signedClock.mock.restore();}

    assert.match((await post({ step: "sign-out" }, sessionCookie)).headers.get("Set-Cookie"),
      /^__Host-adigunaibible-session=;.*Max-Age=0/);
    const replacement = "New product password 222";
    const recovery = await begin("reset-password", replacement);
    assert.deepEqual(await recovery.json(), { step: "verify" });
    assert.equal((await verify(cookieFrom(recovery), "000000")).status, 401);
    assert.deepEqual(await (await verify(cookieFrom(recovery))).json(), {
      step: "password-reset",
    });
    assert.equal((await begin("sign-in")).status, 401);
    assert.equal((await begin("sign-in", replacement)).status, 200);
  } finally {
    mocked.mock.restore();
  }
});

test("guest cookies retain one immutable four-minute deadline without Supabase", async () => {
  let now = 1_800_000_000_000;
  const clock = mock.method(Date, "now", () => now);
  try {
    const opened = await post({ step: "guest", allowStart: true });
    assert.equal(opened.headers.get("Cache-Control"), "private, no-store");
    assert.match(
      opened.headers.get("Set-Cookie"),
      /^__Host-adigunaibible-trial=.*; Secure; HttpOnly; SameSite=Lax$/,
    );
    assert.deepEqual(await opened.json(), {
      step: "guest",
      remainingMs: 240000,
    });
    const saved = cookieFrom(opened);
    now += 239999;
    const resumed = await post({ step: "guest", allowStart: true }, saved);
    assert.deepEqual(await resumed.json(), { step: "guest", remainingMs: 1, trialAvailable: false });
    assert.equal(resumed.headers.get("Set-Cookie"), null);
    now++;
    assert.deepEqual(
      await (await post({ step: "guest", allowStart: true }, saved)).json(),
      { step: "guest", remainingMs: 0, trialAvailable: false },
    );
    assert.deepEqual(
      await (await post({ step: "guest", allowStart: false })).json(),
      { step: "guest", remainingMs: 0, trialAvailable: true },
    );
    assert.deepEqual(
      await (
        await post(
          { step: "guest", allowStart: true },
          "__Host-adigunaibible-trial=invalid",
        )
      ).json(),
      { step: "guest", remainingMs: 0, trialAvailable: false },
    );
  } finally {
    clock.mock.restore();
  }
});


test('private AI POST rejects anonymous and expired leases before invoking any AI model',async()=>{
 let now=1_800_000_000_000;const clock=mock.method(Date,'now',()=>now);let calls=0;
 try{
  const trial=cookieFrom(await post({step:'guest',allowStart:true}));
  const request=cookie=>new Request(origin+'/api/reader-translation',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:'{}'});
  const bindings={...env,AI:{run:async()=>{calls++;throw Error('must not call AI');}},TRANSLATION_LIMITER:{limit:async()=>({success:true})}};
  assert.equal((await productWorker.fetch(request(''),bindings,{})).status,401);
  assert.equal((await activeProductAccess(request(trial),env)).kind,'guest');now+=240000;
  assert.equal(await activeProductAccess(request(trial),env),null);
  assert.equal((await productWorker.fetch(request(trial),bindings,{})).status,401);assert.equal(calls,0);
 }finally{clock.mock.restore();}
});

async function storedSession(data,legacy=false){const bytes=new TextEncoder();const digest=await crypto.subtle.digest('SHA-256',bytes.encode('adigunaibible:challenge:'+env.ACCOUNT_SECRET));const key=await crypto.subtle.importKey('raw',digest,'AES-GCM',false,['encrypt']);const iv=crypto.getRandomValues(new Uint8Array(12));const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes.encode(JSON.stringify(data)));const hex=x=>[...new Uint8Array(x)].map(n=>n.toString(16).padStart(2,'0')).join('');const compact=x=>Buffer.from(x).toString('base64url');return'__Host-adigunaibible-session='+(legacy?hex(iv)+'.'+hex(cipher):'v2.'+compact(iv)+'.'+compact(cipher))}
test('session restore revalidates stable owner and provider binding without returning credentials',async()=>{const A='11111111-1111-4111-8111-111111111111';const saved=await storedSession({kind:'session',userID:A,accessToken:'private-provider-token',identityEpoch:'epoch-A',expiresAt:Date.now()+3600000});let owner=A,allowed=true,failed=false;const p=mock.method(globalThis,'fetch',async url=>url.pathname==='/auth/v1/user'?failed?new Response(null,{status:503}):Response.json({id:owner,email,email_confirmed_at:'now'}):Response.json(allowed));try{const current=await(await post({step:'guest',userID:'not-authority'},saved)).json();assert.equal(current.userID,A);assert.equal(current.identityEpoch,'epoch-A');assert.equal(JSON.stringify(current).includes('private-provider-token'),false);allowed=false;assert.equal((await(await post({step:'guest'},saved)).json()).step,'guest');allowed=true;owner='22222222-2222-4222-8222-222222222222';assert.equal((await(await post({step:'guest'},saved)).json()).step,'guest');failed=true;assert.equal((await post({step:'guest'},saved)).status,503)}finally{p.mock.restore()}});
test('false RPC result and ownerless legacy session never claim confirmed remote signout',async()=>{const old=await storedSession({kind:'session',expiresAt:Date.now()+3600000},true);const legacy=await post({step:'sign-out'},old);assert.equal((await legacy.json()).remoteRevocationConfirmed,false);const saved=await storedSession({kind:'session',userID:'11111111-1111-4111-8111-111111111111',accessToken:'token',identityEpoch:'A',expiresAt:Date.now()+3600000});const p=mock.method(globalThis,'fetch',async()=>Response.json(false));try{const result=await post({step:'sign-out'},saved);assert.equal((await result.json()).remoteRevocationConfirmed,false);assert.match(result.headers.get('Set-Cookie'),/Max-Age=0/)}finally{p.mock.restore()}});
test('oversized bodies cancel the stream before JSON/provider work',async()=>{let cancelled=false;const stream=new ReadableStream({start(controller){controller.enqueue(new Uint8Array(5000))},cancel(){cancelled=true}});const request=new Request(origin+'/api/account',{method:'POST',duplex:'half',headers:{Origin:origin,'Content-Type':'application/json'},body:stream});const result=await worker.fetch(request,env);assert.equal(result.status,413);assert.equal(cancelled,true)});
