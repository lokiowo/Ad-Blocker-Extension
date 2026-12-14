$ErrorActionPreference='Stop'
$adb="$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb -s emulator-5580 install -r dist\Lean-Android-0.2.0.apk
if($LASTEXITCODE){throw 'plugin install failed'}
node tests/android/build.cjs *> dist\android-build.log
if($LASTEXITCODE){Get-Content dist\android-build.log -Tail 20;throw 'compile failed'}
& $adb -s emulator-5580 install -r -t dist\check.apk
if($LASTEXITCODE){throw 'install failed'}
& $adb -s emulator-5580 shell am instrument -w local.lean.check/.Probe | Tee-Object -FilePath dist\android-result.txt
if(!(Select-String -Quiet -Path dist\android-result.txt -Pattern 'outcome=PASS')){throw 'test failed'}


