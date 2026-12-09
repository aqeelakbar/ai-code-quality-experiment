import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {normalize,fields} from './cumulative-usage.mjs';
export function reconcile(metadata,records){
 if(!metadata.length)throw Error('No phases');
 const thread=metadata[0].thread_id;
 if(!thread||metadata[0].mode!=='fresh')throw Error('Missing fresh session');
 const counts=records.filter(r=>r.type==='event_msg'&&r.payload?.type==='token_count'&&r.payload.info?.total_token_usage);
 let cursor=-1,prior=Object.fromEntries(fields.map(k=>[k,0])),boundaries=[],requestCounts=[];
 for(const m of metadata){
  if(m.thread_id!==thread||m.raw_completed_turn_usage?.length!==1||m.exit?.code!==0)throw Error('Incomplete phase; retain raw evidence, usage unresolved');
  const usage=m.raw_completed_turn_usage[0];
  const idx=counts.findIndex((r,i)=>i>cursor&&fields.every(k=>r.payload.info.total_token_usage[k]===usage[k]));
  if(idx<0)throw Error('No matching local cumulative boundary');
  let count=0;
  for(let i=cursor+1;i<=idx;i++){
   const info=counts[i].payload.info,u=info.total_token_usage,last=info.last_token_usage;
   if(fields.every(k=>u[k]===prior[k]))continue;
   if(info.last_usage_includes_reasoning!==true||!last||fields.some(k=>!Number.isSafeInteger(u[k])||u[k]<prior[k]||u[k]-prior[k]!==last[k]))throw Error('Request increments do not reconcile');
   prior=u;count++;
  }
  cursor=idx;
  boundaries.push({phase:m.phase,thread_id:thread,fresh_session:m.mode==='fresh',usage_semantics:'verified_cumulative',usage});
  requestCounts.push(count);
 }
 if(counts.slice(cursor+1).some(r=>fields.some(k=>r.payload.info.total_token_usage[k]!==prior[k])))throw Error('Additional unaccounted session usage');
 return normalize(boundaries).map((r,i)=>({...r,recorded_usage_increments:requestCounts[i],wall_seconds:metadata[i].wall_seconds}));
}
async function locate(dir,id){
 const matches=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())matches.push(...await locate(p,id));else if(e.isFile()&&e.name.endsWith(id+'.jsonl'))matches.push(p)}return matches;
}
export async function account(dir,phases,sessionRoot=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'sessions')){
 const metadata=await Promise.all(phases.map(p=>readFile(join(dir,p+'.metadata.json'),'utf8').then(JSON.parse)));
 const id=metadata[0].thread_id;
 if(!/^[a-f0-9-]{36}$/i.test(id||''))throw Error('Invalid session ID');
 const matches=await locate(sessionRoot,id);if(matches.length!==1)throw Error('Expected exactly one session file, found '+matches.length);
 const records=(await readFile(matches[0],'utf8')).split(/\r?\n/).filter(Boolean).map(JSON.parse);
 const rows=reconcile(metadata,records);
 // Store only token evidence, not account or rate-limit metadata.
 const evidence=records.filter(r=>r.type==='event_msg'&&r.payload?.type==='token_count'&&r.payload.info?.total_token_usage).map(r=>({timestamp:r.timestamp,ordinal:r.ordinal,type:r.type,payload:{type:'token_count',info:r.payload.info}}));
 await writeFile(join(dir,'session-token-evidence.json'),JSON.stringify(evidence,null,2),{flag:'wx',mode:0o600});
 await writeFile(join(dir,'normalized-usage.json'),JSON.stringify(rows,null,2),{flag:'wx',mode:0o600});
 return rows;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const [dir,...phases]=process.argv.slice(2);if(!dir||!phases.length)throw Error('Usage: node session-accounting.mjs EVIDENCE PHASE...');console.log(JSON.stringify(await account(resolve(dir),phases),null,2))}
