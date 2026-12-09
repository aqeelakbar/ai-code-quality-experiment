// One-command pilot orchestration. Main-run execution is deliberately not implemented.
import {mkdir,writeFile,readFile,readdir,lstat,realpath,access} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {verify} from './snapshot.mjs';
import {generateCases,validateCases} from './private-cases.mjs';
import {verifyPlan,nextRun,pilotBudgets} from './run-plan.mjs';
const [input,template,mode,id,...notes]=process.argv.slice(2);
if(!input||!template||!/^ai-[a-z0-9-]+$/.test(template)||template==='ai-experiment'||!['--verify','--run','--review'].includes(mode)||(mode==='--verify'&&(id||notes.length))||(mode!=='--verify'&&!/^[ABCD]01$/.test(id||''))||(mode==='--run'&&notes.length))throw Error('Usage: pilot-runner.mjs PREPARED_DIRECTORY EVALUATOR_TEMPLATE --verify | --run ID | --review ID NOTES');
if(process.version!=='v24.21.0')throw Error('Pinned host Node version required');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(root===repo||root.startsWith(repo+sep))throw Error('Private evidence must be outside research checkout');
const control=join(root,'pilot-control'),runsDir=join(root,'pilot-runs');
const sha=b=>createHash('sha256').update(b).digest('hex');
const readJson=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600});
async function exists(p){try{await access(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}}
async function runScript(file,args){
 return await new Promise((ok,bad)=>{
  const p=spawn(process.execPath,[join(repo,file),...args],{cwd:repo,stdio:'inherit'});
  p.once('error',bad);p.once('close',(code,signal)=>ok({code,signal}));
 });
}
async function summary(p){return await exists(p)?readJson(p):null}
const git=(args)=>{const r=spawnSync('git',args,{cwd:repo,encoding:'utf8'});if(r.status!==0)throw Error('Git check failed');return r.stdout.trim()};
if(git(['status','--porcelain','--untracked-files=no']))throw Error('Tracked research checkout must be clean');
const commit=git(['rev-parse','HEAD']);
const planCheck=spawnSync(process.execPath,[join(repo,'experiment','feature-plan.mjs'),root],{encoding:'utf8'});
if(planCheck.status!==0)throw Error('Prepared plan failed integrity check: '+planCheck.stderr);
const manifest=await readJson(join(root,'manifest.json'));
const prompts=Object.fromEntries(await Promise.all(['A','B','C','D','validation'].map(async c=>[c,await readFile(join(root,'prompts',c+'.txt'),'utf8')])));
const plan=verifyPlan(manifest,prompts);
await mkdir(control,{recursive:true,mode:0o700});await mkdir(runsDir,{recursive:true,mode:0o700});
const baselineFile=join(control,'baseline.json'),casesFile=join(control,'holdouts.json');
if(!await exists(baselineFile)){
 if(mode!=='--verify')throw Error('Run verification first');
 const entries=[];
 for(const f of manifest.baseline_files){
  const p=join(root,'baseline',f.path),data=await readFile(p),s=await lstat(p);
  if(!s.isFile()||sha(data)!==f.sha256)throw Error('Baseline changed');
  entries.push({path:f.path,bytes:data.length,sha256:f.sha256,mode:s.mode&0o777,data:data.toString('base64')});
 }
 entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const baseline={format:1,entries};verify(baseline);await save(baselineFile,baseline);
}
const baseline=await readJson(baselineFile),baselineHash=verify(baseline).sha256;
const inventory=new Map(baseline.entries.map(e=>[e.path,e.sha256]));
if(inventory.size!==manifest.baseline_files.length||manifest.baseline_files.some(f=>inventory.get(f.path)!==f.sha256))throw Error('Baseline snapshot differs from manifest');
if(!await exists(casesFile)){
 if(mode!=='--verify'||(await readdir(runsDir)).length)throw Error('Missing private holdouts; do not regenerate after runs');
 await save(casesFile,generateCases());
}
const caseRaw=await readFile(casesFile);const cases=validateCases(JSON.parse(caseRaw)),caseHash=sha(caseRaw);
const codeFiles=['experiment/pilot-runner.mjs','experiment/pilot-implementation.mjs','experiment/snapshot-evaluator.mjs','experiment/feature-plan.mjs','experiment/run-plan.mjs','experiment/plan.mjs','experiment/snapshot.mjs','experiment/restore-snapshot.mjs','experiment/private-cases.mjs','evaluation/restricted-suite.mjs','evaluation/tool-process.mjs','evaluation/playwright.config.cjs','evaluation/baseline.spec.cjs','evaluation/feature.spec.cjs','evaluation/holdouts.spec.cjs','evaluation/controls.mjs','evaluation/fixture-oracle.mjs','evaluation/static.mjs','evaluation/eslint.config.mjs','evaluation/runtime.mjs','evaluation/performance.mjs','evaluation/telemetry/codex-phase.mjs','evaluation/telemetry/session-accounting.mjs','evaluation/telemetry/cumulative-usage.mjs'];
const codeDigest=sha(JSON.stringify(await Promise.all(codeFiles.map(async p=>[p,sha(await readFile(join(repo,p)))]))));
const manifestHash=sha(await readFile(join(root,'manifest.json')));
const binding={template,code_sha256:codeDigest,manifest_sha256:manifestHash,baseline_sha256:baselineHash,holdout_sha256:caseHash};
if(mode==='--verify'){
 const attempt=join(control,'verify-'+randomBytes(4).toString('hex'));await mkdir(attempt,{mode:0o700});
 let error=null,policy=null,evaluator=null,preflight=null;
 try{
  // Use the previous operator-generated preflight result, not the public sanitised record.
  for(const d of (await readdir(root)).filter(n=>/^integration-[a-f0-9]+$/.test(n))){
   const s=await summary(join(root,d,'summary.json'));
   if(s?.status==='integration_preflight_passed'&&s.model_calls===0&&s.checks?.length===8&&s.checks.every(c=>c.exit_code===0&&!c.error)){preflight=d;break}
  }
  if(!preflight)throw Error('No passing local integration preflight');
  const p=join(attempt,'agent-policy');
  const pr=await runScript('experiment/pilot-implementation.mjs',[root,'--policy-check',p]);
  policy=await summary(join(p,'summary.json'));
  if(pr.code!==0||policy?.status!=='policy_check_passed'||policy.phase_attempts!==0)throw Error('Agent policy verification failed');
  const e=join(attempt,'restricted-baseline');
  const er=await runScript('experiment/snapshot-evaluator.mjs',[root,template,baselineFile,e,'baseline',baselineHash]);
  evaluator=await summary(join(e,'summary.json'));
  if(er.code!==0||evaluator?.status!=='evaluation_recorded'||evaluator.suite?.baseline_ready!==true)throw Error('Restricted evaluator path not verified');
 }catch(e){error=String(e)}
 const report={status:error?'pilot_verification_failed':'pilot_ready',...binding,commit,preflight,private_case_count:cases.cases.length,policy_status:policy?.status??null,evaluator_status:evaluator?.status??null,error,model_calls:0,feature_execution_authorised:false,main_execution_authorised:false,isolation_verified:false,limitations:'Requested/effective configuration and tested boundaries only, not complete provider-side tool or adversarial isolation proof. Explicit --run ID still required.'};
 await save(join(attempt,'readiness.json'),report);console.log(JSON.stringify(report,null,2));if(error)process.exitCode=1;
}else if(mode==='--review'){
 const dir=join(runsDir,id),report=await readJson(join(dir,'summary.json'));
 if(report.id!==id||!notes.join(' ').trim())throw Error('A completed attempt summary and explicit review notes are required');
 await save(join(dir,'review.json'),{id,reviewed:true,notes:notes.join(' '),reviewed_at:new Date().toISOString(),outcome:report.status,main_execution_authorised:false});
 console.log('Review recorded. No new experiment started.');
}else{
 // Each run requires a matching successful local verification; no silent replacement.
 let readiness=null;
 for(const d of (await readdir(control)).filter(n=>n.startsWith('verify-'))){
  const r=await summary(join(control,d,'readiness.json'));
  if(r?.status==='pilot_ready'&&Object.entries(binding).every(([k,v])=>r[k]===v)){readiness=d;break}
 }
 if(!readiness)throw Error('No matching verified configuration. Run --verify first');
 const previous=[];
 for(const r of plan){
  const dir=join(runsDir,r.id);
  if(!await exists(dir))break;
  const report=await summary(join(dir,'summary.json')),review=await summary(join(dir,'review.json'));
  if(!report||review?.reviewed!==true||review.id!==r.id)throw Error('Previous allocation exists and requires explicit review: '+r.id);
  previous.push(review);
 }
 const next=nextRun(plan,previous);
 if(id!==next.id)throw Error('Next scheduled allocation is '+next.id);
 const out=join(runsDir,id);await mkdir(out,{mode:0o700}); // Atomic reservation; never overwrite.
 const ticket=join(out,'ticket.json');
 await save(ticket,{status:'pilot_authorised',id,initial_prompt_sha256:next.initial_prompt_sha256,phase_budgets:pilotBudgets,...binding,commit,readiness,authorised_at:new Date().toISOString(),main_execution_authorised:false});
 let implementation=null,error=null;const evaluations=[];
 try{
  await runScript('experiment/pilot-implementation.mjs',[root,id,ticket]);
  implementation=await summary(join(out,'implementation','summary.json'));
  if(!implementation)throw Error('Implementation summary missing; preserve attempt');
  const stop=implementation.checks?.find(c=>c.name==='stop');
  if(implementation.phase_attempts>0&&(!stop||stop.exit_code!==0))throw Error('Implementation VM shutdown not confirmed; evaluation blocked');
  for(const role of ['initial','final']){
   const s=implementation.snapshots?.[role];
   if(!s){evaluations.push({role,status:'not_assessed',reason:'No exported snapshot'});continue}
   if(s.alias_of){evaluations.push({role,status:'alias',alias_of:s.alias_of});continue}
   const dir=join(out,role+'-evaluation');
   await runScript('experiment/snapshot-evaluator.mjs',[root,template,join(out,'implementation',role+'.json'),dir,'feature',s.sha256]);
   const e=await summary(join(dir,'summary.json'));
   evaluations.push({role,status:e?.status??'evaluation_summary_missing',snapshot_sha256:s.sha256,report_archive_sha256:e?.report_archive_sha256??null,error:e?.error??null});
   // Do not begin another VM if shutdown is unconfirmed.
   if(!e?.checks?.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Evaluator shutdown not confirmed');
  }
  if(implementation.status!=='implementation_captured'||evaluations.some(e=>!['evaluation_recorded','alias'].includes(e.status)))error='Incomplete phase or evaluation; retained for review';
 }catch(e){error=String(e)}
 const report={status:error?'pilot_incomplete':'pilot_recorded',id,commit,...binding,phase_budgets:pilotBudgets,implementation_status:implementation?.status??null,phase_attempts:implementation?.phase_attempts??null,evaluations,error,review_required:true,quality_verdict:null,main_execution_authorised:false,isolation_verified:false};
 await save(join(out,'summary.json'),report);console.log(JSON.stringify(report,null,2));if(error)process.exitCode=1;
}
