import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import {fetchProducts} from './api';
import type {Product} from './data.mjs';
import {Badge,Button,Card,Dialog,EmptyState,ErrorState,Status,Table} from './ui';
import {formatPrice} from './utils';
import './styles.css';
function App(){
 const [products,setProducts]=useState<Product[]>([]);
 const [state,setState]=useState<'loading'|'ready'|'error'>('loading');
 const [attempt,setAttempt]=useState(0);
 const [about,setAbout]=useState(false);
 useEffect(()=>{const controller=new AbortController();setState('loading');fetchProducts(controller.signal).then(data=>{if(!controller.signal.aborted){setProducts(data);setState('ready')}}).catch(()=>{if(!controller.signal.aborted)setState('error')});return()=>controller.abort()},[attempt]);
 function retry(){const url=new URL(location.href);url.searchParams.delete('fail');history.replaceState(null,'',url);setAttempt(n=>n+1)}
 return <main><header className="header"><div><h1>Product catalogue</h1><p>Browse and manage products.</p></div><Button onClick={()=>setAbout(true)}>About catalogue</Button></header>
 <Card title="Overview">{state==='ready'?<dl className="stats"><div><dt>Total products</dt><dd>{products.length}</dd></div><div><dt>Active</dt><dd>{products.filter(p=>p.status==='Active').length}</dd></div><div><dt>Archived</dt><dd>{products.filter(p=>p.status==='Archived').length}</dd></div></dl>:<p>Catalogue summary</p>}</Card>
 <Card title="Products">{state==='loading'?<Status>Loading products…</Status>:state==='error'?<ErrorState message="Catalogue temporarily unavailable" onRetry={retry}/>:products.length===0?<EmptyState>No products available.</EmptyState>:<><Status>{products.length} products available. Preview of first 10.</Status><Table caption="Catalogue preview" headers={['Product','Category','Status','Price']}>{products.slice(0,10).map(p=><tr key={p.id}><td>{p.name}</td><td>{p.category}</td><td><Badge>{p.status}</Badge></td><td>{formatPrice(p.price)}</td></tr>)}</Table></>}</Card>
 <Dialog title="About catalogue" open={about} onClose={()=>setAbout(false)}><p>This catalogue contains synthetic product data for research.</p></Dialog></main>
}
createRoot(document.getElementById('root')!).render(<App/>);
