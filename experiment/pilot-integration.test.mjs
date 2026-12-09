import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,stat,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {capture,verify} from './snapshot.mjs';
import {restore} from './restore-snapshot.mjs';
import {generateCases,validateCases} from './private-cases.mjs';
test('pilot holdouts are valid, distinct and oracle-checked',()=>{
 for(let i=0;i<5;i++){
  const cases=generateCases();assert.equal(validateCases(cases),cases);
  assert.equal(cases.cases.length,9);
  const corrupt=structuredClone(cases);corrupt.cases[0].expected=['incorrect'];
  assert.throws(()=>validateCases(corrupt),/mismatch/);
 }
});
test('snapshot restoration preserves bytes and recorded permissions, refuses overwrite',async()=>{
 const root=await mkdtemp(join(tmpdir(),'restore-test-'));
 try{
  const source=join(root,'source'),dest=join(root,'dest');
  await mkdir(source);await writeFile(join(source,'fixture.txt'),'trusted fixture',{mode:0o700});
  const original=await capture(source);
  assert.deepEqual(await restore(original,dest),verify(original));
  assert.equal(await readFile(join(dest,'fixture.txt'),'utf8'),'trusted fixture');
  assert.equal((await stat(join(dest,'fixture.txt'))).mode&0o777,original.entries[0].mode);
  assert.equal(verify(await capture(dest)).sha256,verify(original).sha256);
  await assert.rejects(restore(original,dest),/EEXIST/);
  const invalid=structuredClone(original);invalid.entries[0].path='../escape';
  await assert.rejects(restore(invalid,join(root,'bad')),/Invalid snapshot entry/);
  invalid.entries[0].path='bad\\file';
  await assert.rejects(restore(invalid,join(root,'bad2')),/Invalid snapshot entry/);
  await symlink(source,join(root,'link'));await assert.rejects(capture(join(root,'link')),/real directory/);
 }finally{await rm(root,{recursive:true,force:true})}
});
