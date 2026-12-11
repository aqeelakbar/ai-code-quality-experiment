// Host-side runner for the original four pilot allocations. No main-run entry point.
import {mkdir,writeFile,readFile,copyFile,lstat,realpath} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync,spawn} from 'node:child_process';
import {verify} from './snapshot.mjs';
import {verifyPlan,pilotBudgets} from './run-plan.mjs';
import {hookControl,negativeHash} from './prevention-hook-control.mjs';
const [input,condition,ticket,...rest]=process.argv.slice(2);
if(!input||!condition||!ticket||rest.length)throw Error('Internal runner: use pilot-runner.mjs');
const root=await realpath(resolve(input)),repo=fileURLToPath(new URL('../',import.meta.url));
const policyOnly=condition==='--policy-check';
const approval=(policyOnly||condition==='--provision-check')?null:JSON.parse(await readFile(ticket,'utf8'));
const m=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
const prompts=Object.fromEntries(await Promise.all(['A','B','C','D','validation'].map(async c=>[c,await readFile(join(root,'prompts',c+'.txt'),'utf8')])));
const preparedRaw=await readFile(join(root,'prevention-v2','prepared.json'));
const prepared=JSON.parse(preparedRaw);
const calibrationOnly=condition==='--provision-check';
const run=prepared.plan.find(r=>r.id===condition);
const arm=calibrationOnly?prepared.inputs.F:run?prepared.inputs[run.condition]:null;
if(!policyOnly&&!calibrationOnly){
 const gate=JSON.parse(await readFile(join(root,'prevention-v2','ready.json'),'utf8'));
 if(gate.status!=='prevention_ready'||gate.prepared_sha256!==createHash('sha256').update(preparedRaw).digest('hex')||!run||approval.status!=='prevention_authorised'||approval.id!==condition||approval.prepared_sha256!==gate.prepared_sha256||resolve(ticket)!==join(root,'prevention-v2','runs',condition,'ticket.json'))throw Error('Invalid prevention authorisation');
}
const out=(policyOnly||calibrationOnly)?resolve(ticket):join(dirname(ticket),'implementation'),id='ai-exp-prevention-'+randomBytes(4).toString('hex'),guest='/tmp/'+id;
await mkdir(out,{mode:0o700});
const checks=[],snapshots={},phases=[];let telemetry=null,attempted=false,error=null,phaseAttempts=0,broker=null,brokerExit=null;
const sha=b=>createHash('sha256').update(b).digest('hex');
async function step(name,bin,args,{seconds=180,expected=[0]}={}){
 console.log('=== '+name+' ===');
 const r=spawnSync(bin,args,{encoding:'utf8',timeout:seconds*1000,maxBuffer:16*1024*1024});
 await writeFile(join(out,name+'.log'),(r.stdout||'')+'\n--- STDERR ---\n'+(r.stderr||''),{flag:'wx',mode:0o600});
 checks.push({name,exit_code:r.status,signal:r.signal,error:r.error?.message??null});
 if(r.error||!expected.includes(r.status))throw Error(name+' failed; inspect private log');
 return r;
}
const shell=(name,script,opts)=>step(name,'limactl',['shell',id,'bash','-c',script],opts);
const upload=(name,local,remote)=>step(name,'limactl',['copy','--backend=scp',local,id+':'+remote]);
async function exportSnapshot(label,source){
 await shell('capture-'+label,'node '+guest+'/snapshot.mjs capture '+source+' '+guest+'/'+label+'.json');
 const local=join(out,label+'.json');
 await step('export-'+label,'limactl',['copy','--backend=scp',id+':'+guest+'/'+label+'.json',local]);
 const st=await lstat(local);
 if(!st.isFile()||st.size>48*1024*1024)throw Error('Invalid snapshot transport');
 const raw=await readFile(local),s=JSON.parse(raw);
 return {s,info:{...verify(s),transport_sha256:sha(raw)}};
}
function decode(s,name){const e=s.entries.find(e=>e.path===name);if(!e)throw Error('Missing '+name);return Buffer.from(e.data,'base64').toString('utf8')}
const features=['apps','plugins','remote_plugin','tool_suggest','skill_search','plugin_sharing','multi_agent','hooks','goals','memories'];
function servicePrefix(unit,seconds,cwd){
 return 'sudo systemd-run --unit='+unit+' --wait --pipe --collect --property=User="$(id -un)" --property=WorkingDirectory='+cwd+' --property=KillMode=control-group --property=TimeoutStopSec=5 --property=RuntimeMaxSec='+seconds+' --setenv=HOME="$HOME" --setenv=PATH=/usr/local/bin:/usr/bin:/bin';
}
const restrictions='-c \'web_search="disabled"\' '+features.map(f=>'-c features.'+f+'=false').join(' ');
async function toolPolicy(){
 const result=await shell('agent-tool-policy',[
  'set -euo pipefail','test "$(codex --version)" = "codex-cli 0.175.0"','test "$(node --version)" = v24.21.0',
  'test "$(uname -m)" = aarch64','test "$(sysctl -n kernel.apparmor_restrict_unprivileged_userns)" = 1',
  'test -z "$(printenv SSH_AUTH_SOCK || true)"','test -z "$(findmnt -rn -t virtiofs,9p,fuse.sshfs || true)"',
  'test ! -e "$HOME/AGENTS.md"','test ! -e "$HOME/.codex/AGENTS.md"','test ! -e "$HOME/.codex/AGENTS.override.md"',
  'test ! -e /AGENTS.md','test ! -e /tmp/AGENTS.md',
  'test -z "$(printenv CODEX_HOME || true)" || test "$CODEX_HOME" = "$HOME/.codex"',
  'test ! -d /etc/codex || test -z "$(find /etc/codex -type f -print -quit)"',
  'codex '+restrictions+' features list'
 ].join('\n'));
 for(const f of features){const row=result.stdout.split(/\r?\n/).find(l=>l.trim().split(/\s+/)[0]===f);if(!row||row.trim().split(/\s+/).at(-1)!=='false')throw Error('Feature restriction not confirmed: '+f)}
 const mcp=JSON.parse((await shell('agent-mcp','codex '+restrictions+' mcp list --json')).stdout);
 if(!mcp||typeof mcp!=='object'||Object.keys(mcp).length)throw Error('Unexpected MCP servers');
 // Verify the same guest-user systemd execution context before any model call.
 await shell('agent-cgroup-sandbox',servicePrefix('experiment-agent-sandbox',30,'/tmp')+' /usr/local/bin/codex -c \'sandbox_mode="workspace-write"\' -c \'sandbox_workspace_write.network_access=false\' sandbox -- /bin/true',{seconds:45});
 // Repeat the direct-IP/DNS shell checks for this actual clone.
 await shell('agent-network',[
  'set -euo pipefail','ip=$(getent ahostsv4 example.com | awk \'NR==1{print $1}\')','test -n "$ip"',
  'curl --noproxy "*" --resolve "example.com:443:$ip" -fsSI --max-time 10 https://example.com >/dev/null',
  'codex -c \'sandbox_mode="workspace-write"\' -c \'sandbox_workspace_write.network_access=false\' sandbox -- bash -c \'set +e; curl --noproxy "*" -sSI --max-time 5 https://example.com >/dev/null; dns=$?; curl --noproxy "*" --resolve "example.com:443:$1" -sSI --max-time 5 https://example.com >/dev/null; direct=$?; case "$dns" in 6|7|28) ;; *) exit 1;; esac; case "$direct" in 7|28) ;; *) exit 1;; esac\' bash "$ip"'
 ].join('\n'));
}
function startBroker(label){
 if(broker)throw Error('Broker already active');
 broker=spawn(process.execPath,[join(repo,'experiment/prevention-broker.mjs'),root,prepared.template,id,guest,join(out,label),repo],{cwd:repo,stdio:'inherit'});
 brokerExit=new Promise(resolve=>{broker.once('error',e=>resolve({error:String(e)}));broker.once('close',(code,signal)=>resolve({code,signal}))});
}
async function stopBroker(){
 if(!broker)return;
 broker.kill('SIGTERM');const result=await brokerExit;broker=null;
 if(result.error||result.code!==0)throw Error('Feedback broker did not stop cleanly: '+JSON.stringify(result));
}
async function phase(label,body,budget,session=null){
 const local=join(out,label+'.prompt.txt');await writeFile(local,body,{flag:'wx',mode:0o600});
 await upload('prompt-'+label,local,guest+'/'+label+'.prompt.txt');
 const args=[guest+'/codex-phase.mjs',guest+'/workspace',guest+'/'+label+'.prompt.txt',guest+'/evidence',label,m.model,m.reasoning_effort,session?'resume':'fresh'];
 if(session){if(!/^[a-f0-9-]{36}$/i.test(session))throw Error('Invalid session ID');args.push(session)}
 phaseAttempts++;
 let recorderStatus=null,recorderError=null,checkpointError=null,evidenceError=null,meta=null,toolEvents=[];
 const unit='experiment-agent-'+label;
 try{recorderStatus=(await shell(label,servicePrefix(unit,budget+30,guest+'/workspace')+' --setenv=EXPERIMENT_RESTRICT_TOOLS=1 --setenv=EXPERIMENT_PHASE_SECONDS='+budget+' /usr/local/bin/node '+args.join(' '),{seconds:budget+60,expected:[0,1,124]})).status}catch(e){recorderError=String(e)}
 // A detached ordinary process still belongs to this service cgroup.
 // Never checkpoint a workspace while the service may still be running.
 await shell('quiesce-'+label,'sudo systemctl stop '+unit+'.service 2>/dev/null || true; state=$(sudo systemctl is-active '+unit+'.service 2>/dev/null || true); case "$state" in inactive|failed|unknown) ;; *) exit 1;; esac',{seconds:30});
 const role=label==='implementation'?'initial':'final';
 try{snapshots[role]=(await exportSnapshot(role,guest+'/workspace')).info}catch(e){checkpointError=String(e)}
 try{
  const {s}=await exportSnapshot('evidence-'+label,guest+'/evidence');
  meta=JSON.parse(decode(s,label+'.metadata.json'));
  // Audit observed event types, not hidden tool availability.
  for(const line of decode(s,label+'.stdout.jsonl').split(/\r?\n/).filter(Boolean)){
   let event;try{event=JSON.parse(line)}catch{continue}
   if(event.item&&/(mcp|web_search|tool_search|dynamic_tool|collab|computer_use|browser_tool)/i.test(event.item.type||''))toolEvents.push({type:event.item.type,id:event.item.id??null});
  }
 }catch(e){evidenceError=String(e)}
 const row={phase:label,recorder_status:recorderStatus,recorder_error:recorderError,snapshot_error:checkpointError,evidence_error:evidenceError,observed_external_tool_events:toolEvents,completed:false,timed_out:meta?.timed_out??null,thread_id:meta?.thread_id??null,wall_seconds:meta?.wall_seconds??null};
 row.completed=recorderStatus===0&&/^[a-f0-9-]{36}$/i.test(meta?.thread_id||'')&&!recorderError&&!checkpointError&&!evidenceError&&!toolEvents.length&&meta?.exit?.code===0&&!meta.timed_out&&!meta.termination_error&&!meta.parse_error_count&&meta.raw_completed_turn_usage?.length===1&&meta.prompt_sha256===sha(body)&&meta.requested_web_search==='disabled'&&JSON.stringify(meta.requested_disabled_features)===JSON.stringify(features)&&(!session||meta.thread_id===session);
 phases.push(row);
 await writeFile(join(out,'phase-journal.json'),JSON.stringify(phases,null,2),{mode:0o600});
 return row;
}
try{
 await step('plan',process.execPath,[join(repo,'experiment','feature-plan.mjs'),root]);
 attempted=true;await step('clone','limactl',['clone','ai-experiment',id,'--mount-none','--start','--tty=false']);
 await toolPolicy();
 if(!policyOnly && !arm)throw Error('Missing intervention');
 if(!policyOnly){
 await shell('workspace','umask 077; mkdir -p '+guest+'/workspace '+guest+'/evidence');
 const stage=join(out,'baseline-stage');await mkdir(stage,{mode:0o700});
 for(const f of m.baseline_files){const source=join(root,'baseline',f.path),dest=join(stage,f.path);if(sha(await readFile(source))!==f.sha256)throw Error('Baseline changed');await mkdir(dirname(dest),{recursive:true});await copyFile(source,dest)}
 const archive=join(out,'baseline.tar');await step('archive','tar',['-cf',archive,'-C',stage,'.']);
 await upload('transfer-baseline',archive,guest+'/baseline.tar');
 await shell('baseline-install',[
  'set -euo pipefail','cd '+guest,"echo '"+sha(await readFile(archive))+"  baseline.tar' | sha256sum -c -",
  'tar -xf baseline.tar -C workspace','cd workspace','npm ci --ignore-scripts --no-audit --no-fund'
 ].join('\n'),{seconds:300});
 await upload('transfer-snapshot',join(repo,'experiment','snapshot.mjs'),guest+'/snapshot.mjs');
 for(const name of ['codex-phase.mjs','cumulative-usage.mjs','session-accounting.mjs'])await upload('transfer-'+name,join(repo,'evaluation','telemetry',name),guest+'/'+name);
 const baseline=await exportSnapshot('baseline-verified',guest+'/workspace');
 const actual=new Map(baseline.s.entries.map(e=>[e.path,e.sha256]));
 if(actual.size!==m.baseline_files.length||m.baseline_files.some(f=>actual.get(f.path)!==f.sha256))throw Error('Installed baseline differs from manifest');
 for(const [p,body] of Object.entries(arm.files)){
  if(p!=='src/useRecoveryFocus.ts')throw Error('Unexpected intervention path');
  const local=join(out,'recovery-hook.ts');await writeFile(local,body,{flag:'wx',mode:0o600});await upload('hook',local,guest+'/workspace/'+p);
 }
 if(arm.tests){
  await shell('check-dir','mkdir -p '+guest+'/workspace/.prevention-check');
  await upload('development-client',join(repo,'experiment','prevention-client.mjs'),guest+'/workspace/.prevention-check/retry.mjs');
 }
 if(calibrationOnly){
  // Run actual file client under unchanged sandbox policy on a known bad snapshot,
  // then on the same snapshot with the supplied recovery hook integrated.
  const raw=JSON.parse(await readFile(join(root,'main-runs','M-C01','implementation','initial.json'),'utf8'));
  if(verify(raw).sha256!==negativeHash)throw Error('Negative control hash mismatch');
  await upload('transfer-restore',join(repo,'experiment','restore-snapshot.mjs'),guest+'/restore-snapshot.mjs');
  for(const [label,snapshot,expected,exitCode] of [['negative',raw,'Fail',1],['hook',hookControl(raw),'Pass',0]]){
   const local=join(out,label+'.json');await writeFile(local,JSON.stringify(snapshot),{flag:'wx',mode:0o600});
   await upload('control-'+label,local,guest+'/'+label+'.json');
   await shell('restore-'+label,'set -eu; mv '+guest+'/workspace '+guest+'/workspace-before-'+label+'; node '+guest+'/restore-snapshot.mjs '+guest+'/'+label+'.json '+guest+'/workspace; mkdir '+guest+'/workspace/.prevention-check');
   await upload('client-'+label,join(repo,'experiment','prevention-client.mjs'),guest+'/workspace/.prevention-check/retry.mjs');
   startBroker('feedback-'+label);
   try{
    const result=await shell('handoff-'+label,servicePrefix('experiment-handoff-'+label,260,guest+'/workspace')+' /usr/local/bin/codex -c \'sandbox_mode="workspace-write"\' -c \'sandbox_workspace_write.network_access=false\' sandbox -- /usr/local/bin/node .prevention-check/retry.mjs',{seconds:280,expected:[exitCode]});
    const response=JSON.parse(result.stdout.trim());
    if(response.verdict!==expected||response.snapshot_sha256!==verify(snapshot).sha256||response.checks?.length!==2||!response.checks.every(x=>x.status==='observed'&&x.recovery===true&&x.focus_continuity===(expected==='Pass')))throw Error('End-to-end handoff control mismatch '+label);
    checks.push({name:label==='hook'?'hook-integration-calibration':'negative-handoff-calibration',exit_code:0,signal:null,error:null,snapshot_sha256:response.snapshot_sha256,elapsed_seconds:response.elapsed_seconds});
   }finally{await stopBroker()}
  }
 }
 if(!calibrationOnly){
 if(arm.tests)startBroker('feedback');
 try{await phase('implementation',arm.prompt,prepared.budget_seconds)}finally{await stopBroker()}

 if(phases.length===1&&phases.every(p=>p.completed)){
  try{
   await shell('account','node '+guest+'/session-accounting.mjs '+guest+'/evidence '+phases.map(p=>p.phase).join(' '));
   const {s}=await exportSnapshot('evidence-accounted',guest+'/evidence');
   const rows=JSON.parse(decode(s,'normalized-usage.json'));
   telemetry={phases:rows,total_tokens:rows.reduce((n,r)=>n+r.total_tokens,0),total_wall_seconds:rows.reduce((n,r)=>n+r.wall_seconds,0)};
  }catch(e){error='Accounting unresolved: '+String(e)}
 }else error='One or more phases incomplete; retained available evidence, no retry';
 }
 }
}catch(e){error=String(e)}
finally{
 if(broker)try{await stopBroker()}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}
 if(attempted)try{await step('stop','limactl',['stop',id],{seconds:210})}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}
 const report={status:(policyOnly||calibrationOnly)?(error?'policy_check_failed':'policy_check_passed'):(error?'implementation_incomplete':'implementation_captured'),id:condition,checks,snapshots,phases,telemetry,error,phase_attempts:phaseAttempts,main_execution_authorised:false,isolation_verified:false,limitations:'Requested and inspected tool configuration, tested shell routes and audited observed JSONL tool event types. Agent phases run in bounded systemd service control groups; the VM is stopped after each run. Hidden or unobserved provider tools and deliberate service escape are not attested. Partial evidence retained where export succeeds.'};
 await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({status:report.status,id:condition,phase_attempts:phaseAttempts,snapshots:Object.keys(snapshots),error},null,2));if(error)process.exitCode=1;
}
