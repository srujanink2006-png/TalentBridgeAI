export const skillSignals = [
  ['JavaScript', /\bjavascript\b|\bjs\b/i],
  ['TypeScript', /\btypescript\b/i],
  ['React', /\breact(?:\.js)?\b/i],
  ['Node.js', /\bnode(?:\.js|js)\b/i],
  ['Express', /\bexpress(?:\.js)?\b/i],
  ['Python', /\bpython\b/i],
  ['Java', /\bjava\b/i],
  ['C++', /\bc\+\+(?!\w)/i],
  ['C#', /\bc#(?!\w)/i],
  ['SQL', /\bsql\b/i],
  ['MongoDB', /\bmongodb\b/i],
  ['PostgreSQL', /\bpostgres(?:ql)?\b/i],
  ['AWS', /\baws\b|amazon web services/i],
  ['Azure', /\bazure\b/i],
  ['Docker', /\bdocker\b/i],
  ['Kubernetes', /\bkubernetes\b/i],
  ['Git', /\bgit\b/i],
  ['HTML', /\bhtml5?\b/i],
  ['CSS', /\bcss3?\b/i],
  ['Excel', /\bexcel\b/i],
  ['Power BI', /\bpower\s*bi\b/i],
  ['Tableau', /\btableau\b/i],
  ['Figma', /\bfigma\b/i],
  ['Machine learning', /\bmachine learning\b|\bml\b/i],
  ['Project management', /\bproject management\b/i]
];

function list(items) {
  return items.length ? items.map(item => `- ${item}`).join('\n') : '- No matching text signals found.';
}

export function extractRecognizedSkills(text) {
  const resumeText = typeof text === 'string' ? text : '';
  return skillSignals
    .filter(([, pattern]) => pattern.test(resumeText))
    .map(([skill]) => skill);
}

export function buildResumeReview(resumeText) {
  const text = typeof resumeText === 'string' ? resumeText.slice(0, 30_000) : '';
  const normalized = text.replace(/\s+/g, ' ');
  const skills = extractRecognizedSkills(normalized);
  const sectionSignals = [
    ['Work or experience section', /\b(?:work|professional|employment)\s+experience\b|\bexperience\b/i],
    ['Projects section', /\bprojects?\b/i],
    ['Education section', /\beducation\b|\bacademic\b/i],
    ['Skills section', /\bskills\b|\btechnologies\b|\btechnical proficiencies\b/i],
    ['Summary or profile section', /\bprofessional summary\b|\bprofile\b|\bobjective\b/i]
  ].filter(([, pattern]) => pattern.test(normalized)).map(([label]) => label);
  const quantifiedResults = /\b\d+(?:[,.]\d+)?\s*(?:%|percent|users?|customers?|clients?|projects?|hours?|days?|weeks?|months?|years?)\b/i.test(normalized);

  const suggestions = [];
  if (!/\bprofessional summary\b|\bprofile\b|\bobjective\b/i.test(normalized)) {
    suggestions.push('Consider a short summary tailored to the role you want.');
  }
  if (!/\bskills\b|\btechnologies\b|\btechnical proficiencies\b/i.test(normalized) && !skills.length) {
    suggestions.push('Add a clearly labeled skills section containing only skills you can support with examples.');
  }
  if (!/\bprojects?\b/i.test(normalized)) {
    suggestions.push('If relevant, include a project with its goal, your contribution, tools used, and outcome.');
  }
  if (!quantifiedResults) {
    suggestions.push('Where accurate, describe the scale or outcome of your work; do not invent metrics.');
  }
  suggestions.push('Compare the resume with real job descriptions and move the most relevant evidence near the top.');

  const lowerSkills = skills.join(' ').toLowerCase();
  const roles = [];
  if (/javascript|typescript|react|html|css/.test(lowerSkills)) roles.push('Frontend developer');
  if (/node\.js|express|python|java|c\+\+|c#|sql/.test(lowerSkills)) roles.push('Software or backend developer');
  if (/sql|excel|power bi|tableau|python/.test(lowerSkills)) roles.push('Data analyst');
  if (/figma/.test(lowerSkills)) roles.push('UI/UX designer');
  if (/aws|azure|docker|kubernetes/.test(lowerSkills)) roles.push('Cloud or DevOps associate');

  const wordCount = normalized ? normalized.split(' ').filter(Boolean).length : 0;
  const signals = sectionSignals.length
    ? sectionSignals.join(', ')
    : 'No common resume section headings were detected in the extracted text.';
  const roleSuggestions = roles.length
    ? [...new Set(roles)].join(', ')
    : 'Not enough recognizable skill keywords to suggest a specific role direction.';

  return [
    'BUILT-IN RESUME REVIEW',
    '',
    'Summary',
    `The extracted resume contains about ${wordCount} words and ${skills.length} recognizable skill keywords. This review checks text signals only; it does not assess your suitability for a job.`,
    '',
    'Recognized skill keywords',
    list(skills),
    'Check this list for extraction errors or false matches.',
    '',
    'Resume sections detected',
    list(sectionSignals),
    '',
    'Suggestions',
    list(suggestions),
    '',
    'Role directions to explore',
    `- ${roleSuggestions}`,
    '',
    'Next steps',
    '- Choose one role direction and compare your resume with a few current job descriptions.',
    '- Fill one evidence gap with a truthful project, work example, or learning milestone.',
    '- Re-run the review after updating your resume; only the latest report for your account is retained.',
    '',
    'Method: built-in keyword and section checks, not AI-generated advice. Review the suggestions yourself before making career decisions.'
  ].join('\n');
}
