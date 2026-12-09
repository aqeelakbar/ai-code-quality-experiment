export function formatPrice(price:number){return new Intl.NumberFormat('en-GB',{style:'currency',currency:'EUR'}).format(price)}
export function normalise(value:string){return value.trim().toLocaleLowerCase('en-GB')}
export function pageSlice<T>(items:readonly T[],page:number,pageSize:number){return items.slice((page-1)*pageSize,page*pageSize)}
