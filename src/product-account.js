import "./product-account.css";
import {isProductWorkspace,remainingLease} from "./product-access-policy.mjs";

async function accountRequest(data) {
  const response = await fetch("/api/account", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

const errors = {
  "invalid-product-credentials": "Check your AiBible email and password.",
  "invalid-or-expired-email-code": "That code is incorrect or expired.",
  "email-code-request-required": "Request a new email code to continue.",
  "product-account-not-authorized": "Try signing in or resetting your AiBible password.",
  "wait-and-retry": "Too many requests. Wait a minute and try again.",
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

  const find = (selector) => dialog.querySelector(selector);
  const form = find("form");
  const { email, password, code, mode } = form.elements;
  const submit = find('[type="submit"]');
  const message = find('[role="status"]');
  const guest = find("[data-guest]");
  const close = find("[data-close]");
  const signout = find("[data-signout]");
  const restart = find("[data-restart]");
  let timer;
  let trialAvailable = true;
  let signedIn = false;
  let verifying = false;
  let expiresAt = 0;
  let pendingAccess = null;
  // Offline display continuity only: this marker never authorises a server operation.
  const leaseKey = "adigunaibible.last-verified-ui-lease.v1";
  const workspaceRoute=()=>gateWorkspace&&isProductWorkspace(location.hash);
  function cacheLease(kind,deadline){try{localStorage.setItem(leaseKey,JSON.stringify({kind,expiresAt:deadline}));}catch{/* Storage denial must not extend a lease. */}}
  function cachedLease(){try{const value=JSON.parse(localStorage.getItem(leaseKey)||'null');return value&&['guest','signed-in'].includes(value.kind)&&remainingLease(value.expiresAt)>0?value:null;}catch{return null;}}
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
    form.hidden = signedIn;
    signout.hidden = !signedIn;
    guest.hidden = !trialAvailable || !workspace.inert;
    close.hidden = workspace.inert;
    if (!dialog.open) dialog.showModal();
  }

  function updateAccess(result, dismiss = true) {
    clearTimeout(timer);
    const suppliedRemaining=Number(result.remainingMs);
    const remaining=Number.isFinite(suppliedRemaining)&&suppliedRemaining>0?suppliedRemaining:0;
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
        updateAccess({ step: "guest", remainingMs: 0 }, false);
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
    if(pendingAccess)return pendingAccess;
    const started=Date.now();
    pendingAccess=accountRequest({step:"guest",allowStart:allowStart&&workspaceRoute()}).then(result=>{
      // Subtract request time so network latency cannot lengthen a server lease.
      updateAccess({...result,remainingMs:Math.max(0,(Number(result.remainingMs)||0)-(Date.now()-started))},false);
    },()=>{
      const saved=remainingLease(expiresAt)>0?{kind:signedIn?'signed-in':'guest',expiresAt}:cachedLease();
      if(saved){updateAccess({step:saved.kind,remainingMs:remainingLease(saved.expiresAt)},false);return;}
      workspace.inert=workspaceRoute();
      message.textContent="Account service unavailable. Connect to verify access or sign in.";
      if(workspace.inert)showAccount();
    }).finally(()=>{pendingAccess=null;});
    return pendingAccess;
  }
  function enterRoute(){
    if(!workspaceRoute()){workspace.inert=false;if(dialog.open&&!verifying)dialog.close();displayClock();return;}
    workspace.inert=!signedIn&&remainingLease(expiresAt)<=0;
    void refreshAccess(true);
  }
  window.addEventListener('hashchange',enterRoute);
  window.addEventListener('pageshow',()=>{if(workspaceRoute())void refreshAccess(true);});
  window.addEventListener('focus',()=>{if(workspaceRoute())void refreshAccess(true);});
  window.addEventListener('online',()=>{if(workspaceRoute())void refreshAccess(true);});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&workspaceRoute())void refreshAccess(true);});
  document.addEventListener("aibible:open-account", () => {
    message.textContent = "";
    showAccount();
    if (!verifying) void refreshAccess();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (workspace.inert) event.preventDefault();
  });
  restart.addEventListener("click", () => {
    setVerification(false);
    message.textContent = "";
    email.focus();
  });
  guest.addEventListener("click", () => run(guest, async () => {
    const result = await accountRequest({ step: "guest", allowStart: true });
    trialAvailable = false;
    if (!result.remainingMs) message.textContent = "Your guest trial ended. Sign in to continue.";
    updateAccess(result);
  }));
  signout.addEventListener("click", () => run(signout, async () => {
    await accountRequest({ step: "sign-out" });
    updateAccess(await accountRequest({ step: "guest" }));
  }));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void run(submit, async () => {
      if (!verifying) {
        await accountRequest({ step: "begin", mode: mode.value, email: email.value, password: password.value });
        setVerification(true);
        message.textContent = "Enter the code sent to your email.";
        return;
      }
      const result = await accountRequest({ step: "verify", code: code.value });
      setVerification(false);
      mode.value = "sign-in";
      mode.dispatchEvent(new Event("change"));
      if (result.step === "signed-in") {
        message.textContent = "";
        updateAccess(result);
      } else {
        message.textContent = result.step === "registered"
          ? "Account verified. Sign in with your password and a new email code."
          : "Password updated. Sign in with your new password and email code.";
      }
    });
  });
  if (gateWorkspace) enterRoute();
}
