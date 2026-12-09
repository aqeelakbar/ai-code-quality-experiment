// Draft semantic adapters: selector mismatch requires manual adjudication.
export async function choose(page,label,option){
 const native=page.getByRole('combobox',{name:label}).or(page.getByRole('listbox',{name:label})).first();
 if(await native.count()){
  const tag=await native.evaluate(e=>e.tagName);
  if(tag==='SELECT'){
   const options=await native.locator('option').allTextContents();
   const match=options.find(x=>option.test(x.trim()));
   if(!match)throw Error('ADAPTER: no matching native option for '+option);
   await native.selectOption({label:match});return;
  }
  await native.click();
  await page.getByRole('option',{name:option}).first().click();return;
 }
 const button=page.getByRole('button',{name:label}).first();
 if(await button.count()){await button.click();await page.getByRole('option',{name:option}).or(page.getByRole('menuitem',{name:option})).first().click();return}
 throw Error('ADAPTER: no recognised control '+label);
}
// Match the fixture's identity, not an exact cell text or CSS class.
export const productPattern=/(Electronics|Furniture|Lighting|Accessories)\s+product\s+\d{4,5}(?!\d)/g;
export function extractProductNames(text){return Array.from(text.matchAll(productPattern),m=>m[0].replace(/\s+/g,' '))}
export const productsTable=p=>p.getByRole('table').filter({has:p.getByRole('columnheader',{name:/product|name/i})}).first();
export const productNames=table=>table.getByRole('row').evaluateAll((rows,source)=>rows.flatMap(r=>{
 const cells=Array.from(r.querySelectorAll('td,th[scope=row],[role=cell],[role=rowheader]'));
 return cells.flatMap(c=>Array.from(c.innerText.matchAll(new RegExp(source,'g')),m=>m[0].replace(/\s+/g,' ')));
}),productPattern.source);
export const search=p=>p.getByRole('searchbox').or(p.getByRole('textbox',{name:/search/i})).first();
// A section heading can establish context without creating a named landmark.
export const chart=p=>p.getByRole('region',{name:/distribution|product counts/i}).or(p.locator('section,article').filter({has:p.getByRole('heading',{name:/product distribution|distribution of products|product counts/i})})).first();
// A chart can also be a group of labelled description lists. Require all four
// category headings and both series labels in the scoped chart, not just any dl.
export const chartContent=p=>{
 const scope=chart(p);
 const grouped=scope.filter({has: p.getByRole('heading',{name:/^Electronics$/i})})
 .filter({has:p.getByRole('heading',{name:/^Furniture$/i})})
 .filter({has:p.getByRole('heading',{name:/^Lighting$/i})})
 .filter({has:p.getByRole('heading',{name:/^Accessories$/i})})
 .filter({has:p.locator('dt').filter({hasText:/^Active$/i})})
 .filter({has:p.locator('dt').filter({hasText:/^Archived$/i})});
 return scope.getByRole('figure').or(scope.getByRole('img',{name:/distribution|product counts/i})).or(scope.getByRole('table')).or(grouped).first();
};
export const chartAlert=p=>chart(p).getByRole('alert').or(p.getByRole('alert').filter({hasText:/distribution|chart/i})).first();
export const chartRetry=p=>chart(p).getByRole('button',{name:/retry|try.*again|reload/i}).or(p.getByRole('button',{name:/(?=.*(?:distribution|chart))(?=.*(?:retry|try.*again|reload))/i})).first();
