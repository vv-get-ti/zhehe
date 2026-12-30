// Load the exact ZIP from disk in an isolated profile. Keep the user's
// installed extension, host permissions and browsing sessions untouched.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const {unzipSync}=require('fflate');
const root=path.resolve(__dirname,'..'),version=require('../package.json').version;
const name='zhehe-'+version+'.zip',zip=path.join(root,name),bytes=fs.readFileSync(zip);
const hash=createHash('sha256').update(bytes).digest('hex');
assert.equal(fs.readFileSync(zip+'.sha256','utf8').trim(),hash+'  '+name);
const files=unzipSync(bytes);
const expected=fs.readdirSync(path.join(root,'extension')).concat('LICENSE').sort();
assert.deepEqual(Object.keys(files).sort(),expected);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zhehe-verify-'));
const created=[];
try{
  for(const entry of expected){
    assert.equal(path.basename(entry),entry);
    const source=fs.readFileSync(path.join(root,entry==='LICENSE'?'':'extension',entry));
    assert.ok(source.equals(files[entry]),entry+' differs from source');
    const file=path.join(dir,entry);
    fs.writeFileSync(file,files[entry],{flag:'wx'});
    created.push(file);
  }
  for(const test of ['invariants','layout']){
    execFileSync(process.execPath,[path.join(root,'tests',test+'.cjs')],{
      cwd:root,env:{...process.env,ZHEHE_VERIFY_DIR:dir},stdio:'inherit'
    });
  }
  console.log('PASS ZIP checksum, extracted bytes and Chromium load',name);
}finally{
  for(const file of created)fs.unlinkSync(file);
  fs.rmdirSync(dir);
}
