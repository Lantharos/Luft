param([switch]$Memory)
$ErrorActionPreference = 'Stop'
$driver = Join-Path $env:ProgramData 'Luft\Graphics'
$adapter = 'PCI\VEN_1AF4&DEV_1050*'

if ($Memory) {
    $device = Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -like $adapter -and $_.Status -eq 'OK' } | Select-Object -First 1
    $megabytes = [int](& (Join-Path $driver 'vgpuvram.exe'))
    if (-not $device -or $megabytes -le 0) { exit }
    $key = (Get-PnpDeviceProperty -InstanceId $device.InstanceId -KeyName 'DEVPKEY_Device_Driver').Data
    Set-ItemProperty "HKLM:\SYSTEM\CurrentControlSet\Control\Class\$key" VideoMemoryMB $megabytes -Type DWord
    pnputil.exe /restart-device $device.InstanceId | Out-Null
    exit
}

bcdedit.exe /set testsigning on | Out-Null
New-Item -ItemType Directory -Force $driver | Out-Null
Expand-Archive -LiteralPath (Join-Path $PSScriptRoot 'graphics.zip') -DestinationPath $driver -Force
Copy-Item $PSCommandPath $driver -Force
Get-ChildItem $driver | ForEach-Object { $_.IsReadOnly = $false }

$certificate = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=Luft graphics driver' `
    -CertStoreLocation Cert:\LocalMachine\My -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 -NotAfter (Get-Date).AddYears(50)
foreach ($store in 'Root', 'TrustedPublisher') {
    $trusted = New-Object Security.Cryptography.X509Certificates.X509Store $store, LocalMachine
    $trusted.Open('ReadWrite')
    $trusted.Add([Security.Cryptography.X509Certificates.X509Certificate2]::new($certificate.RawData))
    $trusted.Close()
}
function Sign($file) {
    Set-AuthenticodeSignature (Join-Path $driver $file) -Certificate $certificate -HashAlgorithm SHA256 | Out-Null
}
Sign 'viogpu3d.sys'
New-FileCatalog -Path $driver -CatalogFilePath (Join-Path $driver 'vgpu3d.cat') -CatalogVersion 2.0 | Out-Null
Sign 'vgpu3d.cat'
Remove-Item $certificate.PSPath -DeleteKey

pnputil.exe /add-driver (Join-Path $driver 'vgpu3d.inf') /install | Out-Null
$powershell = Join-Path $PSHOME 'powershell.exe'
Set-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\RunOnce' 'LuftGraphicsMemory' `
    "`"$powershell`" -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$driver\graphics.ps1`" -Memory"
