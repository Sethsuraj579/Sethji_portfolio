export type DepotMode = 'nadia' | 'profile';

export interface UserProfileData {
  fullName: string;
  headline: string;
  location: string;
  phone: string;
  email: string;
  linkedin: string;
  github: string;
  wikimedia: string;
  summary: string;
  education: string;
  skills: string;
  workExperience: string;
  openSource: string;
  projects: string;
  certifications: string;
  depotMode: DepotMode;
}

export interface DepotProgressData {
  openedContainers: string[];
  lastContainerId: string;
}

export const PROFILE_LIMITS = {
  fullName: 120,
  headline: 180,
  location: 180,
  phone: 40,
  email: 160,
  linkedin: 240,
  github: 240,
  wikimedia: 240,
  summary: 1200,
  education: 400,
  skills: 600,
  workExperience: 1200,
  openSource: 1200,
  projects: 1200,
  certifications: 800,
} as const;

export const RESUME_PDF_PATH = '/assets/aistudio/Suraj_Seth_Resume_v3_591b0e21.pdf';

/** Pre-populated from Suraj Seth's uploaded v3 resume PDF. */
export const DEFAULT_PROFILE: UserProfileData = {
  fullName: 'Suraj Seth',
  headline: 'Software Developer & CS Undergraduate',
  location: 'Jaunpur 222001, Uttar Pradesh, India',
  phone: '+91 7388477075',
  email: 'sethsuraj520@gmail.com',
  linkedin: 'www.linkedin.com/in/suraj-seth-a139a324a',
  github: 'github.com/Sethsuraj579',
  wikimedia: 'https://meta.wikimedia.org/wiki/User:Suraj_Seth',
  summary:
    'Passionate Software Developer and Computer Science undergraduate with a robust foundation in Python, full-stack web development, data structures, and artificial intelligence solutions. Experienced in driving open-source backend bug fixes and feature rollouts for international projects like MediaWiki and Rocket.Chat, alongside practical experience in building predictive machine learning models and cloud workflows.',
  education:
    'B.Tech in Computer Science & Engineering — Prasad Institute of Technology, Jaunpur (2023 – 2027) | SGPA: 7.8 / 10.0',
  skills:
    'Python, JavaScript, SQL, HTML, CSS, Django, React, Node.js, FastAPI, REST APIs, Generative AI, RAG Pipelines, Scikit-Learn, Pandas, NumPy, Google ADK, Hyperledger Fabric, Git, GitHub, Docker, Postman, pytest, Linux',
  workExperience:
    'EdiGlobe — Machine Learning Intern (5 Jun 2026 – 5 Aug 2026): COVID-19 Behavior Analysis Project with Python, Pandas, Scikit-Learn, EDA, Matplotlib & Seaborn. | IBM — Cloud Computing Virtual Intern (18 Jul 2025 – 18 Aug 2025): Containerization with Docker, VM setups, and cloud deployment workflows.',
  openSource:
    'Wikimedia Foundation - MediaWiki (13 Jan 2026 – 3 Sep 2026): MediaWiki Core & Extensions Contributor (Scribunto, Meta-Wiki, automatic TOC links, Phabricator & Gerrit). | Rocket.Chat (3 Mar 2026 – 4 Apr 2026): Open Source Contributor (bug fixes, feature updates, PR reviews).',
  projects:
    'AITO — Adaptive Intelligence Transaction Orchestrator (Aug 2026 – Present): Hyperledger Fabric, FastAPI, AI/ML, Django, React. | AI Project Analyzer (2 Jan – 4 Mar 2026): Python, Gemini API, React, Node.js, pytest. | LegalSimplify AI (24 Dec 2025 – 13 Jan 2026): Python, Django, React, AI APIs.',
  certifications:
    'IEEE UPCON 2026 Research Paper Accepted (IIT Kanpur, AITO Paper ID 1520) | Best Contributor Award: WikiClub India | Google Skill Badges: Engineer AI Agents with ADK, App Building with AppSheet | Deloitte Data Analytics & Hack2Skill',
  depotMode: 'profile',
};

export const DEFAULT_PROGRESS: DepotProgressData = {
  openedContainers: [],
  lastContainerId: '',
};

export interface ContainerCardContent {
  id: 'process' | 'work' | 'about' | 'kit' | 'hello' | 'do' | 'archive';
  label: string;
  color: string;
  ink: string;
  size: 'std' | 'hero' | 'cube';
  pos: [number, number, number];
  rot: [number, number, number];
  eyebrow: string;
  titlePrefix: string;
  titleAccent: string;
  body?: string;
  chips?: string[];
  mail?: string;
  resumeUrl?: string;
  menuLabel: string;
}

