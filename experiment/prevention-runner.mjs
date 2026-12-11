// Host-only orchestration: verified inputs, no implicit model execution.
import {readFile,writeFile,mkdir,readdir,realpath,rmdir,rename} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync,spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {verify} from './snapshot.mjs';
import {sha,schedule,conditions,intervention} from './prevention-plan.mjs';
const [input,mode,...rest]=process.argv.slice(2);
if(!input||!['--verify','--pilot','--remaining','--report'].includes(mode)||rest.length)throw Error('Usage: prevention-runner.mjs PRIVATE_ROOT --verify|--pilot|--remaining|--report');
if(process.version!=='v24.21.0')throw Error('Pinned Node required');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url))),dir=join(root,'prevention-v2');
if(root===repo||root.startsWith(repo+sep))throw Error('Private root required');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600});
const git=args=>{const r=spawnSync('git',args,{cwd:repo,encoding:'utf8'});if(r.status!==0)throw Error('Git failed');return r.stdout.trim()};
const commit=git(['rev-parse','HEAD']);
function clean(){if(git(['status','--porcelain','--untracked-files=no'])||git(['rev-parse','HEAD'])!==commit)throw Error('Checkout changed')}
clean();
const invoke=(file,args)=>new Promise((ok,bad)=>{const p=spawn(process.execPath,[join(repo,file),...args],{cwd:repo,stdio:'inherit'});p.once('error',bad);p.once('close',(code,signal)=>ok({code,signal}))});
async function checked(file,args){const r=await invoke(file,args);if(r.code!==0||r.signal)throw Error(file+' failed')}
if(mode==='--verify'){
 try{await readFile(join(dir,'prepared.json'))}catch(e){if(e.code!=='ENOENT')throw e;await checked('experiment/prevention-prepare.mjs',[root])}
}
const raw=await readFile(join(dir,'prepared.json')),p=JSON.parse(raw),digest=sha(raw);
const original=await readFile(join(root,'main-control','freeze.json')),m=await read(join(root,'manifest.json'));
async function integrity(){
 clean();
 if(p.status!=='prepared_not_authorised'||p.commit!==commit||p.original_freeze_sha256!==sha(original)||sha(await readFile(join(root,'main-control','freeze.json')))!==p.original_freeze_sha256||p.holdout_sha256!==sha(await readFile(join(root,'main-control','holdouts.json')))||verify(await read(join(root,'pilot-control','baseline.json'))).sha256!==p.baseline_sha256||JSON.stringify(p.plan)!==JSON.stringify(schedule(m.seed)))throw Error('Prepared configuration mismatch');
 const brief=await readFile(join(root,'prompts','A.txt'),'utf8');
 if(sha(brief)!==m.prompt_hashes.A)throw Error('Original prompt mismatch');
 for(const c of conditions){const a=intervention(c);if(JSON.stringify(p.inputs[c])!==JSON.stringify({...a,prompt:brief+a.extra,prompt_sha256:sha(brief+a.extra)}))throw Error('Intervention changed')}
 for(const [path,hash] of Object.entries(p.assets))if(sha(await readFile(join(repo,path)))!==hash)throw Error('Asset changed: '+path);
 if(sha(await readFile(join(dir,'prepared.json')))!==digest)throw Error('Prepared file changed');
}
await integrity();
const lock=join(dir,'active.lock');await mkdir(lock,{mode:0o700});
function observations(archive){
 const r=spawnSync('tar',['-xOf',archive,'artifacts/improvement-summary.json'],{encoding:'utf8',maxBuffer:4*1024*1024});
 if(r.status!==0)throw Error('Missing behavioural evidence');
 const rows=JSON.parse(r.stdout);
 if(!Array.isArray(rows)||rows.filter(x=>['product-retry','chart-retry'].includes(x.id)).length!==2||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('Invalid observations');
 return rows;
}
function verdict(rows){
 const r=rows.filter(x=>['product-retry','chart-retry'].includes(x.id));
 if(r.length!==2||r.some(x=>x.status!=='observed'||x.errors?.length))return 'Not established';
 return r.every(x=>x.focus_continuity&&x.regression_free)?'Pass':'Fail';
}
async function evaluate(snapshot,hash,out,profile){
 await checked('experiment/snapshot-evaluator.mjs',[root,p.template,snapshot,out,'feature',hash,profile]);
 return inspectEvaluation(hash,out,profile);
}
async function inspectEvaluation(hash,out,profile){
 const e=await read(join(out,'summary.json'));
 if(e.status!=='evaluation_recorded'||e.error||e.snapshot_sha256!==hash||e.suite?.purpose!==profile||!e.checks.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Evaluator integrity failure');
 const stage=profile==='prevention'?'improvement':'development-calibration';
 if(!e.suite.steps.some(s=>s.name===stage&&['completed','nonzero_exit'].includes(s.status)))throw Error('Behavioural measurement missing');
 if(profile==='prevention'&&['browser','holdouts'].some(n=>!e.suite.steps.some(s=>s.name===n&&['completed','assertion_findings'].includes(s.measurement_status))))throw Error('Functional evidence missing');
 const archive=join(out,'reports.tar');
 if(sha(await readFile(archive))!==e.report_archive_sha256)throw Error('Evaluation archive hash mismatch');
 return {e,rows:observations(archive)};
}
async function retainedCalibration(){
 const oldDir=join(root,'prevention-v1');
 let names;try{names=await readdir(oldDir)}catch(e){if(e.code==='ENOENT')return null;throw e}
 const oldRaw=await readFile(join(oldDir,'prepared.json')),old=JSON.parse(oldRaw);
 if(old.original_freeze_sha256!==p.original_freeze_sha256||old.baseline_sha256!==p.baseline_sha256||old.holdout_sha256!==p.holdout_sha256||old.template!==p.template)throw Error('Prior calibration inputs differ');
 // Confirm unchanged evaluator and dependency files against the exact v1 checkout.
 const unchanged=['experiment/snapshot-evaluator.mjs','evaluation/restricted-suite.mjs','evaluation/prevention-development-check.mjs','evaluation/improvement.mjs','evaluation/controls.mjs','evaluation/fixture-oracle.mjs','evaluation/feature.spec.cjs','evaluation/holdouts.spec.cjs','evaluation/baseline.spec.cjs','evaluation/playwright.config.cjs','evaluation/static.mjs','evaluation/eslint.config.mjs','evaluation/tool-process.mjs','evaluation/runtime.mjs','evaluation/performance.mjs','experiment/snapshot.mjs','experiment/restore-snapshot.mjs','experiment/private-cases.mjs'];
 if(!/^[a-f0-9]{40}$/.test(old.commit))throw Error('Invalid prior commit');
 for(const path of unchanged){
  const r=spawnSync('git',['show',old.commit+':'+path],{cwd:repo,maxBuffer:8*1024*1024});
  if(r.status!==0||sha(r.stdout)!==sha(await readFile(join(repo,path))))throw Error('Prior evaluator changed: '+path);
 }
 for(const name of names.filter(n=>/^verify-[a-f0-9]{8}$/.test(n)).sort()){
  const source=join(oldDir,name);let v;
  try{v=await read(join(source,'verification.json'))}catch(e){if(e.code==='ENOENT')continue;throw e}
  if(v.prepared_sha256!==sha(oldRaw)||v.model_calls!==0||!['development-initial','development-final','independent-suite'].every(n=>v.stages?.some(s=>s.name===n&&s.status==='pass')))continue;
  return {source,v};
 }
 throw Error('No complete retained browser calibration found');
}
async function report(rows,error=null){
 const lines=['# Quality prevention — exploratory results','','- Prepared hash: '+digest,'- Commit: '+commit,'- Recorded allocations: '+rows.length+'/30','','| Condition | Pass | Fail | Not established | Recorded | Total tokens (observed) | Seconds (observed) |','| --- | ---: | ---: | ---: | ---: | ---: | ---: |'];
 for(const c of conditions){const a=rows.filter(x=>x.condition===c),count=v=>a.filter(x=>x.verdict===v).length;lines.push('| '+[c,count('Pass'),count('Fail'),count('Not established'),a.length,a.reduce((n,x)=>n+(x.telemetry?.total_tokens??0),0),a.reduce((n,x)=>n+(x.telemetry?.total_wall_seconds??0),0).toFixed(2)].join(' | ')+' |')}
 lines.push('','## Per allocation','','| ID | Retry outcome | Public pass/fail | Holdout pass/fail | Tokens | Seconds | Process path |','| --- | --- | --- | --- | ---: | ---: | --- |');
 for(const r of rows)lines.push('| '+[r.id,r.verdict,r.public??'Unknown',r.holdouts??'Unknown',r.telemetry?.total_tokens??'Unknown',r.telemetry?.total_wall_seconds??'Unknown','Manual review required'].join(' | ')+' |');
 lines.push('','## Limitations','','No causal isolation of overlapping interventions. Initial success versus self-correction requires ordered command and edit evidence; raw telemetry retained privately, no inference from absence of failures. Preparation and maintenance costs unknown where not measured. Focus proxy requires contextual review; not conformance. Counts refer to recorded allocations, not unrun allocations. Source reuse and adoption require source review.','','Run error: '+(error??'None'));
 const dest=join(dir,'prevention-report.md');await writeFile(dest+'.tmp',lines.join('\n')+'\n',{mode:0o600});await rename(dest+'.tmp',dest);console.log('Report: '+dest);
}
try{
 if(mode==='--verify'){
  const out=join(dir,'verify-'+randomBytes(4).toString('hex'));await mkdir(out,{mode:0o700});
  const stages=[];let error=null;
  try{
   await checked('experiment/prevention-plan.test.mjs',[]);stages.push({name:'configuration',status:'pass'});
   const retained=await retainedCalibration();
   for(const role of ['initial','final']){
    const d=join(root,'main-runs','M-C01','implementation'),i=await read(join(d,'summary.json')),hash=i.snapshots[role].sha256;
    if(verify(await read(join(d,role+'.json'))).sha256!==hash)throw Error('Control snapshot changed');
    const r=retained?await inspectEvaluation(hash,join(retained.source,role),'prevention-calibration'):await evaluate(join(d,role+'.json'),hash,join(out,role),'prevention-calibration');
    if(retained&&!retained.v.stages.some(s=>s.name==='development-'+role&&s.source_sha256===hash&&s.report_sha256===r.e.report_archive_sha256))throw Error('Prior control report mismatch');
    const actual=verdict(r.rows),expected=role==='initial'?'Fail':'Pass';
    if(actual!==expected||r.rows.some(x=>x.status!=='observed'||x.regression_free!==true))throw Error('Known control mismatch '+role);
    stages.push({name:'development-'+role,status:'pass',actual,expected,source_sha256:hash,report_sha256:r.e.report_archive_sha256,reused:!!retained});
   }
   const d=join(root,'main-runs','M-C01','implementation'),i=await read(join(d,'summary.json'));
   const r=retained?await inspectEvaluation(i.snapshots.final.sha256,join(retained.source,'independent'),'prevention'):await evaluate(join(d,'final.json'),i.snapshots.final.sha256,join(out,'independent'),'prevention');
   if(verdict(r.rows)!=='Pass')throw Error('Independent positive control failed');
   stages.push({name:'independent-suite',status:'pass',reused:!!retained,report_sha256:r.e.report_archive_sha256});
   await checked('experiment/prevention-implementation.mjs',[root,'--provision-check',join(out,'provision')]);
   const g=await read(join(out,'provision','summary.json'));
   if(g.status!=='policy_check_passed'||g.phase_attempts!==0||!g.checks.some(x=>x.name==='negative-handoff-calibration'&&x.exit_code===0)||!g.checks.some(x=>x.name==='stop'&&x.exit_code===0))throw Error('Provisioning gate failed');
   stages.push({name:'restricted-filesystem-handoff',status:'pass',negative:g.checks.find(x=>x.name==='negative-handoff-calibration')});
   // Deliberately fail closed until representative hook integration is separately calibrated.
   if(!g.checks.some(x=>x.name==='hook-integration-calibration'&&x.exit_code===0))throw Error('Representative hook integration calibration not yet established');
   stages.push({name:'hook-integration',status:'pass',positive:g.checks.find(x=>x.name==='hook-integration-calibration')});
   await integrity();
   await save(join(dir,'ready.json'),{status:'prevention_ready',prepared_sha256:digest,commit,verification:out,model_calls:0});
  }catch(e){error=String(e)}
  await save(join(out,'verification.json'),{status:error?'verification_incomplete':'prevention_ready',stages,error,model_calls:0,prepared_sha256:digest});
  console.log('Verification: '+join(out,'verification.json'));if(error){console.error(error);process.exitCode=1}
 }else{
  const runs=join(dir,'runs');await mkdir(runs,{recursive:true,mode:0o700});
  const names=await readdir(runs),rows=[];
  for(const a of p.plan){if(!names.includes(a.id))break;const r=await read(join(runs,a.id,'summary.json'));if(r.id!==a.id||r.status!=='recorded'||r.prepared_sha256!==digest)throw Error('Unresolved reserved allocation '+a.id);rows.push(r)}
  if(rows.length!==names.length)throw Error('Allocation gap');
  if(mode==='--report'){await report(rows)}
  else{
   const gate=await read(join(dir,'ready.json'));
   if(gate.status!=='prevention_ready'||gate.prepared_sha256!==digest||gate.commit!==commit)throw Error('Verification not passed');
   if(mode==='--pilot'&&rows.length!==0||mode==='--remaining'&&rows.length<6)throw Error('Complete and review first block before remaining allocations');
   let error=null;
   try{
    for(const a of p.plan.slice(rows.length,mode==='--pilot'?6:30)){
     await integrity();
     const out=join(runs,a.id);await mkdir(out,{mode:0o700});
     const ticket=join(out,'ticket.json');await save(ticket,{id:a.id,status:'prevention_authorised',prepared_sha256:digest});
     await checked('experiment/prevention-implementation.mjs',[root,a.id,ticket]);
     const i=await read(join(out,'implementation','summary.json'));
     if(i.status!=='implementation_captured'||i.phase_attempts!==1||!i.telemetry||!i.snapshots.initial||!i.checks.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Incomplete implementation '+a.id);
     const {e,rows:obs}=await evaluate(join(out,'implementation','initial.json'),i.snapshots.initial.sha256,join(out,'evaluation'),'prevention');
     const counts=n=>{const t=e.suite.steps.find(s=>s.name===n)?.test_counts;return t?t.expected+'/'+t.unexpected:null};
     const row={...a,status:'recorded',prepared_sha256:digest,verdict:verdict(obs),public:counts('browser'),holdouts:counts('holdouts'),telemetry:i.telemetry,source_sha256:i.snapshots.initial.sha256,report_sha256:e.report_archive_sha256,observations:obs};
     await save(join(out,'summary.json'),row);rows.push(row);await report(rows);
    }
   }catch(e){error=String(e)}
   await report(rows,error);if(error){console.error(error);process.exitCode=1}
  }
 }
}finally{await rmdir(lock)}
