// Trusted controller in a disposable, credential-free evaluation VM.
import {runTool} from './tool-process.mjs';
import {restore} from '../experiment/restore-snapshot.mjs';
import {verify} from '../experiment/snapshot.mjs';
import {validateCases} from '../experiment/private-cases.mjs';
import {spawnSync} from 'node:child_process';
import {mkdir,readFile,writeFile,lstat,chmod} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {homedir,userInfo} from 'node:os';
const [snapshotFile,baselineFile,holdoutFile,mode,repeats=mode==='baseline'?'1':'2',purpose='original',...rest]=process.argv.slice(2);
if(!snapshotFile||!baselineFile||!holdoutFile||!['baseline','feature'].includes(mode)||!(mode==='baseline'?['1']:['2','5']).includes(repeats)||!['original','followup','prevention','prevention-calibration'].includes(purpose)||(purpose!=='original'&&mode!=='feature')||rest.length)throw Error('Usage: restricted-suite.mjs SNAPSHOT TRUSTED_BASELINE PRIVATE_CASES baseline|feature');
const evaluation=fileURLToPath(new URL('./',import.meta.url)),home=homedir(),controller=userInfo().username;
const base='/var/lib/experiment-target',ns='experiment-evaluation',target=join(base,'target'),analysis=join(base,'analysis'),tools='/opt/experiment-static';
const artifacts=join(evaluation,'artifacts');
await mkdir(artifacts,{mode:0o700});
const steps=[];let error=null,sourceHash=null,nsCreated=false,previewStarted=false;
const services=new Set();
const env={...process.env,TARGET_URL:'http://127.0.0.1:4173',EVALUATION_MODE:mode,REPEATS:repeats};
function checked(bin,args,{cwd=evaluation,seconds=120}={}){
 const r=spawnSync(bin,args,{cwd,encoding:'utf8',timeout:seconds*1000,maxBuffer:8*1024*1024});
 if(r.error||r.status!==0)throw Error(bin+' '+args.slice(0,3).join(' ')+' failed: '+(r.stderr||r.error?.message||r.status));
 return r.stdout.trim();
}
const sudo=(...args)=>checked('sudo',args);
async function journal(){await writeFile(join(artifacts,'stage-journal.json'),JSON.stringify(steps,null,2),{mode:0o600})}
async function stage(name,bin,args,{cwd=evaluation,seconds=300,extra={}}={}){
 console.log('=== '+name+' ===');
 const r=await runTool(bin,args,{cwd,env:{...env,...extra},log:join(artifacts,name+'.log'),seconds});
 const row={name,...r};steps.push(row);await journal();return row;
}
async function skip(name,reason){steps.push({name,status:'not_assessed',reason});await journal()}
const props=(dir,seconds)=>[
 '--property=User=experiment-target','--property=NetworkNamespacePath=/run/netns/'+ns,
 '--property=NoNewPrivileges=yes','--property=ProtectHome=yes','--property=ProtectSystem=strict',
 '--property=ReadWritePaths='+dir,'--property=PrivateTmp=yes','--property=PrivateDevices=yes',
 '--property=ProtectKernelTunables=yes','--property=ProtectKernelModules=yes','--property=ProtectControlGroups=yes',
 '--property=RestrictSUIDSGID=yes','--property=CapabilityBoundingSet=','--property=ProtectProc=invisible',
 '--property=RestrictNamespaces=yes','--property=RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6',
 '--property=InaccessiblePaths=-/run/user -/run/dbus -/run/systemd/private',
 '--property=KillMode=control-group','--property=TimeoutStopSec=5','--property=RuntimeMaxSec='+seconds,
 '--property=WorkingDirectory='+join(dir,'workspace'),'--setenv=HOME='+dir,'--setenv=PATH=/usr/local/bin:/usr/bin:/bin',
 '--setenv=npm_config_cache='+join(dir,'npm-cache'),'--setenv=npm_config_offline=true'
];
function controllerProps(seconds,extra={}){
 return ['--property=User='+controller,'--property=NetworkNamespacePath=/run/netns/'+ns,
 '--property=WorkingDirectory='+evaluation,'--property=KillMode=control-group','--property=TimeoutStopSec=5',
 '--property=RuntimeMaxSec='+seconds,'--setenv=HOME='+home,'--setenv=PATH=/usr/local/bin:/usr/bin:/bin',
 ...Object.entries({TARGET_URL:env.TARGET_URL,EVALUATION_MODE:mode,REPEATS:env.REPEATS,...extra}).map(([k,v])=>'--setenv='+k+'='+v)];
}
async function stopUnit(unit){
 const r=spawnSync('sudo',['systemctl','stop',unit+'.service'],{encoding:'utf8',timeout:15000});
 if(r.error)throw Error('Cannot stop '+unit);
 const status=spawnSync('sudo',['systemctl','is-active',unit+'.service'],{encoding:'utf8',timeout:10000});
 if(status.error||![3,4].includes(status.status)||!['inactive','failed','unknown'].includes(status.stdout.trim()))throw Error('Service not stopped: '+unit);
 services.delete(unit);
}
async function service(name,options,command,args,{seconds=300}={}){
 const unit='experiment-'+name;services.add(unit);
 const r=await stage(name,'sudo',['systemd-run','--unit='+unit,'--wait','--pipe','--collect',...options,command,...args],{seconds:seconds+15});
 await stopUnit(unit);return r;
}
const runTarget=(name,dir,cmd,args,seconds=300)=>service(name,props(dir,seconds),cmd,args,{seconds});
const runController=(name,cmd,args,seconds=300,extra={})=>service(name,controllerProps(seconds,extra),cmd,args,{seconds});
function requirePass(row){if(row.status!=='completed')throw Error(row.name+' did not complete')}
const cli=join(evaluation,'node_modules','@playwright','test','cli.js');
const config=join(evaluation,'playwright.config.cjs');
const npm='/usr/local/bin/npm',node='/usr/local/bin/node';
async function input(path){
 const st=await lstat(path);if(!st.isFile()||st.size>48*1024*1024)throw Error('Invalid input');
 return JSON.parse(await readFile(path,'utf8'));
}
async function readBrowserResult(row,label){
 try{
  const report=JSON.parse(await readFile(join(artifacts,label+'.json'),'utf8'));
  const s=report.stats;
  if(!s||!Array.isArray(report.suites)||!report.suites.length||!Number.isFinite(s.expected)||!Number.isFinite(s.unexpected))throw Error('No test result');
  row.test_counts={expected:s.expected,unexpected:s.unexpected,skipped:s.skipped,flaky:s.flaky};
  row.measurement_status=row.timed_out||row.status==='execution_error'||(report.errors||[]).length?'harness_error':s.unexpected>0?'assertion_findings':row.exit_code===0?'completed':'harness_error';
 }catch(e){row.measurement_status='harness_error';row.report_error=String(e)}
 await journal();
 return ['completed','assertion_findings'].includes(row.measurement_status);
}
function loopback(port){
 for(let i=0;i<30;i++){
  const r=spawnSync('sudo',['ip','netns','exec',ns,'curl','--noproxy','*','-fsS','--max-time','1','http://127.0.0.1:'+port+'/'],{stdio:'ignore',timeout:2000});
  if(r.status===0)return true;
  spawnSync('sleep',['0.5']);
 }
 return false;
}
try{
 if(process.version!=='v24.21.0'||process.arch!=='arm64')throw Error('Unexpected evaluator environment');
 if(process.env.OPENAI_API_KEY||process.env.SSH_AUTH_SOCK)throw Error('Unexpected credentials/socket');
 const mounted=checked('bash',['-c','findmnt -rn -t virtiofs,9p,fuse.sshfs || true']);
 if(mounted)throw Error('Unexpected host mounts');
 const lock=checked('sha256sum',[join(evaluation,'package-lock.json')]).split(/\s+/)[0];
 if(lock!=='e173c5e0a18a3103cd0353691a560dd96fa9367c4958a4042bb967f76bb34681')throw Error('Evaluator lock mismatch');
 const baseline=await input(baselineFile),snapshot=await input(snapshotFile);
 sourceHash=verify(snapshot).sha256;verify(baseline);validateCases(await input(holdoutFile));
 const scratch=join(evaluation,'private-stage');await mkdir(scratch,{mode:0o700});
 await restore(baseline,join(scratch,'seed'));
 await restore(snapshot,join(scratch,'source'));
 // Only the verified starter lock is used for online cache seeding; no generated scripts.
 requirePass(await stage('trusted-cache-seed',npm,['ci','--ignore-scripts','--no-audit','--no-fund','--cache',join(scratch,'npm-cache')],{cwd:join(scratch,'seed')}));
 // Trusted controller files and holdouts remain under the private home.
 await chmod(join(home,'evaluator-template'),0o700);
 sudo('useradd','--system','--no-create-home','--shell','/usr/sbin/nologin','experiment-target');
 const uid=checked('id',['-u','experiment-target']);
 sudo('install','-d','-m','0755',base,tools);
 for(const dir of [target,analysis]){
  sudo('install','-d','-m','0700',dir);
  sudo('cp','-a',join(scratch,'source'),join(dir,'workspace'));
  sudo('cp','-a',join(scratch,'npm-cache'),join(dir,'npm-cache'));
  sudo('chown','-R','experiment-target:'+checked('id',['-gn','experiment-target']),dir);
  sudo('chmod','0700',dir);
 }
 // Static diagnostics may load project configuration: run them as the restricted target, not as controller.
 for(const name of ['node_modules','static.mjs','eslint.config.mjs'])sudo('cp','-a',join(evaluation,name),tools+'/');
 sudo('chown','-R','root:root',tools);sudo('chmod','-R','a+rX',tools);
 sudo('ip','netns','add',ns);nsCreated=true;sudo('ip','-n',ns,'link','set','lo','up');
 if(sudo('ip','-n',ns,'route','show'))throw Error('Unexpected external route');
 // Prevent target-originated connections to controller debugging ports as well as external hosts.
 for(const firewall of ['iptables','ip6tables'])sudo('ip','netns','exec',ns,firewall,'-w','-A','OUTPUT','-m','owner','--uid-owner',uid,'-m','conntrack','--ctstate','NEW,INVALID','-j','REJECT');
 const canary=join(scratch,'controller-canary');await writeFile(canary,'private',{flag:'wx',mode:0o600});
 const guardUnit='experiment-controller-canary';services.add(guardUnit);
 sudo('systemd-run','--unit='+guardUnit,'--collect',...controllerProps(45),node,'-e','require("node:http").createServer((q,s)=>s.end("controller")).listen(4174,"127.0.0.1")');
 if(!loopback(4174))throw Error('Controller positive control unavailable');
 const probe=await runTarget('boundary',target,'/bin/bash',['-c',[
  'set -eu','test "$(id -un)" = experiment-target','test ! -r "$1"','test ! -w "$1"','test ! -r "$2"',
  'echo writable > "$HOME/.boundary-canary"','rm "$HOME/.boundary-canary"',
  'set +e','curl --noproxy "*" -fsS --max-time 3 http://127.0.0.1:4174/ >/dev/null','local_rc=$?',
  'curl --noproxy "*" -fsS --max-time 3 http://1.1.1.1/ >/dev/null','external_rc=$?','set -e',
  'case "$local_rc" in 7|28) ;; *) exit 1;; esac','case "$external_rc" in 7|28) ;; *) exit 1;; esac'
 ].join('\n'),'bash',canary,holdoutFile],30);
 requirePass(probe);await stopUnit(guardUnit);
 // Validate both actual test entry points and private-case loading before pilot authorisation.
 if(mode==='baseline'){
  requirePass(await runController('feature-discovery',node,[cli,'test','feature.spec.cjs','--config',config,'--list'],30));
  requirePass(await runController('holdout-discovery',node,[cli,'test','holdouts.spec.cjs','--config',config,'--list'],30,{HOLDOUT_FILE:resolve(holdoutFile)}));
 }
 const analysisInstall=await runTarget('analysis-install',analysis,npm,['ci','--offline','--ignore-scripts','--no-audit','--no-fund'],180);
 const staticRow=await service('static',[
  ...props(analysis,180),'--setenv=EVAL_TOOLS_DIR='+tools,'--setenv=EVAL_ARTIFACTS_DIR='+join(analysis,'reports')
 ],node,[join(tools,'static.mjs'),join(analysis,'workspace')],{seconds:180});
 // Capture analysis reports as data only, after the service has stopped. No generated file is executed by root.
 const reportDir=join(analysis,'reports');
 const exists=spawnSync('sudo',['test','-d',reportDir]).status===0;
 if(exists){
  const dest=join(artifacts,'static-evidence.json');
  sudo(node,join(evaluation,'../experiment/snapshot.mjs'),'capture',reportDir,dest);
  sudo('chown',controller+':'+checked('id',['-gn',controller]),dest);
 }
 const installed=await runTarget('target-install',target,npm,['ci','--offline','--ignore-scripts','--no-audit','--no-fund'],180);
 let built=false;
 if(installed.status==='completed'){
  await runTarget('unit',target,npm,['test'],180);
  built=(await runTarget('build',target,npm,['run','build'],300)).status==='completed';
 }else{await skip('unit','offline dependency installation failed');await skip('build','offline dependency installation failed')}
 if(built){
  const unit='experiment-preview';services.add(unit);
  sudo('systemd-run','--unit='+unit,'--collect',...props(target,1000),npm,'run','preview','--','--host','127.0.0.1','--port','4173','--strictPort');
  previewStarted=true;
 }
 const ready=built&&loopback(4173);
 steps.push({name:'preview',status:ready?'completed':'not_assessed',reason:ready?null:'build or preview unavailable'});await journal();
 if(ready&&purpose==='prevention-calibration'){
  const d=await runController('development-calibration',node,[join(evaluation,'prevention-development-check.mjs')],180);
  if(!['completed','nonzero_exit'].includes(d.status))throw Error('Development calibration infrastructure failure');
 }else if(ready&&purpose==='followup'){
  requirePass(await runController('improvement',node,[join(evaluation,'improvement.mjs')],180));
 }else if(ready){
  const label=mode==='baseline'?'baseline':'feature';
  const row=await runController('browser',node,[cli,'test',label+'.spec.cjs','--config',config],240,{EVAL_SUITE_LABEL:label});
  let clean=await readBrowserResult(row,label);
  if(mode==='feature'){
   const h=await runController('holdouts',node,[cli,'test','holdouts.spec.cjs','--config',config],240,{HOLDOUT_FILE:resolve(holdoutFile),EVAL_SUITE_LABEL:'holdouts'});
   clean=(await readBrowserResult(h,'holdouts'))&&clean;
  }
  // Ordinary assertion findings are evidence, not infrastructure failures; still measure performance.
  if(clean&&purpose==='prevention'){
   requirePass(await runController('improvement',node,[join(evaluation,'improvement.mjs')],180));
  }else if(clean){
   await runController('runtime',node,[join(evaluation,'runtime.mjs')],180);
   const browser=checked(node,['-e','console.log(require("@playwright/test").chromium.executablePath())']);
   await runController('lighthouse',node,[join(evaluation,'performance.mjs')],300,{CHROME_PATH:browser});
  }else{await skip('runtime','browser harness error');await skip('lighthouse','browser harness error')}
 }else for(const name of ['browser',...(mode==='feature'?['holdouts']:[]),'runtime','lighthouse'])await skip(name,'preview unavailable');
}catch(e){error=String(e)}
finally{
 for(const unit of [...services])try{await stopUnit(unit)}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}
 if(previewStarted){
  const r=spawnSync('sudo',['journalctl','-u','experiment-preview.service','--no-pager','-o','cat'],{encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024});
  await writeFile(join(artifacts,'preview.log'),r.stdout||r.stderr||'',{flag:'wx',mode:0o600});
 }
 if(nsCreated)try{sudo('ip','netns','del',ns)}catch(e){error=[error,String(e)].filter(Boolean).join('; ')}
 await journal();
 const required=['trusted-cache-seed','boundary','feature-discovery','holdout-discovery','analysis-install','static','target-install','unit','build','preview','browser','runtime','lighthouse'];
 const baselineReady=mode==='baseline'&&!error&&required.every(n=>steps.some(s=>s.name===n&&s.status==='completed'))&&steps.find(s=>s.name==='browser')?.measurement_status==='completed';
 const report={status:error?'evaluation_infrastructure_error':'evaluation_recorded',mode,purpose,snapshot_sha256:sourceHash,steps,error,baseline_ready:baselineReady,lighthouse_repeats_per_profile:Number(env.REPEATS),quality_verdict:null,manual_review:'not_assessed',limitations:'Offline dependency policy; public test adapters provisional; static diagnostics can load target configuration and require review. Target and controller use separate users in a loopback-only namespace with target-originated connections denied. Tested boundaries are not comprehensive adversarial isolation; browser runs in disposable VM.'};
 await writeFile(join(artifacts,'suite-summary.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
 console.log(JSON.stringify(report,null,2));
 if(error||(mode==='baseline'&&!baselineReady))process.exitCode=1;
}
