// Linux guest only. Process-group watchdog; not a proof against deliberately detached descendants.
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
export async function runDeadline(command,args,seconds,options={}){
 if(!Number.isFinite(seconds)||seconds<=0||seconds>900)throw Error('Invalid phase deadline');
 const start=performance.now();let timedOut=false,killError=null;
 return await new Promise((resolve,reject)=>{
  const child=spawn(command,args,{...options,detached:true,stdio:options.stdio??'inherit'});
  function killGroup(signal){if(!child.pid)return;try{process.kill(-child.pid,signal)}catch(e){if(e.code!=='ESRCH')killError=String(e)}}
  const timer=setTimeout(()=>{timedOut=true;killGroup('SIGKILL')},seconds*1000);
  child.once('error',e=>{clearTimeout(timer);reject(e)});
  child.once('exit',(code,signal)=>{
   clearTimeout(timer);killGroup('SIGKILL');
   resolve({code,signal,timed_out:timedOut,wall_seconds:(performance.now()-start)/1000,kill_error:killError});
  });
 });
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [seconds,command,...args]=process.argv.slice(2);
 const r=await runDeadline(command,args,Number(seconds));console.log(JSON.stringify(r));
 process.exitCode=r.timed_out?124:r.kill_error?125:r.code??125;
}
