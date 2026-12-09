import {defineConfig} from 'vite';
import {makeProducts,makeDistribution} from './src/data.mjs';
function catalogueApi(req,res,next){
 const url=new URL(req.url,'http://localhost');
 const chart=url.pathname==='/api/distribution';
 if(!chart&&url.pathname!=='/api/products')return next();
 const size=Number(url.searchParams.get('size')??1000);
 const delay=Number(url.searchParams.get('delay')??(chart?1000:300));
 const fail=url.searchParams.get('fail')==='1';
 const allowedDelays=chart?[0,300,1000,3000]:[0,300,1000];
 setTimeout(()=>{
  if(res.destroyed)return;
  res.statusCode=fail?503:200;
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  if(fail){res.end(JSON.stringify({message:chart?'Distribution temporarily unavailable':'Catalogue temporarily unavailable'}));return;}
  const products=makeProducts([100,1000,10000].includes(size)?size:1000);
  res.end(JSON.stringify(chart?{distribution:makeDistribution(products)}:{products}));
 },allowedDelays.includes(delay)?delay:(chart?1000:300));
}
export default defineConfig({plugins:[{name:'catalogue-api',configureServer(server){server.middlewares.use(catalogueApi)},configurePreviewServer(server){server.middlewares.use(catalogueApi)}}]});
