import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const developmentDirectory = fileURLToPath(new URL('../../uploads/', import.meta.url));
export const resumeStorageUnavailableMessage =
  'Resume storage is unavailable. Resume upload, analysis, and download are disabled until a writable persistent storage directory is configured.';

function unavailable(error) {
  return { available: false, directory: null, error };
}

export function createResumeStorage({
  nodeEnv = process.env.NODE_ENV,
  isRender = process.env.RENDER === 'true',
  configuredDirectory = process.env.RESUME_STORAGE_DIR?.trim(),
  defaultDirectory = developmentDirectory,
  platform = process.platform,
  fileSystem = fs
} = {}) {
  const isProduction = nodeEnv === 'production' || isRender;
  if (isProduction && !configuredDirectory) {
    return unavailable(new Error('RESUME_STORAGE_DIR must point to persistent storage in production.'));
  }
  if (isProduction && !path.isAbsolute(configuredDirectory)) {
    return unavailable(new Error('RESUME_STORAGE_DIR must be an absolute path in production.'));
  }

  const directory = path.resolve(configuredDirectory || defaultDirectory);
  let probePath;
  try {
    fileSystem.mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (platform !== 'win32') fileSystem.chmodSync(directory, 0o700);

    probePath = path.join(directory, `.resume-storage-check-${process.pid}-${randomUUID()}`);
    fileSystem.writeFileSync(probePath, '', { flag: 'wx', mode: 0o600 });
    fileSystem.unlinkSync(probePath);
    return { available: true, directory, error: null };
  } catch (error) {
    if (probePath) {
      try {
        fileSystem.unlinkSync(probePath);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') {
          console.warn(`Could not remove the resume storage probe file: ${cleanupError.message}`);
        }
      }
    }
    return unavailable(error);
  }
}

const storage = createResumeStorage();
export const resumeStorageAvailable = storage.available;
export const resumeStorageDirectory = storage.directory;

if (!resumeStorageAvailable) {
  console.warn(`Resume storage unavailable; resume features are disabled: ${storage.error.message}`);
}
