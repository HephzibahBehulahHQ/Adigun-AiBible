// Public route policy only. Account privileges remain enforced by the account Worker.
export function isProductWorkspace(hash) {
 const path=String(hash||'').replace(/^#\/?/,'').split('?')[0];
 return !['','home','about'].includes(path);
}
export function remainingLease(expiresAt,now=Date.now()) {
 return Number.isSafeInteger(expiresAt)?Math.max(0,expiresAt-now):0;
}
