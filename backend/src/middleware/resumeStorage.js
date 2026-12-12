import {
  resumeStorageAvailable,
  resumeStorageUnavailableMessage
} from '../config/resumeStorage.js';

export function createResumeStorageGuard({
  isAvailable = resumeStorageAvailable,
  message = resumeStorageUnavailableMessage
} = {}) {
  return (req, res, next) => {
    if (!isAvailable) return res.status(503).json({ message });
    next();
  };
}

export const requireResumeStorage = createResumeStorageGuard();
