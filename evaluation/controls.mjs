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
export const productNames=table=>table.getByRole('row').evaluateAll(rows=>rows.flatMap(r=>Array.from(r.querySelectorAll('td,[role=cell]')).map(c=>c.textContent.trim()).filter(t=>/^(Electronics|Furniture|Lighting|Accessories) product \d+$/.test(t))));
