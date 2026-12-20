import {accountCopy,accountText} from './account-copy.mjs';
import {installPrivateOwner,suspendPrivateOwner,privateOwnerVersion,privateOwnerRefreshAllowed,privateGuestHasDraft,acknowledgeGuestTransition,privateOwnerHasAccount,denyPrivateOwner,privateOwnerCurrent} from './private-owner.ts';
import "./product-account.css";
import {isProductWorkspace,remainingLease} from "./product-access-policy.mjs";

async function accountRequest(data,isCurrent) {
  const ticket=privateOwnerVersion();const response = await fetch("/api/account", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if(isCurrent?!isCurrent():ticket!==privateOwnerVersion())throw Error('account-changed');
  if (!response.ok) throw new Error(result.error);
  return result;
}

const errors = {
  "invalid-product-credentials": "Check your AiBible email and password.",
  "invalid-or-expired-email-code": "That code is incorrect or expired.",
  "email-code-request-required": "Request a new email code to continue.",
  "product-account-not-authorized": "Try signing in or resetting your AiBible password.",
  "wait-and-retry": "Too many requests. Retry when the service allows.",
};

export function mountProductAccount({ gateWorkspace }) {
  const workspace = document.querySelector("#root");

  const dialog = document.createElement("dialog");
  dialog.className = "product-account";
  dialog.setAttribute("aria-labelledby", "product-account-title");
  dialog.innerHTML = `
    <h2 id="product-account-title">AdigunAiBible account</h2>
    <form>
      <div data-credentials>
        <label>Action <select name="mode">
          <option value="sign-in">Sign in</option>
          <option value="register">Create account</option>
          <option value="reset-password">Reset password</option>
        </select></label>
        <label>Email <input name="email" type="email" autocomplete="email" required></label>
        <label data-password-label>Password <input name="password" type="password"
          autocomplete="current-password" minlength="12" maxlength="256" required></label>
      </div>
      <label data-code hidden>Email code <input name="code" inputmode="numeric"
        autocomplete="one-time-code" pattern="[0-9]{6,10}" disabled required></label>
      <button type="submit">Send email code</button>
      <button type="button" data-restart hidden>Start again</button>
    </form>
    <p role="status"></p>
    <div class="product-account-actions">
      <button type="button" data-guest>Start four-minute trial</button>
      <button type="button" data-close>Close</button>
      <button type="button" data-signout hidden>Sign out</button>
    </div>`;
  document.body.append(dialog);

  const originals=new WeakMap();const translate=()=>{const walk=document.createTreeWalker(dialog,NodeFilter.SHOW_TEXT);let node;while(node=walk.nextNode()){const raw=node.textContent,trim=raw.trim();let original=originals.get(node);if(!original){original=Object.keys(accountCopy).find(text=>text===trim||Object.values(accountCopy[text]).includes(trim));if(!original)continue;originals.set(node,original)}const next=accountText(original,document.documentElement.lang);if(trim!==next)node.textContent=raw.replace(trim,next)}};new MutationObserver(translate).observe(dialog,{childList:true,subtree:true,characterData:true});new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});translate();
  const notice=document.createElement('p');notice.textContent='Unverified older device drafts are preserved but not loaded. Guest work belongs to this page only.';dialog.append(notice);
  const find = (selector) => dialog.querySelector(selector);
  const form = find("form");
  const { email, password, code, mode } = form.elements;
  const submit = find('[type="submit"]');
  const message = find('[role="status"]');
  const guest = find("[data-guest]");
  const close = find("[data-close]");
  const signout = find("[data-signout]");
  const restart = find("[data-restart]");
  const profileButton=document.createElement('button');profileButton.type='button';profileButton.textContent='Profile & projects';profileButton.hidden=true;find('.product-account-actions').append(profileButton);
  profileButton.addEventListener('click',()=>{dialog.close();document.dispatchEvent(new Event('aibible:open-profile'))});
  document.addEventListener('aibible:private-suspended',()=>{profileButton.disabled=true});
  document.addEventListener('aibible:private-ready',()=>{profileButton.disabled=!privateOwnerHasAccount()});
  let timer;
  let trialAvailable = true;
  let signedIn = false;
  let verifying = false;
  let expiresAt = 0;
  let pendingAccess = null;
  let logoutPending=false;
  let authGeneration=0,authBusy=false;
  async function authenticationRequest(data){
    const attempt=++authGeneration;authBusy=true;
    try{return await accountRequest(data,()=>attempt===authGeneration)}finally{
      if(attempt===authGeneration){
        authBusy=false;
        // Resume only this page's guest work within its original lease, never an account cache.
        if(!privateOwnerCurrent()&&!privateOwnerHasAccount()&&privateOwnerRefreshAllowed()&&(!workspaceRoute()||remainingLease(expiresAt)>0))installPrivateOwner({step:'guest',remainingMs:remainingLease(expiresAt),localOnly:true});
      }
    }
  }
  // Offline display continuity only: this marker never authorises a server operation.
  const leaseKey = "adigunaibible.last-verified-ui-lease.v1";
  const workspaceRoute=()=>gateWorkspace&&isProductWorkspace(location.hash);
  function cacheLease(kind,deadline){try{localStorage.setItem(leaseKey,JSON.stringify({kind,expiresAt:deadline}));}catch{/* Storage denial must not extend a lease. */}}
  function displayClock(){const clock=document.querySelector('#product-trial-clock');if(clock){const ms=remainingLease(expiresAt);const text=workspaceRoute()&&!signedIn?(ms>0?'Trial '+Math.floor(Math.ceil(ms/1000)/60)+':'+String(Math.ceil(ms/1000)%60).padStart(2,'0'):'Sign in to continue'):'';if(clock.textContent!==text)clock.textContent=text;}}
  setInterval(displayClock,1000);
  new MutationObserver(displayClock).observe(workspace,{childList:true,subtree:true});

  function setVerification(active) {
    verifying = active;
    find("[data-credentials]").hidden = active;
    find("[data-code]").hidden = !active;
    email.disabled = active;
    password.disabled = active;
    mode.disabled = active;
    code.disabled = !active;
    password.value = "";
    code.value = "";
    restart.hidden = !active;
    submit.textContent = active ? "Verify email code" : "Send email code";
    if (active) code.focus();
  }

  function showAccount() {
    form.hidden = signedIn;profileButton.hidden=!signedIn;profileButton.disabled=!signedIn||!privateOwnerCurrent();
    signout.hidden = !signedIn&&!logoutPending;
    signout.textContent=logoutPending?'Retry sign out':'Sign out';
    guest.hidden = !trialAvailable || !workspace.inert;
    close.hidden = workspace.inert;
    if (!dialog.open) dialog.showModal();
  }

  function updateAccess(result, dismiss = true,explicit=false) {
    const suppliedRemaining=Number(result.remainingMs),remaining=Number.isFinite(suppliedRemaining)&&suppliedRemaining>0?suppliedRemaining:0;if(result.step==='signed-in'&&remaining<=0)result={...result,step:'guest',remainingMs:0};
    let accepted=false;try{accepted=installPrivateOwner(!workspaceRoute()&&!explicit?{step:'guest',remainingMs:0,localOnly:true}:result,explicit)}catch{}
    if(!accepted){signedIn=false;if(!verifying){email.value='';setVerification(false)}workspace.inert=true;message.textContent='Account changed. Sign in again to continue.';showAccount();return}
    clearTimeout(timer);
    signedIn = result.step === "signed-in" && remaining>0;
    if (typeof result.trialAvailable === "boolean") trialAvailable = result.trialAvailable;
    expiresAt = remaining>0 ? Date.now()+remaining : 0;
    cacheLease(signedIn?'signed-in':'guest',expiresAt);
    workspace.inert = workspaceRoute() && !signedIn && remaining <= 0;
    displayClock();
    if (workspace.inert) {
      showAccount();
      return;
    }
    if (dialog.open) {
      if (dismiss) dialog.close();
      else showAccount();
    }
    if (remaining > 0 && (signedIn || gateWorkspace)) {
      if (!signedIn) trialAvailable = false;
      timer = setTimeout(() => {
        message.textContent = signedIn
          ? "Your session ended. Sign in to continue."
          : "Your guest trial ended. Sign in to continue.";
        signedIn=false;expiresAt=0;suspendPrivateOwner();workspace.inert=workspaceRoute();displayClock();showAccount();
      }, remaining);
    }
  }

  async function run(button, operation) {
    button.disabled = true;
    try {
      await operation();
    } catch (error) {
      message.textContent = errors[error.message] || "Account service unavailable. Try again.";
    } finally {
      button.disabled = false;
    }
  }

  workspace.inert = workspaceRoute();
  mode.addEventListener("change", () => {
    password.autocomplete = mode.value === "sign-in" ? "current-password" : "new-password";
  });
  function refreshAccess(allowStart=false) {
    if(verifying||authBusy||logoutPending)return Promise.resolve();
    if(pendingAccess)return pendingAccess;
    const started=Date.now(),authStamp=authGeneration;suspendPrivateOwner();const ticket=privateOwnerVersion();
    const request=accountRequest({step:"guest",allowStart:allowStart&&workspaceRoute()}).then(result=>{
      if(ticket!==privateOwnerVersion()||authStamp!==authGeneration)return;
      // Subtract request time so network latency cannot lengthen a server lease.
      updateAccess({...result,remainingMs:Math.max(0,(Number(result.remainingMs)||0)-(Date.now()-started))},false);if(result.challengePending&&!signedIn){mode.value=result.mode;setVerification(true);message.textContent='Your existing email-code step is still open.';showAccount();}
    },()=>{
      if(ticket!==privateOwnerVersion()||authStamp!==authGeneration)return;
      const guestRemaining=!signedIn?remainingLease(expiresAt):0;if(guestRemaining>0){updateAccess({step:'guest',remainingMs:guestRemaining},false);return}
      installPrivateOwner({step:'guest',remainingMs:0,localOnly:true});signedIn=false;expiresAt=0;
      workspace.inert=workspaceRoute();
      message.textContent="Account service unavailable. Connect to verify access or sign in.";
      if(workspace.inert)showAccount();
    }).finally(()=>{if(pendingAccess===request)pendingAccess=null;if(authStamp===authGeneration&&ticket!==privateOwnerVersion()&&!document.hidden&&privateOwnerRefreshAllowed())queueMicrotask(()=>refreshAccess(false));});
    pendingAccess=request;return request;
  }
  function enterRoute(){
    if(!workspaceRoute()){workspace.inert=false;if(dialog.open&&!verifying)dialog.close();displayClock();return;}
    workspace.inert=!signedIn&&remainingLease(expiresAt)<=0;
    // Ordinary same-document navigation retains the verified current lease.
    // Foreground/BFCache/account changes still suspend and revalidate separately.
    if(privateOwnerCurrent()&&privateOwnerHasAccount()===signedIn&&remainingLease(expiresAt)>0){displayClock();return}
    void refreshAccess(true);
  }
  window.addEventListener('hashchange',enterRoute);
  window.addEventListener('pagehide',()=>{authGeneration++;authBusy=false;pendingAccess=null;setVerification(false);});
  window.addEventListener('pageshow',()=>{if(workspaceRoute())void refreshAccess(true);});
  window.addEventListener('focus',()=>{if(workspaceRoute())void refreshAccess(true);});
  window.addEventListener('online',()=>{if(workspaceRoute())void refreshAccess(true);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&workspaceRoute())void refreshAccess(true);});
  document.addEventListener("aibible:open-account", () => {
    message.textContent = "";
    showAccount();
    if (!verifying) void refreshAccess();
  });
  window.addEventListener('storage',event=>{if(event.key==='adigunaibible:active-owner'){authGeneration++;authBusy=false;email.value='';setVerification(false);}});
  document.addEventListener('aibible:owner-denied',()=>{authGeneration++;authBusy=false;clearTimeout(timer);signedIn=false;expiresAt=0;trialAvailable=false;logoutPending=true;workspace.inert=true;email.value='';setVerification(false);message.textContent='Signed out in this browser. Remote session revocation could not be confirmed.';showAccount();displayClock()});
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (workspace.inert) event.preventDefault();
  });
  restart.addEventListener("click", () => {
    authGeneration++;authBusy=false;setVerification(false);
    message.textContent = "";
    email.focus();
  });
  guest.addEventListener("click", () => run(guest, async () => {
    if(privateOwnerHasAccount()&&!confirm(accountText('Save or export guest work before changing accounts. Continue?',document.documentElement.lang)))return;
    const authStamp=authGeneration;const result = await accountRequest({ step: "guest", allowStart: true });
    if(authStamp!==authGeneration)return;
    trialAvailable = false;
    if (!result.remainingMs) message.textContent = "Your guest trial ended. Sign in to continue.";
    acknowledgeGuestTransition();updateAccess(result,true,result.step!=='signed-in');
  }));
  signout.addEventListener("click", () => run(signout, async () => {
    if(!confirm(accountText('Save or export any unfinished work before signing out. Continue and close this workspace?',document.documentElement.lang)))return;
    // Deny locally and notify peer tabs before any network can stall or fail.
    authGeneration++;authBusy=false;clearTimeout(timer);signedIn=false;expiresAt=0;trialAvailable=false;logoutPending=true;workspace.inert=true;
    email.value='';setVerification(false);denyPrivateOwner();showAccount();displayClock();
    message.textContent='Signed out in this browser. Remote session revocation could not be confirmed.';
    try{sessionStorage.setItem('adigunaibible.remote-signout-pending','1')}catch{}
    let result;try{result=await accountRequest({step:'sign-out'})}catch{return}
    if(result.remoteRevocationConfirmed===true){logoutPending=false;try{sessionStorage.removeItem('adigunaibible.remote-signout-pending')}catch{}acknowledgeGuestTransition();location.reload()}
    else showAccount();
  }));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void run(submit, async () => {
      if (!verifying) {
        if(privateGuestHasDraft()&&!confirm(accountText('Save or export guest work before changing accounts. Continue?',document.documentElement.lang)))return;
        await authenticationRequest({ step: "begin", mode: mode.value, email: email.value, password: password.value });
        setVerification(true);
        message.textContent = "Enter the code sent to your email.";
        return;
      }
      const result = await authenticationRequest({ step: "verify", code: code.value });
      setVerification(false);
      mode.value = "sign-in";
      mode.dispatchEvent(new Event("change"));
      if (result.step === "signed-in") {
        logoutPending=false;try{sessionStorage.removeItem('adigunaibible.remote-signout-pending')}catch{}
        acknowledgeGuestTransition();
        if(!workspaceRoute())location.hash='/read/GEN/1';
        message.textContent = "";
        updateAccess(result,true,true);
      } else {
        message.textContent = result.step === "registered"
          ? "Account verified. Sign in with your password and a new email code."
          : "Password updated. Sign in with your new password and email code.";
      }
    });
  });
  function showSignoutNotice(){try{if(sessionStorage.getItem('adigunaibible.remote-signout-pending')){logoutPending=true;message.textContent='Signed out in this browser. Remote session revocation could not be confirmed.';showAccount()}}catch{}}
  if(gateWorkspace&&workspaceRoute()){enterRoute();return refreshAccess(false).then(showSignoutNotice)}
  installPrivateOwner({step:'guest',remainingMs:0,localOnly:true});showSignoutNotice();return Promise.resolve();
}
