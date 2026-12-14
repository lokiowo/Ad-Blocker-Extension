const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync:run}=require('node:child_process');
const sdk=process.env.ANDROID_HOME || 'C:/Program Files (x86)/Android/android-sdk';
const tools=path.join(sdk,'build-tools/35.0.0'), api=path.join(sdk,'platforms/android-35/android.jar');
const out=path.resolve(__dirname,"../../dist"), work=fs.mkdtempSync(path.join(os.tmpdir(),'lean-plugin-'));
fs.mkdirSync(out,{recursive:true});process.chdir(work);
const cmd=(exe,...args)=>run(exe,args,{stdio:'inherit'}), tool=name=>path.join(tools,name);
const src=name=>path.join(__dirname,name),read=name=>fs.readFileSync(src(name),'utf8');
fs.mkdirSync('assets');fs.mkdirSync('classes');
for (const [a,b] of [['Lean-Android-ABP.txt','filters.txt'],['Lean-Android.user.js','user.js'],['Lean-Android-bookmark.txt','bookmark.txt']])fs.copyFileSync(path.join(out,a),'assets/'+b);
cmd(tool('aapt2.exe'),'link','-I',api,'--manifest',src('AndroidManifest.xml'),'-A','assets','-o','base.apk');
cmd('javac','-encoding','UTF-8','-source','8','-target','8','-bootclasspath',api+path.delimiter+tool('core-lambda-stubs.jar'),'-d','classes',src('Probe.java'));
cmd('jar','cf','app.jar','-C','classes','.');
cmd('java','-cp',tool('lib/d8.jar'),'com.android.tools.r8.D8','--lib',api,'--min-api','26','--output','.', 'app.jar');
cmd(tool('aapt.exe'),'add','base.apk','classes.dex');
cmd(tool('zipalign.exe'),'-f','4','base.apk','aligned.apk');
const dir=path.join(os.homedir(),'.android','lean-emulator-test'),key=path.join(dir,'sign.p12'),pass=path.join(dir,'sign.pass');
fs.mkdirSync(dir,{recursive:true,mode:0o700});
if(!fs.existsSync(key)){
 if(!fs.existsSync(pass))fs.writeFileSync(pass,require('crypto').randomBytes(32).toString('hex'),{mode:0o600});
 cmd('keytool','-genkeypair','-alias','lean','-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=Lean Local','-keystore',key,'-storepass:file',pass);
}
const apk=path.join(out,'check.apk');
const sign=(...args)=>cmd('java','-jar',tool('lib/apksigner.jar'),...args);
sign('sign','--ks',key,'--ks-pass','file:'+pass,'--v4-signing-enabled','false','--out',apk,'aligned.apk');
sign('verify','--verbose',apk);cmd(tool('zipalign.exe'),'-c','4',apk);cmd(tool('aapt.exe'),'dump','permissions',apk);
console.log(apk);




