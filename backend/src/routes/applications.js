import { Router } from 'express';
import { Application, Job, Notification } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';
const router = Router();
router.post('/:jobId', protect, allow('seeker'), wrap(async (req, res) => {
  const job = await Job.findById(req.params.jobId);
  if (!job || job.status !== 'active') return res.status(404).json({ message: 'Job unavailable' });
  const coverLetter = typeof req.body.coverLetter === 'string' ? req.body.coverLetter.trim().slice(0, 3000) : '';
  const app = await Application.create({ job: job._id, candidate: req.user._id, coverLetter });
  await Notification.create({ user: job.employer, title: 'New application', message: `${req.user.name} applied for ${job.title}`, link: '/employer' });
  res.status(201).json({ application: app });
}));
router.get('/mine', protect, allow('seeker'), wrap(async (req, res) => {
  const applications = await Application.find({ candidate: req.user._id }).populate('job').sort({ createdAt: -1 });
  res.json({ applications });
}));
router.get('/job/:jobId', protect, allow('employer', 'admin'), wrap(async (req, res) => {
  const job = await Job.findById(req.params.jobId);
  if (!job || (req.user.role !== 'admin' && String(job.employer) !== String(req.user._id))) return res.status(403).json({ message: 'Not authorized' });
  const applications = await Application.find({ job: job._id }).populate('candidate', 'name email headline location skills resumeUrl').sort({ createdAt: -1 });
  res.json({ applications });
}));
router.patch('/:id/status', protect, allow('employer', 'admin'), wrap(async (req, res) => {
  const app = await Application.findById(req.params.id).populate('job');
  if (!app) return res.status(404).json({ message: 'Application not found' });
  if (req.user.role !== 'admin' && String(app.job.employer) !== String(req.user._id)) return res.status(403).json({ message: 'Not authorized' });
  const statuses = ['reviewing','shortlisted','interview','offered','rejected'];
  if (!statuses.includes(req.body.status)) return res.status(400).json({ message: 'Invalid status' });
  app.status = req.body.status; await app.save();
  await Notification.create({ user: app.candidate, title: 'Application update', message: `Your application for ${app.job.title} is now ${app.status}.`, link: '/dashboard' });
  res.json({ application: app });
}));
export default router;
