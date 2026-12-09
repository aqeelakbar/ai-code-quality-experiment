const {defineConfig}=require('@playwright/test');
const label=process.env.EVAL_SUITE_LABEL||'playwright';
if(!/^[a-z0-9-]+$/.test(label))throw Error('Invalid evaluation label');
module.exports=defineConfig({testDir:'.',testMatch:process.env.HOLDOUT_FILE?'*.spec.cjs':['baseline.spec.cjs','feature.spec.cjs'],workers:1,retries:0,globalTimeout:180000,timeout:30000,reporter:[['list'],['json',{outputFile:'artifacts/'+label+'.json'}]],use:{baseURL:process.env.TARGET_URL||'http://127.0.0.1:4173',browserName:'chromium',viewport:{width:1280,height:800},trace:'retain-on-failure',screenshot:'only-on-failure'},outputDir:label==='playwright'?'artifacts/test-output':'artifacts/'+label+'-test-output'});