export const CONTAINER_SPECS: ContainerCardContent[] = [
  {
    id: 'process',
    label: 'OPEN\nSOURCE',
    color: '#F2EBDD',
    ink: '#1F2E5C',
    size: 'std',
    pos: [352, 575, 34],
    rot: [0.22, -0.52, 0.27],
    eyebrow: '04 / OPEN SOURCE',
    titlePrefix: 'Global ',
    titleAccent: 'codebases.',
    body: 'Wikimedia MediaWiki (Scribunto, Meta-Wiki TOC links via Phabricator & Gerrit) and Rocket.Chat contributor.',
    menuLabel: 'Open open-source experience',
  },
  {
    id: 'work',
    label: 'THE\nWORK',
    color: '#1F2E5C',
    ink: '#FFFFFF',
    size: 'hero',
    pos: [676, 620, 0],
    rot: [0.14, 0.06, 0],
    eyebrow: '03 / PROJECTS',
    titlePrefix: 'Selected ',
    titleAccent: 'builds.',
    chips: [
      'AITO · Hyperledger',
      'AI Project Analyzer',
      'LegalSimplify AI',
      'COVID-19 Behavior EDA',
    ],
    menuLabel: 'Open selected projects',
  },
  {
    id: 'about',
    label: 'ABOUT\nME',
    color: '#E0A93B',
    ink: '#FFFFFF',
    size: 'cube',
    pos: [560, 500, -6],
    rot: [0.16, 0.2, 0],
    eyebrow: '01 / HELLO',
    titlePrefix: 'Hi, I’m ',
    titleAccent: 'Suraj.',
    body: 'Software Developer & B.Tech CS undergrad (SGPA 7.8) building Python, React, Hyperledger & AI systems.',
    menuLabel: 'Open about Suraj Seth',
  },
  {
    id: 'kit',
    label: 'TECH\nSTACK',
    color: '#8FC3E6',
    ink: '#FFFFFF',
    size: 'cube',
    pos: [556, 410, -14],
    rot: [0.18, 0.14, 0],
    eyebrow: '05 / TECH STACK',
    titlePrefix: 'My ',
    titleAccent: 'stack.',
    chips: ['Python · Django', 'React · FastAPI', 'GenAI · RAG', 'Hyperledger · Docker'],
    menuLabel: 'Open tech stack',
  },
  {
    id: 'hello',
    label: 'SAY\nHELLO',
    color: '#8FC3E6',
    ink: '#FFFFFF',
    size: 'std',
    pos: [792, 474, -40],
    rot: [0.24, -0.2, -0.4],
    eyebrow: '07 / SAY HELLO',
    titlePrefix: 'Let’s ',
    titleAccent: 'connect.',
    body: 'Jaunpur 222001, UP, India · +91 7388477075 · GitHub: Sethsuraj579.',
    mail: 'sethsuraj520@gmail.com',
    resumeUrl: RESUME_PDF_PATH,
    menuLabel: 'Open contact details',
  },
  {
    id: 'do',
    label: 'WORK\nEXP',
    color: '#1F2E5C',
    ink: '#FFFFFF',
    size: 'std',
    pos: [1000, 592, 28],
    rot: [0.22, -0.4, -0.4],
    eyebrow: '02 / INTERNSHIPS',
    titlePrefix: 'Where I ',
    titleAccent: 'interned.',
    chips: [
      'EdiGlobe · ML Intern',
      'IBM · Cloud Intern',
      'Scikit-Learn & EDA',
      'Docker & Cloud VMs',
    ],
    menuLabel: 'Open work experience',
  },
  {
    id: 'archive',
    label: 'BADGES\n& EDU',
    color: '#E0A93B',
    ink: '#FFFFFF',
    size: 'std',
    pos: [1196, 616, 120],
    rot: [0.2, -0.28, -0.32],
    eyebrow: '06 / CREDENTIALS',
    titlePrefix: 'Awards & ',
    titleAccent: 'degrees.',
    body: 'IEEE UPCON 2026 (IIT Kanpur) · WikiClub India Award · Google ADK & AppSheet · B.Tech CSE.',
    menuLabel: 'Open education, awards and certifications',
  },
];

