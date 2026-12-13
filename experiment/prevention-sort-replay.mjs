// Separate post-hoc replay, using the frozen evaluator in a private staging directory.
import {readFile,writeFile,mkdir,realpath,rmdir,rename} from 'node:fs/promises';
import {resolve,join,sep,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawnSync,spawn} from 'node:child_process';
import {verify} from './snapshot.mjs';
const [input,...rest]=process.argv.slice(2);
if(!input||rest.length||process.version!=='v24.21.0')throw Error('Usage with pinned Node: prevention-sort-replay.mjs PRIVATE_ROOT');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url))),dir=join(root,'prevention-v2');
if(root===repo||root.startsWith(repo+sep))throw Error('Private root required');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n',{flag:'wx',mode:0o600});
const git=args=>{const r=spawnSync('git',args,{cwd:repo,maxBuffer:16*1024*1024});if(r.error||r.status!==0)throw Error('Git read failed');return r.stdout};
const raw=await readFile(join(dir,'prepared.json')),p=JSON.parse(raw),digest=sha(raw),gate=await read(join(dir,'ready.json'));
if(p.status!=='prepared_not_authorised'||gate.status!=='prevention_ready'||gate.prepared_sha256!==digest||gate.commit!==p.commit||!/^[a-f0-9]{40}$/.test(p.commit)||!/^ai-[a-z0-9-]+$/.test(p.template)||p.template==='ai-experiment')throw Error('Frozen gate mismatch');
if(sha(await readFile(join(root,'main-control','freeze.json')))!==p.original_freeze_sha256||sha(await readFile(join(root,'main-control','holdouts.json')))!==p.holdout_sha256||verify(await read(join(root,'pilot-control','baseline.json'))).sha256!==p.baseline_sha256)throw Error('Frozen inputs mismatch');
const ids=['A','B','C','D','E','F'].flatMap(c=>[1,2,3,4,5].map(i=>'P-'+c+'0'+i));
if(JSON.stringify(p.plan.map(x=>x.id).sort())!==JSON.stringify(ids.sort()))throw Error('Expected all 30 allocations');
const tarJson=(archive,member)=>{const r=spawnSync('tar',['-xOf',archive,member],{encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024});if(r.error||r.status!==0)throw Error('Missing '+member);return JSON.parse(r.stdout)};
function flatten(report){const out=[];function walk(s){for(const x of s.specs??[])for(const t of x.tests??[])out.push({title:x.title,status:t.status,expected:t.expectedStatus,results:t.results});for(const c of s.suites??[])walk(c)}for(const s of report.suites??[])walk(s);return out}
const titles=['sort name asc','sort name desc'],inputs=[];
for(const a of p.plan){
 const d=join(dir,'runs',a.id),r=await read(join(d,'summary.json')),i=await read(join(d,'implementation','summary.json')),e=await read(join(d,'evaluation','summary.json')),path=join(d,'implementation','initial.json'),b=await readFile(path),archive=join(d,'evaluation','reports.tar');
 if(r.id!==a.id||r.condition!==a.condition||r.block!==a.block||r.status!=='recorded'||r.prepared_sha256!==digest||i.status!=='implementation_captured'||i.phase_attempts!==1||e.status!=='evaluation_recorded'||r.source_sha256!==i.snapshots.initial.sha256||r.source_sha256!==e.snapshot_sha256||sha(b)!==i.snapshots.initial.transport_sha256||verify(JSON.parse(b)).sha256!==r.source_sha256||sha(await readFile(archive))!==r.report_sha256||r.report_sha256!==e.report_archive_sha256)throw Error('Frozen evidence mismatch '+a.id);
 const original=flatten(tarJson(archive,'artifacts/feature.json')).filter(t=>titles.includes(t.title));
 if(original.length!==2||new Set(original.map(t=>t.title)).size!==2)throw Error('Missing original sort evidence '+a.id);
 inputs.push({id:a.id,condition:a.condition,path,hash:r.source_sha256,transport_sha256:sha(b),original_report_sha256:r.report_sha256,original});
}
const files=['experiment/snapshot-evaluator.mjs','experiment/snapshot.mjs','experiment/restore-snapshot.mjs','experiment/private-cases.mjs',...['playwright.config.cjs','baseline.spec.cjs','feature.spec.cjs','holdouts.spec.cjs','controls.mjs','fixture-oracle.mjs','static.mjs','eslint.config.mjs','runtime.mjs','performance.mjs','tool-process.mjs','restricted-suite.mjs','improvement.mjs','prevention-development-check.mjs'].map(x=>'evaluation/'+x)];
const originals=new Map(files.map(f=>[f,git(['show',p.commit+':'+f])]));
for(const [f,b] of originals)if(p.assets?.[f]&&sha(b)!==p.assets[f])throw Error('Frozen asset mismatch '+f);
const src=f=>originals.get(f).toString('utf8');
function once(s,from,to){if(s.split(from).length!==2)throw Error('Unexpected frozen evaluator text: '+from);return s.replace(from,()=>to)}
const feature='evaluation/feature.spec.cjs';
let spec=src(feature);
spec=once(spec,'/name.*(asc|a.z)|a.z.*name/i','/name.*(asc|a.z|a\\s+to\\s+z)|(?:a.z|a\\s+to\\s+z).*name/i');
spec=once(spec,'/name.*(desc|z.a)|z.a.*name/i','/name.*(desc|z.a|z\\s+to\\s+a)|(?:z.a|z\\s+to\\s+a).*name/i');
spec+='\n'+[
 "for(const direction of ['asc','desc'])test('sort control '+direction,async({page})=>{",
 " const option=direction==='asc'?/name.*(asc|a.z|a\\s+to\\s+z)|(?:a.z|a\\s+to\\s+z).*name/i:/name.*(desc|z.a|z\\s+to\\s+a)|(?:z.a|z\\s+to\\s+a).*name/i;",
 " const expected=expectedSelection(100,{sort:'name',direction}).rows.map(r=>r.name);",
 " const wrong=expected.slice().reverse();",
 " const render=names=>'<table><thead><tr><th scope=\"col\">Product</th></tr></thead><tbody>'+names.map(n=>'<tr><td>'+n+'</td></tr>').join('')+'</tbody></table>';",
 " await page.setContent('<label for=\"sort\">Sort by</label><select id=\"sort\"><option>Catalogue order</option><option>Name (A to Z)</option><option>Name (Z to A)</option></select>'+render(expected));",
 " await choose(page,/sort/i,option);",
 " await expect(page.locator('#sort')).toHaveValue(direction==='asc'?'Name (A to Z)':'Name (Z to A)');",
 " await expect(productsTable(page)).toHaveCount(1);",
 " await expect.poll(()=>productNames(productsTable(page))).toEqual(expected);",
 " await namesMatch(page,{sort:'name',direction});",
 " await page.locator('table').evaluate((node,html)=>{node.outerHTML=html},render(wrong));",
 " await expect.poll(()=>productNames(productsTable(page))).toEqual(wrong);",
 " let rejected=false;try{await namesMatch(page,{sort:'name',direction})}catch(e){if(!/toEqual/.test(String(e)))throw e;rejected=true}",
 " expect(rejected).toBe(true);",
 "});"
].join('\n')+'\n';
const controller='evaluation/restricted-suite.mjs';
let suite=src(controller);
suite=once(suite,"'prevention-calibration'].includes(purpose)","'prevention-calibration','sort-replay'].includes(purpose)");
suite=once(suite,"if(ready&&purpose==='prevention-calibration'){","if(ready&&purpose==='sort-replay'){\n  const row=await runController('sort-replay',node,[cli,'test','feature.spec.cjs','--config',config,'--grep','sort (name (asc|desc)|control (asc|desc))$'],240,{EVAL_SUITE_LABEL:'sort-replay'});\n  if(!(await readBrowserResult(row,'sort-replay')))throw Error('Sorting harness error');\n }else if(ready&&purpose==='prevention-calibration'){");
const start=suite.indexOf(" const analysisInstall=await runTarget('analysis-install'"),end=suite.indexOf(" const installed=await runTarget('target-install'",start);
if(start<0||end<=start)throw Error('Unexpected analysis section');
suite=suite.slice(0,start)+" if(purpose!=='sort-replay'){\n"+suite.slice(start,end)+" }\n"+suite.slice(end);
suite=once(suite,"  await runTarget('unit',target,npm,['test'],180);","  if(purpose!=='sort-replay')await runTarget('unit',target,npm,['test'],180);");
const evaluator='experiment/snapshot-evaluator.mjs';
let runner=src(evaluator);
runner=once(runner,"'prevention-calibration'].includes(profile)||","'prevention-calibration','sort-replay'].includes(profile)||");
runner=once(runner,"(['followup','prevention','prevention-calibration'].includes(profile)?","(['followup','prevention','prevention-calibration','sort-replay'].includes(profile)?");
const patched=new Map([[feature,spec],[controller,suite],[evaluator,runner]]);
const lock=join(dir,'active.lock');await mkdir(lock,{mode:0o700});
try{
 const out=join(dir,'sorting-replay-'+randomBytes(4).toString('hex'));await mkdir(out,{mode:0o700});
 const stage=join(out,'controller');await mkdir(stage,{mode:0o700});
 for(const [f,b] of originals){const dest=join(stage,f);await mkdir(dirname(dest),{recursive:true,mode:0o700});await writeFile(dest,patched.get(f)??b,{flag:'wx',mode:0o600});}
 for(const f of patched.keys()){const r=spawnSync(process.execPath,['--check',join(stage,f)],{encoding:'utf8'});if(r.status!==0||r.error)throw Error('Syntax check failed '+f+': '+r.stderr)}
 await save(join(out,'provenance.json'),{purpose:'post_hoc_sorting_verification',frozen_commit:p.commit,prepared_sha256:digest,replay_commit:git(['rev-parse','HEAD']).toString().trim(),model_calls:0,files:files.map(f=>({path:f,original_sha256:sha(originals.get(f)),replay_sha256:sha(patched.get(f)??originals.get(f))})),inputs:inputs.map(({path,...r})=>r)});
 const rows=[];let error=null;
 async function checkpoint(){
  const groups=['A','B','C','D','E','F'].map(c=>{const r=rows.filter(x=>x.condition===c);return {condition:c,allocations:r.length,pass:r.flatMap(x=>x.checks).filter(t=>t.verdict==='Pass').length,fail:r.flatMap(x=>x.checks).filter(t=>t.verdict==='Fail').length,not_established:r.flatMap(x=>x.checks).filter(t=>t.verdict==='Not established').length}});
  const report={status:error?'incomplete':rows.length===30?'complete':'in_progress',model_calls:0,prepared_sha256:digest,groups,rows,error};
  const dest=join(out,'sorting-report.json');await writeFile(dest+'.tmp',JSON.stringify(report,null,2)+'\n',{mode:0o600});await rename(dest+'.tmp',dest);
  const md=['# Post-hoc sorting verification','','Original results retained; name-label matcher widened, frozen expected ordering retained. Each allocation includes positive and negative browser controls.','','| Condition | Allocations | Pass | Fail | Not established |','| --- | ---: | ---: | ---: | ---: |',...groups.map(g=>'| '+[g.condition,g.allocations,g.pass,g.fail,g.not_established].join(' | ')+' |'),'','| Allocation | Direction | Original | Replay |','| --- | --- | --- | --- |',...rows.flatMap(r=>r.checks.map(t=>'| '+[r.id,t.title,t.original_status,t.verdict].join(' | ')+' |')),'','Error: '+(error??'None')];
  await writeFile(join(out,'sorting-report.md.tmp'),md.join('\n')+'\n',{mode:0o600});await rename(join(out,'sorting-report.md.tmp'),join(out,'sorting-report.md'));
 }
 try{
  for(const s of inputs){
   if(sha(await readFile(s.path))!==s.transport_sha256)throw Error('Snapshot changed '+s.id);
   console.log('=== '+s.id+' ===');const dest=join(out,s.id);
   const exit=await new Promise((ok,bad)=>{const child=spawn(process.execPath,[join(stage,evaluator),root,p.template,s.path,dest,'feature',s.hash,'sort-replay'],{cwd:stage,stdio:'inherit'});child.once('error',bad);child.once('close',ok)});
   const e=await read(join(dest,'summary.json')),archive=join(dest,'reports.tar');
   if(exit!==0||e.status!=='evaluation_recorded'||e.error||e.snapshot_sha256!==s.hash||e.suite?.purpose!=='sort-replay'||!e.checks.some(c=>c.name==='stop'&&c.exit_code===0)||sha(await readFile(archive))!==e.report_archive_sha256)throw Error('Infrastructure failure '+s.id);
   const report=tarJson(archive,'artifacts/sort-replay.json'),all=flatten(report);
   if(all.length!==4||new Set(all.map(t=>t.title)).size!==4||report.errors?.length||report.stats.skipped||report.stats.flaky)throw Error('Unexpected assertion inventory '+s.id);
   const controls=['sort control asc','sort control desc'].map(t=>all.find(x=>x.title===t));
   if(controls.some(t=>t?.status!=='expected'||t.results.length!==1||t.results[0].status!=='passed'))throw Error('Positive/negative ordering controls failed '+s.id);
   const checks=titles.map(title=>{
    const t=all.find(x=>x.title===title);if(!t||t.results.length!==1)throw Error('Missing sort result '+title);
    const errors=t.results.flatMap(r=>(r.errors??[]).map(e=>String(e.message??e.value??'')));
    const verdict=t.status==='expected'&&t.results[0].status==='passed'?'Pass':errors.some(e=>/ADAPTER:|strict mode violation|Timeout.*locator/i.test(e))?'Not established':errors.some(e=>/toEqual|expect\.poll/i.test(e))?'Fail':'Not established';
    return {title,original_status:s.original.find(x=>x.title===title).status,verdict,errors};
   });
   rows.push({id:s.id,condition:s.condition,snapshot_sha256:s.hash,original_report_sha256:s.original_report_sha256,replay_report_sha256:e.report_archive_sha256,controls:'passed',checks});await checkpoint();
  }
 }catch(e){error=String(e)}
 await checkpoint();console.log('Report: '+join(out,'sorting-report.md'));if(error){console.error(error);process.exitCode=1}
}finally{await rmdir(lock)}
