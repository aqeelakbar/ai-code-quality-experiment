import test from 'node:test';
import assert from 'node:assert/strict';
import {makeProducts} from '../src/data.mjs';
test('deterministic catalogue',()=>{assert.deepEqual(makeProducts(100),makeProducts(100));assert.equal(new Set(makeProducts().map(p=>p.id)).size,1000);assert.equal(makeProducts().filter(p=>p.status==='Archived').length,200)});
test('dataset sizes',()=>{for(const n of [100,1000,10000])assert.equal(makeProducts(n).length,n)});
