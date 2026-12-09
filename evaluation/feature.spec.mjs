import {test,expect} from '@playwright/test';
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
