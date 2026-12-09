// Reassess all distinct pilot snapshots without running Codex or changing original evidence.
import {mkdir,readFile,writeFile,realpath} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {verify} from './snapshot.mjs';
const [input,template,...rest]=process.argv.slice(2);
if(!input||!/^ai-[a-z0-9-]+$/.test(template||'')||template==='ai-experiment'||rest.length)throw Error('Usage: reassess-pilots.mjs PREPARED_DIRECTORY EVALUATOR_TEMPLATE');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(root===repo||root.startsWith(repo+sep))throw Error('Private directory required');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const git=args=>{const r=spawnSync('git',args,{cwd:repo,encoding:'utf8'});if(r.status!==0)throw Error('Git failed');return r.stdout.trim()};
if(git(['status','--porcelain','--untracked-files=no']))throw Error('Tracked checkout must be clean');
const commit=git(['rev-parse','HEAD']);
const inventory=[];
const manifestHash=sha(await readFile(join(root,'manifest.json')));
const holdoutHash=sha(await readFile(join(root,'pilot-control','holdouts.json')));
const baselineHash=verify(await read(join(root,'pilot-control','baseline.json'))).sha256;
const files=['evaluation/controls.mjs','evaluation/feature.spec.cjs','evaluation/holdouts.spec.cjs','evaluation/runtime.mjs','evaluation/restricted-suite.mjs','evaluation/performance.mjs','evaluation/fixture-oracle.mjs','evaluation/playwright.config.cjs','evaluation/static.mjs','evaluation/eslint.config.mjs','evaluation/tool-process.mjs','experiment/snapshot-evaluator.mjs','experiment/snapshot.mjs','experiment/restore-snapshot.mjs','experiment/private-cases.mjs','evaluation/baseline.spec.cjs'];
const evaluatorHash=sha(JSON.stringify(await Promise.all(files.map(async p=>[p,sha(await readFile(join(repo,p)))]))));
for(const id of ['C01','D01','A01','B01']){
 const dir=join(root,'pilot-runs',id),r=await read(join(dir,'summary.json')),impl=await read(join(dir,'implementation','summary.json'));
 if(r.id!==id||r.status!=='pilot_recorded'||impl.status!=='implementation_captured'||r.manifest_sha256!==manifestHash||r.holdout_sha256!==holdoutHash||r.baseline_sha256!==baselineHash)throw Error('Pilot evidence mismatch '+id);
 for(const role of ['initial','final']){
  const s=impl.snapshots[role];if(!s)throw Error('Missing snapshot '+id+' '+role);
  const path=join(dir,'implementation',role+'.json'),raw=await readFile(path);
  if(verify(JSON.parse(raw)).sha256!==s.sha256||sha(raw)!==s.transport_sha256)throw Error('Snapshot changed '+id+' '+role);
  if(s.alias_of){if(s.sha256!==impl.snapshots.initial.sha256)throw Error('Invalid alias');continue}
  inventory.push({id,role,path,sha256:s.sha256});
 }
}
if(inventory.length!==6)throw Error('Expected six distinct pilot snapshots');
const out=join(root,'reassessment-'+randomBytes(4).toString('hex'));await mkdir(out,{mode:0o700});
const results=[];let error=null;
try{
 for(const s of inventory){
  if(git(['rev-parse','HEAD'])!==commit||git(['status','--porcelain','--untracked-files=no']))throw Error('Checkout changed during reassessment');
  const dir=join(out,s.id+'-'+s.role);
  console.log('=== '+s.id+' '+s.role+' ===');
  const code=await new Promise((ok,bad)=>{const p=spawn(process.execPath,[join(repo,'experiment/snapshot-evaluator.mjs'),root,template,s.path,dir,'feature',s.sha256],{cwd:repo,stdio:'inherit'});p.once('error',bad);p.once('close',ok)});
  const r=await read(join(dir,'summary.json'));
  if(r.snapshot_sha256!==s.sha256)throw Error('Evaluation hash mismatch');
  const stages=Object.fromEntries((r.suite?.steps||[]).map(x=>[x.name,{status:x.status,test_counts:x.test_counts??null,measurement_status:x.measurement_status??null}]));
  results.push({id:s.id,role:s.role,snapshot_sha256:s.sha256,status:r.status,report_archive_sha256:r.report_archive_sha256,stages,error:r.error});
  await writeFile(join(out,'progress.json'),JSON.stringify(results,null,2),{mode:0o600});
  if(code!==0||r.error||!r.checks?.some(c=>c.name==='stop'&&c.exit_code===0))throw Error('Infrastructure error: '+s.id+' '+s.role+'; retained evidence');
 }
}catch(e){error=String(e)}
const result={status:error?'reassessment_incomplete':'reassessment_recorded',commit,evaluator_sha256:evaluatorHash,manifest_sha256:manifestHash,baseline_sha256:baselineHash,holdout_sha256:holdoutHash,template,results,error,model_calls:0,manual_review:'required',main_execution_authorised:false};
await writeFile(join(out,'summary.json'),JSON.stringify(result,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify(result,null,2));console.log('Private evidence: '+out);if(error)process.exitCode=1;
