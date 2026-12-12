import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  role: { type: String, enum: ['seeker', 'employer', 'admin'], default: 'seeker' },
  isActive: { type: Boolean, default: true },
  lastLogin: Date,
  avatar: String, headline: String, location: String, phone: String,
  skills: [String], experience: String, education: String,
  companyName: String, companyWebsite: String, companyVerified: { type: Boolean, default: false },
  resumeUrl: String, resumeText: String, resumeFilename: String, resumeSize: Number,
  resumeAnalysisLastRequestedAt: { type: Date, select: false },
  savedJobs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Job' }],
  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

const jobSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  company: { type: String, required: true },
  employer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required() { return !this.external; }
  },
  description: {
    type: String,
    required() { return !this.external; }
  },
  requirements: [String], responsibilities: [String], skills: [String],
  requiredSkills: [String], preferredSkills: [String],
  companyLogo: String,
  location: { type: String, default: 'Remote' },
  type: {
    type: String,
    enum: ['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary', 'Freelance', 'Not specified', 'Not provided'],
    default: 'Full-time'
  },
  workplace: { type: String, enum: ['Remote', 'Hybrid', 'On-site'], default: 'Hybrid' },
  salaryMin: Number, salaryMax: Number, currency: { type: String, default: 'USD' },
  salaryText: String, postedAt: Date,
  category: String, experienceLevel: { type: String, default: 'Entry level' },
  external: { type: Boolean, default: false },
  externalKey: String,
  source: String,
  lastSeenAt: Date,
  status: { type: String, enum: ['active', 'paused', 'closed'], default: 'active' },
  verified: { type: Boolean, default: false }, featured: { type: Boolean, default: false },
  applicationDeadline: Date
}, { timestamps: true });
jobSchema.index(
  { externalKey: 1 },
  { unique: true, partialFilterExpression: { external: true } }
);

const applicationProfileSchema = new mongoose.Schema({
  name: String,
  email: String,
  phone: String,
  location: String,
  education: String,
  experience: String,
  skills: [String]
}, { _id: false });

const applicationHistorySchema = new mongoose.Schema({
  status: { type: String, required: true },
  previousStatus: String,
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  note: { type: String, maxlength: 1000, default: '' },
  rejectionReason: { type: String, maxlength: 1000, default: '' },
  changedAt: { type: Date, default: Date.now }
}, { _id: false });

const interviewSchema = new mongoose.Schema({
  scheduledAt: Date,
  instructions: { type: String, maxlength: 2000, default: '' }
}, { _id: false });

const applicationSchema = new mongoose.Schema({
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
  candidate: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  coverLetter: String,
  profileSnapshot: { type: applicationProfileSchema, default: () => ({}) },
  resumeUrl: String,
  deliveryStatus: {
    type: String,
    enum: ['platform_recruiter', 'external_tracking_only'],
    default: 'platform_recruiter'
  },
  status: {
    type: String,
    enum: [
      'applied', 'under_review', 'shortlisted', 'interview_scheduled',
      'selected', 'rejected', 'withdrawn',
      'submitted', 'reviewing', 'interview', 'offered'
    ],
    default: 'applied'
  },
  statusHistory: { type: [applicationHistorySchema], default: [] },
  interview: { type: interviewSchema, default: () => ({}) },
  recruiterNotes: { type: String, maxlength: 4000, default: '' },
  matchScore: Number
}, { timestamps: true, optimisticConcurrency: true });
applicationSchema.index({ job: 1, candidate: 1 }, { unique: true });

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  title: String, message: String, read: { type: Boolean, default: false },
  link: String
}, { timestamps: true });

const resumeAnalysisSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  resumeHash: { type: String, required: true },
  result: { type: String, required: true },
  report: mongoose.Schema.Types.Mixed,
  mode: { type: String, enum: ['openai', 'built-in'], required: true }
}, { timestamps: true });

const reportSchema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  reason: { type: String, required: true },
  details: String, status: { type: String, enum: ['open', 'reviewed', 'resolved'], default: 'open' }
}, { timestamps: true });

export const User = mongoose.model('User', userSchema);
export const Job = mongoose.model('Job', jobSchema);
export const Application = mongoose.model('Application', applicationSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
export const ResumeAnalysis = mongoose.model('ResumeAnalysis', resumeAnalysisSchema);
export const Report = mongoose.model('Report', reportSchema);
