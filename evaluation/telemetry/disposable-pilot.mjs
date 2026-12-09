// One-command verification of the recorder, not an experimental feature run.
import {mkdtemp,mkdir,writeFile,readFile,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {account} from './session-accounting.mjs';
import assert from 'node:assert/strict';
const root=await mkdtemp(join(tmpdir(),'ai-telemetry-check-'));
const workspace=join(root,'workspace'),evidence=join(root,'evidence');
await mkdir(workspace);await mkdir(evidence,{mode:0o700});
console.log('Private pilot evidence: '+evidence);
const model=process.env.EXPERIMENT_MODEL||'gpt-6.2-sol',effort='low';
const recorder=fileURLToPath(new URL('./codex-phase.mjs',import.meta.url));
const fixture=join(workspace,'calculator.mjs');
await writeFile(fixture,'export function add(a,b){return a+b;}\n');
const phase=async(name,mode,prompt,session)=>{
 const file=join(evidence,name+'.prompt.txt');await writeFile(file,prompt,{flag:'wx'});
 const args=[recorder,workspace,file,evidence,name,model,effort,mode];if(session)args.push(session);
 const result=spawnSync(process.execPath,args,{stdio:'inherit'});
 await copyFile(fixture,join(evidence,name+'.snapshot.mjs'));
 if(result.status!==0)throw Error(name+' recorder failed; evidence retained');
 return JSON.parse(await readFile(join(evidence,name+'.metadata.json'),'utf8'));
};
try{
 const a=await phase('implementation','fresh','Add a named subtract function to calculator.mjs. Preserve add.');
 const {add,subtract}=await import(new URL('file://'+fixture).href+'?initial');
 assert.equal(add(2,3),5);assert.equal(subtract(7,3),4);
 const b=await phase('remediation','resume','Add finite-number input validation to both functions in the saved file. Throw TypeError for invalid operands.',a.thread_id);
 const final=await import(new URL('file://'+fixture).href+'?final');
 for(const f of [final.add,final.subtract])for(const x of [NaN,Infinity,-Infinity,'2',null,undefined,true,2n,Symbol(),{},new Number(2)]){assert.throws(()=>f(x,2),TypeError);assert.throws(()=>f(2,x),TypeError)}
 assert.equal(final.add(-1.5,2),0.5);assert.equal(final.subtract(-1.5,2),-3.5);
 const rows=await account(evidence,['implementation','remediation']);
 const summary={status:'passed',cli_version:a.cli_version,model_requested:model,reasoning_effort:effort,session_continuity:a.thread_id===b.thread_id,independent_assertions:48,phases:rows,total_tokens:rows.reduce((s,r)=>s+r.total_tokens,0),total_wall_seconds:rows.reduce((s,r)=>s+r.wall_seconds,0),isolation_verified:false};
 await writeFile(join(evidence,'pilot-summary.json'),JSON.stringify(summary,null,2),{flag:'wx'});
 console.log(JSON.stringify(summary,null,2));
}catch(e){console.error('Pilot failed; evidence retained at '+evidence);console.error(e);process.exitCode=1}
