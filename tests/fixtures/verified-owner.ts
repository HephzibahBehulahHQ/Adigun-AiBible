// Transport fixture for native feature persistence, not live authentication proof.
// Real password/OTP/provider/session behavior is tested separately by Worker/SQL tests.
import {test as base} from '@playwright/test';
export {expect}from'@playwright/test';export type{Page,BrowserContext,Route}from'@playwright/test';
export const verifiedOwnerID='11111111-1111-4111-8111-111111111111';
// Native persistence fixtures target this verified actor; unknown legacy tests stay separate.
export const verifiedOwnerDatabaseName=(base:string)=>'adigunaibible:'+verifiedOwnerID+':'+base;
export const test=base.extend({context:async({context},use)=>{await context.route('**/api/account',async route=>{const data=route.request().postDataJSON();if(data?.step==='guest')await route.fulfill({json:{step:'signed-in',userID:verifiedOwnerID,identityEpoch:'verified-feature-fixture-A',email:'a@example.test',remainingMs:3600000}});else await route.continue()});await use(context)}});
