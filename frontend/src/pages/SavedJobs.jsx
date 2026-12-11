import { useEffect, useState } from 'react';
import { Bookmark, Briefcase } from 'lucide-react';
import api from '../api';
import JobCard from '../components/JobCard';

export default function SavedJobs() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/jobs/saved')
      .then(response => setJobs(response.data.jobs))
      .catch(requestError => setError(requestError.response?.data?.message || 'Could not load saved jobs.'))
      .finally(() => setLoading(false));
  }, []);

  async function removeSavedJob(jobId) {
    try {
      await api.delete(`/jobs/${jobId}/save`);
      setJobs(current => current.filter(job => job._id !== jobId));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not remove this saved job.');
    }
  }

  return (
    <section className="page-wrap saved-jobs-page">
      <div className="page-heading">
        <div className="eyebrow dark">YOUR SHORTLIST</div>
        <h1>Saved <em>opportunities.</em></h1>
        <p>Keep interesting roles close while you decide what’s next.</p>
      </div>
      {error && <div className="alert" role="alert">{error}</div>}
      {loading ? <div className="loading">Loading saved jobs…</div> : jobs.length ? (
        <div className="job-grid">
          {jobs.map(job => <JobCard key={job._id} job={job} isSaved onToggleSaved={removeSavedJob} />)}
        </div>
      ) : (
        <div className="panel empty-state">
          {jobs.length === 0 && !error ? <Bookmark /> : <Briefcase />}
          <b>No saved jobs yet</b>
          <span>Use the bookmark on a job card to save an opportunity here.</span>
        </div>
      )}
    </section>
  );
}
