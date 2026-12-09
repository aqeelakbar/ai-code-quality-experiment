import {createHash} from 'node:crypto';
export const hash=s=>createHash('sha256').update(s).digest('hex');
export function schedule(seed,blocks=1){
 if(typeof seed!=='string'||!seed||!Number.isInteger(blocks)||blocks<1||blocks>5)throw Error('Invalid seed or blocks');
 return Array.from({length:blocks},(_,i)=>['A','B','C','D'].sort((a,b)=>hash(seed+':'+i+':'+a).localeCompare(hash(seed+':'+i+':'+b))).map(condition=>({block:i+1,condition,id:condition+String(i+1).padStart(2,'0')}))).flat();
}
export function initialPrompt(brief,condition,context){
 if(!['A','B','C','D'].includes(condition))throw Error('Invalid condition');
 const explicit=['C','D'].includes(condition);
 return brief.trimEnd()+'\n\n'+(explicit?'Read the curated context supplied with the common feature brief before implementing.':'Implement the common feature brief.')+'\n'+(explicit?'\n'+context.trimEnd()+'\n':'');
}
export const validateAfter=c=>['B','C'].includes(c);
