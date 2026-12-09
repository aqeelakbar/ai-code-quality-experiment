// Targeted integration checks; no model calls or generated application execution.
import {mkdir,writeFile,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const [input,template,...rest]=process.argv.slice(2);
if(!input||!template||!/^ai-[a-z0-9-]+$/.test(template)||template==='ai-experiment'||rest.length)throw Error('Usage: node experiment/integration-preflight.mjs PREPARED_DIRECTORY EVALUATOR_TEMPLATE');
const root=await realpath(resolve(input)),repo=fileURLToPath(new URL('../',import.meta.url));
const suffix=randomBytes(4).toString('hex'),out=join(root,'integration-'+suffix);
await mkdir(out,{mode:0o700});
const checks=[];let error=null,active=null;
async function step(name,bin,args,seconds=120){
 console.log('=== '+name+' ===');
 const r=spawnSync(bin,args,{encoding:'utf8',timeout:seconds*1000,maxBuffer:8*1024*1024});
 await writeFile(join(out,name+'.log'),(r.stdout||'')+'\n--- STDERR ---\n'+(r.stderr||''),{flag:'wx',mode:0o600});
 checks.push({name,exit_code:r.status,error:r.error?.message??null,signal:r.signal});
 if(r.error||r.status!==0)throw Error(name+' failed; inspect private log');
 return r.stdout;
}
async function clone(source,id){
 active=id;
 await step('clone-'+id,'limactl',['clone',source,id,'--mount-none','--start','--tty=false'],180);
}
async function stop(){
 if(active){const id=active;active=null;await step('stop-'+id,'limactl',['stop',id],210)}
}
try{
 await step('plan',process.execPath,[join(repo,'experiment','feature-plan.mjs'),root]);
 await clone(template,'ai-eval-boundary-'+suffix);
 await step('transfer-boundary','limactl',['copy','--backend=scp',join(repo,'experiment','evaluator-boundary.sh'),active+':/tmp/evaluator-boundary.sh']);
 const probe=await step('evaluator-boundary','limactl',['shell',active,'bash','/tmp/evaluator-boundary.sh'],120);
 if(!probe.includes('BOUNDARY_PROBE_PASSED'))throw Error('Missing success marker');
 await stop();
 await clone('ai-experiment','ai-agent-boundary-'+suffix);
 const tools=await step('agent-tools','limactl',['shell',active,'bash','-c',[
  'set -euo pipefail','test "$(codex --version)" = "codex-cli 0.175.0"',
  'test -z "$(printenv SSH_AUTH_SOCK || true)"',
  'test -z "$(findmnt -rn -t virtiofs,9p,fuse.sshfs || true)"',
  'test ! -e "$HOME/AGENTS.md"','test ! -e "$HOME/.codex/AGENTS.md"','test ! -e "$HOME/.codex/AGENTS.override.md"',
  'test ! -e /AGENTS.md','test ! -e /tmp/AGENTS.md',
  'test ! -d /etc/codex || test -z "$(find /etc/codex -type f -print -quit)"',
  'codex -c \'web_search="disabled"\' mcp list --json'
 ].join('\n')]);
 const servers=JSON.parse(tools.trim());
 if(!servers||typeof servers!=='object'||Object.keys(servers).length!==0)throw Error('MCP servers present or unsupported list format');
 await stop();
}catch(e){error=String(e)}
finally{
 if(active)try{await stop()}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}
 const report={status:error?'integration_preflight_failed':'integration_preflight_passed',checks,error,private_evidence:out,model_calls:0,feature_execution_authorised:false,main_execution_authorised:false,isolation_verified:false,limitations:'Synthetic controller boundary and tool configuration checks only; no generated application or actual feature prompt executed. Full tool policy and evaluator execution path require review.'};
 await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report,null,2));if(error)process.exitCode=1;
}
