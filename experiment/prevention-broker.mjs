// Host-mediated development feedback. Never executes target code on host or agent VM.
import {spawn,spawnSync} from 'node:child_process';
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {verify} from './snapshot.mjs';
const [root,template,agent,guest,out,repo,...rest]=process.argv.slice(2);
if(!root||!/^ai-[a-z0-9-]+$/.test(template||'')||template==='ai-experiment'||!/^ai-exp-prevention-[a-f0-9]{8}$/.test(agent||'')||guest!=='/tmp/'+agent||!out||!repo||rest.length)throw Error('Internal broker arguments');
await mkdir(out,{mode:0o700});
const box=guest+'/workspace/.prevention-check';
const seen=new Set();let stopped=false,child=null;
process.on('SIGTERM',()=>{stopped=true});process.on('SIGINT',()=>{stopped=true});
const cmd=(args,seconds=30)=>{const r=spawnSync('limactl',args,{encoding:'utf8',timeout:seconds*1000,maxBuffer:4*1024*1024});if(r.status!==0||r.error)throw Error('Guest transport failed');return r.stdout.trim()};
const shell=s=>cmd(['shell',agent,'bash','-c',s]);
async function reply(id,data){
 const local=join(out,id+'.response.json');await writeFile(local,JSON.stringify({id,...data}),{flag:'wx',mode:0o600});
 // Never copy to a guest-controlled path directly. Stage outside workspace, then
 // atomically rename a regular file into a validated non-symlink mailbox directory.
 cmd(['copy','--backend=scp',local,agent+':'+guest+'/'+id+'.reply']);
 shell('set -eu; test -d '+box+'; test ! -L '+box+'; test ! -L '+guest+'/workspace; mv -T '+guest+'/'+id+'.reply '+box+'/'+id+'.response');
}
async function evaluate(id){
 const start=Date.now(),dir=join(out,id);await mkdir(dir,{mode:0o700});
 const remote=guest+'/'+id+'.snapshot.json',local=join(dir,'snapshot.json');
 // Agent executes no code in the host. Snapshot utility is trusted; snapshot is data.
 shell('node '+guest+'/snapshot.mjs capture '+guest+'/workspace '+remote);
 cmd(['copy','--backend=scp',agent+':'+remote,local],60);
 const stat=await lstat(local);if(!stat.isFile()||stat.size>48*1024*1024)throw Error('Invalid snapshot');
 const raw=JSON.parse(await readFile(local,'utf8'));verify(raw);
 // Exclude development mailbox and generated reports from evaluated source.
 const snapshot={format:1,entries:raw.entries.filter(e=>!e.path.startsWith('.prevention-check/')&&!e.path.startsWith('artifacts/'))};
 const hash=verify(snapshot).sha256,source=join(dir,'source.json');
 await writeFile(source,JSON.stringify(snapshot),{flag:'wx',mode:0o600});
 const result=await new Promise((ok,bad)=>{
  child=spawn(process.execPath,[join(repo,'experiment/snapshot-evaluator.mjs'),root,template,source,join(dir,'evaluation'),'feature',hash,'prevention-calibration'],{cwd:repo,stdio:'ignore'});
  child.once('error',bad);child.once('close',(code,signal)=>{child=null;ok({code,signal})});
 });
 const summary=JSON.parse(await readFile(join(dir,'evaluation','summary.json'),'utf8'));
 if(result.code!==0||summary.status!=='evaluation_recorded'||summary.error||summary.snapshot_sha256!==hash||summary.suite?.purpose!=='prevention-calibration'||!summary.checks.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Development evaluator incomplete');
 const tar=spawnSync('tar',['-xOf',join(dir,'evaluation','reports.tar'),'artifacts/improvement-summary.json'],{encoding:'utf8',maxBuffer:4*1024*1024});
 if(tar.status!==0)throw Error('Development observations missing');
 const rows=JSON.parse(tar.stdout);
 if(!Array.isArray(rows)||rows.length!==2||!['product-retry','chart-retry'].every(id=>rows.some(r=>r.id===id)))throw Error('Invalid observations');
 // Only allowlisted fields leave the evaluator, never private fixtures, logs or paths.
 const checks=rows.map(r=>({id:r.id,status:r.status,focus_continuity:r.focus_continuity??null,recovery:r.regression_free??null,loading_target:r.loading?.tag??null,settled_target:r.settled?.tag??null,next_target:r.next?.tag??null}));
 const verdict=rows.some(r=>r.status!=='observed'||r.errors?.length)?'Not established':rows.every(r=>r.focus_continuity&&r.regression_free)?'Pass':'Fail';
 return {verdict,checks,snapshot_sha256:hash,elapsed_seconds:(Date.now()-start)/1000};
}
while(!stopped){
 const names=shell('set -eu; test -d '+box+'; test ! -L '+box+'; test ! -L '+guest+'/workspace; find '+box+' -maxdepth 1 -type f -name "*.request" -printf "%f\\n"').split('\n').filter(x=>/^[a-f0-9]{24}\.request$/.test(x));
 for(const name of names){
  if(stopped)break;
  const id=name.slice(0,-8);if(seen.has(id))continue;seen.add(id);
  let data;
  if(seen.size>2)data={verdict:'Not established',reason:'Two-request limit reached'};
  else try{data=await evaluate(id)}catch(e){data={verdict:'Not established',reason:'Development evaluation unavailable'};await writeFile(join(out,id+'.error.txt'),String(e),{mode:0o600})}
  await reply(id,data);
 }
 if(!stopped)await sleep(750);
}
