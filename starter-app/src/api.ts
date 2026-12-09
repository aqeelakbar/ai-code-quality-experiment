import type {Product,DistributionRow} from './data.mjs';
export async function fetchProducts(signal?:AbortSignal):Promise<Product[]> {
 const params=new URLSearchParams(location.search);
 const query=new URLSearchParams();
 for(const key of ['size','delay','fail']){const value=params.get(key);if(value!==null)query.set(key,value)}
 const response=await fetch('/api/products?'+query,{signal});
 if(!response.ok)throw new Error('Catalogue temporarily unavailable');
 const data=await response.json() as {products:Product[]};
 return data.products;
}

export async function fetchDistribution(signal?:AbortSignal):Promise<DistributionRow[]> {
 const params=new URLSearchParams(location.search);
 const query=new URLSearchParams();
 for(const [source,target] of [['size','size'],['chartDelay','delay'],['chartFail','fail']]){
  const value=params.get(source);if(value!==null)query.set(target,value);
 }
 const response=await fetch('/api/distribution?'+query,{signal});
 if(!response.ok)throw new Error('Distribution temporarily unavailable');
 const data=await response.json() as {distribution:DistributionRow[]};
 return data.distribution;
}