export const NADIA_PRESET_OVERRIDES: Record<string, Partial<ContainerCardContent>> = {
  about: {
    eyebrow: '01 / HELLO',
    titlePrefix: 'Hi, I’m ',
    titleAccent: 'Nadia.',
    body: 'A product designer shaping calm, useful tools. Every container in the pile holds a piece of my work.',
  },
  do: {
    eyebrow: '02 / WHAT I DO',
    titlePrefix: 'What I ',
    titleAccent: 'do.',
    chips: ['Product design', 'Design systems', 'Prototyping', 'UX research'],
  },
  work: {
    eyebrow: '03 / THE WORK',
    titlePrefix: 'Selected ',
    titleAccent: 'work.',
    chips: ['Banking app', 'Health portal', 'Travel booking', 'Design system'],
  },
  process: {
    eyebrow: '04 / PROCESS',
    titlePrefix: 'How I ',
    titleAccent: 'work.',
    body: 'Listen, sketch, prototype, test, repeat. Small steps, shipped often, measured honestly.',
  },
  kit: {
    eyebrow: '05 / TOOL KIT',
    titlePrefix: 'My ',
    titleAccent: 'kit.',
    chips: ['Sketchbooks', 'Prototypes', 'Design tokens', 'User interviews'],
  },
  archive: {
    eyebrow: '06 / ARCHIVE',
    titlePrefix: 'Old ',
    titleAccent: 'boxes.',
    body: 'Side projects, experiments and small things made for fun since 2016.',
  },
  hello: {
    eyebrow: '07 / SAY HELLO',
    titlePrefix: 'Got an ',
    titleAccent: 'idea?',
    body: 'Send a note, a half-formed idea, or just say hi.',
    mail: 'hello@nadia.studio',
    resumeUrl: undefined,
  },
};

export function buildCardOverridesFromProfile(
  profile: UserProfileData
): Record<string, Partial<ContainerCardContent>> {
  const firstName = profile.fullName.trim().split(/\s+/)[0] || 'Suraj';
  const skillList = profile.skills
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const summaryShort =
    profile.summary.length > 108
      ? `${profile.summary.slice(0, 105).trim()}...`
      : profile.summary;

  const openSourceShort =
    profile.openSource.length > 135
      ? `${profile.openSource.slice(0, 132).trim()}...`
      : profile.openSource;

  const archiveText = [profile.education, profile.certifications]
    .filter(Boolean)
    .join(' · ');
  const archiveShort =
    archiveText.length > 140 ? `${archiveText.slice(0, 137).trim()}...` : archiveText;

  return {
    about: {
      titlePrefix: 'Hi, I’m ',
      titleAccent: `${firstName}.`,
      body: summaryShort || `${profile.headline}`,
    },
    do: {
      titlePrefix: 'Where I ',
      titleAccent: 'interned.',
      chips: [
        'EdiGlobe · ML Intern',
        'IBM · Cloud Intern',
        'Scikit-Learn & EDA',
        'Docker & Cloud VMs',
      ],
    },
    work: {
      titlePrefix: 'Selected ',
      titleAccent: 'builds.',
      chips: [
        'AITO · Hyperledger',
        'AI Project Analyzer',
        'LegalSimplify AI',
        'COVID-19 Behavior EDA',
      ],
    },
    process: {
      titlePrefix: 'Global ',
      titleAccent: 'codebases.',
      body: openSourceShort,
    },
    kit: {
      titlePrefix: 'My ',
      titleAccent: 'stack.',
      chips:
        skillList.length >= 4
          ? [
              `${skillList[0]} · ${skillList[5] || skillList[1]}`,
              `${skillList[6] || skillList[1]} · ${skillList[8] || 'FastAPI'}`,
              `${skillList[10] || 'GenAI'} · ${skillList[11] || 'RAG'}`,
              `${skillList[16] || 'Hyperledger'} · ${skillList[19] || 'Docker'}`,
            ]
          : ['Python · Django', 'React · FastAPI', 'GenAI · RAG', 'Hyperledger · Docker'],
    },
    archive: {
      titlePrefix: 'Awards & ',
      titleAccent: 'degrees.',
      body: archiveShort,
    },
    hello: {
      titlePrefix: 'Let’s ',
      titleAccent: 'connect.',
      body: [profile.location, profile.phone, profile.github].filter(Boolean).join(' · '),
      mail: profile.email || 'sethsuraj520@gmail.com',
      resumeUrl: RESUME_PDF_PATH,
    },
  };
}
