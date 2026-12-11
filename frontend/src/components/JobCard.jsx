import { BadgeCheck, Bookmark, Briefcase, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';

function formatPostedAt(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return seconds === 0 ? 'Posted just now' : `Posted ${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Posted ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Posted ${hours}h ago`;
  return `Posted ${Math.floor(hours / 24)}d ago`;
}

function formatSalary(job) {
  if (job.salaryText) return `Salary ${job.salaryText}`;
  if (!job.salaryMin && !job.salaryMax) return 'Salary not provided';
  const format = value => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
  const range = job.salaryMin && job.salaryMax
    ? `${format(job.salaryMin)}–${format(job.salaryMax)}`
    : `${format(job.salaryMin || job.salaryMax)}+`;
  return `Salary ${range}${job.currency ? ` ${job.currency}` : ' (currency not provided)'}`;
}

function formatTalentBridgeSalary(job) {
  if (!job.salaryMin && !job.salaryMax) return 'Salary not listed';
  const currency = job.currency || 'USD';
  const format = value => `${currency} ${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value)}`;
  if (job.salaryMin && job.salaryMax) return `Salary ${format(job.salaryMin)}–${format(job.salaryMax)}`;
  return `Salary ${format(job.salaryMin || job.salaryMax)}+`;
}

export default function JobCard({ job, isNew = false, isSaved = false, onToggleSaved }) {
  const postedAt = job.postedAt || job.createdAt;
  const postedLabel = formatPostedAt(postedAt);
  const companyInitial = job.company?.trim()?.[0]?.toUpperCase() || 'J';
  const jobType = job.external && (!job.type || job.type === 'Not specified')
    ? 'Not provided'
    : job.type || 'Not specified';
  const location = job.location?.trim() || (job.external ? 'Not provided' : 'Remote');

  return (
    <article className={`job-card${job.external ? ' job-card-external' : ''}${isNew ? ' job-card-new' : ''}`}>
      <div className="job-card-top">
        <div className="company-avatar">
          <span
            role="img"
            aria-label={`${job.company} logo unavailable; initials shown`}
            title="Company logo not provided by the job source"
            hidden={Boolean(job.companyLogo)}
          >
            {companyInitial}
          </span>
          {job.companyLogo && (
            <img
              src={job.companyLogo}
              alt={`${job.company} logo`}
              loading="lazy"
              onError={event => {
                event.currentTarget.hidden = true;
                event.currentTarget.previousElementSibling.hidden = false;
              }}
            />
          )}
        </div>
        <div className="job-card-badges">
          {isNew && <span className="job-new-badge">NEW</span>}
          <span className="job-type">{jobType}</span>
          {onToggleSaved && (
            <button
              type="button"
              className={`save-job-button${isSaved ? ' saved' : ''}`}
              aria-label={isSaved ? `Remove ${job.title} from saved jobs` : `Save ${job.title}`}
              aria-pressed={isSaved}
              onClick={() => onToggleSaved(job._id)}
            >
              <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
      </div>

      <h3>
        <Link to={`/jobs/${job._id}`}>{job.title}</Link>
      </h3>
      <div className="company-line">
        {job.company}
        {job.verified && <BadgeCheck size={15} className="verified" aria-label="Verified employer" />}
      </div>

      <div className="job-meta">
        <span><MapPin size={14} />{location}</span>
        <span><Briefcase size={14} />{job.workplace || 'Workplace not specified'}</span>
      </div>

      <div className="job-card-facts">
        <span>{job.external ? formatSalary(job) : formatTalentBridgeSalary(job)}</span>
        {postedLabel && <time dateTime={postedAt} title={new Date(postedAt).toLocaleString()}>{postedLabel}</time>}
      </div>

      <p className="job-excerpt">
        {job.description?.trim()?.slice(0, 125)
          || (job.external ? 'Description not provided by the source.' : 'Open the listing to view the full role details.')}
        {job.description?.length > 125 ? '…' : ''}
      </p>

      <div className="job-card-bottom">
        <div className="tag-row">
          {(job.skills || []).slice(0, 3).map(skill => <span className="tag" key={skill}>{skill}</span>)}
          {job.external && <span className="job-source-link">Source: {job.source || 'External source'}</span>}
        </div>
        <div className="job-card-actions">
          <Link className="job-card-action job-card-view" to={`/jobs/${job._id}`}>View Details</Link>
          <Link className="job-card-action job-card-apply" to={`/jobs/${job._id}/apply`}>Apply Now</Link>
        </div>
      </div>
    </article>
  );
}
