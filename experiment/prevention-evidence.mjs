// Read-only evidence extraction. No target execution, no model calls.
import {readFile,readdir,mkdir,writeFile,realpath} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {verify} from './snapshot.mjs';
const [input,...rest]=process.argv.slice(2);
if(!input||rest.length)throw Error('Usage: prevention-evidence.mjs PRIVATE_ROOT');
const root=await realpath(resolve(input)),dir=join(root,'prevention-v2');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const raw=await readFile(join(dir,'prepared.json')),p=JSON.parse(raw),digest=sha(raw);
const gate=await read(join(dir,'ready.json'));
if(gate.status!=='prevention_ready'||gate.prepared_sha256!==digest||gate.commit!==p.commit||p.plan.length!==30||new Set(p.plan.map(x=>x.id)).size!==30)throw Error('Invalid frozen experiment');
const reviews=(await readdir(join(dir,'reviews'))).sort().reverse();
let review;
for(const name of reviews){try{const r=await read(join(dir,'reviews',name,'review.json'));if(r.prepared_sha256===digest&&r.commit===p.commit&&r.rows.length===30){review=r;break}}catch(e){if(e.code!=='ENOENT')throw e}}
if(!review)throw Error('Matching complete review required');
const snap=async(path,hash,transport)=>{const b=await readFile(path);if(transport&&sha(b)!==transport)throw Error('Transport mismatch');const s=JSON.parse(b),v=verify(s);if(hash&&v.sha256!==hash)throw Error('Snapshot mismatch');return s};
const decode=e=>Buffer.from(e.data,'base64').toString('utf8');
const item=(s,path)=>s.entries.find(e=>e.path===path);
const source=s=>s.entries.filter(e=>/^src\/.*\.(tsx?|jsx?|css|scss|json)$/.test(e.path)||/^(package\.json|tsconfig.*\.json|vite\.config\.[cm]?[jt]s)$/.test(e.path)).map(e=>({path:e.path,sha256:e.sha256,text:decode(e)}));
const member=(archive,path)=>{const r=spawnSync('tar',['-xOf',archive,path],{encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024});if(r.status!==0||r.error)throw Error('Missing archive member '+path);return JSON.parse(r.stdout)};
const save=(path,x)=>writeFile(path,JSON.stringify(x,null,2)+'\n',{flag:'wx',mode:0o600});
const rubric=[
 {id:'responsibilities',question:'Are UI rendering, domain transformations and asynchronous state responsibilities separated appropriately?'},
 {id:'reuse',question:'Are repeated behaviours shared where useful, without unnecessary abstraction?'},
 {id:'readability',question:'Do naming, control flow and module boundaries make intent and failure paths understandable?'},
 {id:'state',question:'Are loading, error, recovery and derived state handled consistently without avoidable coupling?'},
 {id:'complexity',question:'Is complexity proportionate to the requirements, including unnecessary dependencies or duplication?'},
 {id:'testability',question:'Can important behaviour be tested independently and are meaningful tests present?'}
];
const experiential=[
 {id:'functional',question:'Are specified behaviours verified by independent evidence? Distinguish adapter mismatch from wrong behaviour.'},
 {id:'recovery',question:'Does retry restore data, preserve relevant selection and maintain meaningful keyboard focus?'},
 {id:'navigation',question:'Is subsequent keyboard navigation contextually appropriate?'},
 {id:'clear',question:'Does clearing filters restore an appropriate state and usable focus? Record ambiguity separately.'},
 {id:'reflow',question:'Is narrow viewport behaviour usable? Geometry alone is not proof of keyboard or zoom accessibility.'}
];
const records=[],sorting=[],tokenRows=[],correction=[];
for(const a of p.plan){
 if(!/^P-[A-F]0[1-5]$/.test(a.id))throw Error('Invalid allocation ID');
 const d=join(dir,'runs',a.id),i=await read(join(d,'implementation','summary.json')),r=await read(join(d,'summary.json')),e=await read(join(d,'evaluation','summary.json')),v=review.rows.find(x=>x.id===a.id);
 if(!v||r.id!==a.id||r.condition!==a.condition||r.prepared_sha256!==digest||r.status!=='recorded'||i.status!=='implementation_captured'||i.phase_attempts!==1||e.status!=='evaluation_recorded'||r.source_sha256!==e.snapshot_sha256||r.source_sha256!==i.snapshots.initial.sha256||v.verdict!==r.verdict)throw Error('Allocation mismatch '+a.id);
 const s=await snap(join(d,'implementation','initial.json'),r.source_sha256,i.snapshots.initial.transport_sha256),archive=join(d,'evaluation','reports.tar');
 if(sha(await readFile(archive))!==r.report_sha256||e.report_archive_sha256!==r.report_sha256)throw Error('Archive mismatch '+a.id);
 const evidence=await snap(join(d,'implementation','evidence-accounted.json'));
 const get=path=>{const x=item(evidence,path);if(!x)throw Error('Missing evidence '+path);return decode(x)};
 const meta=JSON.parse(get('implementation.metadata.json')),usage=JSON.parse(get('normalized-usage.json'));
 if(meta.prompt_sha256!==p.inputs[a.condition].prompt_sha256||meta.thread_id!==i.phases[0].thread_id||JSON.stringify(usage)!==JSON.stringify(i.telemetry.phases)||JSON.stringify(i.telemetry)!==JSON.stringify(r.telemetry)||JSON.stringify(v.telemetry)!==JSON.stringify(r.telemetry))throw Error('Telemetry mismatch '+a.id);
 const fields=['input_tokens','cached_input_tokens','uncached_input_tokens','output_tokens','reasoning_output_tokens','total_tokens','wall_seconds'];
 const t=Object.fromEntries(fields.map(k=>[k,usage.reduce((n,x)=>{if(!Number.isFinite(x[k])||x[k]<0)throw Error('Invalid usage '+k);return n+x[k]},0)]));
 if(t.input_tokens!==t.cached_input_tokens+t.uncached_input_tokens||t.total_tokens!==t.input_tokens+t.output_tokens||t.total_tokens!==r.telemetry.total_tokens||Math.abs(t.wall_seconds-r.telemetry.total_wall_seconds)>0.001||t.reasoning_output_tokens>t.output_tokens)throw Error('Usage reconciliation failed '+a.id);
 tokenRows.push({id:a.id,condition:a.condition,...t});
 const files=source(s),staticReport=member(archive,'artifacts/static-evidence.json');verify(staticReport);
 const diagnostics=item(staticReport,'static.json');
 if(!diagnostics)throw Error('Missing static report');
 const observations=member(archive,'artifacts/improvement-summary.json');
 records.push({id:a.id,files,diagnostics:JSON.parse(decode(diagnostics)),observations,public:v.public,holdouts:v.holdouts});
 if(v.public.failures.length){
  sorting.push({id:a.id,failures:v.public.failures,source:files.filter(f=>/\b(sort|localeCompare|sortDirection)\b/i.test(f.text)),status:'requires_adjudication',note:'Source can establish intended behaviour and label mismatch, not prove runtime ordering. Preserve original test results.'});
 }
 if(a.id==='P-E05'){
  const events=get('implementation.stdout.jsonl').split(/\r?\n/).filter(Boolean).map(JSON.parse);
  const receipts= get('implementation.event-receipts.jsonl').split(/\r?\n/).filter(Boolean).map(JSON.parse);
  const feedback=[];
  for(const f of v.feedback){
   if(!/^[a-f0-9]{24}$/.test(f.id))throw Error('Invalid request ID');
   const path=join(d,'implementation','feedback',f.id),response=await read(join(d,'implementation','feedback',f.id+'.response.json'));
   if(response.id!==f.id||response.verdict!==f.verdict||response.snapshot_sha256!==f.snapshot_sha256)throw Error('Response mismatch');
   const before=await snap(join(path,'source.json'),f.snapshot_sha256);
   const report=await read(join(path,'evaluation','summary.json')),ar=join(path,'evaluation','reports.tar');
   if(report.snapshot_sha256!==f.snapshot_sha256||sha(await readFile(ar))!==report.report_archive_sha256)throw Error('Development archive mismatch');
   const b=new Map(source(before).map(x=>[x.path,x])),c=new Map(files.map(x=>[x.path,x]));
   const changed=[...new Set([...b.keys(),...c.keys()])].filter(k=>b.get(k)?.sha256!==c.get(k)?.sha256).map(k=>({path:k,before:b.get(k)??null,after:c.get(k)??null}));
   feedback.push({response,observations:member(ar,'artifacts/improvement-summary.json'),changed});
  }
  correction.push({id:a.id,events,receipts,feedback,final_observations:observations,note:'Review actual command output and ordering; a missing request ID in one completed event does not establish nonreceipt. Compare code changes with specific failed recovery invariant.'});
 }
 console.log('Extracted '+a.id);
}
const out=join(dir,'evidence-reviews',new Date().toISOString().replace(/[:.]/g,'-'));await mkdir(out,{recursive:true,mode:0o700});
const blind=join(out,'source-review');await mkdir(blind,{mode:0o700});
const salt=randomBytes(32).toString('hex'),ordered=records.map(r=>({r,key:sha(salt+r.id)})).sort((a,b)=>a.key.localeCompare(b.key));
const mapping=[];
for(const [idx,{r}] of ordered.entries()){
 const label='R'+String(idx+1).padStart(2,'0');mapping.push({label,id:r.id});
 // No allocation labels, test outcomes, prompt, telemetry or condition metadata.
 // Preserve code exactly: recognizable intervention code means only partial blinding.
 await save(join(blind,label+'.json'),{label,files:r.files});
}
await save(join(out,'private-allocation-key.json'),mapping);
await save(join(out,'review-rubric.json'),{engineering:rubric,experiential,ratings:['supported','concern','not_established','not_applicable'],required:['file/line or observation evidence','reason','severity if concern','confidence','human decision required'],notes:'Review engineering independently of outcome and condition. Do not rank using file length or lint counts. No overall score. Code can reveal treatment; partial blinding only.'});
await save(join(out,'outcome-evidence.json'),records.map(({id,diagnostics,observations,public:pub,holdouts})=>({id,diagnostics,observations,public:pub,holdouts})));
await save(join(out,'sorting-adjudication.json'),sorting);
await save(join(out,'P-E05-correction.json'),correction);
const groups=['A','B','C','D','E','F'].map(c=>{const a=tokenRows.filter(r=>r.condition===c);return {condition:c,n:a.length,...Object.fromEntries(Object.keys(a[0]).filter(k=>!['id','condition'].includes(k)).map(k=>[k,a.reduce((n,x)=>n+x[k],0)]))}});
await save(join(out,'token-reconciliation.json'),{groups,rows:tokenRows,actual_cost:null,note:'Reasoning tokens are a subset of output. Cached input is a subset of input. No pricing or human cost inferred.'});
await save(join(out,'human-judgement-rubric.json'),{fields:['quality requirement','decision or uncertainty','when','where','form of judgement','evidence needed','consequence of wrong decision','reusable or recurring','observed vs proposed','human effort if recorded'],forms:['embedded code','engineering principle','acceptance criterion','executable check','direct clarification','source review','outcome review','learning and maintenance'],note:'Map documented intervention choices and review needs; no inference of optimal oversight, cognitive load or time saved. The experiment did not vary human intervention timing.'});
await writeFile(join(out,'README.md'),'# Evidence review bundle\n\n30 verified allocations; zero new model calls. Frozen commit: '+p.commit+'\n\nReview source-review packets using review-rubric.json before consulting private-allocation-key.json or outcome-evidence.json. This is partial blinding, not independent review. Sorting and P-E05 packets require human adjudication. Keep original results unchanged. All files are private evidence; inspect for credentials or personal information before sharing. No code should be executed from these packets.\n',{flag:'wx',mode:0o600});
console.log('Evidence bundle: '+out);
