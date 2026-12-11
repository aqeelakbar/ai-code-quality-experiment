// Read-only use of completed main evidence; separate follow-up outputs.
import {readFile,writeFile,mkdir,realpath,rmdir,rename} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {spawnSync,spawn} from 'node:child_process';
import {verify} from './snapshot.mjs';
const [input,template,...rest]=process.argv.slice(2);
if(!input||!/^ai-[a-z0-9-]+$/.test(template||'')||template==='ai-experiment'||rest.length)throw Error('Usage: improvement-runner.mjs PRIVATE_ROOT EVALUATOR_TEMPLATE');
if(process.version!=='v24.21.0')throw Error('Pinned Node required');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(root===repo||root.startsWith(repo+sep))throw Error('Private evidence required');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=args=>{const r=spawnSync('git',args,{cwd:repo,encoding:'utf8'});if(r.status!==0)throw Error('Git failed');return r.stdout.trim()};
const commit=git(['rev-parse','HEAD']);
function clean(){if(git(['status','--porcelain','--untracked-files=no'])||git(['rev-parse','HEAD'])!==commit)throw Error('Checkout changed')}
clean();
const freezeRaw=await readFile(join(root,'main-control','freeze.json')),freeze=JSON.parse(freezeRaw);
if(freeze.status!=='main_ready'||freeze.template!==template||freeze.plan.length!==20||sha(await readFile(join(root,'main-control','holdouts.json')))!==freeze.holdout_sha256)throw Error('Main freeze mismatch');
const inputRows=[];
for(const p of freeze.plan){
 const d=join(root,'main-runs',p.id),r=await read(join(d,'summary.json'));
 if(r.status!=='main_recorded'||r.freeze_sha256!==sha(freezeRaw)||r.id!==p.id)throw Error('Main allocation mismatch');
 if(!['B','C'].includes(p.condition))continue;
 const i=await read(join(d,'implementation','summary.json'));
 for(const role of ['initial','final']){
  const path=join(d,'implementation',role+'.json'),raw=await readFile(path),s=i.snapshots[role],snap=JSON.parse(raw);
  if(!s||verify(snap).sha256!==s.sha256||sha(raw)!==s.transport_sha256||!r.evaluations.some(e=>e.role===role&&e.snapshot_sha256===s.sha256&&e.status==='evaluation_recorded'))throw Error('Snapshot mismatch '+p.id);
  const code=snap.entries.filter(e=>e.path.startsWith('src/'));
  inputRows.push({id:p.id,role,path,hash:s.sha256,files:code.length,bytes:code.reduce((n,e)=>n+e.bytes,0)});
 }
}
if(inputRows.length!==20)throw Error('Expected ten complete pairs');
const lock=join(root,'main-control','active.lock');await mkdir(lock,{mode:0o700});
try{
 const out=join(root,'improvement-'+randomBytes(4).toString('hex'));await mkdir(out,{mode:0o700});
 const results=[];let error=null;
 const md=async()=>{
  const lines=['# Exploratory improvement assessment','','Original main results remain unchanged. No new agent calls. These post hoc criteria are not confirmatory.','','- Follow-up commit: '+commit,'- Original freeze hash: '+sha(freezeRaw),'- Snapshots recorded: '+results.length+'/20','','## Paired outcomes','','| ID | Check | Initial | Final | Change |','| --- | --- | --- | --- | --- |'];
  const outcome=(x,id)=>{
   if(!x||x.status!=='observed'||x.errors?.length)return 'Not established';
   if(id==='reflow-320')return x.regression_free&&x.page_overflow_px<=1?'Pass':'Fail';
   if(id==='chart-retry'&&!x.chart_proxy)return 'Not established';
   return x.regression_free&&x.focus_continuity?'Pass':'Fail';
  };
  for(const id of [...new Set(inputRows.map(r=>r.id))]){
   const a=results.find(r=>r.id===id&&r.role==='initial'),b=results.find(r=>r.id===id&&r.role==='final');
   for(const check of ['product-retry','chart-retry','clear','reflow-320']){
    const x=outcome(a?.observations.find(v=>v.id===check),check),y=outcome(b?.observations.find(v=>v.id===check),check);
    const change=x==='Not established'||y==='Not established'?'Not established':x===y?'Unchanged':y==='Pass'?'Improved':'Deteriorated';
    lines.push('| '+[id,check,x,y,change].join(' | ')+' |');
   }
  }
  lines.push('','## Evidence and source inventory','','| ID | Role | Source hash | Report hash | Source files | Source bytes |','| --- | --- | --- | --- | --- | --- |');
  for(const r of results)lines.push('| '+[r.id,r.role,r.hash,r.report_hash,r.files,r.bytes].join(' | ')+' |');
  lines.push('','## Raw observations','','Each scenario records focus snapshots, requests, geometry and errors. Screenshots remain in the private report archives.','','~~~json',JSON.stringify(results.map(({path,...r})=>r),null,2),'~~~','','## Limitations','','Focus visibility is a proxy, not proof of appropriate focus or accessible names. Clear checks do not independently establish all filter values. Chart visibility is a proxy, not numerical accuracy. Reflow checks do not establish keyboard access to locally scrolling tables. Source inventory is not a reuse verdict; manual component review remains required.','','Run error: '+(error??'None'));
  const dest=join(out,'improvement-report.md');await writeFile(dest+'.tmp',lines.join('\n')+'\n',{mode:0o600});await rename(dest+'.tmp',dest);
 };
 try{
  for(const s of inputRows){
   clean();console.log('=== '+s.id+' '+s.role+' ===');
   const dir=join(out,s.id+'-'+s.role);
   const code=await new Promise((ok,bad)=>{const p=spawn(process.execPath,[join(repo,'experiment/snapshot-evaluator.mjs'),root,template,s.path,dir,'feature',s.hash,'followup'],{cwd:repo,stdio:'inherit'});p.once('error',bad);p.once('close',ok)});
   const e=await read(join(dir,'summary.json'));
   if(code!==0||e.error||e.snapshot_sha256!==s.hash||e.suite?.purpose!=='followup'||!e.checks?.some(c=>c.name==='stop'&&c.exit_code===0)||!e.suite.steps.some(x=>x.name==='improvement'&&x.status==='completed'))throw Error('Follow-up infrastructure failure '+s.id+' '+s.role);
   const archive=join(dir,'reports.tar');
   const t=spawnSync('tar',['-xOf',archive,'artifacts/improvement-summary.json'],{encoding:'utf8',maxBuffer:4*1024*1024});
   if(t.status!==0)throw Error('Missing improvement observations');
   const observations=JSON.parse(t.stdout);
   if(!Array.isArray(observations)||observations.length!==4||new Set(observations.map(x=>x.id)).size!==4)throw Error('Incomplete observations');
   results.push({...s,report_hash:e.report_archive_sha256,observations});await md();
  }
 }catch(e){error=String(e)}
 await md();console.log('Report: '+join(out,'improvement-report.md'));if(error){console.error(error);process.exitCode=1}
}finally{await rmdir(lock)}
