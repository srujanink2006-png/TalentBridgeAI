import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { Job, User } from '../models/index.js';
import { protect, allow } from '../middleware/auth.js';
import { wrap } from '../utils/async.js';
const router = Router();
const marketCacheMs = 60_000;
const remotiveCacheMs = 6 * 60 * 60 * 1000;
const himalayasCacheMs = 60 * 60 * 1000;
let marketCache;
let marketRequest;
let remotiveCache;
let remotiveRequest;
let himalayasCache;
let himalayasRequest;
let externalJobCache = new Map();
let externalJobSyncAt = 0;
let externalJobSyncRequest;
let remotiveCacheLoaded = false;
let remotiveCacheWarning = '';
const remotiveCacheDirectory = fileURLToPath(new URL('../../.cache/', import.meta.url));
const remotiveCachePath = path.join(remotiveCacheDirectory, 'remotive-jobs.json');

async function loadRemotiveCache() {
  if (remotiveCacheLoaded) return;
  try {
    const saved = JSON.parse(await readFile(remotiveCachePath, 'utf8'));
    const fetchedAt = new Date(saved.updatedAt).getTime();
    if (!Array.isArray(saved.jobs) || Number.isNaN(fetchedAt)) {
      throw new Error('Stored Remotive job cache has an invalid format');
    }
    remotiveCache = { jobs: saved.jobs, updatedAt: saved.updatedAt, fetchedAt };
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error(`Could not read the Remotive job cache: ${error.message}`);
      remotiveCacheWarning = 'The saved Remotive cache could not be read.';
    }
  } finally {
    remotiveCacheLoaded = true;
  }
}

async function persistRemotiveCache(cache) {
  try {
    await mkdir(remotiveCacheDirectory, { recursive: true });
    await writeFile(remotiveCachePath, JSON.stringify({
      jobs: cache.jobs,
      updatedAt: cache.updatedAt
    }), 'utf8');
    remotiveCacheWarning = '';
  } catch (error) {
    console.error(`Could not save the Remotive job cache: ${error.message}`);
    remotiveCacheWarning = 'Remotive listings could not be saved for reuse between server restarts.';
  }
}

