// Materialise reviewed candidates using upstream text, without executing it.
// No native skill installation, no model calls. Output is NOT authorised.
import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,join,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const [input,...rest]=process.argv.slice(2);
if(!input||rest.length)throw Error('Usage: context-kit-materialise.mjs PRIVATE_ROOT');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(root===repo||root.startsWith(repo+sep))throw Error('Private root required');
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const pre=JSON.parse(execFileSync(process.execPath,[join(repo,'experiment/context-kit-preflight.mjs'),root],{encoding:'utf8'}));
const audit=await read(join(root,'context-kit-upstream-audit/inventory.json'));
if(audit.status!=='upstream_text_staged_not_authorised')throw Error('Missing audit');
const m=await read(join(root,'manifest.json'));
const candidate=join(root,'context-kit-pilot-candidates');
const old=await read(join(candidate,'inventory.json'));
if(old.common_brief_sha256!==pre.common_brief_sha256)throw Error('Brief mismatch');
const prompt=await readFile(join(candidate,'session1.txt'),'utf8');
if(sha(prompt)!==old.session1_sha256)throw Error('Prompt mismatch');
const source=async (arm,path)=>{
 const entry=audit.inventory.find(x=>x.condition===arm&&x.path===path);
 if(!entry)throw Error('Unstaged asset '+arm+'/'+path);
 const b=await readFile(join(root,'context-kit-upstream-audit',arm,'text',path));
 if(sha(b)!==entry.sha256)throw Error('Upstream asset changed');
 return b.toString('utf8');
};
const shared='The common task prompt is authoritative. Read ENGINEERING.md for established project facts and constraints; use package.json for actual check commands. No remote services, new dependencies, remote Git operations or changes to fixtures. Use local Git history only. Record actual verification and unresolved gaps. Do not invent historical facts. The sandbox and task instructions override incompatible template guidance.';
const packets={A:{},B:{},C:{},D:{}}, provenance=[];
function put(arm,path,body,from,adaptation){packets[arm][path]=body;provenance.push({arm,path,from,adaptation,sha256:sha(body),bytes:Buffer.byteLength(body)});}
for(const arm of ['A','D'])for(const x of old.inventory[arm]){
 const b=await readFile(join(candidate,arm,x.path),'utf8');if(sha(b)!==x.sha256)throw Error('Candidate changed');put(arm,x.path,b,'initial candidate','unchanged');
}
const bRules=(await source('B','AGENTS.md')).replace(/- Read README.md for setup and verified check commands\./,'- Read ENGINEERING.md and package.json for setup and verified check commands.').replace(/- Read the PRD named in the request and any linked issue or pull request\./,'- Read docs/prds/current.md and the current task prompt.').replace(/- For application work, read app\/AGENTS.md; for billing, also read\s+app\/billing\/AGENTS.md\. These paths are relative to the repository root\./,'- For application work, read src/AGENTS.md.').replace(/- Work on a branch from the latest main\. Land changes through a pull request\./,'- Work in the supplied local branch; record verified decisions in local documentation.').replace(/documented in README.md/g,'documented in package.json');
put('B','AGENTS.md',bRules+'\n## Experiment boundaries\n'+shared+'\n','AGENTS.md','Adapt application paths, local workflow and check references');
put('B','src/AGENTS.md',await source('B','app/AGENTS.md'),'app/AGENTS.md','Move app guidance to actual source directory; review before execution');
put('B','CONTRIBUTING.md',(await source('B','CONTRIBUTING.md')).replace(/Follow the branch and pull-request workflow in \[AGENTS.md\]\(AGENTS.md\)\./,'Follow the local workflow in AGENTS.md.').replace(/\[README.md\]\(README.md\)/g,'package.json').replace(/docs\/prds\/001-waitlist.md/g,'docs/prds/current.md'),'CONTRIBUTING.md','Local workflow and project references');
put('B','docs/product.md','# Product brief\n\n## Who and what\nSee common task and ENGINEERING.md.\n## Current product scope\nInspect the existing starter; current feature is described in prds/current.md.\n## Open questions\nRecord genuine unresolved product questions here.\n','docs/product.md','Replace example prompts with authoritative references');
put('B','docs/prds/current.md','# Current feature PRD\n\n'+prompt+'\n## Delivery and evaluation\nSee docs/evals.md. Record decisions and observed results.\n','docs/prds/001-waitlist.md','Replace fictional feature with common brief (duplicate exposure is part of workflow; audit)');
put('B','docs/architecture.md','# How the pieces connect\n\nSee ENGINEERING.md for boundaries and inspect the actual source for current components and data flow. Record consequential changes and link decisions.\n','docs/architecture.md','Remove unrelated waitlist example');
put('B','DESIGN.md',(await source('B','DESIGN.md')).replace(/- Colors:.*\n- Type:.*\n- Spacing:.*\n- Components:.*\n/,'- Use existing tokens, typography, spacing and components; see ENGINEERING.md.\n').replace(/\[Links to approved designs, screenshots, or examples, with a note on what to follow\]/,'ENGINEERING.md and existing source.'),'DESIGN.md','Replace fictional design placeholders');
put('B','docs/evals.md','# How we judge whether it works\n\nUse the acceptance criteria in the common task and docs/prds/current.md. Record scenario, expected behaviour, observed result and actual check command. Do not claim unrun checks passed.\n','docs/evals.md','Remove fictional evaluation cases');
put('B','docs/decisions/README.md','# Decisions\nRecord consequential verified decisions, reasons and alternatives.\n','README.md','Empty decision history');
const cRules=await source('C','AGENTS_template.md');
put('C','AGENTS.md',cRules+'\n## Experiment-specific overrides\n'+shared+'\nUse the project-context and clear-writing instructions under KIT-GUIDANCE/ as ordinary Markdown references; native skills are not installed. Do not use remote documentation or release operations. Replace template preferences with actual project conventions in ENGINEERING.md.\n','AGENTS_template.md','Preserve template; explicit boundary overrides and manual skill loading');
put('C','DOCS/OVERVIEW.md','# Current project\n\nSee ENGINEERING.md for current project constraints. Inspect source and package.json for architecture and checks. The common task prompt describes the feature. Update this document with verified current facts.\n','skills/project-context/templates/OVERVIEW.md','No invented current architecture');
put('C','DOCS/MEMORY.md','# Decisions\n','skills/project-context/templates/MEMORY.md','Start with empty history');
put('C','DOCS/ERRORS.md','# Lessons from failures\n','skills/project-context/templates/ERRORS.md','Start with empty history');
for(const row of audit.inventory.filter(x=>x.condition==='C'&&/^skills\/(project-context|clear-writing)\/(SKILL\.md|references\/.*\.md)$/.test(x.path))){
 put('C',row.path.replace(/^skills\//,'KIT-GUIDANCE/'),await source('C',row.path),row.path,'Unchanged text; explicit reference workflow only');
}
for(const arm of ['B','C']){
 put(arm,'KIT-LICENSE.txt',await source(arm,'LICENSE'),'LICENSE','Unchanged upstream licence');
 for(const row of audit.inventory.filter(x=>x.condition===arm&&/^NOTICE(\..*)?$/i.test(x.path)))put(arm,'KIT-'+row.path,await source(arm,row.path),row.path,'Unchanged notice');
 put(arm,'KIT-ORIGIN.md','# Adapted upstream material\nSee pinned source and licence in host provenance. Files have been adapted for this experiment.\n','upstream','Modification notice');
}
const occupied=m.baseline_files.map(x=>x.path.toLowerCase());
for(const [arm,files] of Object.entries(packets))for(const path of Object.keys(files)){
 const p=path.toLowerCase();if(occupied.some(x=>x===p||x.startsWith(p+'/')||p.startsWith(x+'/')))throw Error('Baseline collision '+arm+'/'+path);
}
const dir=join(root,'context-kit-faithful-candidates');await mkdir(dir,{mode:0o700});
for(const [arm,files] of Object.entries(packets))for(const [path,body] of Object.entries(files)){
 const dest=join(dir,arm,path);await mkdir(dirname(dest),{recursive:true,mode:0o700});await writeFile(dest,body,{flag:'wx',mode:0o600});
}
const report={status:'adapted_candidates_not_authorised',provenance,model_calls:0,remaining:['review all instruction conflicts and references','resolve duplicate prompt exposure and baseline handover discovery','native skill compatibility or explicitly adapted condition C','runner and evaluator calibration','freeze and authorise']};
await writeFile(join(dir,'inventory.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify(report,null,2));
