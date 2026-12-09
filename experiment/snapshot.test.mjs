import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {capture,verify} from './snapshot.mjs';
test('data-only capture and immutable checkpoints',async()=>{
 const d=await mkdtemp(join(tmpdir(),'snapshot-test-'));
 try{await writeFile(join(d,'a'),'first');await mkdir(join(d,'node_modules'));await writeFile(join(d,'node_modules','ignored'),'x');
 const a=await capture(d);await writeFile(join(d,'a'),'second');const b=await capture(d);
 assert.equal(verify(a).files,1);assert.notEqual(verify(a).sha256,verify(b).sha256);
 assert.equal(Buffer.from(a.entries[0].data,'base64').toString(),'first');
 assert.throws(()=>verify({...a,entries:[{...a.entries[0],path:'../escape'}]}));
 assert.throws(()=>verify({...a,entries:[{...a.entries[0],data:'YQ=='}]}));
 assert.throws(()=>verify({...a,entries:[a.entries[0],a.entries[0]]}));
 await symlink('/etc/passwd',join(d,'link'));await assert.rejects(capture(d),/Unsupported/);
 }finally{await rm(d,{recursive:true,force:true})}
});