function cleanDescription(description = '') {
  return String(description)
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&')
    .replace(/&nbsp;|&#160;/gi, ' ').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeRemoteOkJob(job) {
  if (!job?.id || !job.position || !job.company || !job.url || !job.date) return null;

  let applyUrl;
  try {
    applyUrl = new URL(job.url);
  } catch {
    return null;
  }
  if (applyUrl.protocol !== 'https:' || !['remoteok.com', 'www.remoteok.com'].includes(applyUrl.hostname)) return null;

  const tags = Array.isArray(job.tags) ? job.tags.filter(tag => typeof tag === 'string') : [];
  const typeTag = tags.find(tag => /^(full[- ]time|part[- ]time|contract|internship|temporary)$/i.test(tag));
  const type = typeTag
    ? ({ 'full time': 'Full-time', 'part time': 'Part-time' }[typeTag.toLowerCase().replace('-', ' ')] || typeTag[0].toUpperCase() + typeTag.slice(1).toLowerCase())
    : 'Not specified';
  const postedAt = new Date(job.date);
  if (Number.isNaN(postedAt.getTime())) return null;
  const logo = typeof job.company_logo === 'string' ? job.company_logo : '';
  let companyLogo = '';
  try {
    const logoUrl = new URL(logo);
    if (logoUrl.protocol === 'https:') companyLogo = logoUrl.href;
  } catch {
    // Listings without a valid logo use the company monogram in the UI.
  }

  const salaryMin = Number(job.salary_min) || 0;
  const salaryMax = Number(job.salary_max) || 0;

  return {
    _id: `remoteok-${job.id}`,
    external: true,
    title: String(job.position).trim(),
    company: String(job.company).trim(),
    companyLogo,
    location: String(job.location || '').trim(),
    workplace: 'Remote',
    type,
    description: cleanDescription(job.description).slice(0, 20000),
    skills: tags,
    salaryMin,
    salaryMax,
    postedAt: postedAt.toISOString(),
    source: 'Remote OK'
  };
}

function normalizeRemotiveJob(job) {
  if (!job?.id || !job.title || !job.company_name || !job.url || !job.publication_date) return null;

  let applyUrl;
  try {
    applyUrl = new URL(job.url);
  } catch {
    return null;
  }
  if (applyUrl.protocol !== 'https:' || !['remotive.com', 'www.remotive.com'].includes(applyUrl.hostname)) return null;

  const postedAt = new Date(job.publication_date);
  if (Number.isNaN(postedAt.getTime())) return null;
  const logo = typeof job.company_logo === 'string' ? job.company_logo : '';
  let companyLogo = '';
  try {
    const logoUrl = new URL(logo);
    if (logoUrl.protocol === 'https:' && ['remotive.com', 'www.remotive.com'].includes(logoUrl.hostname)) {
      companyLogo = logoUrl.href;
    }
  } catch {
    // Listings without a valid logo use the company monogram in the UI.
  }

  const typeNames = {
    full_time: 'Full-time',
    part_time: 'Part-time',
    contract: 'Contract',
    internship: 'Internship',
    freelance: 'Freelance'
  };
  const rawType = String(job.job_type || '').toLowerCase();
  const tags = Array.isArray(job.tags) ? job.tags.filter(tag => typeof tag === 'string') : [];

  return {
    _id: `remotive-${job.id}`,
    external: true,
    title: String(job.title).trim(),
    company: String(job.company_name).trim(),
    companyLogo,
    location: String(job.candidate_required_location || '').trim(),
    workplace: 'Remote',
    type: typeNames[rawType] || 'Not specified',
    category: typeof job.category === 'string' ? job.category : '',
    description: cleanDescription(job.description).slice(0, 20000),
    skills: tags,
    salaryText: typeof job.salary === 'string' ? job.salary.trim() : '',
    postedAt: postedAt.toISOString(),
    source: 'Remotive'
  };
}

function normalizeHimalayasJob(job) {
  if (!job || typeof job !== 'object') return null;
  const restrictions = Array.isArray(job?.locationRestrictions) ? job.locationRestrictions : [];
  const expiryDate = Number(job.expiryDate);
  const postedAt = new Date(Number(job.pubDate) * 1000);
  if (!job?.title || !job.companyName || !job.applicationLink
    || !restrictions.some(country => String(country).toLowerCase() === 'india')
    || !Number.isFinite(expiryDate) || expiryDate <= Date.now() / 1000
    || Number.isNaN(postedAt.getTime()) || postedAt.getTime() > Date.now()
    || /not open for applications|private listing/i.test(job.description || '')) return null;

  let applyUrl;
  let sourceUrl;
  try {
    applyUrl = new URL(job.applicationLink);
    sourceUrl = new URL(job.guid || job.applicationLink);
  } catch {
    return null;
  }
  if (applyUrl.protocol !== 'https:' || sourceUrl.protocol !== 'https:'
    || !['himalayas.app', 'www.himalayas.app'].includes(sourceUrl.hostname)) return null;

  const companyLogoUrl = typeof job.companyLogo === 'string' ? job.companyLogo : '';
  let companyLogo = '';
  try {
    const logoUrl = new URL(companyLogoUrl);
    if (logoUrl.protocol === 'https:' && ['cdn-images.himalayas.app', 'himalayas.app'].includes(logoUrl.hostname)) {
      companyLogo = logoUrl.href;
    }
  } catch {
    // Listings without a valid logo use the company monogram in the UI.
  }

  const typeNames = {
    'full time': 'Full-time',
    'part time': 'Part-time',
    contractor: 'Contract',
    contract: 'Contract',
    internship: 'Internship',
    freelance: 'Freelance',
    temporary: 'Temporary'
  };
  const rawType = String(job.employmentType || '').toLowerCase().replace(/[_\s]+/g, ' ').trim();
  const minimum = Number(job.minSalary) || 0;
  const maximum = Number(job.maxSalary) || 0;
  const currency = typeof job.currency === 'string' ? job.currency : '';
  const salaryPeriod = typeof job.salaryPeriod === 'string' ? job.salaryPeriod : '';
  const salaryAmount = minimum && maximum
    ? minimum === maximum ? String(minimum) : `${minimum}–${maximum}`
    : `${minimum || maximum}+`;
  const salaryText = minimum || maximum
    ? `${currency ? `${currency} ` : ''}${salaryAmount}${salaryPeriod ? ` / ${salaryPeriod}` : ''}`
    : '';
  const sourceId = sourceUrl.pathname.replace(/[^a-z0-9]+/gi, '-');
  const exactIndiaLocation = restrictions.length === 1;
  const categories = [
    ...(Array.isArray(job.categories) ? job.categories : []),
    ...(Array.isArray(job.parentCategories) ? job.parentCategories : [])
  ].filter(category => typeof category === 'string');

  return {
    _id: `himalayas-${sourceId}`,
    external: true,
    title: String(job.title).trim(),
    company: String(job.companyName).trim(),
    companyLogo,
    location: exactIndiaLocation ? 'India' : 'Eligible in India',
    eligibleInIndia: true,
    workplace: 'Remote',
    type: typeNames[rawType] || 'Not specified',
    category: categories[0] || '',
    description: cleanDescription(job.description).slice(0, 20000),
    skills: [...new Set(categories)].slice(0, 8),
    salaryText,
    postedAt: postedAt.toISOString(),
    source: 'Himalayas'
  };
}

async function syncExternalJobs(listings) {
  if (!listings.length) return [];
  if (externalJobSyncRequest) await externalJobSyncRequest;

  const keys = listings.map(listing => listing._id);
  const needsSync = Date.now() - externalJobSyncAt >= marketCacheMs
    || keys.some(key => !externalJobCache.has(key));

  if (needsSync) {
    externalJobSyncRequest = (async () => {
      const lastSeenAt = new Date();
      await Job.bulkWrite(listings.map(listing => ({
        updateOne: {
          filter: { externalKey: listing._id },
          update: {
            $set: {
              external: true,
              externalKey: listing._id,
              source: listing.source || 'External source',
              title: listing.title,
              company: listing.company,
              companyLogo: listing.companyLogo || '',
              description: listing.description || '',
              requirements: listing.requirements || [],
              responsibilities: listing.responsibilities || [],
              skills: listing.skills || [],
              location: listing.location || '',
              workplace: listing.workplace || 'Remote',
              type: listing.type || 'Not provided',
              salaryMin: listing.salaryMin || 0,
              salaryMax: listing.salaryMax || 0,
              salaryText: listing.salaryText || '',
              currency: listing.currency || '',
              category: listing.category || '',
              experienceLevel: listing.experienceLevel || 'Not provided',
              postedAt: listing.postedAt ? new Date(listing.postedAt) : undefined,
              status: 'active',
              verified: false,
              lastSeenAt
            }
          },
          upsert: true
        }
      })), { ordered: false });

      await Job.updateMany(
        { external: true, status: 'active', lastSeenAt: { $lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } },
        { $set: { status: 'closed' } }
      );

      const records = await Job.find({ externalKey: { $in: keys } });
      externalJobCache = new Map(records.map(record => [record.externalKey, record]));
      externalJobSyncAt = Date.now();
    })();

    try {
      await externalJobSyncRequest;
    } finally {
      externalJobSyncRequest = null;
    }
  }

  return keys.map(key => externalJobCache.get(key)).filter(Boolean);
}

async function getMarketJobs() {
  if (marketCache && Date.now() - marketCache.fetchedAt < marketCacheMs) {
    return { ...marketCache, stale: false };
  }
  if (marketRequest) return marketRequest;

  marketRequest = (async () => {
    const response = await fetch('https://remoteok.com/api', {
      headers: { 'User-Agent': 'TalentBridgeAI job discovery' },
      signal: AbortSignal.timeout(12_000)
    });
    if (!response.ok) throw new Error(`Remote OK returned HTTP ${response.status}`);

    const payload = await response.json();
    if (!Array.isArray(payload)) throw new Error('Remote OK returned an invalid job feed');
    const jobs = payload
      .map(normalizeRemoteOkJob)
      .filter(Boolean)
      .sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt))
      .slice(0, 60);
    marketCache = { jobs, fetchedAt: Date.now(), updatedAt: new Date().toISOString() };
    return { ...marketCache, stale: false };
  })();

  try {
    return await marketRequest;
  } catch (error) {
    console.error(`Remote OK job feed refresh failed: ${error.message}`);
    if (marketCache) {
      return {
        ...marketCache,
        stale: true,
        warning: 'The live job source is unavailable. Showing the last successfully fetched listings.'
      };
    }
    const unavailable = new Error('The live job source is temporarily unavailable.');
    unavailable.status = 503;
    throw unavailable;
  } finally {
    marketRequest = null;
  }
}

