import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
test('recorder retains partial events and metadata when phase expires',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'recorder-timeout-'));
 try{
 const ws=join(dir,'workspace'),out=join(dir,'evidence'),bin=join(dir,'bin');
 await mkdir(ws);await mkdir(bin);
 await writeFile(join(dir,'prompt'),'synthetic');
 await writeFile(join(bin,'codex'), '#!/usr/bin/env node\nif(process.argv.includes("--version")){console.log("codex-cli 0.175.0");process.exit(0)}\nconsole.log(JSON.stringify({type:"thread.started",thread_id:"00000000-0000-0000-0000-000000000000"}));\nconsole.log(JSON.stringify({type:"turn.started"}));\nconsole.error("synthetic diagnostic");\nrequire("fs").writeFileSync("partial.txt","partial");\nsetInterval(()=>{},1000);\n',{mode:0o700});
 const recorder=fileURLToPath(new URL('./codex-phase.mjs',import.meta.url));
 const result=spawnSync(process.execPath,[recorder,ws,join(dir,'prompt'),out,'implementation','gpt-6.2-sol','low','fresh'],{env:{...process.env,PATH:bin+':'+process.env.PATH,EXPERIMENT_PHASE_SECONDS:'1'},encoding:'utf8',timeout:10000});
 assert.equal(result.status,124,result.stderr);
 const m=JSON.parse(await readFile(join(out,'implementation.metadata.json'),'utf8'));
 assert.equal(m.timed_out,true);assert.equal(m.exit.signal,'SIGKILL');assert.equal(m.raw_completed_turn_usage.length,0);assert.equal(m.budget_seconds,1);
 assert.match(await readFile(join(out,'implementation.stdout.jsonl'),'utf8'),/turn.started/);
 assert.match(await readFile(join(out,'implementation.stderr.log'),'utf8'),/synthetic diagnostic/);
 assert.match(await readFile(join(out,'implementation.event-receipts.jsonl'),'utf8'),/thread.started/);
 assert.equal(await readFile(join(ws,'partial.txt'),'utf8'),'partial');
 }finally{await rm(dir,{recursive:true,force:true})}
});
