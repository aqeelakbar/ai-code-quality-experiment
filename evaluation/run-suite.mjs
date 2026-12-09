// Guest-side suite for trusted baseline smoke. No generated application execution authorised.
import {spawn,spawnSync} from 'node:child_process';
import {mkdir,writeFile,readFile,open} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
const [arg,mode]=process.argv.slice(2);
if(!arg||mode!=='--baseline-smoke'||process.argv.length!==4)throw Error('Usage: run-suite.mjs BASELINE --baseline-smoke');
const target=resolve(arg),evaluation=fileURLToPath(new URL('./',import.meta.url));
const artifacts=join(evaluation,'artifacts');
await mkdir(artifacts,{mode:0o700}); // refuse overwrite
const steps=[];
const env={...process.env,TARGET_URL:'http://127.0.0.1:4173',EVALUATION_MODE:'baseline',REPEATS:'1'};
async function step(name,command,args,cwd,extra={}){
 const t=performance.now();
 const r=spawnSync(command,args,{cwd,env:{...env,...extra},encoding:'utf8',timeout:300000,maxBuffer:32*1024*1024});
 await writeFile(join(artifacts,name+'.log'),(r.stdout||'')+'\n--- STDERR ---\n'+(r.stderr||''),{flag:'wx'});
 const row={name,exit_code:r.status,signal:r.signal,error:r.error?.message??null,wall_seconds:(performance.now()-t)/1000,status:r.error?'execution_error':r.status===0?'completed':'nonzero_exit'};
 steps.push(row);console.log(name+': '+row.status);
 return row.status==='completed';
}
function skip(name,reason){steps.push({name,status:'not_assessed',reason})}
let preview=null,previewLog=null,previewError=null,ready=false;
try{
 const installed=await step('target-install','npm',['ci','--ignore-scripts','--no-audit','--no-fund'],target);
 if(installed){
  await step('unit','npm',['test'],target);
  const built=await step('build','npm',['run','build'],target);
  await step('static',process.execPath,['static.mjs',target],evaluation);
  if(built){
   previewLog=await open(join(artifacts,'preview.log'),'wx');
   preview=spawn('npm',['run','preview','--','--host','127.0.0.1','--port','4173','--strictPort'],{cwd:target,env,detached:true,stdio:['ignore',previewLog.fd,previewLog.fd]});
   preview.on('error',e=>{previewError=String(e)});
   for(let i=0;i<60;i++){
    if(preview.exitCode!==null||previewError)break;
    try{const r=await fetch(env.TARGET_URL,{signal:AbortSignal.timeout(1000)});if(r.ok){ready=true;break}}catch{}
    await new Promise(r=>setTimeout(r,500));
   }
   steps.push({name:'preview',status:ready?'completed':'execution_error',error:previewError});
  }else skip('preview','build did not complete');
 }else for(const n of ['unit','build','static','preview'])skip(n,'dependency installation did not complete');
 if(ready){
  await step('browser','npm',['run','baseline'],evaluation);
  await step('runtime','npm',['run','runtime'],evaluation);
  const browser=spawnSync(process.execPath,['-e','console.log(require("@playwright/test").chromium.executablePath())'],{cwd:evaluation,encoding:'utf8'});
  if(browser.status===0&&browser.stdout.trim())await step('lighthouse','npm',['run','performance'],evaluation,{CHROME_PATH:browser.stdout.trim()});
  else skip('lighthouse','browser executable lookup failed');
 }else for(const n of ['browser','runtime','lighthouse'])skip(n,'preview unavailable');
}finally{
 if(preview?.pid){try{process.kill(-preview.pid,'SIGKILL')}catch(e){if(e.code!=='ESRCH')steps.push({name:'preview-stop',status:'execution_error',error:String(e)})}}
 if(previewLog)await previewLog.close();
 const report={mode:'baseline_smoke',steps,all_steps_completed:steps.length===8&&steps.every(s=>s.status==='completed'),lighthouse_repeats_per_profile:1,quality_verdict:null,manual_review:'not_assessed',holdouts:'not_assessed',limitations:'Exit codes are tool outcomes, not quality verdicts. Static findings require review. Smoke performance is not main benchmark data.'};
 await writeFile(join(artifacts,'suite-summary.json'),JSON.stringify(report,null,2),{flag:'wx'});
 console.log(JSON.stringify(report,null,2));
 if(!report.all_steps_completed)process.exitCode=1;
}
