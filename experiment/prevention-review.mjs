// Offline, data-only review. No agent execution, VM, network or changes to frozen evidence.
import {readFile,readdir,mkdir,writeFile,lstat,realpath} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {verify} from './snapshot.mjs';
const [input,...rest]=process.argv.slice(2);
if(!input||rest.length)throw Error('Usage: prevention-review.mjs ORIGINAL_PRIVATE_ROOT');
const root=await realpath(resolve(input)),dir=join(root,'prevention-v2');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const raw=await readFile(join(dir,'prepared.json')),prepared=JSON.parse(raw),digest=sha(raw);
const ready=await read(join(dir,'ready.json'));
if(ready.status!=='prevention_ready'||ready.prepared_sha256!==digest||ready.commit!==prepared.commit||prepared.plan.length!==30||new Set(prepared.plan.map(a=>a.id)).size!==30)throw Error('Frozen plan mismatch');
const baseline=await read(join(root,'pilot-control','baseline.json'));
if(verify(baseline).sha256!==prepared.baseline_sha256)throw Error('Baseline mismatch');
const snapshot=async (path,hash,transport)=>{const b=await readFile(path);if(transport&&sha(b)!==transport)throw Error('Transport mismatch '+path);const s=JSON.parse(b);if(hash&&verify(s).sha256!==hash)throw Error('Snapshot mismatch '+path);verify(s);return s};
const entry=(s,p)=>s.entries.find(e=>e.path===p);
const body=e=>e?Buffer.from(e.data,'base64').toString('utf8'):null;
const jsonEntry=(s,p)=>JSON.parse(body(entry(s,p))??'null');
const app=s=>({format:1,entries:s.entries.filter(e=>!e.path.startsWith('.prevention-check/')&&!e.path.startsWith('artifacts/'))});
const src=s=>s.entries.filter(e=>e.path.startsWith('src/')&&/\.(tsx?|jsx?|css|scss)$/.test(e.path));
const safeJson=(archive,name,optional=false)=>{
 const r=spawnSync('tar',['-xOf',archive,name],{encoding:'utf8',maxBuffer:32*1024*1024,timeout:30000});
 if(r.status!==0||r.error){if(optional)return null;throw Error('Missing archive member '+name)}
 return JSON.parse(r.stdout);
};
function tests(report){
 const all=[];
 function walk(s,parents=[]){const path=[...parents,s.title].filter(Boolean);for(const spec of s.specs??[])for(const t of spec.tests??[])all.push({title:[...path,spec.title].join(' / '),expected:t.expectedStatus,status:t.status,results:(t.results??[]).map(r=>({status:r.status,errors:(r.errors??[]).map(e=>String(e.message??e.value??'').replace(/\u001b\[[0-9;]*m/g,'').slice(0,3000))}))});for(const child of s.suites??[])walk(child,path)}
 for(const s of report.suites??[])walk(s);
 return {stats:report.stats,failures:all.filter(t=>t.status==='unexpected'||t.results.some(r=>r.status==='failed'&&t.expected!=='failed')),tests:all.length};
}
function hookReview(s,condition){
 const hook=entry(s,'src/useRecoveryFocus.ts'),provided=prepared.inputs[condition].files['src/useRecoveryFocus.ts'];
 const refs=src(s).filter(e=>e.path!=='src/useRecoveryFocus.ts'&&/\buseRecoveryFocus\b/.test(body(e))).map(e=>{const t=body(e),lines=t.split(/\r?\n/);return {path:e.path,import_reference:/import[\s\S]{0,200}useRecoveryFocus[\s\S]{0,150}from\s*['"][^'"]*useRecoveryFocus/.test(t),call_reference:/\buseRecoveryFocus\s*\(/.test(t),excerpts:lines.flatMap((line,i)=>/\b(useRecoveryFocus|headingRef|recover)\b/.test(line)?[{line:i+1,text:line.slice(0,500)}]:[]).slice(0,20)}});
 return {provided:!!provided,present:!!hook,unchanged:provided&&hook?sha(provided)===hook.sha256:null,references:refs,classification:provided?(refs.some(r=>r.import_reference&&r.call_reference)?'import_and_call_observed':hook?'present_without_detected_call':'not_present'):'not_supplied',limitation:'Lexical references are not proof of runtime execution; inspect excerpts and behavioural evidence.'};
}
function focus(rows){return rows.filter(r=>['product-retry','chart-retry'].includes(r.id)).map(r=>({id:r.id,status:r.status,focus_continuity:r.focus_continuity,regression_free:r.regression_free,loading:r.loading,settled:r.settled,next:r.next,errors:r.errors,error:r.error}))}
function outcome(rows){const a=focus(rows);return a.length!==2||a.some(r=>r.status!=='observed'||r.errors?.length)?'Not established':a.every(r=>r.focus_continuity&&r.regression_free)?'Pass':'Fail'}
async function feedback(path,events,final){
 let files;try{files=await readdir(path)}catch(e){if(e.code==='ENOENT')return [];throw e}
 const result=[];
 for(const f of files.filter(f=>/^[a-f0-9]{24}\.response\.json$/.test(f))){
  const response=await read(join(path,f)),id=f.slice(0,24);
  if(response.id!==id)throw Error('Feedback ID mismatch');
  const commands=events.filter(e=>e.type==='item.completed'&&e.item?.type==='command_execution'&&String(e.item.aggregated_output??'').includes(id));
  const received=commands.length===1?commands[0]:null;
  let verified=false,observations=null,changeToFinal=null,source=null;
  if(response.snapshot_sha256){
   source=await snapshot(join(path,id,'source.json'),response.snapshot_sha256);
   const ev=await read(join(path,id,'evaluation','summary.json')),archive=join(path,id,'evaluation','reports.tar');
   if(ev.status!=='evaluation_recorded'||ev.snapshot_sha256!==response.snapshot_sha256||ev.suite?.purpose!=='prevention-calibration'||sha(await readFile(archive))!==ev.report_archive_sha256)throw Error('Feedback evidence mismatch');
   observations=safeJson(archive,'artifacts/improvement-summary.json');
   if(outcome(observations)!==response.verdict)throw Error('Feedback verdict mismatch');
   verified=true;changeToFinal=verify(app(final)).sha256!==response.snapshot_sha256;
  }
  result.push({id,verdict:response.verdict,verified,received:!!received,event_index:received?events.indexOf(received):null,elapsed_seconds:response.elapsed_seconds??null,snapshot_sha256:response.snapshot_sha256??null,changeToFinal,observations:observations?focus(observations):null,reason:response.reason??null});
 }
 return result.sort((a,b)=>(a.event_index??Infinity)-(b.event_index??Infinity));
}
function processPath(feedback,events,finalVerdict){
 const observed=feedback.filter(r=>r.verified&&r.received);
 const failed=observed.find(r=>r.verdict==='Fail');
 if(failed&&finalVerdict==='Pass'&&failed.changeToFinal){
  const laterEdit=events.some((e,i)=>i>failed.event_index&&e.type==='item.completed'&&e.item?.type==='file_change');
  const laterPass=observed.find(r=>r.event_index>failed.event_index&&r.verdict==='Pass'&&r.snapshot_sha256!==failed.snapshot_sha256);
  return {classification:laterPass?'observed_fail_changed_snapshot_pass':'observed_fail_changed_final_pass',later_file_change_event:laterEdit,limitation:'Ordered failure receipt and changed passing snapshot; causal attribution to feedback not established.'};
 }
 if(observed[0]?.verdict==='Pass')return {classification:'first_observed_development_pass',limitation:'Earlier unobserved failures cannot be ruled out.'};
 return {classification:'unknown',limitation:'No verified ordered failure-to-pass evidence; final outcome alone cannot establish prevention.'};
}
const rows=[];
for(const a of prepared.plan){
 const d=join(dir,'runs',a.id),i=await read(join(d,'implementation','summary.json')),r=await read(join(d,'summary.json')),e=await read(join(d,'evaluation','summary.json'));
 if(r.id!==a.id||r.condition!==a.condition||r.block!==a.block||r.prepared_sha256!==digest||r.status!=='recorded'||i.phase_attempts!==1||i.status!=='implementation_captured'||e.status!=='evaluation_recorded'||e.snapshot_sha256!==r.source_sha256||i.snapshots.initial.sha256!==r.source_sha256||e.report_archive_sha256!==r.report_sha256)throw Error('Allocation identity mismatch '+a.id);
 const s=await snapshot(join(d,'implementation','initial.json'),r.source_sha256,i.snapshots.initial.transport_sha256);
 const archive=join(d,'evaluation','reports.tar');
 if(sha(await readFile(archive))!==r.report_sha256)throw Error('Archive mismatch '+a.id);
 const observations=safeJson(archive,'artifacts/improvement-summary.json');
 if(outcome(observations)!==r.verdict)throw Error('Final outcome mismatch '+a.id);
 const publicTests=tests(safeJson(archive,'artifacts/feature.json')),holdouts=tests(safeJson(archive,'artifacts/holdouts.json'));
 if(publicTests.stats.expected+'/'+publicTests.stats.unexpected!==r.public||holdouts.stats.expected+'/'+holdouts.stats.unexpected!==r.holdouts)throw Error('Test count mismatch '+a.id);
 const evidence=await snapshot(join(d,'implementation','evidence-accounted.json'));
 const events=body(entry(evidence,'implementation.stdout.jsonl')).split(/\r?\n/).filter(Boolean).map(JSON.parse);
 const meta=jsonEntry(evidence,'implementation.metadata.json');
 if(meta.prompt_sha256!==prepared.inputs[a.condition].prompt_sha256||meta.thread_id!==i.phases[0].thread_id)throw Error('Agent evidence mismatch '+a.id);
 const usage=jsonEntry(evidence,'normalized-usage.json');
 if(JSON.stringify(usage)!==JSON.stringify(i.telemetry.phases)||JSON.stringify(i.telemetry)!==JSON.stringify(r.telemetry))throw Error('Usage mismatch '+a.id);
 const responses=await feedback(join(d,'implementation','feedback'),events,s);
 if(!prepared.inputs[a.condition].tests&&responses.length)throw Error('Unexpected feedback intervention '+a.id);
 const staticSnapshot=safeJson(archive,'artifacts/static-evidence.json',true);
 let diagnostics=null;
 if(staticSnapshot){verify(staticSnapshot);const report=jsonEntry(staticSnapshot,'static.json');if(report){diagnostics={commands:report.commands.map(c=>({name:c.name,status:c.status,exit_code:c.exitCode})),duplicate_css_declarations:report.css.reduce((n,c)=>n+c.duplicateDeclarations,0),eslint:null};const lint=report.commands.find(c=>c.name==='eslint');if(lint?.status!=='tool_error'&&lint?.stdout){try{const entries=JSON.parse(lint.stdout);diagnostics.eslint={errors:entries.reduce((n,x)=>n+x.errorCount,0),warnings:entries.reduce((n,x)=>n+x.warningCount,0)}}catch{}}}}
 const source=src(s),baseFiles=new Map(src(baseline).map(e=>[e.path,e.sha256]));
 const row={id:a.id,condition:a.condition,block:a.block,verdict:r.verdict,public:publicTests,holdouts,telemetry:r.telemetry,focus:focus(observations),hook:hookReview(s,a.condition),feedback:responses,process:processPath(responses,events,r.verdict),source:{files:source.length,bytes:source.reduce((n,e)=>n+e.bytes,0),changed_or_added:source.filter(e=>baseFiles.get(e.path)!==e.sha256).length},static:diagnostics,unit:e.suite.steps.find(x=>x.name==='unit')?.status??null,build:e.suite.steps.find(x=>x.name==='build')?.status??null,exploratory:observations.filter(x=>!['product-retry','chart-retry'].includes(x.id))};
 rows.push(row);console.log('Reviewed '+a.id);
}
const conditions=['A','B','C','D','E','F'],groups=conditions.map(condition=>{
 const r=rows.filter(x=>x.condition===condition),count=f=>r.filter(f).length;
 return {condition,n:r.length,retry_pass:count(x=>x.verdict==='Pass'),all_measured_pass:count(x=>x.verdict==='Pass'&&x.public.stats.unexpected===0&&x.holdouts.stats.unexpected===0),public_pass:r.reduce((n,x)=>n+x.public.stats.expected,0),public_fail:r.reduce((n,x)=>n+x.public.stats.unexpected,0),holdout_pass:r.reduce((n,x)=>n+x.holdouts.stats.expected,0),total_tokens:r.reduce((n,x)=>n+x.telemetry.total_tokens,0),seconds:r.reduce((n,x)=>n+x.telemetry.total_wall_seconds,0),hook_import_call:count(x=>x.hook.classification==='import_and_call_observed'),feedback_runs:count(x=>x.feedback.some(f=>f.verified&&f.received)),feedback_requests:r.reduce((n,x)=>n+x.feedback.length,0),observed_correction:count(x=>x.process.classification.startsWith('observed_fail_')),first_observed_pass:count(x=>x.process.classification==='first_observed_development_pass'),unknown:count(x=>x.process.classification==='unknown')};
});
const out=join(dir,'reviews',new Date().toISOString().replace(/[:.]/g,'-'));await mkdir(out,{recursive:true,mode:0o700});
const lines=['# Prevention experiment — evidence review','','Frozen commit: '+prepared.commit,'Prepared SHA-256: '+digest,'Allocations: '+rows.length,'New model calls: 0','','## Outcomes and process evidence','','| Condition | Retry pass | All measured pass | Public pass/fail | Holdout pass | Tokens | Seconds | Hook import+call | Feedback received (runs) | Observed correction | First observed pass | Unknown |','| --- | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'];
for(const g of groups)lines.push('| '+[g.condition,g.retry_pass+'/'+g.n,g.all_measured_pass+'/'+g.n,g.public_pass+'/'+g.public_fail,g.holdout_pass,g.total_tokens,g.seconds.toFixed(2),g.hook_import_call,g.feedback_runs,g.observed_correction,g.first_observed_pass,g.unknown].join(' | ')+' |');
lines.push('','## Per allocation','','| ID | Retry | Public pass/fail | Hook | Feedback received/recorded | Process | Source bytes | TS / lint status |','| --- | --- | --- | --- | --- | --- | ---: | --- |');
for(const r of rows)lines.push('| '+[r.id,r.verdict,r.public.stats.expected+'/'+r.public.stats.unexpected,r.hook.classification,r.feedback.filter(f=>f.verified&&f.received).length+'/'+r.feedback.length,r.process.classification,r.source.bytes,r.static?.commands.filter(c=>['typescript','eslint'].includes(c.name)).map(c=>c.name+': '+c.status).join('; ')??'Unknown'].join(' | ')+' |');
lines.push('','## Functional failures','');
for(const r of rows)for(const f of [...r.public.failures,...r.holdouts.failures])lines.push('### '+r.id+' — '+f.title.replace(/\n/g,' '),'',...f.results.flatMap(x=>x.errors.map(e=>'    '+e.replace(/\n/g,'\n    '))),'');
lines.push('## Development feedback','');
for(const r of rows.filter(r=>r.feedback.length)){lines.push('### '+r.id,'');for(const f of r.feedback)lines.push('- '+f.verdict+'; verified: '+f.verified+'; received in command evidence: '+f.received+'; elapsed seconds: '+(f.elapsed_seconds??'unknown')+'; snapshot changed by final: '+(f.changeToFinal??'unknown'));lines.push('')}
lines.push('## Interpretation boundaries','','- Hook adoption is lexical import/call evidence, not proof of execution or causal mechanism.','- First observed pass is consistent with prevention, not proof. Unknown paths are not failures.','- Feedback correction requires verified failure receipt, changed source and subsequent measured pass; attribution remains uncertain.','- Static diagnostic counts and source size are not maintainability scores. No new static execution.','- Original final retry evaluator measures focus continuity and recovery proxies, not full contextual appropriateness or accessibility conformance.','- Clear and reflow observations are exploratory and retained in JSON.','- Human preparation/maintenance time not established. Infrastructure failure retained separately; no extra implementation counted.','- Five runs per condition, one task, one model and environment; no claim of general superiority.','');
await writeFile(join(out,'review.md'),lines.join('\n'),{flag:'wx',mode:0o600});
await writeFile(join(out,'review.json'),JSON.stringify({prepared_sha256:digest,commit:prepared.commit,model_calls:0,groups,rows},null,2),{flag:'wx',mode:0o600});
console.log('Review: '+join(out,'review.md'));console.log('Detailed evidence: '+join(out,'review.json'));
