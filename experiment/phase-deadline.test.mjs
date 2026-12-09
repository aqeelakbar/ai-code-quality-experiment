import test from 'node:test';
import assert from 'node:assert/strict';
import {runDeadline} from './phase-deadline.mjs';
test('normal completion and nonzero status',async()=>{
 assert.equal((await runDeadline(process.execPath,['-e','process.exit(0)'],5)).code,0);
 assert.equal((await runDeadline(process.execPath,['-e','process.exit(7)'],5)).code,7);
});
test('deadline records timeout and kills ordinary process group',async()=>{
 const r=await runDeadline(process.execPath,['-e','setInterval(()=>{},1000)'],0.3);
 assert.equal(r.timed_out,true);assert.equal(r.signal,'SIGKILL');assert.ok(r.wall_seconds<3);
});
