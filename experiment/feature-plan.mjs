// Read-only host-side plan verification. Deliberately no execution switch.
import {readFile,lstat,realpath} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {hash} from './plan.mjs';
import {verifyPlan,pilotBudgets} from './run-plan.mjs';
const [arg,...rest]=process.argv.slice(2);
if(!arg||rest.length)throw Error('Usage: node experiment/feature-plan.mjs PREPARED_PILOT_DIRECTORY');
const root=await realpath(resolve(arg)),base=await realpath(join(root,'baseline'));
const m=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
const prompts=Object.fromEntries(await Promise.all(['A','B','C','D','validation'].map(async c=>[c,await readFile(join(root,'prompts',c+'.txt'),'utf8')])));
const runs=verifyPlan(m,prompts),seen=new Set();
for(const f of m.baseline_files){
 if(typeof f.path!=='string'||f.path.split('/').some(x=>!x||x==='.'||x==='..')||seen.has(f.path))throw Error('Invalid baseline path');
 seen.add(f.path);const p=join(base,f.path);
 if(!(await lstat(p)).isFile()||await realpath(p)!==p||hash(await readFile(p))!==f.sha256)throw Error('Baseline mismatch: '+f.path);
}
if(!seen.has('package-lock.json')||!seen.has('ENGINEERING.md')||hash(await readFile(join(base,'ENGINEERING.md')))!==m.context_hash)throw Error('Missing lock or context mismatch');
console.log(JSON.stringify({status:'plan_verified_not_authorised',runs,baseline_files_verified:seen.size,pilot_budgets:pilotBudgets,feature_execution_authorised:false,main_execution_authorised:false,remaining_gates:['snapshot/export dry run','agent tool boundary checks','independent evaluator readiness','reviewed pilot authorisation']},null,2));
