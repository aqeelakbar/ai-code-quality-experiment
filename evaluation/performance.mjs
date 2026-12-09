import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import {mkdir,writeFile} from 'node:fs/promises';
const base=process.env.TARGET_URL||'http://127.0.0.1:4173';
const repeats=Number(process.env.REPEATS||5);
if(!Number.isInteger(repeats)||repeats<1||repeats>20)throw new Error('Invalid REPEATS');
await mkdir('artifacts/lighthouse',{recursive:true});
const metrics=['first-contentful-paint','largest-contentful-paint','speed-index','total-blocking-time','cumulative-layout-shift','server-response-time'];
const results=[];
for(const profile of ['mobile','desktop'])for(let i=0;i<repeats;i++){
 const chrome=await chromeLauncher.launch({chromeFlags:['--headless','--no-sandbox','--disable-dev-shm-usage']});
 try{
 const options={port:chrome.port,output:'json',logLevel:'error',onlyCategories:['performance','accessibility']};
 const desktop=profile==='desktop'?{formFactor:'desktop',screenEmulation:{mobile:false,width:1350,height:940,deviceScaleFactor:1,disabled:false},throttling:{rttMs:40,throughputKbps:10240,cpuSlowdownMultiplier:1,requestLatencyMs:0,downloadThroughputKbps:0,uploadThroughputKbps:0}}:{};
 const run=await lighthouse(base+'/?size=1000&delay=300&chartDelay=1000',options,{extends:'lighthouse:default',settings:desktop});
 if(!run||run.lhr.runtimeError)throw new Error(JSON.stringify(run?.lhr.runtimeError||'No report'));
 const path='artifacts/lighthouse/'+profile+'-'+(i+1)+'.json';await writeFile(path,JSON.stringify(run.lhr));
 results.push({profile,repeat:i+1,status:'ok',evidence:path,performance:run.lhr.categories.performance.score,accessibility:run.lhr.categories.accessibility.score,...Object.fromEntries(metrics.map(m=>[m,run.lhr.audits[m]?.numericValue??null]))});
 }catch(e){console.error(profile,i+1,e);results.push({profile,repeat:i+1,status:'error',message:String(e)})}finally{await chrome.kill()}
 await writeFile('artifacts/lighthouse-summary.json',JSON.stringify(results,null,2));
}
if(results.some(r=>r.status==='error'))process.exitCode=1;
