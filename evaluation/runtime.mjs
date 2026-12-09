import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.TARGET_URL||'http://127.0.0.1:4173';
const mode=process.env.EVALUATION_MODE||'feature';
if(!['baseline','feature'].includes(mode))throw new Error('Invalid mode');
const browser=await chromium.launch();
await mkdir('artifacts/runtime',{recursive:true});
const scenarios=[['standard','size=1000&delay=300&chartDelay=1000'],['slow-chart','size=1000&delay=300&chartDelay=3000'],['scale','size=10000&delay=300&chartDelay=1000']];
const output=[];
try{
 for(const [id,query] of (mode==='baseline'?scenarios.slice(0,1):scenarios)){
  const context=await browser.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});
  const page=await context.newPage();const cdp=await context.newCDPSession(page);
  const requests=[];const errors=[];const metrics={};let recording=false;
  page.on('request',r=>{if(r.url().startsWith(base))requests.push({url:r.url(),method:r.method(),at:Date.now()})});
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{window.__experimentShifts=[];try{new PerformanceObserver(list=>{for(const e of list.getEntries())window.__experimentShifts.push({value:e.value,hadRecentInput:e.hadRecentInput,startTime:e.startTime})}).observe({type:'layout-shift',buffered:true})}catch{}});
  const mark=()=>page.evaluate(()=>performance.now());
  const row=page.getByRole('cell',{name:'Electronics product 0001',exact:true}).first();
  const search=page.getByRole('searchbox').or(page.getByRole('textbox',{name:/search/i})).first();
  try{
   await page.coverage.startJSCoverage({resetOnNavigation:false});await page.coverage.startCSSCoverage({resetOnNavigation:false});recording=true;
   await page.goto(base+'/?'+query,{waitUntil:'domcontentloaded'});
   const contentPromise=row.waitFor({state:'visible',timeout:15000}).then(mark);
   const chartPromise=mode==='feature'?page.getByRole('region',{name:/product distribution/i}).getByText(/archived/i).first().waitFor({state:'visible',timeout:15000}).then(mark):Promise.resolve(null);
   const [content,chart]=await Promise.allSettled([contentPromise,chartPromise]);
   metrics.useful_content_ms=content.status==='fulfilled'?content.value:null;
   metrics.chart_label_visible_ms=chart.status==='fulfilled'?chart.value:null;
   if(mode==='feature'&&content.status==='fulfilled'){
    const t=await mark();await search.fill('Furniture product 0002');await page.getByRole('cell',{name:'Furniture product 0002',exact:true}).waitFor({state:'visible',timeout:5000});await row.waitFor({state:'hidden',timeout:5000});metrics.search_response_ms=(await mark())-t;await search.fill('');await row.waitFor({state:'visible',timeout:5000});
   }
   await page.waitForLoadState('load');
   metrics.navigation=await page.evaluate(()=>performance.getEntriesByType('navigation')[0]?.toJSON()??null);
   metrics.layout_shifts=await page.evaluate(()=>window.__experimentShifts);
   await page.screenshot({path:'artifacts/runtime/'+id+'.png',fullPage:true});
  }catch(e){errors.push(String(e))}
  let coverage=null;
  if(recording){try{const [js,css]=await Promise.all([page.coverage.stopJSCoverage(),page.coverage.stopCSSCoverage()]);coverage={js,css}}catch(e){errors.push(String(e))}}
  if(coverage)await writeFile('artifacts/runtime/'+id+'-coverage.json',JSON.stringify(coverage));
  output.push({scenario:id,mode,metrics,requests,errors,product_request_count:requests.filter(r=>new URL(r.url).pathname==='/api/products').length,distribution_request_count:requests.filter(r=>new URL(r.url).pathname==='/api/distribution').length});
  await context.close();
 }
}finally{await browser.close();await writeFile('artifacts/runtime-summary.json',JSON.stringify(output,null,2))}
if(output.some(r=>r.errors.length||r.metrics.useful_content_ms===null))process.exitCode=1;
