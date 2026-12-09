// One disposable clone, no feature prompt. No automatic authorisation of main runs.
import {mkdir,readFile,writeFile,copyFile,lstat,realpath} from 'node:fs/promises';
import {join,resolve,dirname,relative,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const input=process.argv[2];
if(!input)throw Error('Usage: node experiment/vm-preflight.mjs PREPARED_PILOT_DIRECTORY');
const repo=fileURLToPath(new URL('../',import.meta.url));
const pilot=await realpath(resolve(input));
const manifest=JSON.parse(await readFile(join(pilot,'manifest.json'),'utf8'));
if(manifest.status!=='prepared_not_authorised_to_execute'||manifest.protocol!=='1.4'||manifest.cli_version!=='codex-cli 0.175.0'||manifest.node!=='v24.21.0'||manifest.model!=='gpt-6.2-sol'||manifest.reasoning_effort!=='low')throw Error('Unexpected pilot manifest');
const id='ai-exp-preflight-'+randomBytes(4).toString('hex');
const out=join(pilot,id),stage=join(out,'stage'),guest='/tmp/'+id;
await mkdir(out,{mode:0o700});await mkdir(stage);await mkdir(join(stage,'baseline'));await mkdir(join(stage,'telemetry'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const base=await realpath(join(pilot,'baseline'));
const paths=new Set();
for(const f of manifest.baseline_files){
 if(typeof f.path!=='string'||!f.path||f.path.split('/').some(x=>!x||x==='.'||x==='..')||paths.has(f.path))throw Error('Invalid manifest path');
 paths.add(f.path);const from=join(base,f.path),to=join(stage,'baseline',f.path);
 if(!(await lstat(from)).isFile()||await realpath(from)!==from||sha(await readFile(from))!==f.sha256)throw Error('Baseline hash mismatch: '+f.path);
 await mkdir(dirname(to),{recursive:true});await copyFile(from,to);
}
if(!paths.has('package-lock.json'))throw Error('Prepared lockfile missing');
for(const name of ['codex-phase.mjs','cumulative-usage.mjs','session-accounting.mjs','disposable-pilot.mjs'])await copyFile(join(repo,'evaluation','telemetry',name),join(stage,'telemetry',name));
const checks=[];
function cmd(name,bin,args,{allowFailure=false,timeout=300000}={}){
 console.log('=== '+name+' ===');
 const r=spawnSync(bin,args,{encoding:'utf8',maxBuffer:16*1024*1024,timeout,env:process.env});
 const row={name,exit_code:r.status,signal:r.signal,error:r.error?.message??null};checks.push(row);
 const log=(r.stdout||'')+'\n--- STDERR ---\n'+(r.stderr||'')+'\n';
 return {row,log,stdout:r.stdout||'',ok:r.status===0&&!r.error,allowFailure};
}
async function step(name,bin,args,options={}){
 const r=cmd(name,bin,args,options);
 await writeFile(join(out,name+'.log'),r.log,{flag:'wx',mode:0o600});
 if(!r.ok&&!r.allowFailure)throw Error(name+' failed; see private evidence directory');
 return r;
}
const shell=(name,script,options)=>step(name,'limactl',['shell',id,'bash','-c',script],options);
let cloned=false,summary=null,error=null;
try{
 await step('archive','tar',['-cf',join(out,'input.tar'),'-C',stage,'.']);
 await step('clone','limactl',['clone','ai-experiment',id,'--mount-none','--start','--tty=false']);
 cloned=true;
 await shell('environment',`set -euo pipefail
test "$(node --version)" = v24.21.0
test "$(codex --version)" = "codex-cli 0.175.0"
test "$(uname -m)" = aarch64
test "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns)" = 1
test -z "$(printenv SSH_AUTH_SOCK || true)"
test -z "$(findmnt -rn -t virtiofs,9p,fuse.sshfs || true)"
codex login status
bwrap --version
codex -c 'sandbox_mode="workspace-write"' -c 'sandbox_workspace_write.network_access=false' sandbox -- /bin/true
echo "PASS: cloned environment and sandbox"
`);
 await shell('network',`set -euo pipefail
ip=$(getent ahostsv4 example.com | awk 'NR==1{print $1}')
test -n "$ip"
curl --noproxy '*' --resolve "example.com:443:$ip" -fsSI --max-time 10 https://example.com >/dev/null
codex -c 'sandbox_mode="workspace-write"' -c 'sandbox_workspace_write.network_access=false' sandbox -- bash -c '
echo SANDBOX_COMMAND_STARTED
set +e
curl --noproxy "*" -sSI --max-time 10 https://example.com >/dev/null
dns=$?
curl --noproxy "*" --resolve "example.com:443:$1" -sSI --max-time 10 https://example.com >/dev/null
direct=$?
echo "DNS_EXIT=$dns DIRECT_EXIT=$direct"
case "$dns" in 6|7|28) ;; *) exit 1;; esac
case "$direct" in 7|28) ;; *) exit 1;; esac
' bash "$ip"
echo "PASS: tested DNS and direct-IP shell routes blocked"
`);
 await shell('guest-directory','umask 077; mkdir '+guest);
 await step('transfer','limactl',['copy','--backend=scp',join(out,'input.tar'),id+':'+guest+'/input.tar']);
 const expected=sha(await readFile(join(out,'input.tar')));
 await shell('dependency-and-build',`set -euo pipefail
cd ${guest}
echo '${expected}  input.tar' | sha256sum -c -
tar -xf input.tar
cd baseline
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
echo "PASS: guest baseline built from candidate lockfile"
`,{timeout:300000});
 const result=await shell('live-telemetry',`set -euo pipefail
cd ${guest}/telemetry
EXPERIMENT_MODEL=gpt-6.2-sol node disposable-pilot.mjs
`,{timeout:300000});
 // Parse summary only; raw session records remain in the disposable guest.
 const begin=result.stdout.indexOf('{\n');
 if(begin<0)throw Error('No telemetry summary');
 summary=JSON.parse(result.stdout.slice(begin).trim());
 if(summary.status!=='passed'||summary.session_continuity!==true||summary.independent_assertions!==48)throw Error('Unexpected telemetry outcome');
 await writeFile(join(out,'guest-pilot-summary.json'),JSON.stringify(summary,null,2)+'\n',{flag:'wx',mode:0o600});
}catch(e){error=String(e)}finally{
 if(cloned){
  const stopped=await step('stop','limactl',['stop',id],{allowFailure:true,timeout:120000});
  if(!stopped.ok)error=(error?error+'; ':'')+'clone stop failed';
 }
 const report={status:error?'failed':'preflight_passed',clone:id,private_evidence:out,checks,telemetry:summary,error,feature_execution_authorised:false,isolation_verified:false,limitations:'Tested shell routes and filesystem configuration only; not comprehensive isolation. Clone retained stopped; no feature prompt or private evaluator transferred.'};
 await writeFile(join(out,'preflight-summary.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report,null,2));
 if(error)process.exitCode=1;
}
