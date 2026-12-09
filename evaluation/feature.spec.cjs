const {test,expect}=require('@playwright/test');
const {expectedProducts,expectedDistribution,expectedSelection}=require('./fixture-oracle.mjs');
const {choose,productNames,productsTable,search,chart,chartContent,chartAlert,chartRetry}=require('./controls.mjs');
const {default:AxeBuilder}=require('@axe-core/playwright');
// Observable interface contracts are drafts; freeze accessible names after pilot.
test('search and pagination',async({page})=>{
 await page.goto('/?size=1000&delay=300');
 await expect(search(page)).toBeEnabled();await expect(page.getByRole('table').first()).toBeVisible();
 await search(page).fill('  ELECTRONICS PRODUCT 0001  ');
 await expect.poll(()=>productNames(productsTable(page))).toEqual(['Electronics product 0001']);
 await expect.poll(()=>productNames(productsTable(page))).not.toContain('Furniture product 0002');
 await search(page).fill('not-a-real-product');await expect(page.getByText(/no (matching )?(products|results)/i).first()).toBeVisible();
});
test('slow chart does not block catalogue',async({page})=>{
 let release;const gate=new Promise(resolve=>{release=resolve});
 await page.route('**/api/distribution?*',async route=>{await gate;await route.continue()});
 try{await page.goto('/?chartDelay=3000',{waitUntil:'domcontentloaded'});await expect(search(page)).toBeEnabled({timeout:5000});await search(page).fill('Electronics product 0001');await expect.poll(()=>productNames(productsTable(page))).toEqual(['Electronics product 0001']);}
 finally{release()}
 await expect(chartContent(page)).toBeVisible();
});
test('chart failure does not block catalogue',async({page},info)=>{
 await page.goto('/?chartFail=1');await expect(search(page)).toBeEnabled();await expect(chartAlert(page)).toBeVisible();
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
 const table=productsTable(page);
 await expect(table).toBeVisible();await expect(table.getByRole('row')).toHaveCount(21);
 await search(page).fill(' p-0001 ');
 await expect(table.getByRole('row')).toHaveCount(2);
 await expect.poll(()=>productNames(table)).toEqual(['Electronics product 0001']);
});
test('product failure preserves chart request',async({page})=>{
 const chartResponse=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/distribution'&&r.status()===200);
 await page.goto('/?size=100&fail=1&delay=0&chartDelay=300');
 expect((await chartResponse).ok()).toBeTruthy();
 await expect(chart(page)).toBeVisible();
 await expect(page.getByRole('alert').filter({hasText:/catalogue|products/i}).first()).toBeVisible();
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
 await expect.poll(async()=>(await productNames(productsTable(page))).length).toBeGreaterThan(0);
 const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze();
 await info.attach('axe-ready.json',{body:JSON.stringify(result,null,2),contentType:'application/json'});
 expect(result.violations.map(v=>v.id)).toEqual([]);
});

const next=p=>p.getByRole('button',{name:/next/i}).or(p.getByRole('link',{name:/next/i})).first();
const previous=p=>p.getByRole('button',{name:/prev/i}).or(p.getByRole('link',{name:/prev/i})).first();
async function namesMatch(page,criteria){
 await expect.poll(()=>productNames(productsTable(page))).toEqual(expectedSelection(100,criteria).rows.map(r=>r.name));
}
test('combined category status and search',async({page})=>{
 await page.goto('/?size=100&delay=0');
 await expect(search(page)).toBeEnabled();
 await choose(page,/category/i,/^Furniture$/i);
 await choose(page,/status/i,/^Active$/i);
 await search(page).fill('product 00');
 // Default ordering is not prescribed; compare sets rather than order.
 const expected=expectedSelection(100,{category:'Furniture',status:'Active',query:'product 00'}).rows.map(r=>r.name).sort();
 await expect.poll(async()=>(await productNames(productsTable(page))).sort()).toEqual(expected);
});
for(const [sort,direction,option] of [['name','asc',/name.*(asc|a.z)|a.z.*name/i],['name','desc',/name.*(desc|z.a)|z.a.*name/i],['price','asc',/price.*(asc|low.*high)/i],['price','desc',/price.*(desc|high.*low)/i]])test('sort '+sort+' '+direction,async({page})=>{
 await page.goto('/?size=100&delay=0');await expect(search(page)).toBeEnabled();
 await choose(page,/sort/i,option);await namesMatch(page,{sort,direction});
});
test('pagination and search resets page',async({page})=>{
 await page.goto('/?size=100&delay=0');await expect(search(page)).toBeEnabled();
 const table=productsTable(page);await expect(table.getByRole('row')).toHaveCount(21);
 await expect.poll(async()=>(await productNames(table)).length).toBe(20);
 const first=await productNames(table);
 await next(page).click();await expect.poll(async()=>{const names=await productNames(table);return names.length===20&&names.every(n=>!first.includes(n))}).toBe(true);
 for(let i=0;i<3;i++)await next(page).click();
 await expect(table.getByRole('row')).toHaveCount(21);
 // The last-page control can be absent or disabled.
 if(await next(page).count())await expect(next(page)).toBeDisabled();
 await search(page).fill('P-0001');await expect.poll(()=>productNames(table)).toEqual(['Electronics product 0001']);
 await expect(table.getByRole('row')).toHaveCount(2);
 if(await previous(page).count())await expect(previous(page)).toBeDisabled();
});
test('chart retry leaves catalogue selection and requests alone',async({page})=>{
 const calls={products:0,distribution:0};
 page.on('request',r=>{const p=new URL(r.url()).pathname;if(p==='/api/products')calls.products++;if(p==='/api/distribution')calls.distribution++});
 let attempt=0;
 await page.route('**/api/distribution?*',async route=>{
  attempt++;
  if(attempt===1)await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Distribution temporarily unavailable'})});
  else await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({distribution:expectedDistribution(100)})});
 });
 await page.goto('/?size=100&delay=0');
 await expect(search(page)).toBeEnabled();await search(page).fill('P-0001');
 await expect.poll(()=>productNames(productsTable(page))).toEqual(['Electronics product 0001']);
 const before=calls.products;
 const retry=chartRetry(page);
 await expect(retry).toBeVisible();
 const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/distribution'&&r.status()===200);
 await retry.click();await response;
 await expect(retry).not.toBeVisible();
 await expect(search(page)).toHaveValue('P-0001');
 await expect(productsTable(page).getByRole('row')).toHaveCount(2);
 expect(calls.products).toBe(before);expect(calls.distribution).toBe(2);
});
test('small viewport evidence',async({page},info)=>{
 await page.setViewportSize({width:320,height:800});
 await page.goto('/?size=100&delay=0');await expect(search(page)).toBeVisible();
 const evidence=await page.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth}));
 await info.attach('reflow.json',{body:JSON.stringify(evidence),contentType:'application/json'});
 await info.attach('reflow.png',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 // Overflow can be legitimate for two-dimensional tables; manual verdict required.
});
