import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, Clock3, MapPin, Radio, RefreshCw, Search, SlidersHorizontal, TrendingUp } from 'lucide-react';
import api from '../api';
import JobCard from '../components/JobCard';
import { useAuth } from '../context/AuthContext';

const quickFilters = ['All roles', 'Remote', 'India', 'Engineering', 'Design', 'Product', 'Entry-Level'];
const jobTypes = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Temporary', 'Freelance'];
const experienceLevels = ['Entry level', 'Mid level', 'Senior', 'No experience required'];
const refreshIntervalMs = 10_000;

function postedDate(job) {
  const date = new Date(job.postedAt || job.createdAt || job.updatedAt || 0);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

function matchesQuickFilter(job, filter) {
  if (filter === 'All roles') return true;
  const searchable = [
    job.title, job.category, job.experienceLevel, job.description,
    ...(job.skills || [])
  ].join(' ').toLowerCase();

  if (filter === 'India') return job.eligibleInIndia || job.location?.toLowerCase().includes('india');
  if (filter === 'Remote') return job.workplace === 'Remote' || job.location?.toLowerCase().includes('remote');
  if (filter === 'Engineering') return /engineer|engineering|developer|software|devops|data|security|technical/.test(searchable);
  if (filter === 'Design') return /design|designer|ux|ui|visual|creative/.test(searchable);
  if (filter === 'Product') return /product|product manager|roadmap/.test(searchable);
  return /entry.level|junior|intern|graduate|early career|new grad/.test(searchable);
}

function matchesSearch(job, query) {
  if (!query.trim()) return true;
  const searchable = [
    job.title, job.company, job.location, job.description, job.category,
    job.experienceLevel, ...(job.skills || [])
  ].join(' ').toLowerCase();
  return searchable.includes(query.trim().toLowerCase());
}

export default function Jobs() {
  const { user } = useAuth();
  const [marketJobs, setMarketJobs] = useState([]);
  const [localJobs, setLocalJobs] = useState([]);
  const [searchedLocalJobs, setSearchedLocalJobs] = useState(null);
  const [jobSearchError, setJobSearchError] = useState('');
  const [searchingLocalJobs, setSearchingLocalJobs] = useState(false);
  const [localSearchPage, setLocalSearchPage] = useState(1);
  const [localSearchPages, setLocalSearchPages] = useState(1);
  const [loadingMoreLocalJobs, setLoadingMoreLocalJobs] = useState(false);
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [type, setType] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('');
  const [salaryMinimum, setSalaryMinimum] = useState('');
  const [salaryMaximum, setSalaryMaximum] = useState('');
  const [savedJobIds, setSavedJobIds] = useState(() => new Set());
  const [saveMessage, setSaveMessage] = useState('');
  const [quickFilter, setQuickFilter] = useState('All roles');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedWarning, setFeedWarning] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [newJobIds, setNewJobIds] = useState([]);
  const knownJobIds = useRef(null);
  const freshJobTimes = useRef(new Map());
  const requestInFlight = useRef(false);

  useEffect(() => {
    if (user?.role !== 'seeker') {
      setSavedJobIds(new Set());
      return;
    }
    api.get('/jobs/saved')
      .then(response => setSavedJobIds(new Set(response.data.jobs.map(job => job._id))))
      .catch(() => setSaveMessage('Sign in again to sync your saved jobs.'));
  }, [user]);

  const load = useCallback(async ({ background = false } = {}) => {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    if (!background) setLoading(true);

    try {
      const { data: feed } = await api.get('/jobs/market');
      const incomingJobs = feed.jobs || [];
      const incomingIds = new Set(incomingJobs.map(job => job._id));

      if (knownJobIds.current) {
        const now = Date.now();
        incomingJobs.forEach(job => {
          const postedAt = postedDate(job);
          if (!knownJobIds.current.has(job._id) && postedAt <= now && now - postedAt < 60 * 60 * 1000) {
            freshJobTimes.current.set(job._id, now);
          }
        });
        for (const [id, seenAt] of freshJobTimes.current) {
          if (now - seenAt > 90_000 || !incomingIds.has(id)) freshJobTimes.current.delete(id);
        }
        setNewJobIds([...freshJobTimes.current.keys()]);
      }

      knownJobIds.current = new Set([...(knownJobIds.current || []), ...incomingIds]);
      setMarketJobs(incomingJobs);
      setLocalJobs(feed.talentBridgeJobs || []);
      setUpdatedAt(feed.updatedAt || '');
      setFeedWarning(feed.warning || '');
      setLoadError('');
    } catch (error) {
      const message = error.response?.data?.message || 'The live job board could not be refreshed.';
      setFeedWarning(message);
      setLoadError(message);
    } finally {
      requestInFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = window.setInterval(() => load({ background: true }), refreshIntervalMs);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const hasServerFilters = Boolean(
      query.trim() || location.trim() || type || experienceLevel || salaryMinimum || salaryMaximum
    );
    if (!hasServerFilters) {
      setSearchedLocalJobs(null);
      setJobSearchError('');
      setSearchingLocalJobs(false);
      setLocalSearchPage(1);
      setLocalSearchPages(1);
      return undefined;
    }

    let active = true;
    setSearchedLocalJobs([]);
    setSearchingLocalJobs(true);
    setLocalSearchPage(1);
    setLocalSearchPages(1);
    const timer = window.setTimeout(() => {
      api.get('/jobs', {
        params: {
          q: query.trim() || undefined,
          location: location.trim() || undefined,
          type: type || undefined,
          experienceLevel: experienceLevel || undefined,
          salaryMin: salaryMinimum || undefined,
          salaryMax: salaryMaximum || undefined
        }
      }).then(response => {
        if (!active) return;
        setSearchedLocalJobs(response.data.jobs);
        setLocalSearchPage(1);
        setLocalSearchPages(response.data.pages || 1);
        setSearchingLocalJobs(false);
        setJobSearchError('');
      }).catch(error => {
        if (!active) return;
        setSearchedLocalJobs([]);
        setSearchingLocalJobs(false);
        setJobSearchError(error.response?.data?.message || 'TalentBridge job search is temporarily unavailable.');
      });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [experienceLevel, location, query, salaryMaximum, salaryMinimum, type]);

  const allJobs = useMemo(() => [...marketJobs, ...(searchedLocalJobs ?? localJobs)]
    .sort((a, b) => postedDate(b) - postedDate(a)), [marketJobs, localJobs, searchedLocalJobs]);

  const filteredJobs = useMemo(() => {
    const queryText = query.trim().toLowerCase();
    const locationText = location.trim().toLowerCase();
    return allJobs.filter(job => {
      const jobType = String(job.type || '').toLowerCase();
      return matchesSearch(job, queryText)
        && (!locationText || String(job.location || '').toLowerCase().includes(locationText))
        && (!type || jobType === type.toLowerCase())
        && (!experienceLevel || String(job.experienceLevel || '').toLowerCase() === experienceLevel.toLowerCase())
        && (!salaryMinimum || (Number(job.salaryMax || job.salaryMin) >= Number(salaryMinimum)))
        && (!salaryMaximum || (Number(job.salaryMin || job.salaryMax) <= Number(salaryMaximum)))
        && matchesQuickFilter(job, quickFilter);
    });
  }, [allJobs, experienceLevel, location, query, quickFilter, salaryMaximum, salaryMinimum, type]);

  const recommendations = useMemo(
    () => allJobs.filter(job => job.external).slice(0, 6),
    [allJobs]
  );
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const now = Date.now();
  const activeToday = allJobs.filter(job => postedDate(job) >= todayStart.getTime() && postedDate(job) <= now).length;
  const newThisHour = allJobs.filter(job => postedDate(job) >= now - 60 * 60 * 1000 && postedDate(job) <= now).length;

  function clearFilters() {
    setQuery('');
    setLocation('');
    setType('');
    setExperienceLevel('');
    setSalaryMinimum('');
    setSalaryMaximum('');
    setQuickFilter('All roles');
  }

  async function toggleSavedJob(jobId) {
    if (user?.role !== 'seeker') {
      setSaveMessage('Sign in as a job seeker to save jobs.');
      return;
    }
    const wasSaved = savedJobIds.has(jobId);
    try {
      await api({
        method: wasSaved ? 'delete' : 'post',
        url: `/jobs/${jobId}/save`
      });
      setSavedJobIds(previous => {
        const next = new Set(previous);
        if (wasSaved) next.delete(jobId);
        else next.add(jobId);
        return next;
      });
      setSaveMessage(wasSaved ? 'Job removed from saved jobs.' : 'Job saved to your list.');
    } catch (error) {
      setSaveMessage(error.response?.data?.message || 'Could not update saved jobs.');
    }
  }

  async function loadMoreLocalJobs() {
    const nextPage = localSearchPage + 1;
    setLoadingMoreLocalJobs(true);
    setJobSearchError('');
    try {
      const { data } = await api.get('/jobs', {
        params: {
          q: query.trim() || undefined,
          location: location.trim() || undefined,
          type: type || undefined,
          experienceLevel: experienceLevel || undefined,
          salaryMin: salaryMinimum || undefined,
          salaryMax: salaryMaximum || undefined,
          page: nextPage
        }
      });
      setSearchedLocalJobs(current => [...(current || []), ...data.jobs]);
      setLocalSearchPage(nextPage);
    } catch (error) {
      setJobSearchError(error.response?.data?.message || 'Could not load more matching jobs.');
    } finally {
      setLoadingMoreLocalJobs(false);
    }
  }

  return (
    <section className="page-wrap jobs-page">
      <div className="page-heading jobs-heading">
        <div className="eyebrow dark">THE OPPORTUNITY BOARD</div>
        <h1>Find your next <em>yes.</em></h1>
        <p>Explore current openings from Remote OK, Remotive, Himalayas, and active TalentBridge employers.</p>
      </div>

      <form className="search-panel jobs-search" onSubmit={event => event.preventDefault()}>
        <label className="search-field">
          <Search aria-hidden="true" />
          <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Job title, skill or company" aria-label="Search jobs" />
        </label>
        <label className="search-field">
          <MapPin aria-hidden="true" />
          <input value={location} onChange={event => setLocation(event.target.value)} placeholder="City or region" aria-label="Filter by location" />
        </label>
        <select value={type} onChange={event => setType(event.target.value)} aria-label="Filter by job type">
          <option value="">All job types</option>
          {jobTypes.map(jobType => <option key={jobType} value={jobType}>{jobType}</option>)}
        </select>
        <select value={experienceLevel} onChange={event => setExperienceLevel(event.target.value)} aria-label="Filter by experience level">
          <option value="">All experience levels</option>
          {experienceLevels.map(level => <option key={level} value={level}>{level}</option>)}
        </select>
        <input
          type="number"
          min="0"
          value={salaryMinimum}
          onChange={event => setSalaryMinimum(event.target.value)}
          placeholder="Min salary"
          aria-label="Minimum salary"
        />
        <input
          type="number"
          min="0"
          value={salaryMaximum}
          onChange={event => setSalaryMaximum(event.target.value)}
          placeholder="Max salary"
          aria-label="Maximum salary"
        />
        <button className="btn btn-primary" type="submit"><SlidersHorizontal size={17} /> Search jobs</button>
      </form>
      {saveMessage && <div className="notice" role="status">{saveMessage}</div>}

      <div className="jobs-filter-row" aria-label="Quick filters">
        <span>Quick filters</span>
        <div className="jobs-filter-tags">
          {quickFilters.map(filter => (
            <button
              className={`jobs-filter-tag${quickFilter === filter ? ' active' : ''}`}
              key={filter}
              type="button"
              onClick={() => setQuickFilter(filter)}
              aria-pressed={quickFilter === filter}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      <section className="jobs-market-banner" aria-label="Live hiring feed">
        <div className="jobs-market-copy">
          <span className="jobs-live-label"><span className="pulse-dot" /> HIRING NOW</span>
          <div>
              <h2>Fresh roles, straight from the source.</h2>
              <p>Includes remote roles open to applicants in India. Remotive postings may be delayed by up to 24 hours.</p>
          </div>
        </div>
        <div className="jobs-source-links">
          <span className="jobs-source-link">Source: Remote OK</span>
          <span className="jobs-source-link">Source: Remotive</span>
          <span className="jobs-source-link">Source: Himalayas</span>
        </div>
      </section>

      <div className="jobs-market-stats">
        <article className="jobs-market-stat">
          <span className="jobs-stat-icon"><Briefcase size={18} /></span>
          <div><b>{allJobs.length}</b><span>Active roles</span></div>
        </article>
        <article className="jobs-market-stat">
          <span className="jobs-stat-icon"><TrendingUp size={18} /></span>
          <div><b>{activeToday}</b><span>Posted today</span></div>
        </article>
        <article className="jobs-market-stat">
          <span className="jobs-stat-icon"><Clock3 size={18} /></span>
          <div><b>{newThisHour}</b><span>New in the last hour</span></div>
        </article>
      </div>

      <div className="results-head jobs-results-head">
        <b>{filteredJobs.length} {filteredJobs.length === 1 ? 'opportunity' : 'opportunities'}</b>
        <span className="jobs-feed-status" aria-live="polite">
          <Radio size={14} />
          {loading && !allJobs.length ? 'Connecting to live feed' : 'Live feed · checking every 10 seconds'}
          {updatedAt && <time dateTime={updatedAt}> · Updated {new Date(updatedAt).toLocaleTimeString()}</time>}
          {feedWarning && <span className="jobs-feed-warning"> · {feedWarning}</span>}
        </span>
      </div>

      {loadError && (
        <div className="jobs-error" role="alert">
          <span>{loadError}</span>
          <button type="button" className="btn btn-outline btn-small" onClick={() => load()}>Try again</button>
        </div>
      )}

      {filteredJobs.length > 0 ? (
        <div className="job-grid jobs-live-grid">
          {filteredJobs.map(job => (
            <JobCard
              key={job._id}
              job={job}
              isNew={newJobIds.includes(job._id)}
              isSaved={savedJobIds.has(job._id)}
              onToggleSaved={toggleSavedJob}
            />
          ))}
        </div>
      ) : loading || searchingLocalJobs ? (
        <div className="jobs-feed-empty"><RefreshCw size={18} className="jobs-loading-icon" /> Connecting to current openings…</div>
      ) : allJobs.length ? (
        <div className="jobs-no-results">
          <div className="empty-state">
            <Search size={28} />
            <b>No roles match those filters</b>
            <span>Try a broader search. Current real-world openings are recommended below.</span>
            <button type="button" className="btn btn-outline" onClick={clearFilters}>Clear filters</button>
          </div>
          {recommendations.length > 0 && (
            <section className="jobs-recommendations">
              <div className="jobs-recommendations-heading">
                <div><div className="eyebrow dark">TRENDING FROM LIVE SOURCES</div><h2>Recommended real-world roles</h2></div>
              </div>
              <div className="job-grid jobs-live-grid">
                {recommendations.map(job => (
                  <JobCard
                    key={`recommended-${job._id}`}
                    job={job}
                    isSaved={savedJobIds.has(job._id)}
                    onToggleSaved={toggleSavedJob}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="jobs-feed-empty">
          <span>{feedWarning || 'No current listings were returned by the live job source.'}</span>
          <button type="button" className="btn btn-outline btn-small" onClick={() => load()}>Refresh feed</button>
        </div>
      )}
      {jobSearchError && <div className="jobs-error" role="alert">{jobSearchError}</div>}
      {searchedLocalJobs !== null && localSearchPage < localSearchPages && (
        <div className="jobs-load-more">
          <button type="button" className="btn btn-outline" onClick={loadMoreLocalJobs} disabled={loadingMoreLocalJobs}>
            {loadingMoreLocalJobs ? 'Loading…' : 'Load more TalentBridge jobs'}
          </button>
        </div>
      )}
    </section>
  );
}
