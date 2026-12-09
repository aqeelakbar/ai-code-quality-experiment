import {schedule,validateAfter,hash} from './plan.mjs';
import {verifyPlan,pilotBudgets} from './run-plan.mjs';
// Separate namespace and seed; pilot IDs never overlap main IDs.
export function mainPlan(manifest,prompts){
 verifyPlan(manifest,prompts);
 return schedule(hash(manifest.seed+':main:protocol-1.4'),5).map(r=>({...r,id:'M-'+r.id,phases:validateAfter(r.condition)?['implementation','remediation']:['implementation'],initial_prompt_sha256:manifest.prompt_hashes[r.condition]}));
}
export const mainBudgets=pilotBudgets;
export function validatePrefix(plan,rows){
 if(rows.length>plan.length)throw Error('Too many allocations');
 for(let i=0;i<rows.length;i++)if(rows[i].id!==plan[i].id||rows[i].status!=='main_recorded')throw Error('Unresolved or out-of-order allocation '+plan[i].id);
 return plan.slice(rows.length);
}
