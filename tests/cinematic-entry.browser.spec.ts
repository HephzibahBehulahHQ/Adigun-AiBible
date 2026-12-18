import {expect,test} from '@playwright/test';

test('clean cinema plays real related footage and opens the original native sample without a trial',async({page})=>{
 let accounts=0;page.on('request',request=>{if(request.url().endsWith('/api/account'))accounts++;});
 await page.goto('/');await expect(page.locator('.aic-screen')).toBeVisible();
 await page.waitForFunction(()=>{const v=document.querySelector<HTMLVideoElement>('.aic-background');return v&&!v.paused&&v.videoWidth===1920&&v.currentTime>.1;});
 await expect(page.locator('.aic-header nav a')).toHaveCount(5);
 for(const [width,height]of [[1440,900],[320,568],[568,320]]){
  await page.setViewportSize({width,height});
  const bad=await page.locator('.aic-header a,.aic-enter,.aic-dock button,.aic-footer a,.aic-footer button').evaluateAll(elements=>elements.filter(element=>{const r=element.getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5||!element.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}).map(element=>element.getAttribute('aria-label')));
  expect(bad).toEqual([]);
 }
 await page.getByRole('button',{name:'Native source preview',exact:true}).click();
 await expect(page.locator('.daily-card .passage-preview p')).not.toContainText('Opening passage');
 const original=await page.locator('.daily-card .reference-label').innerText();
 await page.getByRole('button',{name:'Next passage →',exact:true}).click();await expect(page.locator('.daily-card .reference-label')).not.toHaveText(original);expect(accounts).toBe(0);
 await page.getByRole('button',{name:'Return to cinema',exact:true}).click();await expect(page.locator('.aic-screen')).toBeVisible();
});

test('settings share native languages/themes and every new panel closes with one Escape including populated search',async({page})=>{
 await page.goto('/');
 for(const locale of ['en','de','yo','pcm']){
  await page.locator('.aic-dock button').nth(2).click();await page.locator('.aic-dialog select').nth(0).selectOption(locale);
  await expect(page.locator('html')).toHaveAttribute('lang',locale);await page.keyboard.press('Escape');await expect(page.locator('.aic-dialog')).not.toBeVisible();
 }
 await page.locator('.aic-dock button').nth(2).click();await page.locator('.aic-dialog select').nth(0).selectOption('en');await page.locator('.aic-dialog select').nth(1).selectOption('light');await expect(page.locator('html')).toHaveAttribute('data-theme','light');await page.keyboard.press('Escape');
 for(const index of [1,2,4,5])for(const close of ['escape','x','backdrop']){
  await page.locator('.aic-dock button').nth(index).click();await expect(page.locator('.aic-dialog')).toBeVisible();await page.locator('#aic-panel-title').click();await expect(page.locator('.aic-dialog')).toBeVisible();
  if(index===4)await page.locator('.aic-dialog input').fill('concordance');
  if(close==='escape')await page.keyboard.press('Escape');else if(close==='x')await page.getByRole('button',{name:'Close',exact:true}).click();else await page.mouse.click(2,200);
  await expect(page.locator('.aic-dialog')).not.toBeVisible();await expect(page.locator('.aic-dock button').nth(index)).toBeFocused();
 }
 await page.getByRole('button',{name:'Find a study tool',exact:true}).click();await page.locator('.aic-dialog input').fill('Greek');await expect(page.locator('.aic-results a')).toHaveCount(1);await expect(page.locator('.aic-results a')).toHaveAttribute('href','#/greek-study');
});

test('reduced motion starts paused and explicit play works without changing source or account policy',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');await expect(page.locator('.aic-screen')).toBeVisible();expect(await page.locator('.aic-background').evaluate((v:HTMLVideoElement)=>v.paused)).toBe(true);
 await page.getByRole('button',{name:'Pause or play background',exact:true}).click();await page.waitForFunction(()=>document.querySelector<HTMLVideoElement>('.aic-background')!.currentTime>.1);
});


