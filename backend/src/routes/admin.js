import { Router } from 'express';
import { User, Job, Application, Report } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';
const router = Router();
router.use(protect, allow('admin'));
router.get('/overview', wrap(async (req, res) => {
  const [users, jobs, applications, reports, recentJobs] = await Promise.all([
    User.countDocuments(), Job.countDocuments({ external: { $ne: true } }), Application.countDocuments(), Report.countDocuments({ status: 'open' }),
    Job.find({ external: { $ne: true } }).sort({ createdAt: -1 }).limit(6).populate('employer', 'name')
  ]);
  res.json({ stats: { users, jobs, applications, openReports: reports }, recentJobs });
}));
router.get('/jobs', wrap(async (req, res) => res.json({ jobs: await Job.find({ external: { $ne: true } }).populate('employer','name email').sort({ createdAt: -1 }) })));
router.patch('/jobs/:id/verify', wrap(async (req, res) => {
  const job = await Job.findOneAndUpdate(
    { _id: req.params.id, external: { $ne: true } },
    { verified: Boolean(req.body.verified) },
    { new: true }
  );
  if (!job) return res.status(404).json({ message: 'Job not found' });
  res.json({ job });
}));
router.get('/reports', wrap(async (req, res) => res.json({ reports: await Report.find().populate('reporter','name email').populate('job','title company').sort({ createdAt: -1 }) })));
router.patch('/reports/:id', wrap(async (req, res) => {
  const statuses = ['open', 'reviewed', 'resolved'];
  if (!statuses.includes(req.body.status)) return res.status(400).json({ message: 'Invalid report status' });
  const report = await Report.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
  res.json({ report });
}));
router.get('/users', wrap(async (req, res) => res.json({ users: await User.find().select('-password').sort({ createdAt: -1 }).limit(200) })));
export default router;