async function getRemotiveJobs() {
  await loadRemotiveCache();
  if (remotiveCache && Date.now() - remotiveCache.fetchedAt < remotiveCacheMs) {
    return { ...remotiveCache, stale: false, warning: remotiveCacheWarning };
  }
  if (remotiveRequest) return remotiveRequest;

  remotiveRequest = (async () => {
    const response = await fetch('https://remotive.com/api/remote-jobs?limit=50', {
      headers: { 'User-Agent': 'TalentBridgeAI job discovery' },
      signal: AbortSignal.timeout(12_000)
    });
    if (!response.ok) throw new Error(`Remotive returned HTTP ${response.status}`);

    const payload = await response.json();
    if (!Array.isArray(payload.jobs)) throw new Error('Remotive returned an invalid job feed');
    const jobs = payload.jobs.map(normalizeRemotiveJob).filter(Boolean);
    remotiveCache = { jobs, fetchedAt: Date.now(), updatedAt: new Date().toISOString() };
    await persistRemotiveCache(remotiveCache);
    return { ...remotiveCache, stale: false, warning: remotiveCacheWarning };
  })();

  try {
    return await remotiveRequest;
  } catch (error) {
    console.error(`Remotive job feed refresh failed: ${error.message}`);
    if (remotiveCache) {
      return {
        ...remotiveCache,
        stale: true,
        warning: [remotiveCacheWarning, 'Remotive is unavailable; showing its last successfully fetched listings.'].filter(Boolean).join(' ')
      };
    }
    return {
      jobs: [],
      updatedAt: '',
      stale: true,
      warning: [remotiveCacheWarning, 'Remotive is temporarily unavailable; continuing with other live listings.'].filter(Boolean).join(' ')
    };
  } finally {
    remotiveRequest = null;
  }
}

