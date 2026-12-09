import {readdir,readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
import postcss from 'postcss';
const target=resolve(process.argv[2]||'../starter-app');const toolsDir=resolve(process.env.EVAL_TOOLS_DIR||'.'),artifacts=resolve(process.env.EVAL_ARTIFACTS_DIR||'artifacts');const report={files:[],css:[],commands:[]};
async function walk(dir){const list=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())list.push(...await walk(p));else list.push(p)}return list}
for(const file of await walk(join(target,'src'))){const source=await readFile(file,'utf8');report.files.push({file:file.slice(target.length+1),lines:source.split(/\r?\n/).length});if(file.endsWith('.css')){let duplicates=0;const root=postcss.parse(source,{from:file});root.walkRules(rule=>{const seen=new Set();rule.walkDecls(d=>{const key=d.prop+':'+d.value;if(seen.has(key))duplicates++;seen.add(key)})});report.css.push({file:file.slice(target.length+1),duplicateDeclarations:duplicates})}}
for(const [name,bin,args] of [['typescript','tsc',['--noEmit','-p',join(target,'tsconfig.json')]],['knip','knip',['--directory',target,'--reporter','json']],['jscpd','jscpd',['--reporters','json','--output',join(artifacts,'jscpd'),join(target,'src')]],['eslint','eslint',['--config',join(toolsDir,'eslint.config.mjs'),'--format','json','src']]]){
 const run=spawnSync(join(toolsDir,'node_modules','.bin',bin),args,{cwd:name==='eslint'?target:toolsDir,encoding:'utf8',maxBuffer:10*1024*1024,timeout:60000});report.commands.push({name,exitCode:run.status,stdout:run.stdout,stderr:run.stderr,error:run.error?.message,status:run.error||run.status===null||((name==='eslint'||name==='knip'||name==='typescript')&&run.status>1)?'tool_error':run.status===0?'completed':'findings_or_nonzero'});
}
await mkdir(artifacts,{recursive:true});await writeFile(join(artifacts,'static.json'),JSON.stringify(report,null,2));

if(report.commands.some(c=>c.status==='tool_error'))process.exitCode=1;
