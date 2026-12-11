import assert from 'node:assert/strict';
import {test} from 'node:test';
import {schedule,conditions,intervention} from './prevention-plan.mjs';
test('five complete blocks and deterministic allocations',()=>{
 const a=schedule('verification-seed');assert.equal(a.length,30);assert.equal(new Set(a.map(r=>r.id)).size,30);
 assert.deepEqual(a,schedule('verification-seed'));
 for(let i=1;i<=5;i++)assert.deepEqual(a.filter(r=>r.block===i).map(r=>r.condition).sort(),conditions);
});
test('intervention composition',()=>{
 const [a,b,c,d,e,f]=conditions.map(intervention);
 assert.deepEqual(a,{files:{},extra:'',tests:false});
 assert.equal(Object.keys(b.files).length,1);
 for(const x of [a,c,d,e])assert.deepEqual(x.files,{});
 assert.deepEqual(f.files,b.files);
 assert.deepEqual([a,b,c,d,e,f].map(x=>x.tests),[false,false,false,false,true,true]);
 assert.equal(f.extra,b.extra+c.extra+d.extra+e.extra);
 assert.throws(()=>intervention('unknown'));
});
