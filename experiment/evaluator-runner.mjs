// One host command, trusted baseline only. Fresh unauthenticated VM; no agent template.
import {mkdir,writeFile,readFile,copyFile,lstat,realpath} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
const [input,mode,...rest]=process.argv.slice(2);
if(!input||mode!=='--baseline-smoke'||rest.length)throw Error('Usage: node experiment/evaluator-runner.mjs PREPARED_PILOT_DIRECTORY --baseline-smoke');
const repo=fileURLToPath(new URL('../',import.meta.url)),root=await realpath(resolve(input));
const id='ai-eval-'+randomBytes(4).toString('hex'),out=join(root,id),stage=join(out,'stage'),guest='/tmp/'+id;
await mkdir(out,{mode:0o700});await mkdir(stage);await mkdir(join(stage,'target'));await mkdir(join(stage,'evaluation'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const checks=[];let attempted=false,error=null,suite=null;
async function step(name,bin,args,{timeout=600000,expected=[0]}={}){
 console.log('=== '+name+' ===');
 const r=spawnSync(bin,args,{encoding:'utf8',timeout,maxBuffer:32*1024*1024});
 checks.push({name,exit_code:r.status,signal:r.signal,error:r.error?.message??null});
 await writeFile(join(out,name+'.log'),(r.stdout||'')+'\n--- STDERR ---\n'+(r.stderr||''),{flag:'wx',mode:0o600});
 if(r.error||!expected.includes(r.status))throw Error(name+' failed; inspect private log');
 return r;
}
const shell=(name,script,options)=>step(name,'limactl',['shell',id,'bash','-c',script],options);
try{
 await step('plan',process.execPath,[join(repo,'experiment','feature-plan.mjs'),root]);
 const manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
 for(const f of manifest.baseline_files){
  const source=join(root,'baseline',f.path),dest=join(stage,'target',f.path);
  if(sha(await readFile(source))!==f.sha256)throw Error('Baseline changed');
  await mkdir(dirname(dest),{recursive:true});await copyFile(source,dest);
 }
 // Only trusted evaluator files; no telemetry, prompts or credentials.
 for(const name of ['package.json','playwright.config.cjs','baseline.spec.cjs','feature.spec.cjs','controls.mjs','fixture-oracle.mjs','static.mjs','eslint.config.mjs','runtime.mjs','performance.mjs','run-suite.mjs','tool-process.mjs'])await copyFile(join(repo,'evaluation',name),join(stage,'evaluation',name));
 const archive=join(out,'input.tar');
 await step('archive','tar',['-cf',archive,'-C',stage,'.']);
 const digest=sha(await readFile(archive));
 attempted=true;
 await step('create','limactl',['start','--name='+id,'--vm-type=vz','--mount-none','--cpus=4','--memory=4','--disk=20','--containerd=none','--tty=false','template:ubuntu-24.04']);
 await shell('environment',[
  'set -euo pipefail','test "$(uname -m)" = aarch64','test -z "$(printenv SSH_AUTH_SOCK || true)"','test -z "$(findmnt -rn -t virtiofs,9p,fuse.sshfs || true)"',
  'test ! -e "$HOME/.codex/auth.json"','test ! -e "$HOME/.codex"','test -z "$(printenv OPENAI_API_KEY || true)"','umask 077','mkdir '+guest,
  'cat /etc/os-release','uname -a'
 ].join('\n'));
 await step('transfer','limactl',['copy','--backend=scp',archive,id+':'+guest+'/input.tar']);
 await shell('provision',[
  'set -euo pipefail','cd '+guest,"echo '"+digest+"  input.tar' | sha256sum -c -",'tar -xf input.tar',
  'curl -fsSLO https://nodejs.org/dist/v24.21.0/node-v24.21.0-linux-arm64.tar.xz',
  'curl -fsSLO https://nodejs.org/dist/v24.21.0/SHASUMS256.txt',
  'grep " node-v24.21.0-linux-arm64.tar.xz$" SHASUMS256.txt | sha256sum -c -',
  'sudo tar -xJf node-v24.21.0-linux-arm64.tar.xz -C /usr/local --strip-components=1',
  'test "$(node --version)" = v24.21.0','cd evaluation','npm install --ignore-scripts --no-audit --no-fund',
  'npx --no-install playwright install --with-deps chromium','node --version','npm --version'
 ].join('\n'),{timeout:900000});
 let suiteError=null;
 try{await shell('suite','cd '+guest+'/evaluation && node run-suite.mjs ../target --baseline-smoke',{expected:[0,1],timeout:1800000})}catch(e){suiteError=e}
 // Baseline trusted reports only. Retain archive as data, do not extract on host.
 await shell('pack','cd '+guest+'/evaluation && tar -cf '+guest+'/reports.tar artifacts package-lock.json');
 await step('export','limactl',['copy','--backend=scp',id+':'+guest+'/reports.tar',join(out,'reports.tar')]);
 await step('export-summary','limactl',['copy','--backend=scp',id+':'+guest+'/evaluation/artifacts/suite-summary.json',join(out,'suite-summary.json')]);
 suite=JSON.parse(await readFile(join(out,'suite-summary.json'),'utf8'));
 if(suiteError)throw suiteError;
 if(!suite.all_steps_completed)throw Error('Baseline smoke contains failed or unassessed steps');
}catch(e){error=String(e)}
finally{
 if(attempted){try{await step('stop','limactl',['stop',id],{timeout:120000})}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}}
 const report={status:error?'baseline_smoke_failed':'baseline_smoke_passed',checks,suite,error,private_evidence:out,model_calls:0,feature_execution_authorised:false,evaluator_frozen:false,limitations:'Trusted baseline only. No agent credentials intentionally supplied. No generated snapshots or private holdouts executed. Separate controller/target boundary, network policy and locked evaluator still required.'};
 await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report,null,2));if(error)process.exitCode=1;
}
