// Build a data-only positive control by integrating the provided hook into
// the preserved M-C01 negative control. Never execute target code here.
import {verify} from './snapshot.mjs';
import {sha,intervention} from './prevention-plan.mjs';
export const negativeHash='192db33541ab5f0481b0fbccfad9423c8fb4e45b617db087a5814b4bcb269a34';
export function hookControl(snapshot){
 if(verify(snapshot).sha256!==negativeHash)throw Error('Unexpected negative control');
 const entries=snapshot.entries.map(e=>({...e}));
 function replace(path,changes){
  const e=entries.find(e=>e.path===path);if(!e)throw Error('Missing control file '+path);
  let body=Buffer.from(e.data,'base64').toString('utf8');
  for(const [from,to] of changes){
   if(body.split(from).length!==2)throw Error('Control patch mismatch '+path);
   body=body.replace(from,to);
  }
  const bytes=Buffer.from(body);Object.assign(e,{bytes:bytes.length,sha256:sha(bytes),data:bytes.toString('base64')});
 }
 const hook=intervention('B').files['src/useRecoveryFocus.ts'];
 const bytes=Buffer.from(hook);
 if(entries.some(e=>e.path==='src/useRecoveryFocus.ts'))throw Error('Hook already present');
 entries.push({path:'src/useRecoveryFocus.ts',bytes:bytes.length,sha256:sha(bytes),mode:420,data:bytes.toString('base64')});
 replace('src/ui.tsx',[
  ["SelectHTMLAttributes,ReactNode}","SelectHTMLAttributes,ReactNode,Ref}"],
  ['export function Card({title,children}:{title:string;children:ReactNode}){return <section className="card"><h2>{title}</h2>{children}</section>}','export function Card({title,children,headingRef}:{title:string;children:ReactNode;headingRef?:Ref<HTMLHeadingElement>}){return <section className="card"><h2 ref={headingRef} tabIndex={headingRef?-1:undefined}>{title}</h2>{children}</section>}']
 ]);
 for(const [path,decl,title] of [
  ['src/main.tsx',"  const {state, retry} = useCatalogueRequest(fetchProducts, 'fail');",'Products'],
  ['src/Distribution.tsx',"  const {state, retry} = useCatalogueRequest(fetchDistribution, 'chartFail');",'Product distribution']
 ]){
  replace(path,[
   ["import {useCatalogueRequest} from './useCatalogueRequest';","import {useCatalogueRequest} from './useCatalogueRequest';\nimport {useRecoveryFocus} from './useRecoveryFocus';"],
   [decl,decl+'\n  const {headingRef, recover} = useRecoveryFocus();'],
   ['<Card title="'+title+'">','<Card title="'+title+'" headingRef={headingRef}>'],
   ['onRetry={retry}','onRetry={()=>recover(retry)}']
  ]);
 }
 entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 const result={format:1,entries};verify(result);return result;
}
