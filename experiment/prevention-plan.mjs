// Deterministic, separate intervention assets. No private evidence or model calls.
import {createHash} from 'node:crypto';
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const conditions=['A','B','C','D','E','F'];
export const schedule=seed=>Array.from({length:5},(_,i)=>[...conditions].sort((a,b)=>sha(seed+':prevention-v1:'+i+':'+a).localeCompare(sha(seed+':prevention-v1:'+i+':'+b))).map(c=>({id:'P-'+c+String(i+1).padStart(2,'0'),condition:c,block:i+1}))).flat();
const hook=String.raw`import {useRef} from 'react';

// Attach headingRef to a persistent heading with tabIndex={-1}.
// Call recover(retry) from the retry button's onClick, rather than retry directly.
export function useRecoveryFocus() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  function recover(retry: () => void) {
    headingRef.current?.focus();
    retry();
  }
  return { headingRef, recover };
}
`;
const guidelines='When a focused control will be removed by an asynchronous state transition, transfer focus to a persistent, contextually relevant element before removal. Preserve focus through loading and recovery; avoid moving focus on ordinary background refreshes. Ensure the subsequent tab sequence remains usable.\n';
const acceptance='For product and distribution retry, keyboard activation must leave focus on a visible, enabled, contextually relevant element during loading and after recovery rather than the document body. Tab must continue navigation. Product retry restores catalogue data; distribution retry restores the chart while preserving the search selection and avoiding another product request.\n';
export function intervention(c){
 if(!conditions.includes(c))throw Error('Unknown condition');
 const files={};let extra='';
 if(c==='B'||c==='F'){files['src/useRecoveryFocus.ts']=hook;extra+='\nA reusable recovery-focus hook is available in src/useRecoveryFocus.ts; use it where appropriate.\n'}
 if(c==='C'||c==='F')extra+='\nEngineering guidance:\n'+guidelines;
 if(c==='D'||c==='F')extra+='\nFeature acceptance criteria:\n'+acceptance;
 if(c==='E'||c==='F')extra+='\nAn executable development check is available. Run node .prevention-check/retry.mjs from the application root to request an isolated browser evaluation of the current workspace. Wait for its result before editing. Up to two evaluations are available within the same 600-second implementation budget; no local server or network access is needed. Use the feedback if useful. Do not edit the supplied client.\n';
 return {files,extra,tests:c==='E'||c==='F'};
}
