import test from 'node:test';
import assert from 'node:assert/strict';
import {normalize} from './cumulative-usage.mjs';
const boundary=(phase,input,cached,output,reasoning,fresh=false)=>({phase,thread_id:'fixture',fresh_session:fresh,usage_semantics:'verified_cumulative',usage:{input_tokens:input,cached_input_tokens:cached,cache_write_input_tokens:0,output_tokens:output,reasoning_output_tokens:reasoning,total_tokens:input+output}});
const sample=[boundary('initial',117256,97152,369,0,true),boundary('remediation',190417,168448,1167,17),boundary('retry',292717,267776,1600,17)];
test('pilot deltas reconcile without counting reasoning twice',()=>{const rows=normalize(sample);assert.deepEqual(rows.map(r=>r.total_tokens),[117625,73959,102733]);assert.deepEqual(rows.map(r=>r.uncached_input_tokens),[20104,1865,2972]);assert.equal(rows.reduce((s,r)=>s+r.total_tokens,0),294317)});
test('reject unknown semantics, decreasing counters and different sessions',()=>{for(const patch of [{usage_semantics:'unknown'},{thread_id:'other'},{usage:{...sample[1].usage,input_tokens:1}}])assert.throws(()=>normalize([sample[0],{...sample[1],...patch}]))});
test('reject duplicate phases, missing fresh boundary and invalid subsets',()=>{assert.throws(()=>normalize([sample[0],sample[0]]));assert.throws(()=>normalize([{...sample[0],fresh_session:false}]));assert.throws(()=>normalize([{...sample[0],usage:{...sample[0].usage,cached_input_tokens:200000}}]))});
