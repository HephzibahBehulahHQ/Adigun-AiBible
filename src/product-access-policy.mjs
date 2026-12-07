import {parseRoute} from './routing.ts';
// Route parsing is shared with the real app; unknown public anchors stay landing.
export function isProductWorkspace(hash){return !['home','support'].includes(parseRoute(String(hash||'')).view);}
export function remainingLease(expiresAt,now=Date.now()){return Number.isSafeInteger(expiresAt)?Math.max(0,expiresAt-now):0;}
