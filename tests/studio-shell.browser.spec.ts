import {expect,test} from '@playwright/test';

async function expectBoundedWorkspace(page: import('@playwright/test').Page) {
  const geometry=await page.evaluate(()=>({body:document.body.scrollHeight,height:innerHeight,width:document.documentElement.scrollWidth,viewport:innerWidth}));
  expect(geometry.body).toBeLessThanOrEqual(geometry.height+1);
  expect(geometry.width).toBeLessThanOrEqual(geometry.viewport+1);
  const links=page.locator('.hb-product-masthead .hb-five-brands a');
  await expect(links).toHaveCount(5);
  for(const link of await links.all()) {
    await expect(link).toBeVisible();
    const rect=await link.boundingBox();
    expect(rect?.x).toBeGreaterThanOrEqual(0);
    expect((rect?.x||0)+(rect?.width||0)).toBeLessThanOrEqual(geometry.viewport+1);
  }
}

test('studio alias opens the actual reader in a bounded branded workspace',async({page})=>{
  await page.goto('#studio');
  await expect(page.locator('.reader-title h1')).toBeVisible();
  await expectBoundedWorkspace(page);
  await page.reload();
  await expect(page.locator('.reader-title h1')).toBeVisible();
  await expectBoundedWorkspace(page);
});

test('chapter navigation stays clickable beside the docked native assistant',async({page})=>{
  await page.goto('#/read/JHN/3?verse=16&edition=eng-web');
  await expect(page.locator('#verse-16 > p')).toBeVisible();
  await page.getByLabel('Bible version',{exact:true}).selectOption('eng-web');
  await page.getByRole('button',{name:'Next chapter',exact:true}).first().click();
  await expect(page.locator('.reader-title h1')).toHaveText('John 4');
  await page.getByRole('button',{name:'Previous chapter',exact:true}).first().click();
  await expect(page.locator('.reader-title h1')).toHaveText('John 3');
  await expect(page.locator('#hb-copilot-dock .bot-launcher')).toBeVisible();
  await page.getByRole('button',{name:'Open Adigun BOT',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Adigun BOT',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Close assistant',exact:true}).click();
  await expectBoundedWorkspace(page);
});

test('free overview keeps native source exploration and reference views bounded',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Native source preview',exact:true}).click();
  const reference=page.locator('.daily-card .reference-label');
  await expect(reference).toBeVisible();
  const original=await reference.innerText();
  await page.getByRole('button',{name:'Next passage →',exact:true}).click();
  await expect(reference).not.toHaveText(original);
  await expectBoundedWorkspace(page);
  await page.getByRole('button',{name:'Your study guide',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Make it your daily rhythm.',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Product film',exact:true}).click();
  await expect(page.locator('.home-films video')).toBeVisible();
  await expect(page.locator('.home-films video source')).toHaveAttribute('src',/adigun-aibible-source-study\.mp4$/);
  await page.getByRole('button',{name:'Read & explore',exact:true}).click();
  await page.locator('.hb-company-menu summary').click();
  await expect(page.getByRole('link',{name:'Contact',exact:true})).toBeVisible();
  await page.locator('.hb-company-menu summary').click();
  await expectBoundedWorkspace(page);
});


test('native offline-install warning reserves room for source overview controls',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await page.addInitScript(()=>{Object.defineProperty(navigator.serviceWorker,'register',{configurable:true,value:()=>Promise.reject(new Error('Intentional service-worker registration failure'))});});
  await page.goto('/');
  await page.getByRole('button',{name:'Native source preview',exact:true}).click();
  await expect(page.locator('.update-notice')).toContainText('Offline app installation failed.');
  await expect(page.locator('.update-notice')).toBeVisible();
  await expectBoundedWorkspace(page);
  for(let step=0;step<2;step++){
    const footer=await page.locator('.footer').boundingBox();
    for(const control of [page.getByRole('button',{name:'Next passage →',exact:true}),page.locator('.daily-card').getByRole('button',{name:'Context',exact:true})]){
      const rect=await control.boundingBox();
      expect(rect).toBeTruthy();
      expect((rect?.y||0)+(rect?.height||0)).toBeLessThanOrEqual((footer?.y||0)+1);
    }
    const reference=page.locator('.daily-card .reference-label');
    const original=await reference.innerText();
    const originalSource=await page.locator('.passage-preview p').innerText();
    await page.getByRole('button',{name:'Next passage →',exact:true}).click();
    await expect(reference).not.toHaveText(original);
    await expect(page.locator('.passage-preview p')).not.toHaveText(originalSource);
    await expect(page.locator('.passage-preview p')).not.toContainText('Opening passage');
    const preview=await page.locator('.passage-preview').boundingBox();
    for(const piece of await page.locator('.passage-preview > *').all()){
      const rect=await piece.boundingBox();
      expect(rect).toBeTruthy();
      expect(rect?.y).toBeGreaterThanOrEqual((preview?.y||0)-1);
      expect((rect?.y||0)+(rect?.height||0)).toBeLessThanOrEqual((preview?.y||0)+(preview?.height||0)+1);
    }
  }
});
