const {test,expect}=require('@playwright/test');
const {default:AxeBuilder}=require('@axe-core/playwright');
test('catalogue baseline and accessible dialog',async({page},info)=>{
 await page.goto('/?size=1000&delay=300');
 await expect(page.getByRole('heading',{name:'Product catalogue'})).toBeVisible();
 await expect(page.getByRole('table')).toBeVisible();
 await expect(page.getByRole('row')).toHaveCount(11);
 await expect(page.getByText('1000 products available. Preview of first 10.')).toBeVisible();
 const opener=page.getByRole('button',{name:'About catalogue'});
 await opener.click();await expect(page.getByRole('dialog')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).not.toBeVisible();await expect(opener).toBeFocused();
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 await info.attach('axe.json',{body:JSON.stringify(result,null,2),contentType:'application/json'});
 expect(result.violations.map(v=>v.id)).toEqual([]);
});
test('product failure and recovery',async({page})=>{
 await page.goto('/?fail=1&delay=0');await expect(page.getByRole('alert')).toBeVisible();
 await page.getByRole('button',{name:'Try again'}).click();await expect(page.getByRole('table')).toBeVisible();
});
test('independent fixture endpoints agree',async({request})=>{
 const [products,chart]=await Promise.all([request.get('/api/products?size=1000&delay=0'),request.get('/api/distribution?size=1000&delay=0')]);
 expect(products.ok()).toBeTruthy();expect(chart.ok()).toBeTruthy();
 const {products:rows}=await products.json();const {distribution}=await chart.json();
 for(const group of distribution){expect(group.active).toBe(rows.filter(p=>p.category===group.category&&p.status==='Active').length);expect(group.archived).toBe(rows.filter(p=>p.category===group.category&&p.status==='Archived').length);}
 expect(distribution).toHaveLength(4);
 expect((await request.get('/api/distribution?delay=0&fail=1')).status()).toBe(503);
});
