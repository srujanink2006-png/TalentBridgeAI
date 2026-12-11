import { extractRecognizedSkills } from './resumeReview.js';

const sectionDefinitions = [
  { key: 'summary', label: 'Summary', pattern: /^(?:(?:professional\s+)?summary|profile|objective)\s*:?\s*$/i },
  { key: 'workExperience', label: 'Work experience', pattern: /^(?:(?:(?:work|professional)\s+)?experience|employment(?:\s+history)?|work\s+history)\s*:?\s*$/i },
  { key: 'education', label: 'Education', pattern: /^(?:education|academic\s+background|qualifications)\s*:?\s*$/i },
  { key: 'technicalSkills', label: 'Skills', pattern: /^(?:(?:technical\s+)?skills|technologies|technical\s+proficiencies)\s*:?\s*$/i },
  { key: 'softSkills', label: 'Soft skills', pattern: /^soft\s+skills\s*:?\s*$/i },
  { key: 'projects', label: 'Projects', pattern: /^(?:selected\s+)?projects?\s*:?\s*$/i },
  { key: 'certifications', label: 'Certifications', pattern: /^(?:certifications?|licenses?)\s*:?\s*$/i },
  { key: 'achievements', label: 'Achievements', pattern: /^(?:achievements?|awards?|accomplishments?)\s*:?\s*$/i }
];

const softSkillSignals = [
  'communication', 'leadership', 'collaboration', 'teamwork', 'problem solving',
  'critical thinking', 'adaptability', 'time management', 'mentoring',
  'stakeholder management', 'attention to detail', 'creativity', 'organization'
];

const educationSignals = [
  'phd', 'doctorate', 'master', 'mba', 'bachelor', 'undergraduate',
  'associate degree', 'diploma'
];

const stopWords = new Set([
  'about', 'across', 'after', 'along', 'also', 'among', 'and', 'are', 'been',
  'before', 'between', 'both', 'could', 'from', 'have', 'into', 'more', 'most',
  'other', 'over', 'should', 'some', 'such', 'than', 'that', 'their', 'them',
  'then', 'there', 'these', 'they', 'this', 'those', 'through', 'under', 'upon',
  'very', 'were', 'what', 'when', 'where', 'which', 'while', 'with', 'within',
  'work', 'working', 'years', 'your', 'will', 'using', 'used', 'including'
]);

function hasTerm(text, term) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i').test(text);
}

function cleanLines(lines) {
  return lines
    .map(line => line.replace(/^\s*[-*•▪]\s*/, '').trim())
    .filter(Boolean);
}

function extractSections(lines) {
  const headings = lines.map(line => {
    const heading = sectionDefinitions.find(section => section.pattern.test(line.trim()));
    return heading ? heading.key : null;
  });
  const sections = Object.fromEntries(sectionDefinitions.map(section => [section.key, []]));

  for (const section of sectionDefinitions) {
    const start = headings.indexOf(section.key);
    if (start < 0) continue;
    const content = [];
    for (let index = start + 1; index < lines.length && !headings[index]; index += 1) {
      content.push(lines[index]);
    }
    sections[section.key] = cleanLines(content).slice(0, 40);
  }
  return sections;
}