async function getHimalayasJobs() {
  if (himalayasCache && Date.now() - himalayasCache.fetchedAt < himalayasCacheMs) {
    return { ...himalayasCache, stale: false };
  }
  if (himalayasRequest) return himalayasRequest;

  himalayasRequest = (async () => {
    const jobs = [];
    let cursor = '';
    let sourceUpdatedAt = 0;
    for (let page = 0; page < 3; page += 1) {
      const url = new URL('https://himalayas.app/jobs/api');
      url.searchParams.set('limit', '20');
      if (cursor) url.searchParams.set('cursor', cursor);

      const response = await fetch(url, {
        headers: { 'User-Agent': 'TalentBridgeAI job discovery' },
        signal: AbortSignal.timeout(12_000)
      });
      if (!response.ok) throw new Error(`Himalayas returned HTTP ${response.status}`);

      const payload = await response.json();
      if (!Array.isArray(payload.jobs)) throw new Error('Himalayas returned an invalid job feed');
      jobs.push(...payload.jobs.map(normalizeHimalayasJob).filter(Boolean));
      sourceUpdatedAt = Number(payload.updatedAt) || sourceUpdatedAt;
      cursor = payload.nextCursor || '';
      if (!cursor) break;
    }
    const updatedAt = Number.isFinite(sourceUpdatedAt) && sourceUpdatedAt > 0
      ? new Date(sourceUpdatedAt * 1000).toISOString()
      : new Date().toISOString();
    himalayasCache = { jobs, fetchedAt: Date.now(), updatedAt };
    return { ...himalayasCache, stale: false };
  })();

  try {
    return await himalayasRequest;
  } catch (error) {
    console.error(`Himalayas job feed refresh failed: ${error.message}`);
    if (himalayasCache) {
      return {
        ...himalayasCache,
        stale: true,
        warning: 'Himalayas is unavailable; showing its last successfully fetched India-eligible listings.'
      };
    }
    return {
      jobs: [],
      updatedAt: '',
      stale: true,
      warning: 'Himalayas is temporarily unavailable; India-eligible listings may be missing.'
    };
  } finally {
    himalayasRequest = null;
  }
}

