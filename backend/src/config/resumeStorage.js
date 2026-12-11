import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const configuredDirectory = process.env.RESUME_STORAGE_DIR?.trim();

if (process.env.NODE_ENV === 'production' && !configuredDirectory) {
  throw new Error('RESUME_STORAGE_DIR must point to persistent resume storage in production.');
}

if (process.env.NODE_ENV === 'production' && !path.isAbsolute(configuredDirectory)) {
  throw new Error('RESUME_STORAGE_DIR must be an absolute path in production.');
}

export const resumeStorageDirectory = path.resolve(
  configuredDirectory || fileURLToPath(new URL('../../uploads/', import.meta.url))
);

fs.mkdirSync(resumeStorageDirectory, { recursive: true, mode: 0o700 });
if (process.platform !== 'win32') {
  fs.chmodSync(resumeStorageDirectory, 0o700);
}
