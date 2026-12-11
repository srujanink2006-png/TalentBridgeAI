import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, CalendarClock, Search } from 'lucide-react';
import api, { downloadResume } from '../api';

const statusLabels = {
  applied: 'Applied',
  submitted: 'Applied',
  under_review: 'Under review',
  reviewing: 'Under review',
  shortlisted: 'Shortlisted',
  interview_scheduled: 'Interview scheduled',
  interview: 'Interview scheduled',
  selected: 'Selected',
  offered: 'Selected',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn'
};

const statusOptions = [
  'applied', 'under_review', 'shortlisted', 'interview_scheduled',
  'selected', 'rejected', 'withdrawn'
];

function normalizedStatus(status) {
  return ({
    submitted: 'applied',
    reviewing: 'under_review',
    interview: 'interview_scheduled',
    offered: 'selected'
  })[status] || status;
}

function formatDate(value, includeTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    ...(includeTime ? { timeStyle: 'short' } : {})
  }).format(date);
}

function Status({ value }) {
  const label = statusLabels[value] || value?.replace(/_/g, ' ') || 'Unknown';
  return <span className={`status status-${normalizedStatus(value)}`}>{label}</span>;
}

export function ApplicationsPage() {
  const [applications, setApplications] = useState([]);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/applications/mine')
      .then(response => setApplications(response.data.applications))
      .catch(requestError => setError(requestError.response?.data?.message || 'Could not load your applications.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => applications.filter(application => {
    const text = [
      application.job?.title,
      application.job?.company,
      application._id,
      statusLabels[application.status]
    ].join(' ').toLowerCase();
    return text.includes(query.trim().toLowerCase()) && (!status || normalizedStatus(application.status) === status);
  }), [applications, query, status]);

  return (
    <section className="page-wrap applications-page">
      <div className="page-heading">
        <div className="eyebrow dark">CANDIDATE WORKSPACE</div>
        <h1>Your applications, <em>in view.</em></h1>
        <p>Track progress, review interview details, and stay up to date with every opportunity.</p>
      </div>
      <div className="stats-grid">
        <div className="stat-card"><span className="stat-icon"><Briefcase /></span><b>{applications.length}</b><small>Total applications</small></div>
        <div className="stat-card"><span className="stat-icon mint">↗</span><b>{applications.filter(application => ['applied', 'under_review', 'reviewing', 'shortlisted', 'interview_scheduled', 'interview'].includes(application.status)).length}</b><small>In progress</small></div>
        <div className="stat-card"><span className="stat-icon lavender">✓</span><b>{applications.filter(application => ['selected', 'offered'].includes(application.status)).length}</b><small>Selected</small></div>
      </div>
      <div className="application-filters">
        <label className="search-field">
          <Search size={17} />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search role, company or application ID" aria-label="Search applications" />
        </label>
        <select value={status} onChange={event => setStatus(event.target.value)} aria-label="Filter by application status">
          <option value="">All statuses</option>
          {statusOptions.map(value => <option value={value} key={value}>{statusLabels[value]}</option>)}
        </select>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {loading ? <div className="panel loading">Loading your applications…</div> : filtered.length ? (
        <div className="application-list">
          {filtered.map(application => (
            <article className="panel application-card" key={application._id}>
              <div className="application-card-heading">
                <div>
                  <div className="eyebrow dark">{application.job?.company || 'Company'}</div>
                  <h2>{application.job?.title || 'Role no longer available'}</h2>
                </div>
                <Status value={application.status} />
              </div>
              <div className="application-card-meta">
                <span>Application ID <b>{application._id}</b></span>
                <span>{application.deliveryStatus === 'external_tracking_only' ? 'Recorded' : 'Applied'} <b>{formatDate(application.createdAt)}</b></span>
                <span>Updated <b>{formatDate(application.updatedAt)}</b></span>
              </div>
              {application.deliveryStatus === 'external_tracking_only' && (
                <div className="notice" role="note">
                  Tracked in TalentBridge only; not sent to {application.job?.source || 'the external employer'}.
                </div>
              )}
              {application.interview?.scheduledAt && (
                <div className="interview-callout"><CalendarClock size={17} />
                  <span>Interview scheduled: <b>{formatDate(application.interview.scheduledAt, true)}</b></span>
                </div>
              )}
              <div className="application-card-actions">
                <Link className="btn btn-outline btn-small" to={`/applications/${application._id}`}>View application</Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel empty-state">
          <Briefcase />
          <b>{applications.length ? 'No applications match these filters' : 'Your application list is ready'}</b>
          <span>{applications.length ? 'Try another search or status.' : 'Apply to a role to begin tracking your progress here.'}</span>
          <Link className="btn btn-primary" to="/jobs">Explore jobs</Link>
        </div>
      )}
    </section>
  );
}

export function ApplicationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/applications/${id}`)
      .then(response => setApplication(response.data.application))
      .catch(requestError => setError(requestError.response?.data?.message || 'Could not load this application.'))
      .finally(() => setLoading(false));
  }, [id]);

  async function withdraw() {
    const confirmation = application.deliveryStatus === 'external_tracking_only'
      ? 'Withdraw this TalentBridge tracking record? This will not notify the external employer.'
      : 'Withdraw this application? This cannot be undone.';
    if (!window.confirm(confirmation)) return;
    setBusy(true);
    setError('');
    try {
      const response = await api.patch(`/applications/${id}/withdraw`);
      setApplication(response.data.application);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not withdraw this application.');
    } finally {
      setBusy(false);
    }
  }

  async function viewResume() {
    setError('');
    try {
      await downloadResume({ applicationId: id });
    } catch {
      setError('Could not securely download your submitted resume.');
    }
  }

  if (loading) return <section className="page-wrap"><div className="loading">Loading application…</div></section>;
  if (!application) return <section className="page-wrap"><div className="alert" role="alert">{error || 'Application not found.'}</div><button className="btn btn-outline" onClick={() => navigate('/applications')}>Back to applications</button></section>;

  const profile = application.profileSnapshot || {};
  const history = application.statusHistory?.length
    ? application.statusHistory
    : [{ status: application.status, changedAt: application.createdAt, note: 'Application status' }];
  const canWithdraw = !['selected', 'offered', 'rejected', 'withdrawn'].includes(application.status);

  return (
    <section className="page-wrap narrow application-detail-page">
      <Link to="/applications" className="back-link"><ArrowLeft size={16} /> My applications</Link>
      <div className="page-heading">
        <div className="eyebrow dark">APPLICATION DETAILS</div>
        <h1>{application.job?.title || 'Application'} <em>tracker.</em></h1>
        <p>{application.job?.company || 'Company'} · Application ID: {application._id}</p>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {application.deliveryStatus === 'external_tracking_only' && (
        <div className="notice" role="note">
          This application record is stored in TalentBridge only. It was not sent to {application.job?.source || 'the external employer'}, and the employer cannot update its status here.
        </div>
      )}
      <div className="application-detail-grid">
        <div className="panel">
          <div className="panel-head"><div><div className="eyebrow dark">PROGRESS</div><h2>Status timeline</h2></div><Status value={application.status} /></div>
          <div className="application-timeline">
            {[...history].reverse().map((entry, index) => (
              <div className="application-timeline-entry" key={`${entry.status}-${entry.changedAt}-${index}`}>
                <span className="timeline-marker" />
                <div><b>{statusLabels[entry.status] || entry.status?.replace(/_/g, ' ')}</b><small>{formatDate(entry.changedAt, true)}</small>{entry.note && <p>{entry.note}</p>}</div>
              </div>
            ))}
          </div>
          <div className="application-card-meta">
            <span>{application.deliveryStatus === 'external_tracking_only' ? 'Recorded' : 'Submitted'} <b>{formatDate(application.createdAt, true)}</b></span>
            <span>Last updated <b>{formatDate(application.updatedAt, true)}</b></span>
          </div>
          {canWithdraw && (
            <button className="btn btn-outline withdraw-button" disabled={busy} onClick={withdraw}>
              {busy ? 'Withdrawing…' : application.deliveryStatus === 'external_tracking_only' ? 'Withdraw tracking record' : 'Withdraw application'}
            </button>
          )}
        </div>
        <div className="panel">
          <div className="eyebrow dark">ROLE & INTERVIEW</div>
          <h2>{application.job?.title || 'Role no longer available'}</h2>
          <p>{application.job?.company} · {application.job?.location}</p>
          {application.interview?.scheduledAt ? (
            <div className="interview-callout"><CalendarClock size={18} /><div><b>{formatDate(application.interview.scheduledAt, true)}</b><p>{application.interview.instructions || 'No additional instructions provided.'}</p></div></div>
          ) : <p className="muted-copy">Interview details will appear here if scheduled.</p>}
          <h3>Your submitted profile</h3>
          <dl className="application-profile-details">
            <div><dt>Name</dt><dd>{profile.name || '—'}</dd></div>
            <div><dt>Email</dt><dd>{profile.email || '—'}</dd></div>
            <div><dt>Phone</dt><dd>{profile.phone || '—'}</dd></div>
            <div><dt>Location</dt><dd>{profile.location || '—'}</dd></div>
            <div><dt>Education</dt><dd>{profile.education || '—'}</dd></div>
            <div><dt>Experience</dt><dd>{profile.experience || '—'}</dd></div>
            <div><dt>Skills</dt><dd>{profile.skills?.join(', ') || '—'}</dd></div>
          </dl>
          {application.resumeUrl && <button className="text-link" type="button" onClick={viewResume}>Download submitted resume</button>}
          {application.coverLetter && <><h3>Cover letter</h3><p className="application-cover-letter">{application.coverLetter}</p></>}
        </div>
      </div>
    </section>
  );
}