router.get('/market', wrap(async (_req, res) => {
  const [remoteOkResult, remotiveResult, himalayasResult] = await Promise.allSettled([
    getMarketJobs(),
    getRemotiveJobs(),
    getHimalayasJobs()
  ]);
  const feedResults = [remoteOkResult, remotiveResult, himalayasResult];
  const availableFeeds = feedResults
    .filter(result => result.status === 'fulfilled')
    .map(result => result.value);
  if (!availableFeeds.length) {
    const unavailable = new Error('Live job sources are temporarily unavailable.');
    unavailable.status = 503;
    throw unavailable;
  }

  const jobs = [];
  const seenListings = new Set();
  for (const job of availableFeeds.flatMap(feed => feed.jobs)) {
    const listingKey = `${job.title.toLowerCase()}|${job.company.toLowerCase()}`;
    if (!seenListings.has(listingKey)) {
      seenListings.add(listingKey);
      jobs.push(job);
    }
  }
  jobs.sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));
  const persistedExternalJobs = await syncExternalJobs(jobs);
  const warnings = [
    ...(remoteOkResult.status === 'rejected' ? ['Remote OK is temporarily unavailable.'] : []),
    ...(remotiveResult.status === 'rejected' ? ['Remotive is temporarily unavailable.'] : []),
    ...(himalayasResult.status === 'rejected' ? ['Himalayas is temporarily unavailable.'] : []),
    ...availableFeeds.map(feed => feed.warning).filter(Boolean)
  ];
  const updatedAt = availableFeeds.map(feed => feed.updatedAt).filter(Boolean).sort().pop() || '';
  const stale = availableFeeds.some(feed => feed.stale) || warnings.length > 0;
  const talentBridgeJobs = await Job.find({ status: 'active', external: { $ne: true } })
    .populate('employer', 'name companyVerified')
    .sort({ featured: -1, createdAt: -1 })
    .limit(24);

  res.set('Cache-Control', 'no-store');
  res.json({ jobs: persistedExternalJobs, talentBridgeJobs, updatedAt, stale, warning: [...new Set(warnings)].join(' ') });
}));

