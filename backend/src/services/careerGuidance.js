const careerTracks = [
  {
    pattern: /software|developer|engineer|frontend|front-end|backend|back-end|devops|qa|test automation/i,
    focus: 'Demonstrate practical engineering ability, sound fundamentals, and clear trade-off decisions.',
    project: 'Build or improve a small working feature, include tests and a clear README, and be ready to explain your design choices.',
    roleQuestion: 'How would you investigate and fix a difficult bug in a system you did not build?',
    roleTip: 'Explain how you reproduce the issue, narrow down its cause, test a fix, and communicate trade-offs.'
  },
  {
    pattern: /data|analyst|analytics|scientist|business intelligence|bi developer/i,
    focus: 'Show that you can turn reliable data into a clear answer to a real business question.',
    project: 'Create a small analysis or dashboard from a documented dataset, explain your assumptions, and state what the data cannot prove.',
    roleQuestion: 'How would you check whether a dataset is reliable before using it to answer a business question?',
    roleTip: 'Cover data quality checks, missing values, definitions, potential bias, and how you would communicate uncertainty.'
  },
  {
    pattern: /design|designer|ux|ui|user experience|user interface|visual/i,
    focus: 'Make your decision process visible, from user needs through iteration and accessibility.',
    project: 'Write a concise case study showing the user problem, alternatives considered, feedback received, and the changes you made.',
    roleQuestion: 'How would you improve a user flow when research feedback and business constraints conflict?',
    roleTip: 'Describe how you would clarify the user need, compare options, test a small change, and explain the trade-offs.'
  },
  {
    pattern: /product|product manager|product owner/i,
    focus: 'Demonstrate customer understanding, prioritization, and measurable product decisions.',
    project: 'Prepare a short product brief with a user problem, evidence, options, success measure, and risks.',
    roleQuestion: 'How would you prioritize two product requests when both have strong stakeholders?',
    roleTip: 'Explain the evidence, user impact, effort, risks, and outcome measure you would use rather than relying on opinion alone.'
  },
  {
    pattern: /sales|account executive|business development|marketing|growth|customer success|support/i,
    focus: 'Show clear communication, customer discovery, and thoughtful follow-through.',
    project: 'Prepare a short case study of a customer problem, how you clarified it, and how you measured a useful outcome.',
    roleQuestion: 'How do you respond when a customer says a proposed solution does not meet their needs?',
    roleTip: 'Show active listening, clarifying questions, honest options, and a specific follow-up.'
  }
];

const defaultTrack = {
  focus: 'Build relevant evidence, close the most important skill gaps, and communicate your strengths clearly.',
  project: 'Complete a small, role-relevant piece of work that demonstrates how you approach a real problem.',
  roleQuestion: 'Tell me about a challenging problem relevant to this role and how you approached it.',
  roleTip: 'Use a specific example, explain your decisions, and share what you learned.'
};

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function trackFor(value) {
  return careerTracks.find(track => track.pattern.test(value)) || defaultTrack;
}

export function buildCareerAdvice({ goal, context = '', skills = [] }) {
  const cleanGoal = cleanText(goal, 240) || 'Find a suitable next role';
  const cleanContext = cleanText(context, 1000).toLowerCase();
  const listedSkills = (Array.isArray(skills) ? skills : [])
    .filter(skill => typeof skill === 'string')
    .map(skill => skill.trim())
    .filter(Boolean)
    .slice(0, 12);
  const track = trackFor(`${cleanGoal} ${cleanContext}`);
  const startingOut = /beginner|entry.level|first role|new to|starting out/i.test(`${cleanGoal} ${cleanContext}`);
  const limitedTime = /limited time|part.time|weekends only|few hours/i.test(cleanContext);
  const weeklyPace = limitedTime
    ? 'Keep this manageable: choose three focused sessions each week and protect time for rest.'
    : 'Aim for four focused sessions each week: two for learning or project work, one for applications, and one for interview practice.';

  return [
    `Structured plan for: ${cleanGoal}`,
    '',
    `Focus: ${track.focus}`,
    `Skills listed in your profile: ${listedSkills.length ? listedSkills.join(', ') : 'None yet. Add relevant skills to your profile to make this plan more specific.'}`,
    '',
    'Next steps',
    `1. Review a few current job descriptions for this goal and note the requirements that appear repeatedly.`,
    `2. ${track.project}`,
    `3. ${startingOut ? 'Choose one priority skill to learn first; avoid trying to study everything at once.' : 'Compare your listed skills with those requirements and choose one high-priority gap to work on.'}`,
    '4. Prepare two short examples of your work, decisions, or learning that you can discuss in an interview.',
    '',
    'A simple 4-week start',
    'Week 1: Clarify the role you want and identify its most repeated requirements.',
    'Week 2: Work on one focused learning goal and make visible progress on your project or case study.',
    'Week 3: Finish a shareable draft, ask someone for feedback, and make one improvement.',
    'Week 4: Practice explaining your work and tailor a small number of applications to real openings.',
    '',
    weeklyPace,
    'This built-in plan is rule-based guidance, not an AI-generated assessment or a promise of employment. Adjust it to your circumstances.'
  ].join('\n');
}

export function buildInterviewPractice(role, level = 'Entry level') {
  const cleanRole = cleanText(role, 120) || 'your target role';
  const cleanLevel = cleanText(level, 60) || 'Entry level';
  const track = trackFor(cleanRole);
  const prompts = [
    ['What interests you about the ' + cleanRole + ' role, and what would you bring to it?', 'Connect your motivation to the role and support your strengths with a specific example.'],
    ['Walk me through a project or task that is relevant to this role.', 'Describe the goal, your contribution, the decisions you made, and the result or learning.'],
    [track.roleQuestion, track.roleTip],
    ['Tell me about a time you received feedback and changed your approach.', 'Show how you listened, acted on useful feedback, and checked whether the change helped.'],
    ['How do you organize your work when priorities or deadlines change?', 'Explain how you clarify urgency, communicate trade-offs, and keep people updated.'],
    ['Describe a time you worked with someone who had a different perspective.', 'Focus on how you understood their view and reached a constructive next step.'],
    ['What is one skill you are currently developing for this role?', 'Name a concrete learning goal and how you are practicing it.'],
    ['What would you like to ask the interviewer about the role or team?', 'Ask a specific question about expectations, collaboration, or how success is evaluated.']
  ];

  return [
    `Built-in interview practice for ${cleanRole} (${cleanLevel})`,
    '',
    ...prompts.map(([question, tip], index) => `${index + 1}. ${question}\n   Strong answer: ${tip}`),
    '',
    'Practice note: use truthful examples from your own experience. These prompts are a structured practice aid, not AI-generated or an assessment.'
  ].join('\n\n');
}
