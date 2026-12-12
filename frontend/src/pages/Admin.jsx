import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Briefcase, Check, ChevronLeft, ChevronRight, FileText,
  Search, ShieldCheck, Users, X
} from 'lucide-react';
import api, { downloadResume } from '../api';
import { useAuth } from '../context/AuthContext';

const statusOptions = [
  ['applied', 'Applied'],
  ['under_review', 'Under Review'],
  ['shortlisted', 'Shortlisted'],
  ['interview_scheduled', 'Interview Scheduled'],
  ['selected', 'Selected'],
  ['rejected', 'Rejected'],
  ['withdrawn', 'Withdrawn']
];
const statusLabels = Object.fromEntries(statusOptions);
const normalizedStatus = status => ({
  submitted: 'applied',
  reviewing: 'under_review',
  interview: 'interview_scheduled',
  offered: 'selected'
}[status] || status);
const formatDate = value => value
  ? new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value))
  : '—';
const errorMessage = (error, fallback) => error.response?.data?.message || fallback;

function ApplicationStatus({ status }) {
  const normalized = normalizedStatus(status);
  return <span className={`status status-${normalized}`}>{statusLabels[normalized] || normalized}</span>;
}

function Stat({ icon: Icon, label, value, tone = '' }) {
  return <div className="stat-card">
    <span className={`stat-icon ${tone}`}><Icon size={19} /></span>
    <b>{value}</b><small>{label}</small>
  </div>;
}

