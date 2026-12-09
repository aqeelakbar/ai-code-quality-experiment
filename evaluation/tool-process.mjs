// Stream evidence and terminate the ordinary child process group at the deadline.
import {spawn} from 'node:child_process';
import {openSync,closeSync,writeSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
export async function runTool(command,args,{cwd,env=process.env,log,seconds=300}){
 if(!Number.isFinite(seconds)||seconds<=0)throw Error('Invalid deadline');
 const fd=openSync(log,'wx',0o600),start=performance.now();
 let timedOut=false,error=null,killError=null;
 try{
  return await new Promise(resolve=>{
   const child=spawn(command,args,{cwd,env,detached:true,stdio:['ignore','pipe','pipe']});
   function kill(){if(child.pid)try{process.kill(-child.pid,'SIGKILL')}catch(e){if(e.code!=='ESRCH')killError=String(e)}}
   const timer=setTimeout(()=>{timedOut=true;kill();child.stdout.destroy();child.stderr.destroy()},seconds*1000);
   child.stdout.on('data',d=>{writeSync(fd,d);process.stdout.write(d)});
   child.stderr.on('data',d=>{writeSync(fd,d);process.stderr.write(d)});
   child.once('error',e=>{error=String(e)});
   child.once('exit',()=>kill());
   child.once('close',(code,signal)=>{
    clearTimeout(timer);kill();
    resolve({exit_code:code,signal,error,kill_error:killError,timed_out:timedOut,wall_seconds:(performance.now()-start)/1000,status:timedOut?'timeout':error||killError?'execution_error':code===0?'completed':'nonzero_exit'});
   });
  });
 }finally{closeSync(fd)}
}
