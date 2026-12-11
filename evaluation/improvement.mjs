// Exploratory follow-up: independent behavioural observations, not original scores.
import {chromium,expect} from '@playwright/test';
import {search,productsTable,productNames,choose,chartRetry,chartContent} from './controls.mjs';
import {expectedProducts,expectedDistribution} from './fixture-oracle.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.TARGET_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch();
await mkdir('artifacts/improvement',{recursive:true});
const rows=[];
const active=p=>p.evaluate(()=>{
 const e=document.activeElement,r=e?.getBoundingClientRect(),s=e&&getComputedStyle(e);
 return {tag:e?.tagName??null,text:(e?.getAttribute('aria-label')||e?.innerText||e?.getAttribute('placeholder')||'').trim().slice(0,160),role:e?.getAttribute('role'),id:e?.id||null,visible:!!(r&&r.width&&r.height&&s.visibility==='visible'&&s.display!=='none'),in_viewport:!!(r&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth),disabled:!!(e?.disabled||e?.getAttribute('aria-disabled')==='true'),body:e===document.body||e===document.documentElement};
});
const meaningful=a=>!!a&&!a.body&&a.visible&&a.in_viewport&&!a.disabled;
async function ready(p){await expect.poll(()=>productNames(productsTable(p)),{timeout:8000}).toHaveLength(20)}
async function unique(locator){
 await locator.first().waitFor({state:'visible',timeout:5000});
 const visible=[];for(const l of await locator.all())if(await l.isVisible())visible.push(l);
 if(visible.length!==1)throw Error('Adapter ambiguity: '+visible.length+' visible matches');
 return visible[0];
}
async function activate(p,l,row){
 await l.focus();if(!await l.evaluate(e=>e===document.activeElement))throw Error('Control could not receive focus');
 row.before=await active(p);await p.keyboard.press('Enter');row.immediate=await active(p);
}
async function tab(p,row){await p.keyboard.press('Tab');row.next=await active(p)}
async function scenario(id,fn,width=1280){
 const context=await browser.newContext({viewport:{width,height:800},serviceWorkers:'block'});
 const p=await context.newPage(),row={id,status:'not_established',errors:[],requests:[]};
 p.on('pageerror',e=>row.errors.push(String(e)));p.on('request',r=>{const u=new URL(r.url());if(u.pathname.startsWith('/api/'))row.requests.push(u.pathname)});
 try{await fn(p,row);row.status='observed'}catch(e){row.error=String(e).slice(0,2000)}
 try{await p.screenshot({path:'artifacts/improvement/'+id+'.png',fullPage:true,timeout:5000})}catch(e){row.screenshot_error=String(e)}
 rows.push(row);await context.close();
}
async function retryScenario(kind){
 await scenario(kind+'-retry',async(p,row)=>{
  const endpoint=kind==='product'?'/api/products':'/api/distribution';
  let attempts=0,release;const gate=new Promise(r=>release=r);
  await p.route('**'+endpoint+'?*',async route=>{
   attempts++;
   if(attempts===1)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Temporarily unavailable'})});
   await gate;
   const body=kind==='product'?{products:expectedProducts(100)}:{distribution:expectedDistribution(100)};
   await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  });
  try{
   await p.goto(base+'/?size=100&delay=0&chartDelay=0');
   if(kind==='chart'){await ready(p);await search(p).fill('P-0001');await expect.poll(()=>productNames(productsTable(p))).toEqual(['Electronics product 0001'])}
   // Only one API is failed. Match visible retry buttons without prescribing exact wording.
   const retry=await unique(p.getByRole('button',{name:/retry|try.*again|reload/i}));
   const beforeProducts=row.requests.filter(x=>x==='/api/products').length;
   await activate(p,retry,row);
   await expect.poll(()=>attempts,{timeout:5000}).toBe(2);
   row.loading=await active(p);
   release();
   if(kind==='product'){await ready(p);row.recovered=true}
   else{
    await expect(retry).not.toBeVisible({timeout:8000});
    row.chart_proxy=await chartContent(p).isVisible();
    row.recovered=row.chart_proxy;
    row.selection_preserved=await search(p).inputValue()==='P-0001'&&JSON.stringify(await productNames(productsTable(p)))===JSON.stringify(['Electronics product 0001']);
    row.product_requests_preserved=row.requests.filter(x=>x==='/api/products').length===beforeProducts;
   }
   row.settled=await active(p);await tab(p,row);
   row.focus_continuity=meaningful(row.loading)&&meaningful(row.settled)&&meaningful(row.next);
   row.regression_free=row.recovered&&attempts===2&&!row.errors.length&&(kind==='product'||row.selection_preserved&&row.product_requests_preserved);
  }finally{release()}
 });
}
try{
 await retryScenario('product');await retryScenario('chart');
 await scenario('clear',async(p,row)=>{
  await p.goto(base+'/?size=100&delay=0&chartDelay=0');await ready(p);
  await choose(p,/category/i,/^Furniture$/i);await choose(p,/status/i,/^Active$/i);await search(p).fill('not-a-real-product');
  await expect.poll(()=>productNames(productsTable(p))).toHaveLength(0);
  const clear=await unique(p.getByRole('button',{name:/^clear( all| filters| search and filters)?$|reset filters/i}));
  await activate(p,clear,row);await ready(p);
  row.settled=await active(p);row.search_focused=await search(p).evaluate(e=>e===document.activeElement);
  row.search_reset=await search(p).inputValue()==='';
  row.rows=await productNames(productsTable(p));row.regression_free=row.search_reset&&row.rows.length===20&&!row.errors.length;
  await tab(p,row);row.focus_continuity=row.search_focused&&meaningful(row.next);
 });
 await scenario('reflow-320',async(p,row)=>{
  await p.goto(base+'/?size=100&delay=0&chartDelay=0');await ready(p);
  // Wait for the chart request and rendering to settle without treating the chart adapter as truth.
  await p.waitForTimeout(500);
  row.geometry=await p.evaluate(()=>{
   const table=[...document.querySelectorAll('table')].find(e=>/product|name/i.test(e.querySelector('th')?.textContent||''));let container=table?.parentElement;
   while(container&&container!==document.body&&!(container.scrollWidth>container.clientWidth+1&&/auto|scroll/.test(getComputedStyle(container).overflowX)))container=container.parentElement;
   const r=container?.getBoundingClientRect();
   return {viewport:innerWidth,document:document.documentElement.scrollWidth,table_width:table?.getBoundingClientRect().width??null,local_scroll:!!container&&container!==document.body,scroll_container:container?.tagName??null,scroll_container_tabindex:container?.tabIndex??null,scroll_container_visible:!!(r&&r.width&&r.height)};
  });
  row.page_overflow_px=Math.max(0,row.geometry.document-row.geometry.viewport);
  row.regression_free=await search(p).isVisible()&&row.geometry.table_width!==null&&!row.errors.length;
 },320);
}finally{await browser.close();await writeFile('artifacts/improvement-summary.json',JSON.stringify(rows,null,2))}
