export const categories = ['Electronics','Furniture','Lighting','Accessories'];
export function makeProducts(count=1000){
 return Array.from({length:count},(_,i)=>({id:'P-'+String(i+1).padStart(4,'0'),name:categories[i%4]+' product '+String(i+1).padStart(4,'0'),category:categories[i%4],status:i%5===0?'Archived':'Active',price:((i*37)%9000+100)/100}));
}
