// Consolidated host orchestration: synthetic and disposable live checks only.
import {mkdir,writeFile,readFile,copyFile,lstat,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {verify} from './snapshot.mjs';
const [input,mode,...rest]=process.argv.slice(2);
if(!input||!['--dry-run','--live-check'].includes(mode)||rest.length)throw Error('Usage: node experiment/feature-runner.mjs PREPARED_PILOT_DIRECTORY --dry-run|--live-check (feature execution not authorised)');
const live=mode==='--live-check';
const repo=fileURLToPath(new URL('../',import.meta.url));
const root=await realpath(resolve(input));
const id=(live?'ai-exp-live-':'ai-exp-dry-')+randomBytes(4).toString('hex'),out=join(root,id),guest='/tmp/'+id;
await mkdir(out,{mode:0o700});
const checks=[],snapshots={};let telemetry=null,phaseAttempts=0;
function run(name,bin,args,{expected=0,timeout=180000}={}){
 console.log('=== '+name+' ===');
 const r=spawnSync(bin,args,{encoding:'utf8',timeout,maxBuffer:8*1024*1024});
 checks.push({name,exit_code:r.status,signal:r.signal,error:r.error?.message??null});
 return {r,expected,name};
}
async function step(name,bin,args,opts){
 const {r,expected}=run(name,bin,args,opts);
 await writeFile(join(out,name+'.log'),(r.stdout||'')+'\n--- STDERR ---\n'+(r.stderr||''),{flag:'wx',mode:0o600});
 if(r.error||!(Array.isArray(expected)?expected.includes(r.status):r.status===expected))throw Error(name+' failed; inspect private log');
 return r.stdout;
}
const shell=(name,script,opts)=>step(name,'limactl',['shell',id,'bash','-c',script],opts);
const upload=(name,local,remote)=>step(name,'limactl',['copy','--backend=scp',local,id+':'+remote]);
async function checkpoint(label){
 await shell('capture-'+label,'node '+guest+'/snapshot.mjs capture '+guest+'/workspace '+guest+'/'+label+'.json');
 const local=join(out,label+'.json');
 await step('export-'+label,'limactl',['copy','--backend=scp',id+':'+guest+'/'+label+'.json',local]);
 const st=await lstat(local);if(!st.isFile()||st.size>48*1024*1024)throw Error('Snapshot size/type invalid');
 const raw=await readFile(local),s=JSON.parse(raw);
 snapshots[label]={...verify(s),transport_sha256:createHash('sha256').update(raw).digest('hex')};
 return s;
}
let cloneAttempted=false,error=null;
try{
 await step('plan',process.execPath,[join(repo,'experiment','feature-plan.mjs'),root]);
 cloneAttempted=true;
 await step('clone','limactl',['clone','ai-experiment',id,'--mount-none','--start','--tty=false']);
 await shell('environment',`set -euo pipefail
test "$(node --version)" = v24.21.0
test "$(codex --version)" = "codex-cli 0.175.0"
test "$(uname -m)" = aarch64
test "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns)" = 1
test -z "$(printenv SSH_AUTH_SOCK || true)"
test -z "$(findmnt -rn -t virtiofs,9p,fuse.sshfs || true)"
codex -c 'sandbox_mode="workspace-write"' -c 'sandbox_workspace_write.network_access=false' sandbox -- /bin/true
umask 077
mkdir -p ${guest}/workspace
`);
 for(const name of ['snapshot.mjs','phase-deadline.mjs'])await upload('transfer-'+name,join(repo,'experiment',name),guest+'/'+name);
 if(live){
  for(const name of ['codex-phase.mjs','cumulative-usage.mjs','session-accounting.mjs'])await upload('transfer-'+name,join(repo,'evaluation','telemetry',name),guest+'/'+name);
  await shell('fixture','umask 077; mkdir '+guest+'/evidence; printf "export function add(a,b){return a+b;}\n" > '+guest+'/workspace/calculator.mjs');
  async function prompt(label,body){
   const local=join(out,label+'.prompt.txt');
   await writeFile(local,body,{flag:'wx',mode:0o600});
   await upload('prompt-'+label,local,guest+'/'+label+'.prompt.txt');
  }
  async function evidence(label){
   // Export only bounded regular files, never the guest auth directory or raw session directory.
   await shell('pack-evidence-'+label,'node '+guest+'/snapshot.mjs capture '+guest+'/evidence '+guest+'/evidence-'+label+'.json');
   const local=join(out,'evidence-'+label+'.json');
   await step('export-evidence-'+label,'limactl',['copy','--backend=scp',id+':'+guest+'/evidence-'+label+'.json',local]);
   if((await lstat(local)).size>48*1024*1024)throw Error('Evidence size limit');
   const s=JSON.parse(await readFile(local,'utf8'));verify(s);return s;
  }
  function decode(s,name){
   const e=s.entries.find(e=>e.path===name);
   if(!e)throw Error('Missing evidence '+name);
   return Buffer.from(e.data,'base64').toString('utf8');
  }
  async function phase(label,budget,session){
   const args=[guest+'/codex-phase.mjs',guest+'/workspace',guest+'/'+label+'.prompt.txt',guest+'/evidence',label,'gpt-6.2-sol','low',session?'resume':'fresh'];
   if(session){if(!/^[a-f0-9-]{36}$/i.test(session))throw Error('Invalid session');args.push(session)}
   phaseAttempts++;
   let phaseError=null;
   try{await shell(label,'EXPERIMENT_PHASE_SECONDS='+budget+' node '+args.join(' '),{expected:[0,1,124],timeout:(budget+60)*1000})}catch(e){phaseError=e}
   // Preserve partial state even if recorder failed; checkpoint before any next prompt.
   const snap=await checkpoint(label==='implementation'?'initial':'final');
   const exported=await evidence(label);
   if(phaseError)throw phaseError;
   const meta=JSON.parse(decode(exported,label+'.metadata.json'));
   if(meta.exit?.code!==0||meta.timed_out||meta.termination_error||meta.raw_completed_turn_usage?.length!==1||meta.parse_error_count||meta.prompt_sha256!==createHash('sha256').update(await readFile(join(out,label+'.prompt.txt'))).digest('hex')||(session&&meta.thread_id!==session))throw Error(label+' incomplete; partial snapshot/evidence retained');
   return {meta,snap};
  }
  await prompt('implementation','Add a named subtract function to calculator.mjs. Preserve add.');
  const a=await phase('implementation',600);
  // Execute only this disposable generated fixture in the credentialed test VM, not on the Mac.
  await shell('assert-initial','cd '+guest+'/workspace && node --input-type=module -e \'import assert from "node:assert/strict"; import {add,subtract} from "./calculator.mjs"; assert.equal(add(2,3),5); assert.equal(subtract(7,3),4)\'');
  await prompt('remediation','Add finite-number input validation to both functions in the saved file. Throw TypeError for invalid operands.');
  const b=await phase('remediation',300,a.meta.thread_id);
  await shell('assert-final','cd '+guest+'/workspace && node --input-type=module -e \'import assert from "node:assert/strict"; import {add,subtract} from "./calculator.mjs"; for(const f of [add,subtract])for(const x of [NaN,Infinity,-Infinity,"2",null,undefined,true,2n,Symbol(),{},new Number(2)]){assert.throws(()=>f(x,2),TypeError);assert.throws(()=>f(2,x),TypeError)} assert.equal(add(-1.5,2),0.5);assert.equal(subtract(-1.5,2),-3.5)\'');
  await shell('account','node '+guest+'/session-accounting.mjs '+guest+'/evidence implementation remediation');
  const exported=await evidence('accounted');
  const rows=JSON.parse(decode(exported,'normalized-usage.json'));
  if(rows.length!==2)throw Error('Expected two normalized phases');
  telemetry={session_continuity:a.meta.thread_id===b.meta.thread_id,independent_assertions:48,phases:rows,total_tokens:rows.reduce((s,r)=>s+r.total_tokens,0),total_wall_seconds:rows.reduce((s,r)=>s+r.wall_seconds,0)};
 }else{
 await shell('implementation','cd '+guest+'/workspace && node '+guest+'/phase-deadline.mjs 10 node -e \'require("fs").writeFileSync("fixture.txt","initial")\'');
 const initial=await checkpoint('initial');
 if(initial.entries.length!==1||Buffer.from(initial.entries[0].data,'base64').toString()!=='initial')throw Error('Initial snapshot incorrect');
 // This marker stands in for delayed validation; no real feature or prompt is transferred.
 await writeFile(join(out,'validation-marker.txt'),'synthetic remediation',{flag:'wx',mode:0o600});
 await upload('delayed-validation',join(out,'validation-marker.txt'),guest+'/validation-marker.txt');
 await shell('remediation','test -f '+guest+'/validation-marker.txt && cd '+guest+'/workspace && node '+guest+'/phase-deadline.mjs 10 node -e \'require("fs").writeFileSync("fixture.txt","final")\'');
 const final=await checkpoint('final');
 if(final.entries.length!==1||Buffer.from(final.entries[0].data,'base64').toString()!=='final'||snapshots.initial.sha256===snapshots.final.sha256)throw Error('Final snapshot incorrect');
 const timeoutLog=await shell('deadline','node '+guest+'/phase-deadline.mjs 1 node -e \'setInterval(()=>{},1000)\'',{expected:124});
 const deadline=JSON.parse(timeoutLog.trim().split('\n').at(-1));
 if(!deadline.timed_out||deadline.signal!=='SIGKILL'||deadline.kill_error)throw Error('Deadline not enforced');
 }
 const preserved=await readFile(join(out,'initial.json'));
 if(createHash('sha256').update(preserved).digest('hex')!==snapshots.initial.transport_sha256)throw Error('Initial checkpoint changed');
}catch(e){error=String(e)}
finally{
 if(cloneAttempted){try{await step('stop','limactl',['stop',id],{timeout:120000})}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}}
 const report={status:error?(live?'live_check_failed':'dry_run_failed'):(live?'live_check_passed':'dry_run_passed'),checks,snapshots,error,private_evidence:out,model_calls:live?null:0,phase_attempts:phaseAttempts,telemetry,feature_execution_authorised:false,main_execution_authorised:false,isolation_verified:false,limitations:live?'Disposable live task only; assertions run in guest, not independent feature evaluator. No real feature prompts. Partial evidence retained when export succeeds; comprehensive tool isolation and detached-process containment unverified.':'Synthetic process and snapshot transport only; no feature prompt, live recorder or evaluator executed. Process-group termination is not containment of deliberately detached descendants.'};
 await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});console.log(JSON.stringify(report,null,2));if(error)process.exitCode=1;
}
