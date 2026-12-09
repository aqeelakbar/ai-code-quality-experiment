import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runTool} from './tool-process.mjs';
test('stream output before timeout and retain log',async()=>{
 const d=await mkdtemp(join(tmpdir(),'tool-process-'));
 try{
  const log=join(d,'timeout.log');
  const r=await runTool(process.execPath,['-e','console.log("partial");setInterval(()=>{},1000)'],{cwd:d,log,seconds:1});
  assert.equal(r.status,'timeout');assert.match(await readFile(log,'utf8'),/partial/);
  const ok=await runTool(process.execPath,['-e','console.log("done")'],{cwd:d,log:join(d,'ok.log'),seconds:5});
  assert.equal(ok.status,'completed');
 }finally{await rm(d,{recursive:true,force:true})}
});
