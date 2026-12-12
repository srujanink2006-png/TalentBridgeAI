import { Router } from 'express';
import { User, Job, Application, Report } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';
const router = Router();
router.use(protect, allow('admin'));

const applicationStatuses = [
  'applied', 'under_review', 'shortlisted', 'interview_scheduled',
  'selected', 'rejected', 'withdrawn'
];
const statusAliases = {
  applied: ['applied', 'submitted'],
  under_review: ['under_review', 'reviewing'],
  shortlisted: ['shortlisted'],
  interview_scheduled: ['interview_scheduled', 'interview'],
  selected: ['selected', 'offered'],
  rejected: ['rejected'],
  withdrawn: ['withdrawn']
};
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

router.get('/overview', wrap(async (req, res) => {
  const [candidates, employers, jobs, applications, reports, recentJobs, statusCounts] = await Promise.all([
    User.countDocuments({ role: 'seeker' }),
    User.countDocuments({ role: 'employer' }),
    Job.countDocuments(),
    Application.countDocuments(),
    Report.countDocuments({ status: 'open' }),
    Job.find({ external: { $ne: true } }).sort({ createdAt: -1 }).limit(6).populate('employer', 'name'),
    Application.aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } }
    ])
  ]);
  const counts = Object.fromEntries(statusCounts.map(({ _id, count }) => [_id, count]));
  const countFor = status => statusAliases[status].reduce((total, alias) => total + (counts[alias] || 0), 0);
  res.json({
    stats: {
      candidates,
      employers,
      jobs,
      applications,
      pending: countFor('applied'),
      underReview: countFor('under_review'),
      shortlisted: countFor('shortlisted'),
      interviewScheduled: countFor('interview_scheduled'),
      selected: countFor('selected'),
      rejected: countFor('rejected'),
      openReports: reports
    },
    recentJobs
  });
}));

router.get('/applications/jobs', wrap(async (req, res) => {
  const jobs = await Job.find().select('title company').sort({ title: 1 });
  res.json({ jobs });
}));

router.get('/applications', wrap(async (req, res) => {
  const page = Number.parseInt(req.query.page, 10) || 1;
  const limit = Math.min(Number.parseInt(req.query.limit, 10) || 20, 50);
  if (page < 1 || limit < 1) return res.status(400).json({ message: 'Invalid pagination values.' });

  const filter = {};
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  if (status) {
    if (!applicationStatuses.includes(status)) return res.status(400).json({ message: 'Invalid application status.' });
    filter.status = { $in: statusAliases[status] };
  }
  if (req.query.job) {
    if (!/^[a-f\d]{24}$/i.test(req.query.job)) return res.status(400).json({ message: 'Invalid job identifier.' });
    filter.job = req.query.job;
  }
  const dateFilter = {};
  if (req.query.dateFrom) {
    const from = new Date(`${req.query.dateFrom}T00:00:00.000Z`);
    if (Number.isNaN(from.getTime())) return res.status(400).json({ message: 'Invalid start date.' });
    dateFilter.$gte = from;
  }
  if (req.query.dateTo) {
    const to = new Date(`${req.query.dateTo}T00:00:00.000Z`);
    if (Number.isNaN(to.getTime())) return res.status(400).json({ message: 'Invalid end date.' });
    to.setUTCDate(to.getUTCDate() + 1);
    dateFilter.$lt = to;
  }
  if (Object.keys(dateFilter).length) filter.createdAt = dateFilter;

  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
  if (search) {
    const expression = new RegExp(escapeRegex(search), 'i');
    const [candidateIds, jobIds] = await Promise.all([
      User.find({ role: 'seeker', $or: [{ name: expression }, { email: expression }] }).distinct('_id'),
      Job.find({ title: expression }).distinct('_id')
    ]);
    filter.$or = [
      { 'profileSnapshot.name': expression },
      { 'profileSnapshot.email': expression },
      ...(candidateIds.length ? [{ candidate: { $in: candidateIds } }] : []),
      ...(jobIds.length ? [{ job: { $in: jobIds } }] : [])
    ];
  }

  const [applications, total] = await Promise.all([
    Application.find(filter)
      .select('job candidate profileSnapshot status createdAt resumeUrl')
      .populate('candidate', 'name email')
      .populate('job', 'title company external')
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Application.countDocuments(filter)
  ]);
  res.json({
    applications: applications.map(application => {
      const result = application.toObject();
      result.hasResume = Boolean(result.resumeUrl);
      delete result.resumeUrl;
      return result;
    }),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  });
}));

router.get('/applications/:id', wrap(async (req, res) => {
  const application = await Application.findById(req.params.id)
    .populate('candidate', 'name email phone location skills experience education')
    .populate('job', 'title company location external');
  if (!application) return res.status(404).json({ message: 'Application not found.' });
  const result = application.toObject();
  result.hasResume = Boolean(result.resumeUrl);
  delete result.resumeUrl;
  res.json({
    application: result
  });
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
router.get('/users', wrap(async (req, res) => {
  const role = req.query.role;
  if (!['seeker', 'employer'].includes(role)) return res.status(400).json({ message: 'Choose candidates or employers.' });
  const users = await User.find({ role })
    .select('name email role createdAt lastLogin companyName companyVerified headline location skills experience education')
    .sort({ createdAt: -1 })
    .limit(200);
  res.json({ users });
}));
export default router;
