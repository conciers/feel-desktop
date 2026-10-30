const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const projectRequire = createRequire(path.join(process.cwd(), 'package.json'));
const builderRequire = createRequire(projectRequire.resolve('electron-builder'));
const libRequire = createRequire(builderRequire.resolve('app-builder-lib'));
const { NtExecutable, NtExecutableResource } = libRequire('pe-library');
const { Resource } = libRequire('resedit');
module.exports = async function clearCompany(context) {
  if (context.electronPlatformName !== 'win32') return;
  const file = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.exe`);
  const executable = fs.existsSync(file) ? file : path.join(context.appOutDir, 'feel.exe');
  const exe = NtExecutable.from(fs.readFileSync(executable));
  const resources = NtExecutableResource.from(exe);
  for (const info of Resource.VersionInfo.fromEntries(resources.entries)) {
    for (const language of info.getAvailableLanguages()) info.removeStringValue(language, 'CompanyName');
    info.outputToResourceEntries(resources.entries);
  }
  resources.outputResource(exe);
  fs.writeFileSync(executable, Buffer.from(exe.generate()));
};

