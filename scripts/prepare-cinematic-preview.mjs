import {readdir,readFile,writeFile,mkdir,copyFile,rm} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const source=resolve('dist'),target=resolve('dist-cinematic-preview');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const books=['GEN','PSA','JHN','MAT','PHP','PRO','ROM','JAS','1CO'];
const explicit=new Set(['index.html','build-info.json','manifest.webmanifest','data/manifest.json','data/editions/catalog.json','data/editions/rights-register.json','data/editorial.json',...books.map(book=>`data/books/${book}.json`)]);
const allowed=path=>explicit.has(path)||/^(assets|fonts|media)\//.test(path);
await rm(target,{recursive:true,force:true});await mkdir(target);
const files={};
async function visit(directory){for(const entry of await readdir(directory,{withFileTypes:true})){const full=resolve(directory,entry.name),path=relative(source,full).replaceAll('\\','/');if(entry.isDirectory()){await visit(full);continue;}if(!entry.isFile())throw Error('Unexpected non-file build entry');if(!allowed(path))continue;let bytes=await readFile(full);const originalSHA256=digest(bytes);if(path==='index.html'){const text=bytes.toString();if(!text.includes('<div id="aibible-cinema-host"></div>'))throw Error('Explicit cinema host missing');bytes=Buffer.from(text.replace('<div id="aibible-cinema-host"></div>','<div id="aibible-cinema-host" data-native-reader-origin="https://adigun-aibible.hephzibahbehulah.com"></div>'));}const out=resolve(target,path);await mkdir(dirname(out),{recursive:true});if(path==='index.html')await writeFile(out,bytes);else await copyFile(full,out);if(digest(await readFile(out))!==digest(bytes))throw Error('Private preview copy differs: '+path);files[path]={bytes:bytes.length,sha256:digest(bytes),originalVerifiedBuildSHA256:originalSHA256};}}
await visit(source);
for(const path of explicit)if(!files[path])throw Error('Required original public sample asset missing: '+path);
if(Object.keys(files).some(path=>!allowed(path)||/^(api|backend|cloudflare|content|scripts|data\/editions\/[^/]+\/books)\//.test(path)))throw Error('Forbidden private/source path');
const receipt={product:'Adigun-AiBible',approvalStatus:'UNAPPROVED debug candidate until actual visual/native/required-CI review; an artifact is not release approval.',sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),scope:'OWNER-private public-entrance subset only. Original nine WEB public-sample books retained unchanged. No additional edition text/search index/backend/API/loopback lease adapter/full corpus. Canonical protected reader entry is explicit; original production account gate remains unchanged.',canonicalReaderOrigin:'https://adigun-aibible.hephzibahbehulah.com',books,sourceCorpusUnchanged:true,productionBuildUnchanged:true,omittedCapabilities:['Protected full reader/account endpoints','Additional edition corpora','Full-text search indexes','Offline installation and complete downloads'],files};
await writeFile(resolve(target,'cinematic-preview-receipt.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify({files:Object.keys(files).length,bytes:Object.values(files).reduce((n,f)=>n+f.bytes,0),sourceCommit:receipt.sourceCommit}));
