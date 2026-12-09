const {test,expect}=require('@playwright/test');
const {readFileSync}=require('node:fs');
const {choose,productNames}=require('./controls.mjs');
const {validateCases}=require('../experiment/private-cases.mjs');
const data=validateCases(JSON.parse(readFileSync(process.env.HOLDOUT_FILE,'utf8')));
for(const [i,c] of data.cases.entries())test('private case '+(i+1)+' / '+c.kind,async({page})=>{
 await page.goto('/?size='+c.size+'&delay=0&chartDelay=0');
 const search=page.getByRole('searchbox').or(page.getByRole('textbox',{name:/search/i})).first();
 await expect(search).toBeEnabled();
 if(c.kind==='combined'){await choose(page,/category/i,new RegExp('^'+c.category+'$','i'));await choose(page,/status/i,new RegExp('^'+c.status+'$','i'))}
 await search.fill(c.query);
 const table=page.getByRole('table').filter({has:page.getByRole('columnheader',{name:/product|name/i})}).first();
 await expect.poll(async()=>(await productNames(table)).sort()).toEqual([...c.expected].sort());
});
