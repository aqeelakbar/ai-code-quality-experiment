export const categories = ['Electronics','Furniture','Lighting','Accessories'];
export function makeProducts(count=1000){
 return Array.from({length:count},(_,i)=>({id:'P-'+String(i+1).padStart(4,'0'),name:categories[i%4]+' product '+String(i+1).padStart(4,'0'),category:categories[i%4],status:i%5===0?'Archived':'Active',price:((i*37)%9000+100)/100}));
}

export function makeDistribution(products){
 const rows=categories.map(category=>({category,active:0,archived:0}));
 const byCategory=new Map(rows.map(row=>[row.category,row]));
 for(const product of products){
  const row=byCategory.get(product.category);
  if(!row)throw new Error('Unknown category');
  row[product.status==='Active'?'active':'archived']++;
 }
 return rows;
}
