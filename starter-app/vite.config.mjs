import {defineConfig} from 'vite';
import {makeProducts} from './src/data.mjs';
function catalogueApi(req,res,next){
 const url=new URL(req.url,'http://localhost');
 if(url.pathname!=='/api/products')return next();
 const size=Number(url.searchParams.get('size')??1000);
 const delay=Number(url.searchParams.get('delay')??300);
 const fail=url.searchParams.get('fail')==='1';
 setTimeout(()=>{
 res.statusCode=fail?503:200;
 res.setHeader('Content-Type','application/json');
 res.setHeader('Cache-Control','no-store');
 res.end(JSON.stringify(fail?{message:'Catalogue temporarily unavailable'}:{products:makeProducts([100,1000,10000].includes(size)?size:1000)}));
 },[0,300,1000].includes(delay)?delay:300);
}
export default defineConfig({plugins:[{name:'catalogue-api',configureServer(server){server.middlewares.use(catalogueApi)},configurePreviewServer(server){server.middlewares.use(catalogueApi)}}]});
