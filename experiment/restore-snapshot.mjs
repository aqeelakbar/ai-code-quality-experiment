// Restore a validated data-only snapshot into a NEW directory in the evaluation guest.
import {mkdir,writeFile,readFile,lstat,chmod} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verify} from './snapshot.mjs';
export async function restore(snapshot,dest){
 const summary=verify(snapshot);
 const root=resolve(dest);
 await mkdir(root,{mode:0o700});
 for(const e of snapshot.entries){
  const p=join(root,e.path);
  await mkdir(dirname(p),{recursive:true,mode:0o700});
  await writeFile(p,Buffer.from(e.data,'base64'),{flag:'wx',mode:0o600});
  await chmod(p,e.mode);
 }
 return summary;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [file,dest,...rest]=process.argv.slice(2);
 if(!file||!dest||rest.length)throw Error('Usage: restore-snapshot.mjs SNAPSHOT NEW_DIRECTORY');
 const st=await lstat(file);if(!st.isFile()||st.size>48*1024*1024)throw Error('Invalid snapshot file');
 console.log(JSON.stringify(await restore(JSON.parse(await readFile(file,'utf8')),dest)));
}
