// Record one Codex invocation; raw usage is retained, never assumed incremental.
import {spawn} from 'node:child_process';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {performance} from 'node:perf_hooks';
import {createHash} from 'node:crypto';
const [workspace,promptFile,evidenceDir,phase,model,effort,mode,session]=process.argv.slice(2);
if(!workspace||!promptFile||!evidenceDir||!['implementation','remediation'].includes(phase)||!model||!effort||!['fresh','resume'].includes(mode)||(mode==='resume'&&!session))throw new Error('Usage: codex-phase.mjs WORKSPACE PROMPT EVIDENCE PHASE MODEL EFFORT fresh|resume [SESSION_ID]');
if((phase==='implementation')!==(mode==='fresh'))throw new Error('Implementation must start fresh; remediation must resume explicit session');
const cwd=resolve(workspace),out=resolve(evidenceDir);
const rel=relative(cwd,out);if(!rel||(!rel.startsWith('..')&&!isAbsolute(rel)))throw new Error('Evidence must be outside agent workspace');
const prompt=await readFile(promptFile,'utf8');
await mkdir(out,{recursive:true,mode:0o700});
const version=await new Promise((ok,bad)=>{let s='';const p=spawn('codex',['--version']);p.stdout.on('data',d=>s+=d);p.on('error',bad);p.on('close',c=>c===0?ok(s.trim()):bad(new Error('version check failed')))});
const args=['exec','--json','--sandbox','workspace-write','--skip-git-repo-check','-m',model,'-c','model_reasoning_effort='+JSON.stringify(effort),'-c','approval_policy="never"','-c','sandbox_workspace_write.network_access=false'];
if(mode==='resume')args.push('resume',session);
args.push('-');
const started=new Date().toISOString(),t0=performance.now();
let stdout='',stderr='',spawnError=null;
const result=await new Promise(ok=>{const p=spawn('codex',args,{cwd,stdio:['pipe','pipe','pipe']});p.stdout.on('data',d=>stdout+=d);p.stderr.on('data',d=>stderr+=d);p.on('error',e=>spawnError=String(e));p.stdin.on('error',()=>{});p.on('close',(code,signal)=>ok({code,signal}));p.stdin.end(prompt)});
const elapsed=(performance.now()-t0)/1000;
await writeFile(resolve(out,phase+'.stdout.jsonl'),stdout,{flag:'wx',mode:0o600});await writeFile(resolve(out,phase+'.stderr.log'),stderr,{flag:'wx',mode:0o600});
const events=[],parseErrors=[];for(const line of stdout.split(/\r?\n/).filter(Boolean)){try{events.push(JSON.parse(line))}catch{parseErrors.push(line)}}
const messages=events.filter(e=>e.type==='item.completed'&&e.item?.type==='agent_message'&&typeof e.item.text==='string').map(e=>({id:e.item.id??null,text:e.item.text}));
await writeFile(resolve(out,phase+'.agent-messages.json'),JSON.stringify({status:messages.length?'observed':'not_observed',messages,final_message_candidate:messages.at(-1)??null,note:'Last observed agent message is a candidate only; verify against raw events and completion status.'},null,2),{flag:'wx',mode:0o600});
const turns=events.filter(e=>e.type==='turn.completed').map(e=>e.usage);
const report={phase,mode,requested_model:model,reasoning_effort:effort,cli_version:version,started,ended:new Date().toISOString(),wall_seconds:elapsed,exit:result,spawn_error:spawnError,thread_id:events.find(e=>e.type==='thread.started')?.thread_id??session??null,raw_completed_turn_usage:turns,prompt_sha256:createHash('sha256').update(prompt).digest('hex'),prompt_bytes:Buffer.byteLength(prompt),agent_message_count:messages.length,compaction_status:'not_assessed',usage_semantics:'unverified',model_calls:null,cost:null,completed_items:events.filter(e=>e.type==='item.completed').map(e=>({id:e.item?.id,type:e.item?.type})),parse_error_count:parseErrors.length};
await writeFile(resolve(out,phase+'.metadata.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
if(result.code!==0||turns.length!==1||parseErrors.length)process.exitCode=1;
