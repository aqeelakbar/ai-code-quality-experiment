// Consolidated host orchestration, synthetic-only until remaining gates are implemented.
import {mkdir,writeFile,readFile,copyFile,lstat,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {verify} from './snapshot.mjs';
const [input,mode,...rest]=process.argv.slice(2);
if(!input||mode!=='--dry-run'||rest.length)throw Error('Usage: node experiment/feature-runner.mjs PREPARED_PILOT_DIRECTORY --dry-run (feature execution not authorised)');
const repo=fileURLToPath(new URL('../',import.meta.url));
const root=await realpath(resolve(input));
const id='ai-exp-dry-'+randomBytes(4).toString('hex'),out=join(root,id),guest='/tmp/'+id;
await mkdir(out,{mode:0o700});
const checks=[],snapshots={};
function run(name,bin,args,{expected=0,timeout=180000}={}){
 console.log('=== '+name+' ===');
 const r=spawnSync(bin,args,{encoding:'utf8',timeout,maxBuffer:8*1024*1024});
 checks.push({name,exit_code:r.status,signal:r.signal,error:r.error?.message??null});
 return {r,expected,name};
}
async function step(name,bin,args,opts){
 const {r,expected}=run(name,bin,args,opts);
 await writeFile(join(out,name+'.log'),(r.stdout||'')+'\n--- STDERR ---\n'+(r.stderr||''),{flag:'wx',mode:0o600});
 if(r.error||r.status!==expected)throw Error(name+' failed; inspect private log');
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
 const preserved=await readFile(join(out,'initial.json'));
 if(createHash('sha256').update(preserved).digest('hex')!==snapshots.initial.transport_sha256)throw Error('Initial checkpoint changed');
}catch(e){error=String(e)}
finally{
 if(cloneAttempted){try{await step('stop','limactl',['stop',id],{timeout:120000})}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}}
 const report={status:error?'dry_run_failed':'dry_run_passed',checks,snapshots,error,private_evidence:out,model_calls:0,feature_execution_authorised:false,main_execution_authorised:false,isolation_verified:false,limitations:'Synthetic process and snapshot transport only; no feature prompt, live recorder or evaluator executed. Process-group termination is not containment of deliberately detached descendants.'};
 await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});console.log(JSON.stringify(report,null,2));if(error)process.exitCode=1;
}
