import test from 'node:test';
import assert from 'node:assert/strict';
import {expectedProducts,expectedDistribution,expectedSelection} from './fixture-oracle.mjs';
test('fixture distribution for all supported sizes',()=>{for(const n of [100,1000,10000]){const d=expectedDistribution(n);assert.equal(d.length,4);for(const r of d){assert.equal(r.active,n/5);assert.equal(r.archived,n/20)}assert.equal(expectedProducts(n).length,n)}});
test('combined selection and pagination',()=>{const a=expectedSelection(100,{category:'Furniture',status:'Active',sort:'price',direction:'desc'});assert.equal(a.count,20);assert.ok(a.rows.every(r=>r.category==='Furniture'&&r.status==='Active'));assert.ok(a.rows.every((r,i)=>i===0||a.rows[i-1].price>=r.price));assert.equal(expectedSelection(100,{query:' P-0001 '}).count,1);assert.equal(expectedSelection(100,{page:5}).rows.length,20);assert.equal(expectedSelection(100,{page:6}).rows.length,0)});
