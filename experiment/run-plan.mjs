import {hash,schedule,validateAfter} from './plan.mjs';
export const pilotBudgets=Object.freeze({implementation_seconds:600,remediation_seconds:300});
export function verifyPlan(m,prompts){
 if(m.status!=='prepared_not_authorised_to_execute'||m.protocol!=='1.4'||m.model!=='gpt-6.2-sol'||m.reasoning_effort!=='low'||m.cli_version!=='codex-cli 0.175.0'||m.node!=='v24.21.0')throw Error('Unexpected pilot manifest');
 if(JSON.stringify(m.schedule)!==JSON.stringify(schedule(m.seed)))throw Error('Schedule mismatch');
 for(const c of ['A','B','C','D'])if(hash(prompts[c])!==m.prompt_hashes[c])throw Error('Prompt hash mismatch');
 if(prompts.A!==prompts.B||prompts.C!==prompts.D||hash(prompts.validation)!==m.validation_hash)throw Error('Prompt pairing or validation mismatch');
 return m.schedule.map(r=>({id:r.id,condition:r.condition,phases:validateAfter(r.condition)?['implementation','remediation']:['implementation'],initial_prompt_sha256:m.prompt_hashes[r.condition]}));
}
export function nextRun(plan,previous){
 if(previous.length>=plan.length)throw Error('No remaining pilot runs');
 for(let i=0;i<previous.length;i++)if(previous[i].id!==plan[i].id||previous[i].reviewed!==true)throw Error('Previous run must be retained and reviewed in order');
 return plan[previous.length];
}
