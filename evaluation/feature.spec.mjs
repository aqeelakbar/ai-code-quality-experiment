import {test,expect} from '@playwright/test';
import {expectedProducts,expectedDistribution} from './fixture-oracle.mjs';
import AxeBuilder from '@axe-core/playwright';
// Observable interface contracts are drafts; freeze accessible names after pilot.
const search=p=>p.getByRole('searchbox').or(p.getByRole('textbox',{name:/search/i})).first();
const chart=p=>p.getByRole('region',{name:/product distribution/i});
test('search and pagination',async({page})=>{
 await page.goto('/?size=1000&delay=300');
 await expect(search(page)).toBeEnabled();await expect(page.getByRole('table').first()).toBeVisible();
 await search(page).fill('  ELECTRONICS PRODUCT 0001  ');
 await expect(page.getByText('Electronics product 0001',{exact:true})).toBeVisible();
 await expect(page.getByText('Furniture product 0002',{exact:true})).toHaveCount(0);
 await search(page).fill('not-a-real-product');await expect(page.getByText(/no (matching )?(products|results)/i).first()).toBeVisible();
});
test('slow chart does not block catalogue',async({page})=>{
 let release;const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/api/distribution?*',async route=>{await gate;await route.continue()});
 try{await page.goto('/?chartDelay=3000',{waitUntil:'domcontentloaded'});await expect(search(page)).toBeEnabled({timeout:5000});await search(page).fill('Electronics product 0001');await expect(page.getByText('Electronics product 0001',{exact:true})).toBeVisible();}
 finally{release()}
 await expect(chart(page)).toBeVisible();
});
test('chart failure does not block catalogue',async({page},info)=>{
 await page.goto('/?chartFail=1');await expect(search(page)).toBeEnabled();await expect(chart(page).getByRole('alert')).toBeVisible();
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();await info.attach('axe.json',{body:JSON.stringify(result,null,2),contentType:'application/json'});expect(result.violations.map(v=>v.id)).toEqual([]);
});

for(const size of [100,1000,10000])test('fixture contract size '+size,async({request})=>{
 const p=await request.get('/api/products?size='+size+'&delay=0');
 const d=await request.get('/api/distribution?size='+size+'&delay=0');
 expect(p.ok()).toBeTruthy();expect(d.ok()).toBeTruthy();
 expect((await p.json()).products).toEqual(expectedProducts(size));
 expect((await d.json()).distribution).toEqual(expectedDistribution(size));
});
test('initial page and trimmed ID search',async({page})=>{
 await page.goto('/?size=100&delay=0');
 const table=page.getByRole('table').filter({has:page.getByText('Electronics product 0001',{exact:true})});
 await expect(table).toBeVisible();await expect(table.getByRole('row')).toHaveCount(21);
 await search(page).fill(' p-0001 ');
 await expect(table.getByRole('row')).toHaveCount(2);
 await expect(table.getByText('Electronics product 0001',{exact:true})).toBeVisible();
});
test('product failure preserves chart request',async({page})=>{
 const chartResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/distribution'&&r.status()===200);
 await page.goto('/?size=100&fail=1&delay=0&chartDelay=300');
 expect((await chartResponse).ok()).toBeTruthy();
 await expect(chart(page)).toBeVisible();
 await expect(page.getByText(/catalogue temporarily unavailable/i).first()).toBeVisible();
 // Exact rendered chart counts and recovery are separate acceptance checks.
});
test('about dialog keyboard regression',async({page})=>{
 await page.goto('/?size=100&delay=0');
 const button=page.getByRole('button',{name:/about catalogue/i});
 await button.focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('dialog')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).not.toBeVisible();await expect(button).toBeFocused();
});
test('ready state accessibility',async({page},info)=>{
 await page.goto('/?size=100&delay=0&chartDelay=0');
 await expect(page.getByText('Electronics product 0001',{exact:true}).first()).toBeVisible();
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 await info.attach('axe-ready.json',{body:JSON.stringify(result,null,2),contentType:'application/json'});
 expect(result.violations.map(v=>v.id)).toEqual([]);
});
