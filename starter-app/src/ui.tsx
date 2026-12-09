import {useEffect,useRef} from 'react';
import type {ButtonHTMLAttributes,InputHTMLAttributes,SelectHTMLAttributes,ReactNode} from 'react';
export function Button({className='',type='button',...props}:ButtonHTMLAttributes<HTMLButtonElement>){return <button type={type} className={'button '+className} {...props}/>}
export function Input({label,id,...props}:InputHTMLAttributes<HTMLInputElement>&{label:string;id:string}){return <div className="field"><label htmlFor={id}>{label}</label><input id={id} {...props}/></div>}
export function Select({label,id,children,...props}:SelectHTMLAttributes<HTMLSelectElement>&{label:string;id:string;children:ReactNode}){return <div className="field"><label htmlFor={id}>{label}</label><select id={id} {...props}>{children}</select></div>}
export function Badge({children}: {children:ReactNode}){return <span className="badge">{children}</span>}
export function Card({title,children}:{title:string;children:ReactNode}){return <section className="card"><h2>{title}</h2>{children}</section>}
export function Status({children}:{children:ReactNode}){return <p role="status" className="status">{children}</p>}
export function EmptyState({children}:{children:ReactNode}){return <div className="empty">{children}</div>}
export function ErrorState({message,onRetry}:{message:string;onRetry:()=>void}){return <div className="empty"><p role="alert">{message}</p><Button onClick={onRetry}>Try again</Button></div>}
export function Table({caption,headers,children}:{caption:string;headers:ReactNode[];children:ReactNode}){return <div className="table-wrap"><table><caption>{caption}</caption><thead><tr>{headers.map((header,i)=><th key={i} scope="col">{header}</th>)}</tr></thead><tbody>{children}</tbody></table></div>}
export function Dialog({title,open,onClose,children}:{title:string;open:boolean;onClose:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const node=ref.current;if(!node)return;if(open&&!node.open)node.showModal();else if(!open&&node.open)node.close()},[open]);
 return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();onClose()}}><h2>{title}</h2>{children}<Button onClick={onClose}>Close</Button></dialog>
}
