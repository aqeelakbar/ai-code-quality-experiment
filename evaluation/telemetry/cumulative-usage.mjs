// Normalize verified cumulative Codex usage at ordered phase boundaries.
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export const fields=['input_tokens','cached_input_tokens','cache_write_input_tokens','output_tokens','reasoning_output_tokens'];
export function normalize(boundaries){
 if(!Array.isArray(boundaries)||!boundaries.length)throw new Error('No boundaries');
 const thread=boundaries[0].thread_id;
 if(typeof thread!=='string'||!thread)throw new Error('Missing thread identifier');
 let prior=Object.fromEntries(fields.map(k=>[k,0]));const phases=new Set();
 return boundaries.map((b,i)=>{
  if(b.thread_id!==thread||b.usage_semantics!=='verified_cumulative'||typeof b.phase!=='string'||!b.phase||phases.has(b.phase))throw new Error('Invalid boundary or unverified semantics');
  if(i===0&&b.fresh_session!==true)throw new Error('First boundary must start a fresh session');
  phases.add(b.phase);const u=b.usage;
  if(!u||fields.some(k=>!Number.isSafeInteger(u[k])||u[k]<prior[k]))throw new Error('Missing or decreasing cumulative field');
  const d=Object.fromEntries(fields.map(k=>[k,u[k]-prior[k]]));
  if(d.cached_input_tokens>d.input_tokens||d.reasoning_output_tokens>d.output_tokens)throw new Error('Invalid token subsets');
  if(u.total_tokens!=null&&u.total_tokens!==u.input_tokens+u.output_tokens)throw new Error('Inconsistent total');
  prior={...u};
  return {phase:b.phase,...d,uncached_input_tokens:d.input_tokens-d.cached_input_tokens,total_tokens:d.input_tokens+d.output_tokens,actual_cost:null};
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [input,output]=process.argv.slice(2);if(!input||!output)throw new Error('Usage: node cumulative-usage.mjs boundaries.json result.json');
 const boundaries=JSON.parse(await readFile(input,'utf8'));await writeFile(output,JSON.stringify(normalize(boundaries),null,2)+'\n',{flag:'wx'});
}
