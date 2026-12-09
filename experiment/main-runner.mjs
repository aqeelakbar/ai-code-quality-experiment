// Main orchestration. Never replace a reserved allocation or overwrite pilot evidence.
import {mkdir,readFile,writeFile,readdir,realpath,access,rmdir} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {verify} from './snapshot.mjs';
import {generateCases,validateCases} from './private-cases.mjs';
import {mainPlan,mainBudgets,validatePrefix} from './main-plan.mjs';
import {report} from './main-report.mjs';
const [input,template,reassessment,mode,...rest]=process.argv.slice(2);
if(!input||!/^ai-[a-z0-9-]+$/.test(template||'')||template==='ai-experiment'||!/^reassessment-[a-f0-9]+$/.test(reassessment||'')||!['--verify','--run','--report'].includes(mode)||rest.length)throw Error('Usage: main-runner.mjs PREPARED_DIRECTORY TEMPLATE REASSESSMENT_DIRECTORY --verify | --run | --report');
if(process.version!=='v24.21.0')throw Error('Pinned Node version required');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(root===repo||root.startsWith(repo+sep))throw Error('Private evidence required');
const control=join(root,'main-control'),runs=join(root,'main-runs');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600});
const sha=b=>createHash('sha256').update(b).digest('hex');
const fileHash=async p=>sha(await readFile(p));
async function exists(p){try{await access(p);return true}catch(e){if(e.code==='ENOENT')return false;throw e}}
const git=args=>{const r=spawnSync('git',args,{cwd:repo,encoding:'utf8'});if(r.status!==0)throw Error('Git failed');return r.stdout.trim()};
function clean(){if(git(['status','--porcelain','--untracked-files=no']))throw Error('Tracked checkout must be clean');return git(['rev-parse','HEAD'])}
const commit=clean();
const runScript=(file,args)=>new Promise((ok,bad)=>{const p=spawn(process.execPath,[join(repo,file),...args],{cwd:repo,stdio:'inherit'});p.once('error',bad);p.once('close',(code,signal)=>ok({code,signal}))});
const checked=async(file,args)=>{const r=await runScript(file,args);if(r.code!==0||r.signal)throw Error(file+' failed');};
const manifest=await read(join(root,'manifest.json'));
const prompts=Object.fromEntries(await Promise.all(['A','B','C','D','validation'].map(async c=>[c,await readFile(join(root,'prompts',c+'.txt'),'utf8')])));
const plan=mainPlan(manifest,prompts);
const baselineFile=join(root,'pilot-control','baseline.json'),baseline=await read(baselineFile),baselineHash=verify(baseline).sha256;
const inventory=new Map(baseline.entries.map(e=>[e.path,e.sha256]));
if(inventory.size!==manifest.baseline_files.length||manifest.baseline_files.some(f=>inventory.get(f.path)!==f.sha256))throw Error('Baseline mismatch');
const manifestHash=await fileHash(join(root,'manifest.json')),pilotCaseHash=await fileHash(join(root,'pilot-control','holdouts.json'));
const reassessFile=join(root,reassessment,'summary.json'),cal=await read(reassessFile),publicCal=await read(join(repo,'research','pilot-reassessment-result.json'));
if(cal.status!=='reassessment_recorded'||cal.error||cal.model_calls!==0||cal.template!==template||cal.manifest_sha256!==manifestHash||cal.baseline_sha256!==baselineHash||cal.holdout_sha256!==pilotCaseHash||cal.evaluator_sha256!==publicCal.evaluator_sha256||cal.commit!==publicCal.commit||cal.results.length!==6)throw Error('Reassessment gate failed');
for(const expected of publicCal.results){
 const r=cal.results.find(x=>x.id===expected.id&&x.role===expected.role);
 if(!r||r.status!=='evaluation_recorded'||r.error||r.snapshot_sha256!==expected.snapshot_sha256||r.report_archive_sha256!==expected.report_archive_sha256||r.stages.browser.test_counts.expected!==18||r.stages.holdouts.test_counts.expected!==9||Object.values(r.stages).some(s=>s.status!=='completed'))throw Error('Calibration evidence mismatch');
}
await mkdir(control,{recursive:true,mode:0o700});await mkdir(runs,{recursive:true,mode:0o700});
const lock=join(control,'active.lock');
await mkdir(lock,{mode:0o700}); // concurrent invocations blocked; interrupted lock requires operator inspection.
try{
 const casesFile=join(control,'holdouts.json'),freezeFile=join(control,'freeze.json');
 if(!await exists(casesFile)){
  if(mode!=='--verify'||(await readdir(runs)).length||await exists(freezeFile))throw Error('Missing main holdouts');
  const previous=validateCases(await read(join(root,'pilot-control','holdouts.json')));
  const key=c=>JSON.stringify([c.kind,c.size,c.query,c.category??null,c.status??null]);
  const old=new Set(previous.cases.map(key));let fresh;
  for(let i=0;i<100;i++){const c=generateCases();if(c.cases.every(x=>!old.has(key(x)))){fresh=c;break}}
  if(!fresh)throw Error('Unable to generate distinct main holdouts');
  await save(casesFile,fresh);
 }
 validateCases(await read(casesFile));
 const config={commit,template,reassessment_sha256:await fileHash(reassessFile),manifest_sha256:manifestHash,baseline_sha256:baselineHash,holdout_sha256:await fileHash(casesFile),model:manifest.model,reasoning_effort:manifest.reasoning_effort,plan,phase_budgets:mainBudgets,final_lighthouse_repeats:5,initial_lighthouse_repeats:2,acceptance_sha256:await fileHash(join(repo,'evaluation','acceptance-matrix.md')),manual_rules_sha256:await fileHash(join(repo,'evaluation','acceptance-freeze.md'))};
 const same=f=>Object.entries(config).every(([k,v])=>JSON.stringify(f[k])===JSON.stringify(v));
 const readRows=async()=>{
  const dirs=await readdir(runs),rows=[];
  for(const p of plan){
   if(!dirs.includes(p.id))break;
   const path=join(runs,p.id,'summary.json');
   if(!await exists(path))throw Error('Reserved incomplete allocation '+p.id+'; do not rerun');
   rows.push(await read(path));
  }
  if(rows.length!==dirs.length)throw Error('Unexpected allocation directory or gap');
  return rows;
 };
 if(mode==='--verify'){
  if(await exists(freezeFile)|| (await readdir(runs)).length)throw Error('Already frozen or allocated; never refreeze in place');
  await checked('experiment/feature-plan.mjs',[root]);
  const attempt=join(control,'verify-'+randomBytes(4).toString('hex'));await mkdir(attempt,{mode:0o700});
  const policyDir=join(attempt,'agent-policy');
  await checked('experiment/pilot-implementation.mjs',[root,'--policy-check',policyDir]);
  const policy=await read(join(policyDir,'summary.json'));
  if(policy.status!=='policy_check_passed'||policy.phase_attempts!==0||!policy.checks.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Policy gate failed');
  const baselineDir=join(attempt,'baseline');
  await checked('experiment/snapshot-evaluator.mjs',[root,template,baselineFile,baselineDir,'baseline',baselineHash,'main-baseline']);
  const b=await read(join(baselineDir,'summary.json'));
  if(b.suite?.baseline_ready!==true||b.status!=='evaluation_recorded'||!b.checks.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Baseline gate failed');
  // Verify the five-repeat feature path with one immutable pilot snapshot, no agent calls.
  const s=cal.results.find(x=>x.id==='D01'&&x.role==='initial');
  const eDir=join(attempt,'five-repeat');
  await checked('experiment/snapshot-evaluator.mjs',[root,template,join(root,'pilot-runs','D01','implementation','initial.json'),eDir,'feature',s.snapshot_sha256,'main-final']);
  const e=await read(join(eDir,'summary.json'));
  if(e.status!=='evaluation_recorded'||e.suite?.lighthouse_repeats_per_profile!==5||e.suite.steps.some(x=>x.status!=='completed')||!e.checks.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Five-repeat gate failed; investigate before running main');
  if(clean()!==commit)throw Error('Checkout changed');
  const freeze={...config,status:'main_ready',verified_at:new Date().toISOString(),verification:attempt.split('/').at(-1),model_calls:0,main_execution_authorised:false,isolation_verified:false};
  await save(freezeFile,freeze);await report(root,freeze,[]);
  console.log(JSON.stringify({status:'main_ready',freeze_sha256:await fileHash(freezeFile),allocations:plan.map(p=>p.id),model_calls:0,main_execution_authorised:false,report:join(root,'main-experiment-report.md')},null,2));
 }else{
  const freeze=await read(freezeFile);if(freeze.status!=='main_ready'||!same(freeze))throw Error('Frozen configuration mismatch');
  const freezeHash=await fileHash(freezeFile),rows=await readRows();
  if(mode==='--report'){await report(root,freeze,rows);console.log(join(root,'main-experiment-report.md'))}
  else{
   const pending=validatePrefix(plan,rows);
   for(const p of pending){
    if(clean()!==commit||await fileHash(freezeFile)!==freezeHash||await fileHash(casesFile)!==config.holdout_sha256||await fileHash(join(root,'manifest.json'))!==manifestHash)throw Error('Frozen configuration changed');
    const out=join(runs,p.id);await mkdir(out,{mode:0o700});
    const ticket=join(out,'ticket.json');
    await save(ticket,{status:'main_authorised',id:p.id,initial_prompt_sha256:p.initial_prompt_sha256,phase_budgets:mainBudgets,freeze_sha256:freezeHash,commit,authorised_at:new Date().toISOString()});
    const evaluations=[];let impl=null,error=null,agentOutcome=null;
    try{
     const a=await runScript('experiment/pilot-implementation.mjs',[root,p.id,ticket]);
     impl=await read(join(out,'implementation','summary.json'));
     if(!impl.checks?.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Agent shutdown not confirmed');
     // Only a documented agent deadline is a known non-infrastructure incomplete outcome.
     const deadline=impl.phases?.some(x=>x.timed_out===true)&&impl.phases.every(x=>x.completed||x.timed_out===true&&!x.recorder_error&&!x.snapshot_error&&!x.evidence_error&&!x.observed_external_tool_events?.length)&&impl.error==='One or more phases incomplete; retained available evidence, no retry';
     if(a.signal||impl.status!=='implementation_captured'&&!deadline)throw Error('Unresolved agent execution or accounting failure; preserve evidence');
     agentOutcome=deadline?'agent_deadline':'completed';
     for(const role of ['initial','final']){
      const s=impl.snapshots?.[role];
      if(!s){evaluations.push({role,status:'not_assessed',reason:'No snapshot'});continue}
      if(s.alias_of){evaluations.push({role,status:'alias',alias_of:s.alias_of});continue}
      const d=join(out,role+'-evaluation'),profile=role==='final'||impl.snapshots.final?.alias_of==='initial'?'main-final':'main-initial';
      const b=await runScript('experiment/snapshot-evaluator.mjs',[root,template,join(out,'implementation',role+'.json'),d,'feature',s.sha256,profile]);
      const e=await read(join(d,'summary.json'));
      evaluations.push({role,status:e.status,snapshot_sha256:s.sha256,report_archive_sha256:e.report_archive_sha256,error:e.error});
      if(b.code!==0||b.signal||e.error||e.status!=='evaluation_recorded'||!e.checks?.some(c=>c.name==='stop'&&c.exit_code===0)||e.suite?.steps.some(x=>x.measurement_status==='harness_error'||x.status==='execution_error'||x.status==='timeout'))throw Error('Evaluator infrastructure or unresolved harness failure');
     }
    }catch(e){error=String(e)}
    const row={status:error?'main_incomplete':'main_recorded',id:p.id,condition:p.condition,block:p.block,freeze_sha256:freezeHash,agent_outcome:agentOutcome,implementation_status:impl?.status??null,evaluations,error,quality_verdict:null,manual_review:'required'};
    await save(join(out,'summary.json'),row);rows.push(row);await report(root,freeze,rows);
    console.log(JSON.stringify({id:p.id,status:row.status,progress:rows.length+'/20',error},null,2));
    if(error)throw Error('Stopped: '+error);
   }
   await report(root,freeze,rows);console.log('Main allocations recorded: '+rows.length+'/20\nReport: '+join(root,'main-experiment-report.md'));
  }
 }
}finally{await rmdir(lock)}
