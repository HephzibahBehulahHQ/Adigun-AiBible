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