function extractKeywords(text, recognizedSkills) {
  const counts = new Map();
  for (const word of text.match(/[A-Za-z][A-Za-z+#.-]{3,}/g) || []) {
    const normalized = word.toLowerCase().replace(/[.-]+$/g, '');
    if (stopWords.has(normalized) || recognizedSkills.some(skill => skill.toLowerCase() === normalized)) continue;
    counts.set(normalized, (counts.get(normalized) || 0) + 1);
  }
  const frequent = [...counts.entries()]
    .filter(([, count]) => count > 1)
    .sort((left, right) => right[1] - left[1])
    .slice(0, 12)
    .map(([word]) => word);
  return [...new Set([...recognizedSkills, ...frequent])].slice(0, 20);
}

function suggestedImprovements(sections, facts, text) {
  const suggestions = [];
  if (!facts.fullName) suggestions.push('Make your name easy to identify near the top of the resume.');
  if (!facts.email) suggestions.push('Include a clearly labeled email address in your contact details.');
  if (!sections.summary.length) suggestions.push('Consider adding a brief, factual summary tailored to the roles you want.');
  if (!sections.workExperience.length) suggestions.push('Add a clearly labeled work experience section if you have relevant experience.');
  if (!sections.education.length) suggestions.push('Add an education section if it is relevant to your target roles.');
  if (!sections.projects.length) suggestions.push('If relevant, include projects with your contribution, tools, and verifiable outcomes.');
  if (!/\b\d+(?:[,.]\d+)?\s*(?:%|percent|users?|customers?|clients?|projects?|hours?|days?|weeks?|months?|years?)\b/i.test(text)) {
    suggestions.push('Where accurate, describe the scale or outcome of your work; do not invent metrics.');
  }
  suggestions.push('Compare the resume with real job descriptions and use relevant keywords only when supported by your experience.');
  return suggestions;
}

function safeSuggestionList(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .filter(item => typeof item === 'string')
    .map(item => item.trim().slice(0, 400))
    .filter(Boolean))].slice(0, 8);
}

function groundedSuggestionList(value, resumeText) {
  const resumeSkills = new Set(extractRecognizedSkills(resumeText).map(skill => skill.toLowerCase()));
  const credentialSignals = [
    'PMP', 'CPA', 'CFA', 'MBA', 'PhD', 'CISSP', 'CCNA', 'CompTIA',
    'AWS Certified', 'Azure Certified', 'Certified Kubernetes'
  ];
  return safeSuggestionList(value).filter(suggestion => {
    const suggestedSkills = extractRecognizedSkills(suggestion);
    if (suggestedSkills.some(skill => !resumeSkills.has(skill.toLowerCase()))) return false;
    return credentialSignals
      .filter(credential => hasTerm(suggestion, credential))
      .every(credential => hasTerm(resumeText, credential));
  });
}

export function extractResumeFacts(resumeText) {
  const text = typeof resumeText === 'string' ? resumeText.slice(0, 30_000) : '';
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  const sections = extractSections(lines);
  const labeledName = text.match(/(?:^|\n)\s*(?:full\s+name|name)\s*:\s*([^\r\n]+)/i)?.[1]?.trim();
  const firstLineName = lines.find(line =>
    line.length <= 60
    && /^[A-Za-z][A-Za-z.'’-]+(?:\s+[A-Za-z][A-Za-z.'’-]+){1,3}$/.test(line)
  );
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || '';
  const labeledPhone = text.match(/(?:phone|mobile|tel(?:ephone)?)\s*[:|]?\s*([+\d][\d\s().-]{6,}\d)/i)?.[1];
  const phoneCandidate = (text.match(/[+]?\d[\d\s().-]{7,}\d/g) || [])
    .find(value => value.replace(/\D/g, '').length >= 10 && value.replace(/\D/g, '').length <= 15);
  const location = text.match(/(?:^|\n)\s*(?:location|based\s+in|address)\s*:\s*([^\r\n]+)/i)?.[1]?.trim() || '';
  const technicalSkills = extractRecognizedSkills(text);
  const softSkills = softSkillSignals.filter(skill => hasTerm(text, skill));
  const profileSummary = sections.summary.join(' ').slice(0, 1600);
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const detectedSections = sectionDefinitions
    .filter(section => sections[section.key].length)
    .map(section => section.label);

  const facts = {
    fullName: labeledName || firstLineName || '',
    email,
    phone: labeledPhone?.trim() || phoneCandidate || '',
    location,
    education: sections.education,
    workExperience: sections.workExperience,
    technicalSkills,
    softSkills,
    projects: sections.projects,
    certifications: sections.certifications,
    achievements: sections.achievements,
    keywords: extractKeywords(text, technicalSkills),
    detectedSections,
    summary: profileSummary || `The extracted resume contains about ${wordCount} words. ${detectedSections.length ? `Detected sections: ${detectedSections.join(', ')}.` : 'No common resume section headings were detected.'}`,
    strengths: [
      ...(technicalSkills.length ? [`${technicalSkills.length} recognizable technical skill keyword${technicalSkills.length === 1 ? '' : 's'} appear in the resume.`] : []),
      ...(sections.workExperience.length ? ['A work experience section was detected.'] : []),
      ...(sections.projects.length ? ['A projects section was detected.'] : []),
      ...(sections.achievements.length ? ['An achievements section was detected.'] : [])
    ],
    weakAreas: sectionDefinitions
      .filter(section => !sections[section.key].length && ['workExperience', 'education', 'technicalSkills', 'projects'].includes(section.key))
      .map(section => `No clearly labeled ${section.label.toLowerCase()} section was detected in the extracted text.`)
  };
  facts.suggestions = suggestedImprovements(sections, facts, text);
  return facts;
}

