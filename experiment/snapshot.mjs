// Data-only snapshot format. No tar extraction, links, executables or generated code execution on host.
import {readdir,lstat,readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const sha=b=>createHash('sha256').update(b).digest('hex');
const excluded=new Set(['node_modules','.git','dist']);
const maxBytes=32*1024*1024,maxFiles=2000;
function valid(p){return typeof p==='string'&&p.length<=512&&p.split('/').every(s=>s&&s!=='.'&&s!=='..'&&!excluded.has(s)&&!Array.from(s).some(c=>c==='\\'||c.charCodeAt(0)<32))}
export async function capture(root){
 const entries=[];let total=0;
 async function walk(dir,prefix=''){
  for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
   if(excluded.has(e.name))continue;
   const path=prefix+e.name,full=join(dir,e.name);
   if(!valid(path))throw Error('Unsafe path');
   const s=await lstat(full);
   if(s.isDirectory())await walk(full,path+'/');
   else if(s.isFile()&&s.nlink===1){
    if(entries.length>=maxFiles||total+s.size>maxBytes)throw Error('Snapshot size limit');
    const b=await readFile(full);total+=b.length;if(total>maxBytes)throw Error('Snapshot size limit');
    entries.push({path,bytes:b.length,sha256:sha(b),mode:s.mode&0o777,data:b.toString('base64')});
   }else throw Error('Unsupported snapshot entry: '+path);
  }
 }
 const base=resolve(root),st=await lstat(base);
 if(!st.isDirectory()||st.isSymbolicLink())throw Error('Snapshot root must be a real directory');
 await walk(base);
 entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 return {format:1,entries};
}
export function verify(s){
 if(s?.format!==1||!Array.isArray(s.entries)||s.entries.length>maxFiles)throw Error('Invalid snapshot');
 const seen=new Set();let total=0;
 for(const e of s.entries){
  if(!valid(e.path)||seen.has(e.path)||typeof e.data!=='string'||!Number.isInteger(e.bytes)||e.bytes<0||!Number.isInteger(e.mode)||e.mode<0||e.mode>511)throw Error('Invalid snapshot entry');
  if(e.data.length>Math.ceil(maxBytes/3)*4)throw Error('Snapshot size limit');
  const b=Buffer.from(e.data,'base64');total+=b.length;
  if(b.toString('base64')!==e.data||b.length!==e.bytes||sha(b)!==e.sha256||total>maxBytes)throw Error('Snapshot integrity failure');
  seen.add(e.path);
 }
 for(const p of seen){const parts=p.split('/');for(let i=1;i<parts.length;i++)if(seen.has(parts.slice(0,i).join('/')))throw Error('Path collision')}
 return {files:s.entries.length,bytes:total,sha256:sha(JSON.stringify(s))};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,input,output]=process.argv.slice(2);
 if(mode==='capture'&&input&&output){const s=await capture(input);verify(s);await writeFile(output,JSON.stringify(s),{flag:'wx',mode:0o600})}
 else if(mode==='verify'&&input){const stat=await lstat(input);if(!stat.isFile()||stat.size>48*1024*1024)throw Error('Invalid snapshot file');console.log(JSON.stringify(verify(JSON.parse(await readFile(input,'utf8')))))}
 else throw Error('Usage: snapshot.mjs capture WORKSPACE OUTPUT | verify SNAPSHOT');
}
