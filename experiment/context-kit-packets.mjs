// Prepare private, data-only candidate packets. No agent, network or VM calls.
// These are adapted workflows, not verbatim upstream installations.
import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,join,sep,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const [input,...rest]=process.argv.slice(2);
if(!input||rest.length)throw Error('Usage: context-kit-packets.mjs PRIVATE_ROOT');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(root===repo||root.startsWith(repo+sep))throw Error('Private root required');
const sha=b=>createHash('sha256').update(b).digest('hex');
const pre=JSON.parse(execFileSync(process.execPath,[join(repo,'experiment/context-kit-preflight.mjs'),root],{encoding:'utf8'}));
if(pre.status!=='inputs_verified_not_authorised')throw Error('Preflight failed');
const brief=await readFile(join(root,'prompts/A.txt'),'utf8');
const eng=await readFile(join(root,'baseline/ENGINEERING.md'),'utf8');
const manifest=JSON.parse(await readFile(join(root,'manifest.json'),'utf8'));
const tasks=await readFile(join(repo,'research/context-kit-pilot/tasks.md'),'utf8');
const extra=tasks.split('Append the following for every condition:\n\n')[1]?.split('\n## Session 2')[0]?.trim();
const task2=tasks.split('## Session 2 (release only after session 1)\n')[1]?.split('\n## Handover')[0]?.trim();
if(!extra||!task2)throw Error('Task boundaries changed');
const commonPrompt=brief+'\n\n'+extra+'\n';
const facts='Read ENGINEERING.md for established project constraints and conventions. The current task prompt is authoritative for feature requirements. Verify setup and check commands from the existing package.json; do not invent commands. Report actual checks and unresolved gaps.\n';
const shared='Preserve existing code and fixtures outside the agreed scope. Retain only verified knowledge useful for a subsequent change. Do not invent historical decisions.\n';
const packets={
 A:{'CONTEXT-PILOT.md':facts+shared+'Keep any durable handover in this file.\n'},
 B:{'AGENTS.md':'# Working agreements\n'+facts+'Read CONTEXT-PILOT.md, docs/product.md, DESIGN.md, docs/architecture.md, and docs/evals.md for relevant changes. Inspect recent local commits, status and diff. Keep changes focused, reuse existing patterns, add relevant tests, and record consequential decisions and actual checks. '+shared,'CONTEXT-PILOT.md':'# Document map\nSee docs/product.md, DESIGN.md, docs/architecture.md and docs/evals.md.\n','docs/product.md':'# Product\nThe current task prompt supplies the product and feature requirements.\n','DESIGN.md':'# Interaction conventions\nSee ENGINEERING.md and current task requirements.\n','docs/architecture.md':'# Architecture\nSee ENGINEERING.md and inspect existing implementation.\n','docs/evals.md':'# Verification\n'+facts+'Record actual results here.\n','docs/decisions/README.md':'Record consequential verified decisions here, with reason and alternatives.\n'},
 C:{'AGENTS.md':'# Project guidance\n'+facts+'Read DOCS/OVERVIEW.md; search DOCS/MEMORY.md and DOCS/ERRORS.md before changing existing behaviour or debugging. Update current facts in OVERVIEW; append significant decisions and costly debugging lessons only when verified. '+shared,'DOCS/OVERVIEW.md':'# Current project\n'+facts,'DOCS/MEMORY.md':'# Decisions\n','DOCS/ERRORS.md':'# Lessons from failures\n'},
 D:{'AGENTS.md':'# Project guidance\n'+facts+'Consult relevant existing patterns and the current feature brief. Surface material uncertainty. Do not silently relax acceptance criteria. Report verification limitations. '+shared,'CONTEXT-PILOT.md':'# Feature reference\nCurrent feature requirements are in the common task prompt. Link to relevant existing knowledge; retain a consequential verified decision here if appropriate.\n'}
};
const occupied=new Set(manifest.baseline_files.map(f=>f.path.toLowerCase()));
for(const [arm,files] of Object.entries(packets))for(const p of Object.keys(files)){
 const key=p.toLowerCase();if([...occupied].some(x=>x===key||x.startsWith(key+'/')||key.startsWith(x+'/')))throw Error('Baseline collision '+arm+': '+p);
}
const dir=join(root,'context-kit-pilot-candidates');await mkdir(dir,{mode:0o700});
const inventory={};
for(const [arm,files] of Object.entries(packets)){
 inventory[arm]=[];
 for(const [path,body] of Object.entries(files)){
  const dest=join(dir,arm,path);await mkdir(dirname(dest),{recursive:true,mode:0o700});await writeFile(dest,body,{flag:'wx',mode:0o600});
  inventory[arm].push({path,sha256:sha(body),bytes:Buffer.byteLength(body)});
 }
}
await writeFile(join(dir,'session1.txt'),commonPrompt,{flag:'wx',mode:0o600});
await writeFile(join(dir,'session2-host-only.txt'),task2+'\n'+extra+'\n',{flag:'wx',mode:0o600});
const record={status:'candidate_packets_not_authorised',preflight:pre,inventory,common_brief_sha256:sha(brief),engineering_sha256:sha(eng),session1_sha256:sha(commonPrompt),session2_host_only:true,model_calls:0,limitations:['B and C are manually adapted workflow candidates, not upstream installations','C native skills absent; no claim of native compatibility','upstream licence/notice packaging and full asset audit outstanding','human equivalence review outstanding','baseline discovery differs: no new AGENTS.md in A','do not copy host-only task 2 or inventory into session 1']};
await writeFile(join(dir,'inventory.json'),JSON.stringify(record,null,2)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify(record,null,2));
