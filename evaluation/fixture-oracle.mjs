// Independent expected values derived from the frozen brief/fixture specification.
export const categories=['Electronics','Furniture','Lighting','Accessories'];
export function expectedProducts(size){
 if(![100,1000,10000].includes(size))throw Error('Invalid fixture size');
 return Array.from({length:size},(_,i)=>({id:'P-'+String(i+1).padStart(4,'0'),name:categories[i%4]+' product '+String(i+1).padStart(4,'0'),category:categories[i%4],status:i%5===0?'Archived':'Active',price:((i*37)%9000+100)/100}));
}
export function expectedDistribution(size){
 const rows=expectedProducts(size);
 return categories.map(category=>({category,active:rows.filter(r=>r.category===category&&r.status==='Active').length,archived:rows.filter(r=>r.category===category&&r.status==='Archived').length}));
}
export function expectedSelection(size,{query='',category='',status='',sort='',direction='asc',page=1}={}){
 const q=query.trim().toLowerCase();
 const rows=expectedProducts(size).filter(r=>(!q||r.name.toLowerCase().includes(q)||r.id.toLowerCase().includes(q))&&(!category||r.category===category)&&(!status||r.status===status));
 if(sort){if(!['name','price'].includes(sort)||!['asc','desc'].includes(direction))throw Error('Invalid sort');rows.sort((a,b)=>(sort==='price'?a.price-b.price:a.name.localeCompare(b.name))*(direction==='asc'?1:-1))}
 return {count:rows.length,rows:rows.slice((page-1)*20,page*20)};
}
