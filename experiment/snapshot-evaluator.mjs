// Evaluate a verified snapshot in a new clone of the credential-free template.
import {mkdir,writeFile,readFile,copyFile,lstat,realpath} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {verify} from './snapshot.mjs';
import {validateCases} from './private-cases.mjs';
import {runTool} from '../evaluation/tool-process.mjs';
const [input,template,snapshotFile,output,mode,expectedHash,profile='pilot',...rest]=process.argv.slice(2);
if(!input||!template||!/^ai-[a-z0-9-]+$/.test(template)||template==='ai-experiment'||!snapshotFile||!output||!['baseline','feature'].includes(mode)||!/^[a-f0-9]{64}$/.test(expectedHash||'')||!['pilot','main-initial','main-final','main-baseline','followup','prevention','prevention-calibration'].includes(profile)||(profile==='main-baseline'&&mode!=='baseline')||(profile.startsWith('main-')&&profile!=='main-baseline'&&mode!=='feature')||(['followup','prevention','prevention-calibration'].includes(profile)&&mode!=='feature')||rest.length)throw Error('Internal runner: use pilot-runner.mjs');
const root=await realpath(resolve(input)),repo=fileURLToPath(new URL('../',import.meta.url)),out=resolve(output);
if(!out.startsWith(root+sep))throw Error('Output must be private');
const parent=await realpath(resolve(out,'..'));
if(!parent.startsWith(root+sep))throw Error('Invalid output parent');
const control=join(root,'pilot-control'),id='ai-eval-pilot-'+randomBytes(4).toString('hex'),guest='/tmp/'+id;
await mkdir(out,{mode:0o700});
const stage=join(out,'stage');await mkdir(stage,{mode:0o700});
const checks=[];let attempted=false,error=null,suite=null,archiveHash=null;
const sha=b=>createHash('sha256').update(b).digest('hex');
async function fileHash(file){
 const h=createHash('sha256');for await(const b of createReadStream(file))h.update(b);return h.digest('hex');
}
async function readSnapshot(file){
 const st=await lstat(file);if(!st.isFile()||st.size>48*1024*1024)throw Error('Invalid snapshot file');
 const raw=await readFile(file),data=JSON.parse(raw);return {raw,data,info:verify(data)};
}
async function step(name,bin,args,{seconds=180,expected=[0]}={}){
 console.log('=== '+name+' ===');
 const r=spawnSync(bin,args,{encoding:'utf8',timeout:seconds*1000,maxBuffer:16*1024*1024});
 await writeFile(join(out,name+'.log'),(r.stdout||'')+'\n--- STDERR ---\n'+(r.stderr||''),{flag:'wx',mode:0o600});
 checks.push({name,exit_code:r.status,signal:r.signal,error:r.error?.message??null});
 if(r.error||!expected.includes(r.status))throw Error(name+' failed; inspect private log');
 return r.stdout.trim();
}
const shell=(name,script,opts)=>step(name,'limactl',['shell',id,'bash','-c',script],opts);
try{
 const manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
 const target=await readSnapshot(snapshotFile),baseline=await readSnapshot(join(control,'baseline.json'));
 if(target.info.sha256!==expectedHash)throw Error('Snapshot hash mismatch');
 const inventory=new Map(baseline.data.entries.map(e=>[e.path,e.sha256]));
 if(inventory.size!==manifest.baseline_files.length||manifest.baseline_files.some(f=>inventory.get(f.path)!==f.sha256))throw Error('Trusted cache seed differs from baseline manifest');
 if(mode==='baseline'&&target.info.sha256!==baseline.info.sha256)throw Error('Baseline mode requires trusted baseline snapshot');
 const cases=await readFile(join(profile==='pilot'?control:join(root,'main-control'),'holdouts.json'));validateCases(JSON.parse(cases));
 for(const dir of ['inputs','evaluation','experiment'])await mkdir(join(stage,dir),{mode:0o700});
 await writeFile(join(stage,'inputs','target.json'),target.raw,{mode:0o600});
 await writeFile(join(stage,'inputs','baseline.json'),baseline.raw,{mode:0o600});
 await writeFile(join(stage,'inputs','holdouts.json'),cases,{mode:0o600});
 for(const name of ['playwright.config.cjs','baseline.spec.cjs','feature.spec.cjs','holdouts.spec.cjs','controls.mjs','fixture-oracle.mjs','static.mjs','eslint.config.mjs','runtime.mjs','performance.mjs','tool-process.mjs','restricted-suite.mjs','improvement.mjs','prevention-development-check.mjs'])await copyFile(join(repo,'evaluation',name),join(stage,'evaluation',name));
 for(const name of ['snapshot.mjs','restore-snapshot.mjs','private-cases.mjs'])await copyFile(join(repo,'experiment',name),join(stage,'experiment',name));
 const archive=join(out,'input.tar');await step('archive','tar',['-cf',archive,'-C',stage,'.']);
 const digest=await fileHash(archive);
 attempted=true;await step('clone','limactl',['clone',template,id,'--mount-none','--start','--tty=false']);
 await shell('environment',[
  'set -euo pipefail','test "$(uname -m)" = aarch64','test "$(node --version)" = v24.21.0',
  'test "$(npm --version)" = 11.19.0','test ! -e "$HOME/.codex"',
  'test -z "$(printenv OPENAI_API_KEY || true)"','test -z "$(printenv SSH_AUTH_SOCK || true)"',
  'test -z "$(findmnt -rn -t virtiofs,9p,fuse.sshfs || true)"',
  'test ! -e "$HOME/evaluator-template/evaluation/artifacts"',
  'test ! -e "$HOME/evaluator-template/inputs"',
  'umask 077','mkdir '+guest,
  'cd "$HOME/evaluator-template/evaluation"',
  'echo "e173c5e0a18a3103cd0353691a560dd96fa9367c4958a4042bb967f76bb34681  package-lock.json" | sha256sum -c -',
  'node node_modules/@playwright/test/cli.js --version'
 ].join('\n'));
 await step('transfer','limactl',['copy','--backend=scp',archive,id+':'+guest+'/input.tar']);
 await shell('prepare-controller',[
  'set -euo pipefail','cd '+guest,"echo '"+digest+"  input.tar' | sha256sum -c -",
  'umask 077','chmod 0700 "$HOME/evaluator-template"','tar -xf input.tar -C "$HOME/evaluator-template"',
  'if ! command -v iptables >/dev/null || ! command -v ip6tables >/dev/null; then sudo apt-get update; sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y iptables; fi',
  'iptables --version','ip6tables --version'
 ].join('\n'),{seconds:300});
 console.log('=== isolated evaluation suite ===');
 const r=await runTool('limactl',['shell',id,'bash','-c','cd "$HOME/evaluator-template/evaluation" && node restricted-suite.mjs ../inputs/target.json ../inputs/baseline.json ../inputs/holdouts.json '+mode+' '+(profile==='main-final'?'5':mode==='baseline'?'1':'2')+(['followup','prevention','prevention-calibration'].includes(profile)?' '+profile:'')],{cwd:repo,log:join(out,'suite.log'),seconds:2700});
 checks.push({name:'suite',...r});
 // Even incomplete suites may have useful logs; export before reporting failure.
 await shell('pack','cd "$HOME/evaluator-template/evaluation" && tar -cf '+guest+'/reports.tar artifacts package-lock.json');
 const remoteDigest=(await shell('report-hash','sha256sum '+guest+'/reports.tar')).split(/\s+/)[0];
 const reports=join(out,'reports.tar');
 await step('export','limactl',['copy','--backend=scp',id+':'+guest+'/reports.tar',reports],{seconds:300});
 archiveHash=await fileHash(reports);
 if(archiveHash!==remoteDigest)throw Error('Report transport hash mismatch');
 await shell('stage-summary','cp "$HOME/evaluator-template/evaluation/artifacts/suite-summary.json" '+guest+'/suite-summary.json');
 await step('export-summary','limactl',['copy','--backend=scp',id+':'+guest+'/suite-summary.json',join(out,'suite-summary.json')]);
 suite=JSON.parse(await readFile(join(out,'suite-summary.json'),'utf8'));
 if(suite.lighthouse_repeats_per_profile!==(profile==='main-final'?5:mode==='baseline'?1:2))throw Error('Repeat configuration mismatch');
 if(suite.snapshot_sha256!==expectedHash)throw Error('Evaluation snapshot mismatch');
 if(r.status!=='completed'||suite.error||mode==='baseline'&&!suite.baseline_ready)throw Error('Evaluation incomplete; reports retained');
}catch(e){error=String(e)}
finally{
 if(attempted)try{await step('stop','limactl',['stop',id],{seconds:210})}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}
 const report={status:error?'evaluation_incomplete':'evaluation_recorded',mode,snapshot_sha256:expectedHash,checks,suite,report_archive_sha256:archiveHash,error,model_calls:0,quality_verdict:null,main_execution_authorised:false};
 await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify({status:report.status,mode,snapshot_sha256:expectedHash,report_archive_sha256:archiveHash,error},null,2));if(error)process.exitCode=1;
}
