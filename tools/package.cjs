// Build only known runtime files. Never include the research directory or a user profile.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {zipSync,unzipSync}=require('fflate');
const root=path.resolve(__dirname,'..'),ext=path.join(root,'extension');
const version=require('../package.json').version;
const manifest=require('../extension/manifest.json');
assert.match(version,/^\d+\.\d+\.\d+$/);
assert.equal(version,manifest.version,'Version mismatch');
assert.equal(version,require('../package-lock.json').version,'Lockfile version mismatch');
assert.equal(version,require('../package-lock.json').packages[''].version);
require('../extension/core.js');
assert.equal(version,CnyCore.release,'Runtime version mismatch');
for(const name of ['CHANGELOG.md','GUIDE.md','GUIDE_EN.md','PRIVACY.md']){
  const intro=fs.readFileSync(path.join(root,name),'utf8').split('\n').slice(0,12).join('\n');
  assert.ok(intro.includes(version),'Review '+name+' for '+version);
}
assert.ok(fs.readFileSync(path.join(root,'CHANGELOG.md'),'utf8').includes('## '+version));
assert.equal(manifest.manifest_version,3);
assert.deepEqual(manifest.permissions.slice().sort(),['activeTab','scripting','storage']);
assert.deepEqual(manifest.optional_host_permissions.slice().sort(),['http://*/*','https://*/*']);
assert.deepEqual(manifest.host_permissions.slice().sort(),[
  'https://api.coinbase.com/*','https://api.coingecko.com/*','https://open.er-api.com/*'
]);
const names=['16.png','20.png','24.png','32.png','48.png','64.png','128.png',
  'background.js','core.js','manifest.json','page.js','popup.css','popup.html','popup.js','worker.js'].sort();
assert.deepEqual(fs.readdirSync(ext).sort(),names,'Unexpected extension contents');
const files={};
for(const name of [...names,'LICENSE']){
  const file=path.join(name==='LICENSE'?root:ext,name);
  assert(fs.lstatSync(file).isFile(),name+' must be a regular file');
  files[name]=fs.readFileSync(file);
  assert(files[name].length>0,name+' empty');
}
assert(files.LICENSE.includes('LicenseRef-MITNC-1.0'));
assert(files[manifest.action.default_popup]&&files[manifest.background.service_worker]);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const fileName='zhehe-'+version+'.zip',dest=path.join(root,fileName);
const verify=bytes=>{
  const unpacked=unzipSync(bytes);
  assert.deepEqual(Object.keys(unpacked).sort(),Object.keys(files).sort());
  for(const name of Object.keys(files))assert.equal(hash(unpacked[name]),hash(files[name]),name);
};
const bytes=zipSync(files,{level:9,mtime:new Date(2020,0,1)});
verify(bytes);
function writeOnce(file,content){
  if(!fs.existsSync(file))fs.writeFileSync(file,content,{flag:'wx'});
  else assert(fs.readFileSync(file).equals(Buffer.from(content)),
    path.basename(file)+' already exists with different content. Keep the old artifact and bump the version.');
}
writeOnce(dest,bytes);
verify(fs.readFileSync(dest));
writeOnce(dest+'.sha256',hash(bytes)+'  '+fileName+'\n');
console.log(fileName,hash(bytes),'verified',Object.keys(files).length,'entries');