export function buildResumeReport(resumeText, aiSuggestions = {}) {
  const facts = extractResumeFacts(resumeText);
  const aiImprovements = groundedSuggestionList(aiSuggestions.improvementSuggestions, resumeText);
  const aiKeywords = groundedSuggestionList(aiSuggestions.keywordSuggestions, resumeText);
  const aiFormatting = groundedSuggestionList(aiSuggestions.formattingSuggestions, resumeText);
  return {
    ...facts,
    suggestions: [...new Set([...facts.suggestions, ...aiImprovements])].slice(0, 12),
    keywordSuggestions: aiKeywords.length
      ? aiKeywords
      : ['Use relevant terms from target job descriptions only when your resume contains supporting evidence.'],
    formattingSuggestions: aiFormatting.length
      ? aiFormatting
      : [
          'Use consistent section headings and date formats.',
          'Keep bullet points concise and make the document easy to scan.'
        ]
  };
}

function extractKeywordsForJob(text) {
  const words = text.match(/[A-Za-z][A-Za-z+#.-]{3,}/g) || [];
  return [...new Set(words
    .map(word => word.toLowerCase().replace(/[.-]+$/g, ''))
    .filter(word => !stopWords.has(word)))].slice(0, 120);
}

function yearsMentioned(text) {
  return [...text.matchAll(/\b(\d{1,2})(?:\s*(?:-|to)\s*\d{1,2})?\s*\+?\s*(?:years?|yrs?)\b/gi)]
    .map(match => Number(match[1]))
    .filter(Number.isFinite);
}

function educationCompatibility(candidateText, jobText) {
  const requirements = educationSignals.filter(signal => hasTerm(jobText, signal));
  if (!requirements.length) {
    return { points: 0, maxPoints: 0, label: 'No education requirement detected in the listing' };
  }
  const matched = requirements.filter(signal => hasTerm(candidateText, signal));
  return matched.length
    ? { points: 10, maxPoints: 10, label: `Resume text mentions: ${matched.join(', ')}` }
    : { points: 0, maxPoints: 10, label: 'No matching education evidence detected in the resume' };
}

function experienceCompatibility(candidateText, jobText, experienceLevel) {
  const requiredYears = yearsMentioned(jobText);
  const candidateYears = yearsMentioned(candidateText);
  if (!requiredYears.length) {
    const level = experienceLevel && !['not provided', 'not specified'].includes(experienceLevel.toLowerCase())
      ? ` The listing labels this role ${experienceLevel}.`
      : '';
    return { points: 0, maxPoints: 0, label: `No numeric experience requirement detected.${level}` };
  }
  const required = Math.max(...requiredYears);
  if (!candidateYears.length) {
    return { points: 0, maxPoints: 10, label: `${required}+ years requested; years are not explicit in the resume` };
  }
  const candidate = Math.max(...candidateYears);
  return candidate >= required
    ? { points: 10, maxPoints: 10, label: `Resume text states about ${candidate} years against ${required}+ requested` }
    : { points: 0, maxPoints: 10, label: `Resume text states about ${candidate} years against ${required}+ requested` };
}

function locationCompatibility(candidateLocation, jobLocation, workplace) {
  const candidate = typeof candidateLocation === 'string' ? candidateLocation.trim().toLowerCase() : '';
  const target = typeof jobLocation === 'string' ? jobLocation.trim().toLowerCase() : '';
  if (workplace === 'Remote' || /\bremote\b/.test(target)) {
    return { points: 0, maxPoints: 0, label: 'Remote role; location is not scored' };
  }
  if (!target || target === 'not provided') {
    return { points: 0, maxPoints: 0, label: 'No specific job location was provided' };
  }
  if (!candidate) {
    return { points: 0, maxPoints: 5, label: 'Candidate location not detected in the resume' };
  }
  const normalizedCandidate = candidate.replace(/[^a-z0-9]+/g, ' ').trim();
  const normalizedTarget = target.replace(/[^a-z0-9]+/g, ' ').trim();
  const matches = normalizedCandidate === normalizedTarget
    || normalizedCandidate.includes(normalizedTarget)
    || normalizedTarget.includes(normalizedCandidate);
  return matches
    ? { points: 5, maxPoints: 5, label: `Resume location text overlaps the listed location (${jobLocation})` }
    : { points: 0, maxPoints: 5, label: `Resume location differs from the listed location (${jobLocation})` };
}

function matchCategory(score) {
  if (score >= 75) return 'Strong Match';
  if (score >= 55) return 'Good Match';
  if (score >= 35) return 'Partial Match';
  return 'Low Match';
}

export function matchResumeToJobs(report, resumeText, jobs) {
  const candidateText = String(resumeText || '').toLowerCase();
  const scoreWeights = {
    requiredSkills: 40,
    preferredSkills: 10,
    jobTextKeywords: 25,
    education: 10,
    experience: 10,
    location: 5
  };
  const formula = 'Percentage = earned weighted points / available weighted points × 100. Weights: required or job-listed skills 40, preferred skills 10, job-text keywords 25, education 10, numeric experience 10, location 5. Criteria not stated in a listing are excluded; missing resume evidence for a stated criterion earns no points.';

  return jobs.map(job => {
    const explicitlyRequiredSkills = Array.isArray(job.requiredSkills)
      ? job.requiredSkills.filter(skill => typeof skill === 'string' && skill.trim())
      : [];
    const listedSkills = Array.isArray(job.skills)
      ? job.skills.filter(skill => typeof skill === 'string' && skill.trim())
      : [];
    const requirementText = Array.isArray(job.requirements) ? job.requirements.join(' ') : '';
    const skillsInRequirements = extractRecognizedSkills(requirementText);
    const requiredSkills = [...new Set([
      ...(explicitlyRequiredSkills.length ? explicitlyRequiredSkills : listedSkills),
      ...skillsInRequirements
    ])];
    const preferredSkills = Array.isArray(job.preferredSkills)
      ? [...new Set(job.preferredSkills.filter(skill => typeof skill === 'string' && skill.trim()))]
      : [];
    const jobText = [
      job.title,
      job.description,
      requirementText,
      job.responsibilities?.join(' '),
      requiredSkills.join(' '),
      preferredSkills.join(' '),
      job.experienceLevel
    ].filter(Boolean).join(' ').toLowerCase();
    const matchingRequiredSkills = requiredSkills.filter(skill => hasTerm(candidateText, skill));
    const missingRequiredSkills = requiredSkills.filter(skill => !hasTerm(candidateText, skill));
    const matchingPreferredSkills = preferredSkills.filter(skill => hasTerm(candidateText, skill));
    const missingPreferredSkills = preferredSkills.filter(skill => !hasTerm(candidateText, skill));
    const keywords = extractKeywordsForJob([
      job.title,
      job.description,
      requirementText,
      job.responsibilities?.join(' ')
    ].filter(Boolean).join(' ')).slice(0, 25);
    const matchingKeywords = keywords.filter(keyword => hasTerm(candidateText, keyword));
    const education = educationCompatibility(candidateText, jobText);
    const experience = experienceCompatibility(candidateText, jobText, job.experienceLevel);
    const location = locationCompatibility(report.location, job.location, job.workplace);
    const components = [];
    let availablePoints = 0;
    let earnedPoints = 0;
    const addSkillComponent = (label, matches, skills, weight) => {
      if (!skills.length) {
        components.push({ label, points: 0, maxPoints: 0, evidence: 'Not provided in the listing; excluded from estimate' });
        return;
      }
      const points = weight * (matches.length / skills.length);
      availablePoints += weight;
      earnedPoints += points;
      components.push({ label, points: Number(points.toFixed(1)), maxPoints: weight, evidence: `${matches.length} of ${skills.length}` });
    };
    const addTextComponent = (label, points, maxPoints, evidence) => {
      if (!maxPoints) {
        components.push({ label, points: 0, maxPoints: 0, evidence });
        return;
      }
      availablePoints += maxPoints;
      earnedPoints += points;
      components.push({ label, points, maxPoints, evidence });
    };

    addSkillComponent(
      explicitlyRequiredSkills.length || skillsInRequirements.length ? 'Required skills' : 'Skills listed in job',
      matchingRequiredSkills,
      requiredSkills,
      scoreWeights.requiredSkills
    );
    addSkillComponent('Preferred skills', matchingPreferredSkills, preferredSkills, scoreWeights.preferredSkills);
    addTextComponent(
      'Job-text keyword overlap',
      keywords.length ? scoreWeights.jobTextKeywords * (matchingKeywords.length / keywords.length) : 0,
      keywords.length ? scoreWeights.jobTextKeywords : 0,
      keywords.length ? `${matchingKeywords.length} of ${keywords.length} terms found` : 'No usable job-description terms; excluded from estimate'
    );
    addTextComponent('Education', education.points, education.maxPoints, education.label);
    addTextComponent('Experience', experience.points, experience.maxPoints, experience.label);
    addTextComponent('Location', location.points, location.maxPoints, location.label);

    const matchPercentage = availablePoints
      ? Math.round((earnedPoints / availablePoints) * 100)
      : 0;
    const matchingSkills = [...new Set([...matchingRequiredSkills, ...matchingPreferredSkills])];
    const missingSkills = [...new Set([...missingRequiredSkills, ...missingPreferredSkills])];
    const matchingEvidence = [
      ...(matchingRequiredSkills.length ? [`required/listed skills: ${matchingRequiredSkills.slice(0, 6).join(', ')}`] : []),
      ...(matchingPreferredSkills.length ? [`preferred skills: ${matchingPreferredSkills.slice(0, 6).join(', ')}`] : []),
      ...(matchingKeywords.length ? [`job-text terms: ${matchingKeywords.slice(0, 6).join(', ')}`] : [])
    ];
    const whyMatch = matchingEvidence.length
      ? `Resume text overlaps with ${matchingEvidence.join('; ')}.`
      : matchingKeywords.length
        ? `Your resume shares these terms with the job description: ${matchingKeywords.slice(0, 6).join(', ')}.`
        : 'No direct skill or keyword overlap was detected in the available resume and job text.';

    return {
      jobId: String(job._id),
      title: job.title,
      company: job.company,
      location: job.location || 'Not provided',
      type: job.type || 'Not provided',
      experienceLevel: job.experienceLevel || 'Not provided',
      source: job.external ? job.source : '',
      matchPercentage,
      category: matchCategory(matchPercentage),
      scoreBreakdown: {
        formula,
        earnedPoints: Number(earnedPoints.toFixed(1)),
        availablePoints,
        coveragePercent: Math.round(availablePoints),
        components
      },
      requiredSkillsLabel: explicitlyRequiredSkills.length || skillsInRequirements.length
        ? 'Required skills'
        : 'Skills listed in job',
      requiredSkills,
      preferredSkills,
      matchingRequiredSkills,
      missingRequiredSkills,
      matchingPreferredSkills,
      missingPreferredSkills,
      matchingSkills,
      missingSkills,
      educationCompatibility: education.label,
      experienceCompatibility: experience.label,
      locationCompatibility: location.label,
      whyMatch,
      skillsToImprove: missingSkills.slice(0, 8),
      requirements: Array.isArray(job.requirements) ? job.requirements : [],
      responsibilities: Array.isArray(job.responsibilities) ? job.responsibilities : [],
      description: job.description || '',
      salaryText: job.salaryText || '',
      salaryMin: job.salaryMin || 0,
      salaryMax: job.salaryMax || 0,
      currency: job.currency || ''
    };
  }).sort((left, right) => right.matchPercentage - left.matchPercentage);
}
