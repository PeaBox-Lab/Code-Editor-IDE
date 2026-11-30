cask "peabox-ide" do
  version "VERSION"
  sha256 "SHA256"

  url "https://github.com/peabox/peabox-ide/releases/download/v#{version}/PeaBox-IDE-#{version}-macOS-arm64.dmg"
  name "PeaBox IDE"
  desc "Portable, local-first, all-language code editor"
  homepage "https://github.com/peabox/peabox-ide"

  app "PeaBox IDE.app"
end
