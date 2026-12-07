import {expect,test} from '@playwright/test';

test('landing is free; native studio entry starts one server-signed absolute trial shared by reload and tabs',async({page,context})=>{
 let calls=0;page.on('request',request=>{if(request.url().endsWith('/api/account'))calls++;});
 await page.goto('/');await expect(page.locator('.hb-open-studio')).toBeVisible();expect(calls).toBe(0);
 await page.locator('.hb-open-studio').click();await expect(page.locator('#product-trial-clock')).toHaveText(/^Trial [0-4]:\d{2}$/);
 const lease=()=>page.evaluate(()=>fetch('/api/account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({step:'guest'})}).then(r=>r.json()).then(r=>r.remainingMs));
 const first=await lease();expect(first).toBeGreaterThan(0);expect(first).toBeLessThanOrEqual(240000);
 await page.reload();await expect.poll(()=>page.locator('#root').evaluate(e=>(e as HTMLElement).inert)).toBe(false);expect(await lease()).toBeLessThanOrEqual(first);
 const other=await context.newPage();await other.goto('#studio');await expect.poll(()=>other.locator('#root').evaluate(e=>(e as HTMLElement).inert)).toBe(false);expect(await lease()).toBeLessThanOrEqual(first);await other.close();
});

test('expiry locks the native workspace and synthetic verified sign-in unlocks the unchanged unsaved retelling',async({page})=>{
 await page.clock.install();await page.goto('#/study/JHN/3?verse=16&edition=eng-web');
 await page.getByRole('button',{name:'Memorization',exact:true}).click();await page.getByRole('button',{name:'Add to memorization',exact:true}).click();await page.getByRole('button',{name:'Write a retelling',exact:true}).click();
 const draft=page.getByRole('textbox',{name:'My retelling',exact:true});const text='My original unsaved study reflection stays on this device.';await draft.fill(text);
 await page.route('**/api/account',async route=>{const step=route.request().postDataJSON().step;if(step==='begin'||step==='verify')await route.fulfill({json:step==='begin'?{step:'verify'}:{step:'signed-in',remainingMs:28800000}});else await route.continue();});
 await page.clock.fastForward(240001);await expect.poll(()=>page.locator('#root').evaluate(e=>(e as HTMLElement).inert)).toBe(true);await expect(draft).toHaveValue(text);
 const account=page.locator('dialog.product-account[open]');await account.getByLabel('Email',{exact:true}).fill('fictional@example.invalid');await account.getByLabel('Password',{exact:true}).fill('Fictional password123');await account.getByRole('button',{name:'Send email code',exact:true}).click();await account.getByLabel('Email code',{exact:true}).fill('123456');await account.getByRole('button',{name:'Verify email code',exact:true}).click();
 await expect.poll(()=>page.locator('#root').evaluate(e=>(e as HTMLElement).inert)).toBe(false);await expect(draft).toHaveValue(text);await expect(account).toHaveCount(0);
});

test('a delayed signed session with its remaining lifetime consumed stays locked',async({page})=>{
 await page.route('**/api/account',async route=>{await new Promise(resolve=>setTimeout(resolve,30));await route.fulfill({json:{step:'signed-in',remainingMs:1}});});
 await page.goto('#studio');await expect(page.locator('dialog.product-account[open]')).toBeVisible();await expect.poll(()=>page.locator('#root').evaluate(e=>(e as HTMLElement).inert)).toBe(true);await expect(page.locator('#product-trial-clock')).toHaveText('Sign in to continue');
});
