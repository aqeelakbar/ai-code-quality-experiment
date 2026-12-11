// Agent-side client. Files only; no network, shell execution or evaluator credentials.
import {mkdir,writeFile,readFile,rename} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
const box='.prevention-check',id=randomBytes(12).toString('hex');
await mkdir(box,{recursive:true});
const req=join(box,id+'.request'),res=join(box,id+'.response');
await writeFile(req+'.tmp','retry-v1\n',{flag:'wx',mode:0o600});await rename(req+'.tmp',req);
const deadline=Date.now()+240000;
while(Date.now()<deadline){
 try{
  const r=JSON.parse(await readFile(res,'utf8'));
  if(r.id!==id||!['Pass','Fail','Not established'].includes(r.verdict))throw Error('Invalid response');
  console.log(JSON.stringify(r,null,2));process.exit(r.verdict==='Pass'?0:r.verdict==='Fail'?1:2);
 }catch(e){if(e.code!=='ENOENT')throw e}
 await sleep(500);
}
console.error('Development feedback unavailable within request budget');process.exitCode=2;
