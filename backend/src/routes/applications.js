import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { Application, Job, Notification } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';

const router = Router();
const recruiterStatuses = ['under_review', 'shortlisted', 'interview_scheduled', 'selected', 'rejected'];
const finalStatuses = ['selected', 'rejected', 'withdrawn'];

function applicationProfile(user, submittedProfile = {}) {
  if (!submittedProfile || typeof submittedProfile !== 'object' || Array.isArray(submittedProfile)) {
    submittedProfile = {};
  }
  return {
    name: typeof submittedProfile.name === 'string' ? submittedProfile.name.trim() : user.name,
    email: typeof submittedProfile.email === 'string' ? submittedProfile.email.trim().toLowerCase() : user.email,
    phone: typeof submittedProfile.phone === 'string' ? submittedProfile.phone.trim() : user.phone || '',
    location: typeof submittedProfile.location === 'string' ? submittedProfile.location.trim() : user.location || '',
    education: typeof submittedProfile.education === 'string' ? submittedProfile.education.trim() : user.education || '',
    experience: typeof submittedProfile.experience === 'string' ? submittedProfile.experience.trim() : user.experience || '',
    skills: Array.isArray(submittedProfile.skills)
      ? [...new Set(submittedProfile.skills.map(skill => skill.trim()).filter(Boolean))]
      : Array.isArray(user.skills) ? user.skills : []
  };
}

router.post('/:jobId', protect, allow('seeker'), [
  body('profile').optional().isObject(),
  body('profile.name').optional().isString().trim().isLength({ min: 1, max: 160 }),
  body('profile.email').optional().isEmail().normalizeEmail(),
  body('profile.phone').optional().isString().trim().isLength({ max: 40 }),
  body('profile.location').optional().isString().trim().isLength({ max: 160 }),
  body('profile.education').optional().isString().trim().isLength({ max: 500 }),
  body('profile.experience').optional().isString().trim().isLength({ max: 2000 }),
  body('profile.skills').optional().isArray({ max: 50 }),
  body('profile.skills.*').optional().isString().trim().isLength({ max: 80 }),
  body('coverLetter').optional().isString().isLength({ max: 3000 }),
  body('resumeUrl').optional().isString().isLength({ max: 500 })
], wrap(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: 'Please check your application details', errors: errors.array() });

  const job = await Job.findOne({ _id: req.params.jobId, status: 'active' });
  if (!job) return res.status(404).json({ message: 'Job unavailable' });
  if (req.body.resumeUrl && req.body.resumeUrl !== req.user.resumeUrl) {
    return res.status(400).json({ message: 'Upload your resume to your profile before attaching it.' });
  }

  let application;
  try {
    application = await Application.create({
      job: job._id,
      candidate: req.user._id,
      coverLetter: typeof req.body.coverLetter === 'string' ? req.body.coverLetter.trim() : '',
      profileSnapshot: applicationProfile(req.user, req.body.profile),
      resumeUrl: req.user.resumeUrl || '',
      deliveryStatus: job.external ? 'external_tracking_only' : 'platform_recruiter',
      status: 'applied',
      statusHistory: [{
        status: 'applied',
        previousStatus: '',
        changedBy: req.user._id,
        note: job.external
          ? 'Saved to TalentBridge tracking; not sent to the external employer'
          : 'Application submitted'
      }]
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'You have already applied for this job.' });
    }
    throw error;
  }

  if (!job.external) {
    await Notification.create({
      user: job.employer,
      title: 'New application',
      message: `${req.user.name} applied for ${job.title}`,
      link: `/employer/job/${job._id}`
    });
  }
  res.status(201).json({ application });
}));

router.get('/mine', protect, allow('seeker'), wrap(async (req, res) => {
  const applications = await Application.find({ candidate: req.user._id })
    .select('-recruiterNotes')
    .populate('job', 'title company location type workplace salaryMin salaryMax currency salaryText experienceLevel external source')
    .sort({ createdAt: -1 });
  res.json({ applications });
}));

router.get('/job/:jobId', protect, allow('employer', 'admin'), wrap(async (req, res) => {
  const job = await Job.findById(req.params.jobId);
  if (!job || (req.user.role !== 'admin' && String(job.employer) !== String(req.user._id))) {
    return res.status(403).json({ message: 'Not authorized' });
  }
  const applications = await Application.find({ job: job._id })
    .populate('candidate', 'name email headline location phone skills experience education resumeUrl')
    .sort({ createdAt: -1 });
  res.json({ applications });
}));

router.get('/:id', protect, wrap(async (req, res) => {
  const application = await Application.findById(req.params.id).populate('job');
  if (!application) return res.status(404).json({ message: 'Application not found' });
  if (!application.job) return res.status(404).json({ message: 'The associated job no longer exists' });

  const isCandidate = req.user.role === 'seeker'
    && String(application.candidate) === String(req.user._id);
  const isHiringTeam = ['employer', 'admin'].includes(req.user.role)
    && (req.user.role === 'admin' || String(application.job.employer) === String(req.user._id));
  if (!isCandidate && !isHiringTeam) return res.status(403).json({ message: 'Not authorized' });

  const result = application.toObject();
  if (isCandidate) delete result.recruiterNotes;
  res.json({ application: result });
}));

