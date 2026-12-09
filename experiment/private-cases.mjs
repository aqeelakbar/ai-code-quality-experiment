// Generate pilot-only parameterised holdouts before any agent run.
import {randomInt} from 'node:crypto';
import {expectedProducts,expectedSelection} from '../evaluation/fixture-oracle.mjs';
export function generateCases(){
 const cases=[];
 for(const size of [100,1000,10000]){
  const rows=expectedProducts(size),picked=new Set();
  while(picked.size<2){const i=randomInt(size);if(expectedSelection(size,{query:rows[i].id}).count===1)picked.add(i)}
  for(const index of picked){
   const row=rows[index];
   cases.push({kind:'id',size,query:'  '+row.id.toLowerCase()+'  ',expected:[row.name]});
  }
  // A private query combining search, category and status. Ensure one page is enough.
  let selected=null;
  for(let attempt=0;attempt<100&&!selected;attempt++){
   const row=rows[randomInt(size)],query=row.id.slice(-3);
   const result=expectedSelection(size,{query,category:row.category,status:row.status});
   if(result.count>0&&result.count<=20)selected={kind:'combined',size,query,category:row.category,status:row.status,expected:result.rows.map(r=>r.name).sort()};
  }
  if(!selected)throw Error('Unable to generate holdout');
  cases.push(selected);
 }
 return {version:1,purpose:'pilot_parameterised_holdouts',cases};
}
export function validateCases(data){
 if(data?.version!==1||data.purpose!=='pilot_parameterised_holdouts'||!Array.isArray(data.cases)||data.cases.length!==9)throw Error('Invalid holdout format');
 for(const size of [100,1000,10000]){
  const group=data.cases.filter(c=>c.size===size);
  if(group.length!==3||group.filter(c=>c.kind==='id').length!==2||group.filter(c=>c.kind==='combined').length!==1)throw Error('Invalid holdout allocation');
  const ids=new Set();
  for(const c of group){
   if(typeof c.query!=='string'||!Array.isArray(c.expected))throw Error('Invalid holdout case');
   if(c.kind==='id'){
    if(!/^  p-\d{4,5}  $/.test(c.query)||ids.has(c.query))throw Error('Invalid ID case');
    ids.add(c.query);
    const expected=expectedSelection(size,{query:c.query});
    if(expected.count!==1||JSON.stringify(c.expected)!==JSON.stringify(expected.rows.map(r=>r.name)))throw Error('ID oracle mismatch');
   }else if(c.kind==='combined'){
    if(!/^\d{3}$/.test(c.query)||!['Active','Archived'].includes(c.status)||!['Electronics','Furniture','Lighting','Accessories'].includes(c.category))throw Error('Invalid combined case');
    const expected=expectedSelection(size,c);
    if(expected.count<1||expected.count>20||JSON.stringify(c.expected)!==JSON.stringify(expected.rows.map(r=>r.name).sort()))throw Error('Combined oracle mismatch');
   }else throw Error('Unknown holdout kind');
  }
 }
 return data;
}
