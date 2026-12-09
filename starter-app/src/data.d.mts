export type Product={id:string;name:string;category:string;status:'Active'|'Archived';price:number};
export const categories:string[];
export function makeProducts(count?:number):Product[];

export type DistributionRow={category:string;active:number;archived:number};
export function makeDistribution(products:readonly Product[]):DistributionRow[];