router.patch('/:id/status', protect, allow('employer', 'admin'), [
  body('status').optional().isString(),
  body('candidateMessage').optional().isString().isLength({ max: 1000 }),
  body('rejectionReason').optional().isString().isLength({ max: 1000 }),
  body('recruiterNotes').optional().isString().isLength({ max: 4000 }),
  body('interview').optional().isObject()
], wrap(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: 'Please check the application update', errors: errors.array() });

  const allowedStatuses = req.user.role === 'admin'
    ? [...recruiterStatuses, 'applied', 'withdrawn']
    : recruiterStatuses;
  if (req.body.status !== undefined && !allowedStatuses.includes(req.body.status)) {
    return res.status(400).json({ message: 'Invalid application status.' });
  }
  if (req.user.role === 'admin' && req.body.status === 'rejected'
    && (typeof req.body.rejectionReason !== 'string' || !req.body.rejectionReason.trim())) {
    return res.status(400).json({ message: 'A rejection reason is required.' });
  }

  const application = await Application.findById(req.params.id).populate('job');
  if (!application) return res.status(404).json({ message: 'Application not found' });
  if (!application.job) return res.status(404).json({ message: 'The associated job no longer exists' });
  if (application.job.external && req.user.role !== 'admin') {
    return res.status(409).json({ message: 'Applications for external listings are tracked in TalentBridge only; their employers cannot update status here.' });
  }
  if (req.user.role !== 'admin' && String(application.job.employer) !== String(req.user._id)) {
    return res.status(403).json({ message: 'Not authorized' });
  }
  if (req.body.status === application.status) {
    return res.status(409).json({ message: 'The application already has this status.' });
  }
  if (req.user.role !== 'admin' && finalStatuses.includes(application.status)) {
    return res.status(409).json({ message: 'This application is already in a final status.' });
  }

  const previousStatus = application.status;
  let interviewChanged = false;
  if (req.body.status && req.body.status !== previousStatus) {
    application.status = req.body.status;
    application.statusHistory.push({
      status: req.body.status,
      previousStatus,
      changedBy: req.user._id,
      note: req.body.status === 'rejected' && req.user.role === 'admin'
        ? req.body.rejectionReason.trim()
        : typeof req.body.candidateMessage === 'string' ? req.body.candidateMessage.trim() : '',
      rejectionReason: req.body.status === 'rejected' && req.user.role === 'admin'
        ? req.body.rejectionReason.trim()
        : ''
    });
  }
  if (req.body.recruiterNotes !== undefined) {
    application.recruiterNotes = req.body.recruiterNotes.trim();
  }
  if (req.body.interview !== undefined) {
    const { scheduledAt, instructions = '' } = req.body.interview;
    const parsedDate = scheduledAt ? new Date(scheduledAt) : null;
    if (scheduledAt && Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ message: 'Provide a valid interview date and time.' });
    }
    if (typeof instructions !== 'string' || instructions.length > 2000) {
      return res.status(400).json({ message: 'Interview instructions must be 2000 characters or fewer.' });
    }
    const before = application.interview?.scheduledAt?.getTime?.() || null;
    const beforeInstructions = application.interview?.instructions || '';
    application.interview = { scheduledAt: parsedDate, instructions: instructions.trim() };
    interviewChanged = before !== (parsedDate?.getTime() || null)
      || beforeInstructions !== instructions.trim();
  }

  try {
    await application.save();
  } catch (error) {
    if (error.name === 'VersionError') {
      return res.status(409).json({ message: 'This application was updated by someone else. Reload and try again.' });
    }
    throw error;
  }

  const candidateMessage = typeof req.body.candidateMessage === 'string'
    ? req.body.candidateMessage.trim()
    : '';
  if (application.status !== previousStatus || interviewChanged || candidateMessage) {
    const notificationMessage = candidateMessage || (
      application.status !== previousStatus
        ? application.status === 'rejected' && req.user.role === 'admin'
          ? `Your application for ${application.job.title} was rejected. Reason: ${req.body.rejectionReason.trim()}`
          : `Your application for ${application.job.title} is now ${application.status.replace(/_/g, ' ')}.`
        : `Interview details for ${application.job.title} have been updated.`
    );
    await Notification.create({
      user: application.candidate,
      title: 'Application update',
      message: notificationMessage,
      link: `/applications/${application._id}`
    });
  }

  res.json({ application });
}));

router.patch('/:id/withdraw', protect, allow('seeker'), wrap(async (req, res) => {
  const application = await Application.findOne({
    _id: req.params.id,
    candidate: req.user._id
  }).populate('job');
  if (!application) return res.status(404).json({ message: 'Application not found' });
  if (!application.job) return res.status(404).json({ message: 'The associated job no longer exists' });
  if (finalStatuses.includes(application.status)) {
    return res.status(409).json({ message: 'This application can no longer be withdrawn.' });
  }

  const previousStatus = application.status;
  application.status = 'withdrawn';
  application.statusHistory.push({
    status: 'withdrawn',
    previousStatus,
    changedBy: req.user._id,
    note: application.job.external
      ? 'Tracking record withdrawn by candidate; the external employer was not notified'
      : 'Withdrawn by candidate'
  });
  try {
    await application.save();
  } catch (error) {
    if (error.name === 'VersionError') {
      return res.status(409).json({ message: 'This application was updated by someone else. Reload and try again.' });
    }
    throw error;
  }
  if (!application.job.external) {
    await Notification.create({
      user: application.job.employer,
      title: 'Application withdrawn',
      message: `${req.user.name} withdrew their application for ${application.job.title}.`,
      link: `/employer/job/${application.job._id}`
    });
  }
  const result = application.toObject();
  delete result.recruiterNotes;
  res.json({ application: result });
}));

export default router;