export default function Admin() {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const sectionPath = location.pathname.replace(/^\/admin\/?/, '');
  const detailMatch = sectionPath.match(/^applications\/([^/]+)$/);
  const section = detailMatch ? 'applications' : (sectionPath || 'overview');
  const applicationId = detailMatch?.[1];
  const [overview, setOverview] = useState(null);
  const [reports, setReports] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [users, setUsers] = useState([]);
  const [applications, setApplications] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [filters, setFilters] = useState({ search: '', status: '', job: '', dateFrom: '', dateTo: '' });
  const [page, setPage] = useState(1);
  const [statusEdits, setStatusEdits] = useState({});
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setNotice('');
  }, [section, applicationId]);

  useEffect(() => {
    let active = true;
    setError('');
    if (section === 'overview') {
      setLoading(true);
      Promise.all([api.get('/admin/overview'), api.get('/admin/reports')])
        .then(([statsResponse, reportsResponse]) => {
          if (!active) return;
          setOverview(statsResponse.data);
          setReports(reportsResponse.data.reports);
        })
        .catch(requestError => active && setError(errorMessage(requestError, 'Could not load the admin overview.')))
        .finally(() => active && setLoading(false));
    } else if (section === 'applications' && applicationId) {
      setLoading(true);
      setDetail(null);
      api.get(`/admin/applications/${encodeURIComponent(applicationId)}`)
        .then(response => active && setDetail(response.data.application))
        .catch(requestError => active && setError(errorMessage(requestError, 'Could not load this application.')))
        .finally(() => active && setLoading(false));
    } else if (section === 'applications') {
      setLoading(true);
      Promise.all([
        api.get('/admin/applications', {
          params: { ...filters, page, limit: 20 }
        }),
        api.get('/admin/applications/jobs')
      ])
        .then(([applicationsResponse, jobsResponse]) => {
          if (!active) return;
          setApplications(applicationsResponse.data.applications);
          setPagination(applicationsResponse.data.pagination);
          setJobs(jobsResponse.data.jobs);
        })
        .catch(requestError => active && setError(errorMessage(requestError, 'Could not load applications.')))
        .finally(() => active && setLoading(false));
    } else if (section === 'candidates' || section === 'employers') {
      setLoading(true);
      api.get('/admin/users', { params: { role: section === 'candidates' ? 'seeker' : 'employer' } })
        .then(response => active && setUsers(response.data.users))
        .catch(requestError => active && setError(errorMessage(requestError, 'Could not load accounts.')))
        .finally(() => active && setLoading(false));
    } else if (section === 'jobs') {
      setLoading(true);
      api.get('/admin/jobs')
        .then(response => active && setJobs(response.data.jobs))
        .catch(requestError => active && setError(errorMessage(requestError, 'Could not load jobs.')))
        .finally(() => active && setLoading(false));
    } else {
      setError('Admin page not found.');
      setLoading(false);
    }
    return () => { active = false; };
  }, [section, applicationId, filters, page, refresh]);

  const navigation = useMemo(() => [
    ['overview', 'Overview'],
    ['applications', 'Applications'],
    ['candidates', 'Candidates'],
    ['employers', 'Employers'],
    ['jobs', 'Jobs']
  ], []);

  function updateFilter(key, value) {
    setFilters(current => ({ ...current, [key]: value }));
    setPage(1);
  }

  async function changeApplicationStatus(application, status) {
    let rejectionReason = '';
    if (status === 'rejected') {
      const suppliedReason = window.prompt('Enter a reason for rejecting this application:');
      if (suppliedReason === null) return;
      rejectionReason = suppliedReason.trim();
      if (!rejectionReason) {
        setError('A rejection reason is required.');
        return;
      }
    }
    const confirmation = status === 'shortlisted'
      ? 'Accept this application and mark it as Shortlisted? This does not select or hire the candidate.'
      : status === 'rejected'
        ? 'Reject this application and notify the candidate?'
        : `Change this application status to ${statusLabels[status]}?`;
    if (!window.confirm(confirmation)) return;

    setBusyId(application._id);
    setError('');
    setNotice('');
    try {
      const response = await api.patch(`/applications/${application._id}/status`, {
        status,
        ...(rejectionReason ? { rejectionReason } : {})
      });
      setNotice(status === 'shortlisted'
        ? 'Application accepted and shortlisted. The candidate has been notified.'
        : status === 'rejected'
          ? 'Application rejected. The candidate has been notified.'
          : `Application status changed to ${statusLabels[status]}.`);
      setStatusEdits(current => ({ ...current, [application._id]: response.data.application.status }));
      setPage(1);
      setRefresh(value => value + 1);
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not update this application.'));
    } finally {
      setBusyId('');
    }
  }

  async function verifyJob(job) {
    setBusyId(job._id);
    setError('');
    try {
      await api.patch(`/admin/jobs/${job._id}/verify`, { verified: !job.verified });
      setJobs(current => current.map(item => item._id === job._id ? { ...item, verified: !job.verified } : item));
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not update job verification.'));
    } finally {
      setBusyId('');
    }
  }

  async function reviewReport(report) {
    setBusyId(report._id);
    setError('');
    try {
      await api.patch(`/admin/reports/${report._id}`, { status: 'reviewed' });
      setReports(current => current.map(item => item._id === report._id ? { ...item, status: 'reviewed' } : item));
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not update this report.'));
    } finally {
      setBusyId('');
    }
  }

  async function downloadApplicationResume(application) {
    setError('');
    try {
      await downloadResume({
        candidateId: application.candidate?._id,
        applicationId: application._id
      });
    } catch (requestError) {
      setError(errorMessage(requestError, 'Could not securely download this resume.'));
    }
  }

  function renderApplicationActions(application) {
    const currentStatus = normalizedStatus(application.status);
    const selectedStatus = statusEdits[application._id] || currentStatus;
    const eligibleToShortlist = ['applied', 'under_review'].includes(currentStatus);
    return <div className="admin-application-actions">
      {eligibleToShortlist && <button
        className="btn btn-primary btn-small"
        disabled={busyId === application._id}
        onClick={() => changeApplicationStatus(application, 'shortlisted')}
      ><Check size={15} /> Accept Application</button>}
      {!['rejected', 'withdrawn'].includes(currentStatus) && <button
        className="btn btn-danger btn-small"
        disabled={busyId === application._id}
        onClick={() => changeApplicationStatus(application, 'rejected')}
      ><X size={15} /> Reject Application</button>}
      <label className="admin-status-control">
        <span className="sr-only">Change application status</span>
        <select
          value={selectedStatus}
          onChange={event => setStatusEdits(current => ({ ...current, [application._id]: event.target.value }))}
          aria-label="Change application status"
        >
          {statusOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </label>
      <button
        className="btn btn-outline btn-small"
        disabled={busyId === application._id || selectedStatus === currentStatus}
        onClick={() => changeApplicationStatus(application, selectedStatus)}
      >Update status</button>
    </div>;
  }

  const pageTitle = section === 'overview' ? 'Platform overview'
    : section === 'applications' ? 'Application management'
      : section === 'candidates' ? 'Candidates'
        : section === 'employers' ? 'Employers'
          : 'Job listings';

  return <section className="page-wrap admin-page">
    <div className="page-heading">
      <div className="eyebrow dark">TALENTBRIDGE ADMINISTRATION</div>
      <h1>{pageTitle.split(' ')[0]} <em>{pageTitle.split(' ').slice(1).join(' ')}</em></h1>
      <p>Manage platform activity and candidate applications securely.</p>
    </div>
    <div className="admin-layout">
      <nav className="admin-navigation" aria-label="Admin dashboard">
        {navigation.map(([path, label]) => <Link
          key={path}
          to={path === 'overview' ? '/admin' : `/admin/${path}`}
          className={section === path ? 'active' : ''}
        >{label}</Link>)}
        <button type="button" className="admin-logout" onClick={() => { logout(); navigate('/admin/login'); }}>Logout</button>
      </nav>
      <div className="admin-content">
        {error && <div className="alert" role="alert">{error}</div>}
        {notice && <div className="notice" role="status">{notice}</div>}
        {loading && <div className="panel loading">Loading admin data…</div>}

        {!loading && section === 'overview' && overview && <>
          <div className="stats-grid admin-stats">
            <Stat icon={Users} label="Registered candidates" value={overview.stats.candidates} />
            <Stat icon={Users} label="Employers" value={overview.stats.employers} tone="mint" />
            <Stat icon={Briefcase} label="Jobs" value={overview.stats.jobs} tone="lavender" />
            <Stat icon={FileText} label="Applications" value={overview.stats.applications} tone="peach" />
            <Stat icon={FileText} label="Pending applications" value={overview.stats.pending} />
            <Stat icon={FileText} label="Under Review" value={overview.stats.underReview} tone="mint" />
            <Stat icon={FileText} label="Shortlisted" value={overview.stats.shortlisted} tone="lavender" />
            <Stat icon={FileText} label="Interview Scheduled" value={overview.stats.interviewScheduled} tone="peach" />
            <Stat icon={FileText} label="Selected" value={overview.stats.selected} tone="mint" />
            <Stat icon={FileText} label="Rejected" value={overview.stats.rejected} tone="peach" />
          </div>
          <div className="panel">
            <div className="panel-head"><div><div className="eyebrow dark">RECENT ACTIVITY</div><h2>Latest job listings</h2></div>
              <Link className="text-link" to="/admin/jobs">Manage jobs</Link>
            </div>
            {overview.recentJobs.length ? overview.recentJobs.map(job => <div className="employer-job" key={job._id}>
              <div className="company-avatar">{job.company?.[0] || 'J'}</div>
              <div className="application-info"><b>{job.title}</b><small>{job.company} · {formatDate(job.createdAt)}</small></div>
              <ApplicationStatus status={job.verified ? 'shortlisted' : 'under_review'} />
            </div>) : <div className="empty-inline">No job listings yet.</div>}
          </div>
          <div className="panel admin-reports">
            <div className="panel-head"><div><div className="eyebrow dark">COMMUNITY SAFETY</div><h2>Reports to review</h2></div>
              <span className="count-pill">{overview.stats.openReports} open</span>
            </div>
            {reports.filter(report => report.status === 'open').length
              ? reports.filter(report => report.status === 'open').map(report => <div className="employer-job" key={report._id}>
                <div className="application-info"><b>{report.reason}</b><small>{report.job?.title || 'General report'} · {report.details}</small></div>
                <button className="btn btn-outline btn-small" disabled={busyId === report._id} onClick={() => reviewReport(report)}>Mark reviewed</button>
              </div>)
              : <div className="empty-inline">No reports waiting for review.</div>}
          </div>
        </>}

        {!loading && section === 'applications' && !applicationId && <>
          <div className="application-filters admin-filters">
            <label className="search-field"><Search size={17} />
              <input value={filters.search} onChange={event => updateFilter('search', event.target.value)} placeholder="Search candidate name, email or job title" aria-label="Search applications" />
            </label>
            <select value={filters.status} onChange={event => updateFilter('status', event.target.value)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {statusOptions.map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
            <select value={filters.job} onChange={event => updateFilter('job', event.target.value)} aria-label="Filter by job">
              <option value="">All jobs</option>
              {jobs.map(job => <option value={job._id} key={job._id}>{job.title} · {job.company}</option>)}
            </select>
            <label className="admin-date-filter">From<input type="date" value={filters.dateFrom} onChange={event => updateFilter('dateFrom', event.target.value)} /></label>
            <label className="admin-date-filter">To<input type="date" value={filters.dateTo} onChange={event => updateFilter('dateTo', event.target.value)} /></label>
          </div>
          <p className="admin-result-count">{pagination.total} applications</p>
          {applications.length ? <div className="application-list">
            {applications.map(application => {
              const profile = application.profileSnapshot || {};
              return <article className="panel application-card admin-application-card" key={application._id}>
                <div className="application-card-heading">
                  <div><div className="eyebrow dark">{application.job?.company || 'Company'}</div><h2>{application.job?.title || 'Role unavailable'}</h2></div>
                  <ApplicationStatus status={application.status} />
                </div>
                <div className="admin-application-information">
                  <div><span>Application ID</span><b>{application._id}</b></div>
                  <div><span>Candidate</span><b>{profile.name || application.candidate?.name || 'Unknown'}</b></div>
                  <div><span>Email</span><b>{profile.email || application.candidate?.email || '—'}</b></div>
                  <div><span>Applied</span><b>{formatDate(application.createdAt)}</b></div>
                  <div><span>Education</span><b>{profile.education || '—'}</b></div>
                  <div><span>Experience</span><b>{profile.experience || '—'}</b></div>
                  <div className="admin-skills"><span>Skills</span><b>{profile.skills?.join(', ') || '—'}</b></div>
                </div>
                <div className="application-card-actions admin-card-actions">
                  <Link className="btn btn-outline btn-small" to={`/admin/applications/${application._id}`}>View details</Link>
                  {application.hasResume && <button className="btn btn-outline btn-small" onClick={() => downloadApplicationResume(application)}>Download resume</button>}
                </div>
                {renderApplicationActions(application)}
              </article>;
            })}
          </div> : <div className="panel empty-inline">No applications match these filters.</div>}
          <div className="admin-pagination">
            <button className="btn btn-outline btn-small" disabled={page <= 1} onClick={() => setPage(current => current - 1)}><ChevronLeft size={15} /> Previous</button>
            <span>Page {pagination.page} of {Math.max(pagination.pages, 1)}</span>
            <button className="btn btn-outline btn-small" disabled={page >= pagination.pages} onClick={() => setPage(current => current + 1)}>Next <ChevronRight size={15} /></button>
          </div>
        </>}

        {!loading && section === 'applications' && applicationId && detail && <>
          <Link to="/admin/applications" className="back-link"><ArrowLeft size={16} /> Applications</Link>
          <div className="panel admin-detail-panel">
            <div className="panel-head">
              <div><div className="eyebrow dark">APPLICATION DETAILS</div><h2>{detail.job?.title || 'Role unavailable'}</h2></div>
              <ApplicationStatus status={detail.status} />
            </div>
            <p className="admin-job-summary">{detail.job?.company || 'Company'} · {detail.job?.location || 'Location unavailable'}</p>
            <div className="admin-application-information">
              <div><span>Application ID</span><b>{detail._id}</b></div>
              <div><span>Candidate</span><b>{detail.profileSnapshot?.name || detail.candidate?.name || 'Unknown'}</b></div>
              <div><span>Email</span><b>{detail.profileSnapshot?.email || detail.candidate?.email || '—'}</b></div>
              <div><span>Applied</span><b>{formatDate(detail.createdAt)}</b></div>
              <div><span>Education</span><b>{detail.profileSnapshot?.education || '—'}</b></div>
              <div><span>Experience</span><b>{detail.profileSnapshot?.experience || '—'}</b></div>
              <div><span>Skills</span><b>{detail.profileSnapshot?.skills?.join(', ') || '—'}</b></div>
              <div><span>Phone</span><b>{detail.profileSnapshot?.phone || detail.candidate?.phone || '—'}</b></div>
              <div><span>Location</span><b>{detail.profileSnapshot?.location || detail.candidate?.location || '—'}</b></div>
            </div>
            {detail.coverLetter && <div className="admin-detail-section"><h3>Cover letter</h3><p className="application-cover-letter">{detail.coverLetter}</p></div>}
            {detail.hasResume && <button className="btn btn-outline btn-small" onClick={() => downloadApplicationResume(detail)}>Download submitted resume</button>}
            <div className="admin-detail-section"><h3>Status history</h3>
              {detail.statusHistory?.length ? detail.statusHistory.map((entry, index) => <div className="admin-history-entry" key={`${entry.status}-${entry.changedAt}-${index}`}>
                <ApplicationStatus status={entry.status} /><span>{formatDate(entry.changedAt)}</span>
                {entry.previousStatus && <small>Previous: {statusLabels[normalizedStatus(entry.previousStatus)] || entry.previousStatus}</small>}
                {entry.note && <p>{entry.note}</p>}
              </div>) : <p>No status history available.</p>}
            </div>
            {renderApplicationActions(detail)}
          </div>
        </>}

        {!loading && (section === 'candidates' || section === 'employers') && <>
          {users.length ? <div className="panel admin-user-list">{users.map(user => <article className="employer-job" key={user._id}>
            <div className="company-avatar">{user.name?.[0] || 'U'}</div>
            <div className="application-info"><b>{user.name}</b><small>{user.email}{user.companyName ? ` · ${user.companyName}` : ''}</small>
              <small>Joined {formatDate(user.createdAt)}{user.lastLogin ? ` · Last login ${formatDate(user.lastLogin)}` : ''}</small>
              {section === 'candidates' && <small>{user.education || 'Education not provided'} · {user.experience || 'Experience not provided'}</small>}
              {section === 'candidates' && user.skills?.length > 0 && <small>Skills: {user.skills.join(', ')}</small>}
            </div>
            {user.companyVerified && <span className="status status-shortlisted">Verified</span>}
          </article>)}</div> : <div className="panel empty-inline">No {section} registered yet.</div>}
        </>}

        {!loading && section === 'jobs' && <>
          {jobs.length ? <div className="panel admin-job-list">{jobs.map(job => <div className="employer-job" key={job._id}>
            <div className="company-avatar">{job.company?.[0] || 'J'}</div>
            <div className="application-info"><b>{job.title}</b><small>{job.company} · {job.employer?.name} · {formatDate(job.createdAt)}</small></div>
            <span className={job.verified ? 'status status-shortlisted' : 'status status-under_review'}>{job.verified ? 'Verified' : 'Unverified'}</span>
            <button className="btn btn-outline btn-small" disabled={busyId === job._id} onClick={() => verifyJob(job)}><ShieldCheck size={15} />{job.verified ? 'Unverify' : 'Verify'}</button>
          </div>)}</div> : <div className="panel empty-inline">No job listings yet.</div>}
        </>}
      </div>
    </div>
  </section>;
}
