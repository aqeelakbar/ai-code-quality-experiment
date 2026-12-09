// Capture raw Codex events; never assume turn usage is incremental.
import {openSync,writeSync,closeSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile,realpath,access} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
const [workspace,promptFile,evidenceDir,phase,model,effort,mode,session]=process.argv.slice(2);
if(!workspace||!promptFile||!evidenceDir||!['implementation','remediation'].includes(phase)||!model||!effort||!['fresh','resume'].includes(mode)||(mode==='resume'&&!session))throw new Error('Usage: codex-phase.mjs WORKSPACE PROMPT EVIDENCE PHASE MODEL EFFORT fresh|resume [SESSION_ID]');
if((phase==='implementation')!==(mode==='fresh'))throw new Error('Implementation must start fresh; remediation must resume explicit session');
const budget=process.env.EXPERIMENT_PHASE_SECONDS===undefined?null:Number(process.env.EXPERIMENT_PHASE_SECONDS);
if(budget!==null&&(!Number.isFinite(budget)||budget<=0||budget>900))throw Error('Invalid phase budget');
const cwd=await realpath(workspace);
await mkdir(resolve(evidenceDir),{recursive:true,mode:0o700});
const out=await realpath(evidenceDir);
const rel=relative(cwd,out);
if(!rel||(!rel.startsWith('..'+sep)&&rel!=='..'&&!isAbsolute(rel)))throw new Error('Evidence must be outside agent workspace');
const prompt=await readFile(promptFile,'utf8');
const path=suffix=>resolve(out,phase+'.'+suffix);
for(const suffix of ['stdout.jsonl','stderr.log','metadata.json','event-receipts.jsonl','agent-messages.json','last-message.txt']){
 let exists=true;try{await access(path(suffix))}catch(e){if(e.code!=='ENOENT')throw e;exists=false}if(exists)throw new Error('Evidence already exists: '+suffix);
}
const version=await new Promise((ok,bad)=>{let s='';const p=spawn('codex',['--version']);p.stdout.on('data',d=>s+=d);p.on('error',bad);p.on('close',c=>c===0?ok(s.trim()):bad(new Error('version check failed')))});
const restricted=process.env.EXPERIMENT_RESTRICT_TOOLS==='1';
const disabledFeatures=['apps','plugins','remote_plugin','tool_suggest','skill_search','plugin_sharing','multi_agent','hooks','goals','memories'];
const args=['exec'];
if(mode==='resume')args.push('resume');
args.push('--ignore-user-config','--skip-git-repo-check','--model',model,'-c','model_reasoning_effort='+JSON.stringify(effort),'-c','approval_policy="never"','-c','sandbox_mode="workspace-write"','-c','sandbox_workspace_write.network_access=false','--json','--output-last-message',path('last-message.txt'));
if(restricted)args.push('-c','web_search="disabled"',...disabledFeatures.flatMap(f=>['-c','features.'+f+'=false']));
if(mode==='resume')args.push(session);
args.push('-');
const started=new Date().toISOString(),t0=performance.now();
let spawnError=null,buffer='',timedOut=false,killError=null;
const events=[],parseErrors=[],receipts=[];
function ingest(line){
 if(!line.trim())return;
 const observed_elapsed_ms=performance.now()-t0;
 try{const e=JSON.parse(line);events.push(e);receipts.push({event_index:events.length-1,observed_elapsed_ms,type:e.type,item_id:e.item?.id??null,item_type:e.item?.type??null});writeSync(receiptFd,JSON.stringify(receipts.at(-1))+'\n')}
 catch{parseErrors.push(line)}
}
// Persist events as they arrive, including incomplete final lines after a crash.
const stdoutFd=openSync(path('stdout.jsonl'),'wx',0o600);
const stderrFd=openSync(path('stderr.log'),'wx',0o600);
const receiptFd=openSync(path('event-receipts.jsonl'),'wx',0o600);
const result=await new Promise(ok=>{
 const p=spawn('codex',args,{cwd,detached:budget!==null,stdio:['pipe','pipe','pipe']});
 function killGroup(){if(!p.pid)return;try{process.kill(-p.pid,'SIGKILL')}catch(e){if(e.code!=='ESRCH')killError=String(e)}}
 const timer=budget===null?null:setTimeout(()=>{timedOut=true;killGroup()},budget*1000);
 p.once('exit',()=>{if(timer)clearTimeout(timer);if(budget!==null)killGroup()});
 p.stdout.setEncoding('utf8');p.stderr.setEncoding('utf8');
 p.stdout.on('data',d=>{writeSync(stdoutFd,d);buffer+=d;let i;while((i=buffer.indexOf('\n'))>=0){ingest(buffer.slice(0,i));buffer=buffer.slice(i+1)}});
 p.stderr.on('data',d=>writeSync(stderrFd,d));p.on('error',e=>spawnError=String(e));p.stdin.on('error',()=>{});
 p.on('close',(code,signal)=>{if(timer)clearTimeout(timer);if(buffer)ingest(buffer);ok({code,signal})});p.stdin.end(prompt);
});
const elapsed=(performance.now()-t0)/1000;
closeSync(stdoutFd);closeSync(stderrFd);closeSync(receiptFd);
const messages=events.filter(e=>e.type==='item.completed'&&e.item?.type==='agent_message'&&typeof e.item.text==='string').map(e=>({id:e.item.id??null,text:e.item.text}));
let lastMessage=null;try{lastMessage=await readFile(path('last-message.txt'),'utf8')}catch(e){if(e.code!=='ENOENT')throw e}
await writeFile(path('agent-messages.json'),JSON.stringify({status:messages.length?'observed':'not_observed',messages,final_message_candidate:messages.at(-1)??null,exported_last_message_present:lastMessage!==null,note:'Verify against raw events and completion status.'},null,2),{flag:'wx',mode:0o600});
const turns=events.filter(e=>e.type==='turn.completed').map(e=>e.usage);
const firstEdit=receipts.find(e=>e.type==='item.completed'&&e.item_type==='file_change');
const thread=events.find(e=>e.type==='thread.started')?.thread_id??null;
const report={phase,mode,requested_model:model,reasoning_effort:effort,cli_version:version,started,ended:new Date().toISOString(),wall_seconds:elapsed,budget_seconds:budget,timed_out:timedOut,termination_error:killError,exit:result,spawn_error:spawnError,thread_id:thread,resume_thread_matches:mode==='resume'?thread===session:null,raw_completed_turn_usage:turns,prompt_sha256:createHash('sha256').update(prompt).digest('hex'),prompt_bytes:Buffer.byteLength(prompt),requested_sandbox:'workspace-write',requested_approval_policy:'never',requested_tool_network_access:false,requested_web_search:restricted?'disabled':null,requested_disabled_features:restricted?disabledFeatures:[],agent_message_count:messages.length,exported_last_message_present:lastMessage!==null,first_file_change_receipt_ms:firstEdit?.observed_elapsed_ms??null,receipt_timing_note:'Local receipt of completed event, not exact edit time',compaction_status:'not_assessed',usage_semantics:'unverified',model_calls:null,cost:null,completed_items:events.filter(e=>e.type==='item.completed').map(e=>({id:e.item?.id,type:e.item?.type})),parse_error_count:parseErrors.length};
await writeFile(path('metadata.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
if(timedOut)process.exitCode=124;
else if(killError||result.code!==0||turns.length!==1||parseErrors.length||!thread||(mode==='resume'&&thread!==session)||events.some(e=>e.type==='turn.failed'))process.exitCode=1;
