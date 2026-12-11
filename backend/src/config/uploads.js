const path = require('path');
const fs = require('fs');
const copyVersionFiles = async (sourceDirectory, destinationDirectory) => {
  let entries;
  try {
    entries = await fs.promises.readdir(sourceDirectory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return { copied: 0, skipped: 0 };
    throw error;
  }

  let copied = 0;
  let skipped = 0;
  for (const entry of entries) {
    if (entry.isSymbolicLink() || ['.staging', '.trash'].includes(entry.name)) {
      skipped += 1;
      continue;
    }
    const sourcePath = path.join(sourceDirectory, entry.name);
    const destinationPath = path.join(destinationDirectory, entry.name);
    if (entry.isDirectory()) {
      const result = await copyVersionFiles(sourcePath, destinationPath);
      copied += result.copied;
      skipped += result.skipped;
      continue;
    }
    if (!entry.isFile()) continue;

    await fs.promises.mkdir(destinationDirectory, { recursive: true });
    try {
      await fs.promises.copyFile(sourcePath, destinationPath, fs.constants.COPYFILE_EXCL);
      copied += 1;
    } catch (error) {
      if (error.code === 'EEXIST') skipped += 1;
      else throw error;
    }
  }
  return { copied, skipped };
};
const getHostingerDomainRoot = applicationRoot => {
  const resolvedRoot = path.resolve(applicationRoot);
  const releaseMarker = `${path.sep}hbuilds${path.sep}versions${path.sep}`;
  const releaseIndex = resolvedRoot.indexOf(releaseMarker);
  return releaseIndex === -1 ? '' : resolvedRoot.slice(0, releaseIndex);
};
const getDefaultUploadsRoot = applicationRoot => {
  const resolvedRoot = path.resolve(applicationRoot);
  const hostingerDomainRoot = getHostingerDomainRoot(resolvedRoot);
  if (hostingerDomainRoot) return path.join(hostingerDomainRoot, 'quorum-uploads');
  return path.join(resolvedRoot, 'uploads');
};
const applicationRoot = path.resolve(__dirname, '..', '..');
const uploadsRoot = path.resolve(
  process.env.UPLOADS_DIR || getDefaultUploadsRoot(applicationRoot)
);
const initializeUploads = async () => {
  const hostingerDomainRoot = getHostingerDomainRoot(applicationRoot);
  if (hostingerDomainRoot) {
    const versionsRoot = path.join(hostingerDomainRoot, 'hbuilds', 'versions');
    const uploadsPathFromVersions = path.relative(versionsRoot, uploadsRoot);
    const firstRelativeSegment = uploadsPathFromVersions.split(path.sep)[0];
    const uploadsRootIsVersioned = uploadsPathFromVersions === '.'
      || (firstRelativeSegment !== '..' && !path.isAbsolute(uploadsPathFromVersions));
    if (uploadsRootIsVersioned) {
      throw new Error('UPLOADS_DIR debe apuntar a una carpeta persistente fuera de hbuilds/versions.');
    }
    let versions = [];
    try {
      versions = await fs.promises.readdir(versionsRoot, { withFileTypes: true });
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const activeRelease = path.relative(versionsRoot, applicationRoot).split(path.sep)[0];
    const migrationMarkersRoot = path.join(hostingerDomainRoot, 'quorum-uploads-migrations');
    let recoveredFiles = 0;
    for (const version of versions) {
      if (!version.isDirectory() || version.name === activeRelease) continue;
      const markerPath = path.join(migrationMarkersRoot, `${version.name}.done`);
      try {
        await fs.promises.access(markerPath, fs.constants.F_OK);
        continue;
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      const oldUploads = path.join(versionsRoot, version.name, 'nodejs', 'uploads');
      const result = await copyVersionFiles(oldUploads, uploadsRoot);
      recoveredFiles += result.copied;
      await fs.promises.mkdir(migrationMarkersRoot, { recursive: true });
      try {
        await fs.promises.writeFile(markerPath, 'completed\n', { flag: 'wx' });
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
    }
    if (recoveredFiles) {
      console.log(`Recovered ${recoveredFiles} files from previous Hostinger releases.`);
    }
  }
  if (process.env.RAILWAY_ENVIRONMENT_ID) {
    if (process.env.TRUST_PROXY_HOPS !== '1') throw new Error('Railway requiere TRUST_PROXY_HOPS=1; verifica la topologia del proxy.');
    if (!process.env.RAILWAY_VOLUME_MOUNT_PATH || path.resolve(process.env.RAILWAY_VOLUME_MOUNT_PATH) !== uploadsRoot) {
      throw new Error('Monta un volumen persistente en UPLOADS_DIR (por defecto /app/uploads).');
    }
  }
  await fs.promises.mkdir(uploadsRoot, { recursive: true });
  await fs.promises.access(uploadsRoot, fs.constants.R_OK | fs.constants.W_OK);
};
module.exports = {
  uploadsRoot,
  initializeUploads,
  getDefaultUploadsRoot,
  getHostingerDomainRoot,
  copyVersionFiles
};
