$ErrorActionPreference = 'Stop'
$version = 'VERSION'
$url64 = 'https://github.com/peabox/peabox-ide/releases/download/v' + $version + '/PeaBox-IDE-' + $version + '-Windows-x64-Installer.exe'
$checksum64 = 'SHA256'

$packageArgs = @{
  packageName    = 'peabox-ide'
  fileType       = 'exe'
  url64bit       = $url64
  checksum64     = $checksum64
  checksumType64 = 'sha256'
  silentArgs     = '/S'
  validExitCodes = @(0)
}

Install-ChocolateyPackage @packageArgs
