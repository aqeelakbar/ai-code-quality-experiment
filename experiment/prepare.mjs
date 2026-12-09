// Prepare a local pilot package without spending model tokens.
import {mkdir,readFile,writeFile,cp,readdir,lstat,realpath} from 'node:fs/promises';
import {join,resolve,relative,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {homedir,platform,release,arch} from 'node:os';
import {randomBytes} from 'node:crypto';
import {schedule,initialPrompt,hash} from './plan.mjs';
const repo=fileURLToPath(new URL('../',import.meta.url));
const out=resolve(process.argv[2]||join(homedir(),'ai-experiment-private','pilot-'+new Date().toISOString().replace(/[:.]/g,'-')));
const realRepo=await realpath(repo);
await mkdir(dirname(out),{recursive:true,mode:0o700});
const actual=join(await realpath(dirname(out)),out.split(sep).at(-1));
if(actual===realRepo||actual.startsWith(realRepo+sep))throw Error('Output must be outside research repository');
function cmd(bin,args,cwd=repo){const r=spawnSync(bin,args,{cwd,encoding:'utf8'});if(r.status!==0)throw Error(bin+' failed: '+r.stderr);return r.stdout.trim()}
const sha=cmd('git',['rev-parse','HEAD']);
if(cmd('git',['status','--porcelain','--untracked-files=no']))throw Error('Tracked repository files must be clean');
const version=cmd('codex',['--version']);
if(version!=='codex-cli 0.175.0'||process.version!=='v24.21.0')throw Error('Unexpected CLI or Node version; review before pilot');
const seed=randomBytes(16).toString('hex');
await mkdir(actual,{mode:0o700});
const baseline=join(actual,'baseline');await mkdir(baseline);
const tracked=cmd('git',['ls-files','-z','starter-app/']).split('\0').filter(Boolean);
for(const path of tracked){const source=join(repo,path),dest=join(baseline,path.slice('starter-app/'.length));const s=await lstat(source);if(!s.isFile())throw Error('Nonregular starter file: '+path);await mkdir(dirname(dest),{recursive:true});await cp(source,dest)}
const context=await readFile(join(repo,'context/engineering.md'),'utf8');
await writeFile(join(baseline,'ENGINEERING.md'),context,{flag:'wx'});
const brief=await readFile(join(repo,'prompts/feature-brief.md'),'utf8');
const validation=await readFile(join(repo,'prompts/validation.md'),'utf8');
await mkdir(join(actual,'prompts'));
for(const c of ['A','B','C','D'])await writeFile(join(actual,'prompts',c+'.txt'),initialPrompt(brief,c,context),{flag:'wx'});
await writeFile(join(actual,'prompts','validation.txt'),validation,{flag:'wx'});
// Lock and preinstall dependencies once, outside timed agent execution.
const install=spawnSync('npm',['install','--ignore-scripts','--no-audit','--no-fund'],{cwd:baseline,stdio:'inherit'});
if(install.status!==0)throw Error('Baseline dependency install failed; preparation retained');
async function inventory(dir){const entries=[];for(const e of await readdir(dir,{withFileTypes:true})){if(['node_modules','dist','.git'].includes(e.name))continue;const p=join(dir,e.name);if(e.isDirectory())entries.push(...await inventory(p));else if(e.isFile())entries.push({path:relative(baseline,p),sha256:hash(await readFile(p))});else throw Error('Unexpected file type '+p)}return entries.sort((a,b)=>a.path.localeCompare(b.path))}
const manifest={status:'prepared_not_authorised_to_execute',protocol:'1.4',research_commit:sha,seed,schedule:schedule(seed),model:'gpt-6.2-sol',reasoning_effort:'low',cli_version:version,node:process.version,os:platform()+' '+release(),arch:arch(),baseline_files:await inventory(baseline),prompt_hashes:Object.fromEntries(['A','B','C','D'].map(c=>[c,hash(initialPrompt(brief,c,context))])),validation_hash:hash(validation),context_hash:hash(context),isolation_verified:false,budgets:null,evaluator_frozen:false};
await writeFile(join(actual,'manifest.json'),JSON.stringify(manifest,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify({status:manifest.status,directory:actual,research_commit:sha,conditions:manifest.schedule.map(x=>x.id),prompt_pairs_match:manifest.prompt_hashes.A===manifest.prompt_hashes.B&&manifest.prompt_hashes.C===manifest.prompt_hashes.D,isolation_verified:false},null,2));
