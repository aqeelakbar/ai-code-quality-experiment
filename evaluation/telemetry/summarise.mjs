import {readFile,writeFile} from 'node:fs/promises';
const [input,output]=process.argv.slice(2);if(!input||!output)throw new Error('Usage: summarise.mjs input.jsonl output.json');
const events=(await readFile(input,'utf8')).split(/\r?\n/).filter(Boolean).map(JSON.parse);
const seen=new Set(),tools=new Set(),phases={};
const fields=['input_tokens','output_tokens','cached_input_tokens','reasoning_tokens','cost'];
for(const e of events){
 if(!['implementation','remediation'].includes(e.phase)||!Number.isFinite(Date.parse(e.timestamp)))throw new Error('Invalid phase or timestamp');
 const p=phases[e.phase]??={start:null,end:null,usage:[],tool_calls:0};
 if(e.kind==='phase_start'||e.kind==='phase_end'){const key=e.kind==='phase_start'?'start':'end';if(p[key]!==null)throw new Error('Duplicate phase boundary');p[key]=Date.parse(e.timestamp)}
 else if(e.kind==='usage'){if(!e.request_id||seen.has(e.request_id))throw new Error('Missing or duplicate request_id');seen.add(e.request_id);for(const f of fields)if(e[f]!=null&&(!Number.isFinite(e[f])||e[f]<0||(f!=='cost'&&!Number.isInteger(e[f]))))throw new Error('Invalid '+f);if(e.cached_input_tokens!=null&&e.input_tokens!=null&&e.cached_input_tokens>e.input_tokens)throw new Error('Cached tokens exceed input');if(e.reasoning_tokens!=null&&e.output_tokens!=null&&e.reasoning_tokens>e.output_tokens)throw new Error('Reasoning tokens exceed output');p.usage.push(e)}
 else if(e.kind==='tool_call'){if(!e.tool_call_id||tools.has(e.tool_call_id))throw new Error('Missing or duplicate tool_call_id');tools.add(e.tool_call_id);p.tool_calls++}
 else throw new Error('Unknown event kind');
}
const aggregate=rows=>{const sums=Object.fromEntries(fields.map(f=>[f,rows.length&&rows.every(r=>r[f]!=null)?rows.reduce((s,r)=>s+r[f],0):null]));const currencies=new Set(rows.map(r=>r.currency));if(currencies.size!==1||!rows[0]?.currency)sums.cost=null;return {...sums,currency:sums.cost===null?null:rows[0].currency,model_calls_observed:rows.length,total_tokens:sums.input_tokens===null||sums.output_tokens===null?null:sums.input_tokens+sums.output_tokens}};
const result={usage_complete_not_verified:true,phases:{},total:aggregate(Object.values(phases).flatMap(p=>p.usage))};
for(const [name,p] of Object.entries(phases)){if(p.start!==null&&p.end!==null&&p.end<p.start)throw new Error('Negative duration');result.phases[name]={wall_seconds:p.start===null||p.end===null?null:(p.end-p.start)/1000,tool_calls_observed:p.tool_calls,...aggregate(p.usage)}}
await writeFile(output,JSON.stringify(result,null,2)+'\n');
