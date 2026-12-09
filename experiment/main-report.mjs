import {readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
const esc=x=>String(x??'Not assessed').replace(/\|/g,'\\|').replace(/[\r\n]+/g,' ');
const num=x=>Number.isFinite(x)?Number(x.toFixed(3)):'Not assessed';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
function artifact(dir,name){
 const r=spawnSync('tar',['-xOf',join(dir,'reports.tar'),'artifacts/'+name],{encoding:'utf8',maxBuffer:16*1024*1024});
 if(r.status!==0)return null;
 try{return JSON.parse(r.stdout)}catch{return null}
}
function med(a){const s=a.filter(Number.isFinite).sort((a,b)=>a-b);return s.length?num((s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2):'Not assessed'}
const table=(head,rows)=>['| '+head.join(' | ')+' |','| '+head.map(()=> '---').join(' | ')+' |',...rows.map(r=>'| '+r.map(esc).join(' | ')+' |'),''].join('\n');
export async function report(root,freeze,rows){
 const lines=['# AI code quality — main experiment report','','This is an automatically generated evidence report, not a quality verdict. Pilot observations are exploratory; main data are separate.','','## Configuration','', '- Frozen source commit: '+freeze.commit,'- Requested model: '+freeze.model+'; reasoning: '+freeze.reasoning_effort,'- Main holdout hash: '+freeze.holdout_sha256,'- Baseline hash: '+freeze.baseline_sha256,'- Phase budgets: 600s / 300s','- Final Lighthouse repetitions: 5 per profile; distinct initial B/C: 2','- Actual monetary cost and historical context preparation effort: unknown.','','## Allocation status','',table(['ID','Condition','Block','Status','Error'],freeze.plan.map(p=>{const r=rows.find(x=>x.id===p.id);return [p.id,p.condition,p.block,r?.status??'Pending',r?.error??'—']})),'## Phase telemetry',''];
 const phases=[],tests=[],runtime=[],lh=[],rawLH=[],staticRows=[],evidence=[],manual=[],totals=[];
 for(const r of rows){
  const base=join(root,'main-runs',r.id);
  let i;try{i=await read(join(base,'implementation','summary.json'))}catch{continue}
  const t=i.telemetry;
  totals.push([r.id,r.id[2],num(t?.total_tokens),num(t?.total_wall_seconds)]);
  for(const p of t?.phases??[])phases.push([r.id,p.phase,num(p.input_tokens),num(p.cached_input_tokens),num(p.uncached_input_tokens),num(p.output_tokens),num(p.reasoning_output_tokens),num(p.total_tokens),num(p.recorded_usage_increments),num(p.wall_seconds)]);
  for(const ev of r.evaluations??[]){
   if(ev.status==='alias'){evidence.push([r.id,ev.role,'Alias of initial','—']);continue}
   if(!ev.snapshot_sha256)continue;
   const d=join(base,ev.role+'-evaluation');
   let e;try{e=await read(join(d,'summary.json'))}catch{continue}
   const steps=e.suite?.steps??[],get=n=>steps.find(s=>s.name===n);
   const count=n=>{const c=get(n)?.test_counts;return c?c.expected+' pass / '+c.unexpected+' fail / '+c.skipped+' skip / '+c.flaky+' flaky':get(n)?.status??'Not assessed'};
   tests.push([r.id,ev.role,get('build')?.status,get('unit')?.status,count('browser'),count('holdouts'),get('runtime')?.status,get('lighthouse')?.status]);
   for(const x of artifact(d,'runtime-summary.json')??[])runtime.push([r.id,ev.role,x.scenario,num(x.metrics?.useful_content_ms),num(x.metrics?.chart_content_visible_ms),num(x.metrics?.search_response_ms),x.product_request_count,x.distribution_request_count,(x.errors??[]).length,(x.metrics?.layout_shifts??[]).filter(v=>!v.hadRecentInput).map(v=>num(v.value)).join(', '),x.metrics?.readiness_errors?.chart??'—']);
   const a=artifact(d,'lighthouse-summary.json')??[];
   for(const profile of ['mobile','desktop']){
    const v=a.filter(x=>x.profile===profile&&x.status==='ok');
    lh.push([r.id,ev.role,profile,v.length,a.filter(x=>x.profile===profile).length,med(v.map(x=>x.performance)),med(v.map(x=>x.accessibility)),med(v.map(x=>x['largest-contentful-paint'])),med(v.map(x=>x['cumulative-layout-shift'])),med(v.map(x=>x['total-blocking-time']))]);
   }
   for(const x of a)rawLH.push([r.id,ev.role,x.profile,x.repeat,x.status,num(x.performance),num(x.accessibility),num(x['first-contentful-paint']),num(x['largest-contentful-paint']),num(x['speed-index']),num(x['total-blocking-time']),num(x['cumulative-layout-shift']),num(x['server-response-time']),x.message??'—']);
   const st=artifact(d,'static-evidence.json');
   for(const entry of st?.entries??[])if(/\.json$/.test(entry.path)&&entry.bytes<=500000){
    try{const v=JSON.parse(Buffer.from(entry.data,'base64').toString('utf8'));staticRows.push([r.id,ev.role,entry.path,JSON.stringify(v)])}catch{}
   }
   evidence.push([r.id,ev.role,ev.snapshot_sha256,e.report_archive_sha256]);
   manual.push([r.id,ev.role,'Not assessed — manual review required']);
  }
 }
 lines.push(table(['ID','Phase','Input','Cached','Uncached','Output','Reasoning subset','Total','Usage increments','Seconds'],phases),'## Totals by allocation','',table(['ID','Condition','Tokens','Seconds'],totals),'## Condition distributions (observed totals only)','',table(['Condition','Observed token totals','Observed seconds','Median tokens','Median seconds'],['A','B','C','D'].map(c=>{const t=totals.filter(x=>x[1]===c);return [c,t.map(x=>x[2]).join(', '),t.map(x=>x[3]).join(', '),med(t.map(x=>x[2])),med(t.map(x=>x[3]))]})),'## Automated checks','',table(['ID','Snapshot','Build','Unit','Public','Holdouts','Runtime','Lighthouse'],tests),'## Runtime metrics (ms)','',table(['ID','Snapshot','Scenario','Catalogue','Chart proxy','Search','Product requests','Chart requests','Errors','Individual shift entries','Chart measurement error'],runtime),'## Lighthouse medians','',table(['ID','Snapshot','Profile','Successful','Attempted','Performance','Accessibility','LCP ms','CLS','TBT ms'],lh),'## Lighthouse repetitions (raw)','',table(['ID','Snapshot','Profile','Repeat','Status','Performance','Accessibility','FCP','LCP','Speed index','TBT','CLS','Response','Error'],rawLH),'## Static diagnostics (raw JSON)','',table(['ID','Snapshot','Artifact','Data'],staticRows),'## Manual assessment and completion claims','',table(['ID','Snapshot','Status'],manual),'Use frozen acceptance matrix and blinded review rules. Chart counts, proportional scale, keyboard/reflow, reuse, redundancy and claims remain not assessed until documented. Automated scores are not conformance evidence.','','## Interpretation and limitations','','No causal conclusions generated automatically. Failed or missing measurements are not zeros. A/D final aliases initial; use those results as final. B/C distinct initial Lighthouse measurements are not pooled with final measurements. Compare blocked contrasts and paired changes after collection. Pilot evidence and calibration history are recorded in research/pilot-reassessment-result.json.','','## Evidence appendix','',table(['ID','Snapshot','Source SHA256','Report SHA256'],evidence));
 const dest=join(root,'main-experiment-report.md'),tmp=dest+'.tmp';
 await writeFile(tmp,lines.join('\n')+'\n',{mode:0o600});await rename(tmp,dest);
}
