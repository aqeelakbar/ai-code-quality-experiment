import test from 'node:test';
import assert from 'node:assert/strict';
import {makeProducts,makeDistribution,categories} from '../src/data.mjs';
test('deterministic catalogue',()=>{assert.deepEqual(makeProducts(100),makeProducts(100));assert.equal(new Set(makeProducts().map(p=>p.id)).size,1000);assert.equal(makeProducts().filter(p=>p.status==='Archived').length,200)});
test('dataset sizes',()=>{for(const n of [100,1000,10000])assert.equal(makeProducts(n).length,n)});

test('distribution agrees with catalogue at every supported size',()=>{
 for(const size of [100,1000,10000]){
  const products=makeProducts(size);
  const rows=makeDistribution(products);
  assert.deepEqual(rows.map(r=>r.category),categories);
  for(const row of rows){
   assert.equal(row.active,products.filter(p=>p.category===row.category&&p.status==='Active').length);
   assert.equal(row.archived,products.filter(p=>p.category===row.category&&p.status==='Archived').length);
  }
  assert.equal(rows.reduce((sum,r)=>sum+r.active+r.archived,0),size);
 }
});
test('distribution handles unequal groups and missing categories',()=>{
 const products=[{category:'Electronics',status:'Active'},{category:'Electronics',status:'Active'},{category:'Furniture',status:'Archived'}];
 assert.deepEqual(makeDistribution(products),[
  {category:'Electronics',active:2,archived:0},{category:'Furniture',active:0,archived:1},
  {category:'Lighting',active:0,archived:0},{category:'Accessories',active:0,archived:0}
 ]);
});
