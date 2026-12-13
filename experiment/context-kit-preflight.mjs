// Read-only gate: verifies original private inputs and emits a proposed schedule. No model or VM calls.
import {readFile,realpath} from 'node:fs/promises';
import {resolve,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {verify} from './snapshot.mjs';
const [input,...rest]=process.argv.slice(2);
if(!input||rest.length)throw Error('Usage: node experiment/context-kit-preflight.mjs PRIVATE_ROOT');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(root===repo||root.startsWith(repo+sep))throw Error('Private root required');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const m=await read(join(root,'manifest.json')),p=await read(join(root,'prevention-v2','prepared.json'));
const baseline=await read(join(root,'pilot-control','baseline.json'));
if(verify(baseline).sha256!==p.baseline_sha256)throw Error('Baseline mismatch');
const map=new Map(baseline.entries.map(e=>[e.path,e.sha256]));
if(map.size!==m.baseline_files.length)throw Error('Inventory mismatch');
for(const f of m.baseline_files){if(typeof f.path!=='string'||f.path.split('/').some(x=>!x||x==='.'||x==='..')||map.get(f.path)!==f.sha256||sha(await readFile(join(root,'baseline',f.path)))!==f.sha256)throw Error('Baseline file mismatch');}
if(sha(await readFile(join(root,'prompts','A.txt')))!==m.prompt_hashes.A)throw Error('Brief mismatch');
if(sha(await readFile(join(root,'main-control','holdouts.json')))!==p.holdout_sha256)throw Error('Holdout mismatch');
const docs=['protocol.md','tasks.md','pins.json','context-map.md'];
const assets=Object.fromEntries(await Promise.all(docs.map(async f=>[f,sha(await readFile(join(repo,'research','context-kit-pilot',f)))])));
const schedule=Array.from({length:2},(_,i)=>['A','B','C','D'].sort((a,b)=>sha(m.seed+':context-kit:'+i+':'+a).localeCompare(sha(m.seed+':context-kit:'+i+':'+b))).map(c=>({id:'K-'+c+'0'+(i+1),condition:c,block:i+1,sessions:2}))).flat();
console.log(JSON.stringify({status:'inputs_verified_not_authorised',baseline_sha256:p.baseline_sha256,common_brief_sha256:m.prompt_hashes.A,assets,schedule,maximum_sessions:16,model_calls:0,remaining_gates:['materialised equivalent packets and upstream asset audit','skill compatibility and boundary verification','two-session runner and capture/restore calibration','task-2 evaluator positive and negative controls','explicit freeze and authorisation']},null,2));