router.get('/', wrap(async (req, res) => {
  const { q, location, type, workplace, experienceLevel, salaryMin, salaryMax, page = 1 } = req.query;
  const filter = { status: 'active', external: { $ne: true } };
  const escapeRegex = value => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (q) {
    const safeQuery = escapeRegex(q);
    filter.$or = [
      { title: new RegExp(safeQuery, 'i') },
      { company: new RegExp(safeQuery, 'i') },
      { skills: new RegExp(safeQuery, 'i') },
      { description: new RegExp(safeQuery, 'i') },
      { responsibilities: new RegExp(safeQuery, 'i') }
    ];
  }
  if (location) filter.location = new RegExp(escapeRegex(location), 'i');
  if (type) filter.type = type;
  if (workplace) filter.workplace = workplace;
  if (experienceLevel) filter.experienceLevel = experienceLevel;
  const minimumSalary = Number(salaryMin);
  const maximumSalary = Number(salaryMax);
  if (Number.isFinite(minimumSalary) && minimumSalary > 0) {
    filter.salaryMax = { $gte: minimumSalary };
  }
  if (Number.isFinite(maximumSalary) && maximumSalary > 0) {
    filter.salaryMin = { $lte: maximumSalary };
  }
  const requestedPage = Math.min(Math.max(Number.parseInt(page, 10) || 1, 1), 10000);
  const limit = 12;
  const [jobs, total] = await Promise.all([
    Job.find(filter).populate('employer', 'name companyVerified').sort({ featured: -1, createdAt: -1 }).skip((requestedPage - 1) * limit).limit(limit),
    Job.countDocuments(filter)
  ]);
  res.json({ jobs, total, pages: Math.ceil(total / limit) });
}));
router.get('/mine', protect, allow('employer'), wrap(async (req, res) => {
  const jobs = await Job.find({ employer: req.user._id }).sort({ createdAt: -1 });
  res.json({ jobs });
}));
router.get('/saved', protect, allow('seeker'), wrap(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'savedJobs',
    match: { status: 'active' },
    populate: { path: 'employer', select: 'name companyVerified' }
  });
  res.json({ jobs: user.savedJobs });
}));
router.post('/', protect, allow('employer', 'admin'), [
  body('title').trim().isLength({ min: 3, max: 160 }),
  body('description').trim().isLength({ min: 20, max: 20000 }),
  body('type').optional().isIn(['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary']),
  body('workplace').optional().isIn(['Remote', 'Hybrid', 'On-site'])
], wrap(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ message: 'Please check the job details', errors: errors.array() });
  const data = { ...req.body, employer: req.user._id, company: req.body.company || req.user.companyName || req.user.name };
  delete data.verified;
  delete data.external;
  delete data.externalKey;
  delete data.source;
  delete data.lastSeenAt;
  const job = await Job.create(data);
  res.status(201).json({ job });
}));
router.post('/:id/save', protect, allow('seeker'), wrap(async (req, res) => {
  const job = await Job.findOne({ _id: req.params.id, status: 'active' });
  if (!job) return res.status(404).json({ message: 'Job not found or no longer active' });
  await User.updateOne({ _id: req.user._id }, { $addToSet: { savedJobs: job._id } });
  res.json({ saved: true });
}));
router.delete('/:id/save', protect, allow('seeker'), wrap(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { $pull: { savedJobs: req.params.id } });
  res.json({ saved: false });
}));
router.get('/:id', wrap(async (req, res) => {
  const job = await Job.findById(req.params.id).populate('employer', 'name companyName companyVerified companyWebsite');
  if (!job) return res.status(404).json({ message: 'Job not found' });
  res.json({ job });
}));
router.put('/:id', protect, allow('employer', 'admin'), wrap(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) return res.status(404).json({ message: 'Job not found' });
  if (job.external) return res.status(403).json({ message: 'External listings cannot be edited here.' });
  if (req.user.role !== 'admin' && String(job.employer) !== String(req.user._id)) return res.status(403).json({ message: 'Not your job' });
  const allowed = ['title','description','requirements','responsibilities','skills','location','type','workplace','salaryMin','salaryMax','currency','category','experienceLevel','status','applicationDeadline'];
  allowed.forEach(k => { if (req.body[k] !== undefined) job[k] = req.body[k]; });
  await job.save(); res.json({ job });
}));
router.delete('/:id', protect, allow('employer', 'admin'), wrap(async (req, res) => {
  const job = await Job.findById(req.params.id);
  if (!job) return res.status(404).json({ message: 'Job not found' });
  if (job.external) return res.status(403).json({ message: 'External listings cannot be deleted here.' });
  if (req.user.role !== 'admin' && String(job.employer) !== String(req.user._id)) return res.status(403).json({ message: 'Not your job' });
  await job.deleteOne(); res.json({ message: 'Job deleted' });
}));
export default router;
