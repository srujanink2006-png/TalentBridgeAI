import { Router } from 'express';
import { Report, Job } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';
const router = Router();
router.post('/', protect, wrap(async (req, res) => {
  if (typeof req.body.reason !== 'string' || !req.body.reason.trim()) return res.status(400).json({ message: 'Choose a report reason' });
  if (req.body.jobId && !(await Job.exists({ _id: req.body.jobId }))) return res.status(404).json({ message: 'Job not found' });
  const report = await Report.create({
    reporter: req.user._id,
    job: req.body.jobId || undefined,
    reason: req.body.reason.trim().slice(0, 120),
    details: typeof req.body.details === 'string' ? req.body.details.trim().slice(0, 2000) : ''
  });
  res.status(201).json({ report, message: 'Report submitted for review' });
}));
export default router;