test('cinema delegates to native entry and tool navigation with the current edition and full passage range',async({page})=>{
 await page.goto('#/home/JHN/3?verse=16&end=18&edition=eng-bsb');await expect(page.locator('.aic-screen')).toBeVisible();
 await page.evaluate(()=>dispatchEvent(new CustomEvent('adigunaibible:cinema-navigate',{detail:{view:'read',session:'invalid-ui-request'}})));
 await expect(page).toHaveURL(/#\/home\/JHN\/3\?verse=16&end=18&edition=eng-bsb$/);
 await page.locator('.aic-enter').click();await expect(page).toHaveURL(/#\/read\/JHN\/3\?verse=16&end=18&edition=eng-bsb$/);await expect(page.locator('#verse-16 > p')).toBeVisible();
 await page.locator('.hb-open-studio').click();await expect(page.locator('.aic-screen')).toBeVisible();
 await page.getByRole('button',{name:'Find a study tool',exact:true}).click();await page.locator('.aic-dialog input').fill('Greek');await page.locator('.aic-results a').click();
 await expect(page).toHaveURL(/#\/greek-study\/JHN\/3\?verse=16&end=18&edition=eng-bsb$/);
});

test('live motion preference pauses playback and manual pause survives scene, native overview and reload',async({page},testInfo)=>{
 async function realPreference(reducedMotion:'reduce'|'no-preference'){await page.emulateMedia({reducedMotion});try{await expect.poll(()=>page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(reducedMotion==='reduce');}catch(error){await testInfo.attach('native-motion-preference',{body:JSON.stringify(await page.evaluate(()=>({freshMatches:matchMedia('(prefers-reduced-motion: reduce)').matches,paused:document.querySelector<HTMLVideoElement>('.aic-background')?.paused,aria:document.querySelector('.aic-dock button[aria-pressed]')?.getAttribute('aria-pressed'),visibility:document.visibilityState}))),contentType:'application/json'});throw error;}}
 try{
 await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/');
 const background=page.locator('.aic-background');const toggle=page.getByRole('button',{name:'Pause or play background',exact:true});
 await expect(toggle).toHaveAttribute('aria-pressed','true');
 await realPreference('reduce');await expect(toggle).toHaveAttribute('aria-pressed','false');await expect.poll(()=>background.evaluate((v:HTMLVideoElement)=>v.paused)).toBe(true);
 await toggle.click();await expect(toggle).toHaveAttribute('aria-pressed','true');
 const optedInTime=await background.evaluate((v:HTMLVideoElement)=>v.currentTime);await expect.poll(()=>background.evaluate((v:HTMLVideoElement)=>v.currentTime)).toBeGreaterThan(optedInTime+1.1);await expect(toggle).toHaveAttribute('aria-pressed','true');await expect.poll(()=>background.evaluate((v:HTMLVideoElement)=>v.paused)).toBe(false);
 await realPreference('no-preference');await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));await realPreference('reduce');await expect(toggle).toHaveAttribute('aria-pressed','false');
 await realPreference('no-preference');await expect(toggle).toHaveAttribute('aria-pressed','false');
 await toggle.click();await toggle.click();
 await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator('.aic-dialog').getByRole('combobox').nth(2).selectOption('native');await page.getByRole('button',{name:'Close',exact:true}).click();
 await expect.poll(()=>background.evaluate((v:HTMLVideoElement)=>v.paused)).toBe(true);
 await page.getByRole('button',{name:'Native source preview',exact:true}).click();await page.locator('.aic-native-return').click();await expect(toggle).toHaveAttribute('aria-pressed','false');
 await page.reload();await expect(toggle).toHaveAttribute('aria-pressed','false');await expect.poll(()=>background.evaluate((v:HTMLVideoElement)=>v.paused)).toBe(true);
 }catch(error){await testInfo.attach('native-motion-failure',{body:JSON.stringify(await page.evaluate(()=>({freshMatches:matchMedia('(prefers-reduced-motion: reduce)').matches,paused:document.querySelector<HTMLVideoElement>('.aic-background')?.paused,aria:document.querySelector('.aic-dock button[aria-pressed]')?.getAttribute('aria-pressed'),visibility:document.visibilityState}))),contentType:'application/json'});throw error;}
});
