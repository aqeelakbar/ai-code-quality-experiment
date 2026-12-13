// Fetch pinned upstream text assets into a private audit directory; never install or execute them.
// Requires git and network on the host. No private project data is sent upstream.
import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,join,sep,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const [input,...rest]=process.argv.slice(2);
if(!input||rest.length)throw Error('Usage: context-kit-upstream.mjs PRIVATE_ROOT');
const root=await realpath(resolve(input)),repo=resolve(fileURLToPath(new URL('../',import.meta.url)));
if(root===repo||root.startsWith(repo+sep))throw Error('Private root required');
const pins=JSON.parse(await readFile(join(repo,'research/context-kit-pilot/pins.json'),'utf8'));
const dest=join(root,'context-kit-upstream-audit');await mkdir(dest,{mode:0o700});
const hash=b=>createHash('sha256').update(b).digest('hex');
const git=(cwd,args)=>execFileSync('git',['-c','core.hooksPath=/dev/null','-c','protocol.file.allow=never',...args],{cwd,maxBuffer:16*1024*1024,timeout:120000,env:{...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null'}});
const inventory=[];
for(const kit of pins.kits.filter(k=>['B','C'].includes(k.condition))){
 if(!/^[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(kit.repository)||! /^[a-f0-9]{40}$/.test(kit.commit))throw Error('Invalid pin');
 const dir=join(dest,kit.condition);await mkdir(dir,{mode:0o700});
 const bare=join(dir,'objects.git');await mkdir(bare,{mode:0o700});
 git(bare,['init','--bare']);git(bare,['fetch','--no-tags','--depth=1','https://github.com/'+kit.repository+'.git',kit.commit]);
 if(git(bare,['rev-parse','FETCH_HEAD']).toString().trim()!==kit.commit)throw Error('Pin mismatch');
 const rows=git(bare,['ls-tree','-r','-z',kit.commit]).toString().split('\0').filter(Boolean);
 const paths=[];
 for(const row of rows){
  const [meta,path]=row.split('\t');const [mode,type,oid]=meta.split(' ');
  if(!path||path.split('/').some(x=>!x||x==='.'||x==='..'||x==='.git')||/[\\\x00-\x1f]/.test(path))throw Error('Unsafe upstream path');
  paths.push({path,mode,type,oid});
  if(type!=='blob'||mode!=='100644'||!(/\.md$/i.test(path)||/^(LICENSE|NOTICE)(\..*)?$/i.test(path)))continue;
  const bytes=git(bare,['cat-file','blob',oid]);if(bytes.length>512*1024)throw Error('Oversized audit asset');
  const target=join(dir,'text',path);await mkdir(dirname(target),{recursive:true,mode:0o700});await writeFile(target,bytes,{flag:'wx',mode:0o600});
  inventory.push({condition:kit.condition,path,sha256:hash(bytes),bytes:bytes.length});
 }
 for(const p of kit.selected)if(!paths.some(x=>x.path===p))throw Error('Missing selected upstream path '+p);
 await writeFile(join(dir,'tree.json'),JSON.stringify(paths,null,2),{flag:'wx',mode:0o600});
}
const report={status:'upstream_text_staged_not_authorised',inventory,model_calls:0,limitations:['Full text and referenced resources require human review','No native skills installed','No candidate packets replaced','No execution authorised']};
await writeFile(join(dest,'inventory.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
console.log(JSON.stringify(report,null,2));
