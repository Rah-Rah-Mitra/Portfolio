import { CompetencyCluster, EventHighlight, ExperienceRecord, FieldNote, FieldNoteLink, PortfolioData, ProjectHighlight, ResumeProfile } from './types';
import * as assets from './assets';
import { certificationById, certificationDateLabel } from './lib/certifications';
import { resumeAssetUrl, SITE_CONFIG } from './siteConfig';

/**
 * Data for the "Systems Architect & AI Engineer" profile (Light Theme).
 */
export const softwareEngineerData: PortfolioData = {
  name: "Rahul Mitra",
  tagline: "Optimisation & AI Systems Engineer · ISE × CS × Mathematics",
  bio: "NUS Industrial and Systems Engineering student (Second Major CS, Minor Math). I build intelligent systems at the intersection of agentic AI, high-performance computing, and open-source engineering, from fine-tuned 109M-parameter transformer models to async Python libraries with global PyPI adoption.",
  profileImageUrl: assets.SE_PROFILE_IMAGE,
  contactEmail: SITE_CONFIG.email,
  linkedinUrl: SITE_CONFIG.social.linkedin,
  githubUrl: SITE_CONFIG.social.github,
  instagramUrl: SITE_CONFIG.social.instagram,
  achievements: [
    {
      id: 10,
      title: "Letter of Commendation: Abbott Nutrition",
      description: "Lester Eng, Director of Industrial Engineering and Analytics Services at Abbott Nutrition, supervised me from my January 2026 internship through the contract it became. His letter commends the plant simulation model I drove end to end, my part in stabilising and deploying the Dryer Control Simulator, the changeover-sequencing upgrade that made every sequencing decision in the full test run provably optimal, and the practical AI methods I shared with regional teams in Asia and Europe, and he recommends me for future professional opportunities.",
      date: "2026 Dec",
      category: "Professional Recommendation",
      tags: ["Abbott", "Recommendation", "Operations Research", "Simulation", "Applied AI"],
      proofUrl: '/certificates/abbott-letter-of-commendation-2026-redacted.pdf',
      proofLabel: 'Read letter (signature redacted)',
      letterId: 'abbott-commendation',
    },
    {
      id: 9,
      title: "Top Score: BlendED x Amazon Robotics Computer Vision Project",
      description: "Scored 100/100 in BlendED's Demonstrated Capability Report for the Amazon Robotics computer vision project (Image Enhancement track), at its highest tier, System-Level Insight. Project lead Dan Shao, VP of Computer Vision, Machine Learning and AI at Zelig, credited me with leading much of the team's research into state-of-the-art super-resolution methods, named me one of the project's biggest contributors and recommended me highly.",
      date: "2026 Nov",
      category: "Research Recognition",
      tags: ["Computer Vision", "Super-Resolution", "Amazon Robotics", "Recommendation", "System-Level Insight"],
      proofUrl: '/certificates/blended-amazon-robotics-recommendation-2026-redacted.pdf',
      proofLabel: 'Read evaluation and letter (signatures redacted)',
      letterId: 'blended-amazon-robotics',
    },
    {
      id: 8,
      title: "Finalist: Singapore Defence Tech Hackathon 2026 (Swarmline)",
      description: "I led our five-person team to the finals from 1,300+ applicants with Swarmline, decentralised coordination software for interceptor drones, and we presented it to Singapore's Chief Defence Scientist. I directed the team's architecture of the swarm coordination, implemented the deterministic Unreal Engine 5.8 C++ simulation with Claude Code, and built the jammed-link comparison: with the ground link jammed in a simulated search task, 30 drones confirmed all 8 walking targets in every run, where an operator-in-the-loop baseline confirmed 2.1 on average.",
      date: "2026 Sep",
      category: "Drone Swarms & Defence Tech",
      tags: ["Finalist", "Defence Tech", "Swarm Robotics", "C++", "Unreal Engine 5.8", "Claude Code"],
      proofUrl: "https://lnkd.in/g9SNkSVS",
      proofLabel: "View the project demo",
    },
    {
      id: 7,
      title: "Top Student: 3D Computer Vision @ NUS School of Computing",
      description: "Awarded the NUS School of Computing Certificate of Outstanding Performance in 3D Computer Vision (CS4277), placed as the top student in a class of 24 for AY2025/26 Semester 2. The course covers projective geometry, camera models, fundamental and essential matrices, absolute pose estimation, three-view geometry, structure-from-motion with bundle adjustment, two-view and multi-view stereo, and generalized cameras.",
      date: "2026 Jul",
      imageUrl: assets.SE_ACHIEVEMENT_3DCV,
      category: "Academic Distinction",
      tags: ["3D Vision", "Multi-View Geometry", "Structure-from-Motion", "Bundle Adjustment", "NUS", "Top Student"],
      proofUrl: '/certificates/nus-3d-computer-vision-outstanding-performance-2026.pdf',
      proofLabel: 'View NUS certificate',
    },
    {
      id: 6,
      title: "AsyncDDGS: Open-Source PyPI Library",
      description: "Engineered and maintain AsyncDDGS, an asyncio-first, aiohttp-based DuckDuckGo search client on PyPI. Achieves sub-100ms query responses via Python's event loop, bypassing the GIL bottleneck. Actively referenced in starred AI projects (SearchGPT, Auto-Photoshop-StableDiffusion-Plugin) and Discord bot frameworks. Maintained with pytest CI/CD via GitHub Actions.",
      date: "2024 – Present",
      category: "Open-Source Engineering",
      tags: ["Python", "asyncio", "aiohttp", "PyPI", "Open-Source", "CI/CD"]
    },
    {
      id: 5,
      title: "Maritime Hackathon 2025: Team Lead & Model Trainer",
      description: "Led a multidisciplinary team at Maritime Hackathon 2025 to build a predictive system for maritime deficiency severity forecasting. Fine-tuned a 109-million parameter BERT model integrated with Deep Neural Networks (DNN) on the ASPIRE 2A supercomputer. Executed complex data engineering on maritime inspection logs, hyperparameter optimisation, and gradient clipping to prevent catastrophic forgetting.",
      date: "2025",
      imageUrl: assets.SE_ACHIEVEMENT_MARITIME,
      category: "AI & NLP",
      tags: ["BERT", "DNN", "NLP", "HPC", "ASPIRE 2A", "Fine-Tuning", "Hackathon"]
    },
    {
      id: 4,
      title: "SmartExam @ GovTech x NTUPC Hackathon 2025",
      description: "Built 'SmartExam', an advanced multi-agent autonomous system for generating customized exams from various sources. Developed for the GovTech x NTUPC Product Hackathon, featuring a sophisticated RAG pipeline to automate the entire exam creation lifecycle. Explore the repository at github.com/Rah-Rah-Mitra/SmartExam.",
      date: "2025",
      imageUrl: assets.SE_ACHIEVEMENT_SMARTEXAM,
      category: "AI & Full-Stack Development",
      tags: ["AI Agents", "RAG", "System Design", "Hackathon", "Next.js"]
    },
    {
      id: 3,
      title: "EthosLens @ LifeHack 2025",
      description: "Backend developer for 'EthosLens' at LifeHack 2025, an automated research engine scoring brands on ethical/sustainability practices using AI. View on Devpost (devpost.com/software/ethoslens) or GitHub (github.com/Rah-Rah-Mitra/EthosLens).",
      date: "2025",
      imageUrl: assets.SE_ACHIEVEMENT_ETHOSLENS,
      category: "AI & Sustainability Tech",
      tags: ["FastAPI", "Python", "LangChain", "Backend", "Hackathon", "Sustainability"]
    },
    {
      id: 2,
      title: "AgeWellLah.AI @ HealthHack 2025",
      description: "Primary AI/ML Engineer at HealthHack 2025, deploying a Retrieval-Augmented Generation (RAG) architecture with OpenAI GPT-4 and InterSystems IRIS Vector Search for elderly patient triage. Implemented cosine similarity semantic retrieval, Flask backend, and OAuth2-secured patient profiles, bridging experimental AI with PDPA-compliant production engineering. (github.com/ZulfaqarHafez/AgeWellLah.AI)",
      date: "2025",
      imageUrl: assets.SE_ACHIEVEMENT_AGEWELLAI,
      category: "AI & HealthTech",
      tags: ["RAG", "GPT-4", "InterSystems IRIS", "Flask", "OAuth2", "Hackathon"]
    },
    {
      id: 1,
      title: "Disaster Risk Monitoring Using Satellite Imagery (NVIDIA)",
      description: "Completed an NVIDIA Deep Learning Institute certification applying AI to monitor and assess disaster risks via satellite imagery. Gained hands-on experience with multi-spectral geospatial data, U-Net semantic segmentation, and HPC-accelerated model training on the ASPIRE 2A supercomputer. (learn.nvidia.com/certificates?id=15f34263397c4584b947c5d6b449139a)",
      date: "2023 Dec",
      imageUrl: assets.SE_ACHIEVEMENT_NVIDIA_DIL_DRM,
      category: "AI & Geospatial",
      // The certificate itself, so this row carries its own proof. It is the reason
      // the same course is marked `excluded` in lib/certifications.ts — it would
      // otherwise render twice inside this one window.
      proofUrl: "/certificates/courses/nvidia-dli-disaster-risk-monitoring-using-satellite-imagery.pdf",
      proofLabel: "View NVIDIA certificate",
      tags: ["NVIDIA", "Deep Learning", "U-Net", "Satellite Imagery", "HPC", "ASPIRE 2A"]
    }
  ],
  skills: [
    { id: 1, name: "Python (asyncio, FastAPI, Flask)" },
    { id: 2, name: "Deep Learning & Transformers (BERT, GPT-4, RAG)" },
    { id: 3, name: "Deep Reinforcement Learning (PPO, A2C, DDPG, DQN)" },
    { id: 4, name: "TypeScript, React & Next.js" },
    { id: 5, name: "HPC & Distributed Training (ASPIRE 2A, CUDA)" },
    { id: 6, name: "SQL & NoSQL Databases" },
    { id: 7, name: "Mathematical Modeling (Linear Algebra, Probability, Calculus)" },
    { id: 8, name: "Rust (Systems Programming & Digital Twins)" },
    { id: 9, name: "Generative AI Tools (Claude Code, ChatGPT, Codex, Gemini, ComfyUI)" },
  ],
};

/**
 * Data for the "Adversarial Security Researcher" profile (Dark Theme).
 */
export const cybersecurityData: PortfolioData = {
  name: "Rahul Mitra",
  tagline: "Adversarial Security Researcher & Bug Bounty Hunter",
  bio: "NUS Engineering student and active bug bounty hunter on YesWeHack. I've uncovered vulnerabilities (SSRF, CSRF, SQL/NoSQL Injection, and authentication bypasses) for Singapore's GovTech (GBBP12/13) and the Land Transport Authority. My adversarial mindset drives security-first design across every system I build.",
  profileImageUrl: assets.CS_PROFILE_IMAGE,
  contactEmail: SITE_CONFIG.email,
  linkedinUrl: SITE_CONFIG.social.linkedin,
  githubUrl: SITE_CONFIG.social.github,
  instagramUrl: SITE_CONFIG.social.instagram,
  achievements: [
    {
      id: 3,
      title: "Active Bug Bounty Hunter: GovTech & LTA",
      description: "Actively participating in bug bounty programs on YesWeHack. Key engagements include Singapore's Government Technology Agency (GovTech GBBP12/13) and the Land Transport Authority (LTA) Bug Bounty Program, plus 13+ other private/public programs. Discovered and responsibly disclosed vulnerabilities including SSRF, CSRF, SQL/NoSQL Injection, and authentication bypasses. Utilizes Burp Suite for MitM traffic interception and Wireshark for deep packet inspection (OSI Layers 3–4).",
      date: "May 2024 – Present",
      imageUrl: assets.CS_ACHIEVEMENT_BUG_BOUNTY,
      category: "Vulnerability Disclosure",
      tags: ["Bug Bounty", "YesWeHack", "GovTech", "LTA", "SSRF", "CSRF", "SQLi"]
    },
    {
      id: 2,
      title: "CTF @ DSTA BrainHack 2025",
      description: "Made my CTF debut at DSTA BrainHack 2025. Our team secured a commendable top-quartile finish, placing ~90th among 400+ fiercely competing teams across diverse challenge categories.",
      date: "Feb 2025",
      imageUrl: assets.CS_ACHIEVEMENT_BRAINHACK_2025,
      category: "CTF Competition",
      tags: ["CTF", "DSTA", "Teamwork", "BrainHack", "First-Time"]
    },
    {
      id: 1,
      title: "Bespoke Vulnerability Automation Tooling",
      description: "Developed custom Python and Bash scripts to automate fuzzing, payload delivery, and endpoint enumeration, transitioning from manual exploitation to programmatic, engineering-led vulnerability research. Enables scalable coverage across large attack surfaces in competitive bug bounty environments.",
      date: "May 2024 – Present",
      imageUrl: assets.CS_ACHIEVEMENT_BUG_BOUNTY,
      category: "Security Engineering",
      tags: ["Python", "Bash", "Automation", "Fuzzing", "Custom Tooling"]
    }
  ],
  skills: [
    { id: 1, name: "Web App Penetration Testing (Burp Suite)" },
    { id: 2, name: "Network Analysis (Wireshark, TCP/UDP, TLS)" },
    { id: 3, name: "Vuln Research (SSRF, CSRF, SQLi, Auth Bypass)" },
    { id: 4, name: "Custom Exploit Scripting (Python, Bash)" },
    { id: 5, name: "CTF Competitions" },
    { id: 6, name: "OWASP Top 10 & Secure Design" },
    { id: 7, name: "JWT / OAuth2 / Session Analysis" },
    { id: 8, name: "Cloud Security (AWS IMDSv2, Metadata APIs)" },
  ],
};

export const resumeProfiles: ResumeProfile[] = [
  {
    id: 'software-engineer',
    role: 'Software Engineer',
    headline: 'Python, TypeScript, React, CI/CD, and a C++ swarm simulation for product-facing engineering roles.',
    keywords: ['Python', 'TypeScript', 'React', 'FastAPI', 'Docker', 'CI/CD', 'System Design'],
    docxUrl: resumeAssetUrl('software-engineer', 'docx'),
    pdfUrl: resumeAssetUrl('software-engineer', 'pdf'),
    accent: 'cyan',
    recommendedFor: ['build'],
  },
  {
    id: 'solution-architect',
    role: 'Solution Architect',
    headline: 'Cloud, product, and stakeholder architecture across Azure simulators, civic tech, and agentic AI.',
    keywords: ['Azure', 'Docker', 'GitHub Actions', 'Bitbucket', 'RAG', 'APIs', 'Singpass', 'Stakeholders'],
    docxUrl: resumeAssetUrl('solution-architect', 'docx'),
    pdfUrl: resumeAssetUrl('solution-architect', 'pdf'),
    accent: 'blue',
    recommendedFor: ['build'],
  },
  {
    id: 'ai-engineer',
    role: 'AI Engineer',
    headline: 'Agentic AI in production: an offline tool-calling LLM assistant over a solver engine, RAG pipelines, agent frameworks, and evaluation.',
    keywords: ['LLM Agents', 'Tool Calling', 'MCP', 'RAG', 'PyTorch', 'ONNX', 'LangGraph', 'Evaluation'],
    docxUrl: resumeAssetUrl('ai-engineer', 'docx'),
    pdfUrl: resumeAssetUrl('ai-engineer', 'pdf'),
    accent: 'violet',
    recommendedFor: ['build'],
  },
  {
    id: 'operations-research-engineer',
    role: 'Optimisation & Decision Science Engineer',
    headline: 'Optimisation and decision systems in real operations: solver-backed process control, production scheduling, warehouse slotting, discrete-event simulation, and LLM agents over solvers.',
    keywords: ['Optimisation', 'OR-Tools CP-SAT', 'LP/QP (HiGHS, SciPy)', 'Discrete-Event Simulation', 'Scheduling', 'Warehouse Slotting', 'Demand Planning', 'LLM Agents'],
    docxUrl: resumeAssetUrl('operations-research-engineer', 'docx'),
    pdfUrl: resumeAssetUrl('operations-research-engineer', 'pdf'),
    accent: 'amber',
    recommendedFor: ['build'],
  },
  {
    id: 'cyber-security',
    role: 'Cyber Security',
    headline: 'Bug bounty, web application security, custom exploit scripting, and secure system design.',
    keywords: ['Burp Suite', 'Wireshark', 'SSRF', 'CSRF', 'SQLi', 'OAuth2/JWT', 'Rust'],
    // Kept for explicit asks: list_resumes leaves it out unless include_hidden.
    hidden: true,
    docxUrl: resumeAssetUrl('cyber-security', 'docx'),
    pdfUrl: resumeAssetUrl('cyber-security', 'pdf'),
    accent: 'red',
    recommendedFor: ['secure'],
  },
  {
    id: 'civic-tech-solution-architect',
    role: 'Solution Architect · Civic Tech',
    headline: 'Technology for social good: Singpass-integrated civic platforms, cloud architecture, and AI that reaches vulnerable communities.',
    keywords: ['Civic Tech', 'Social Impact', 'Singpass/Myinfo', 'Solution Architecture', 'Full-Stack', 'GIS', 'Accessibility'],
    docxUrl: resumeAssetUrl('civic-tech-solution-architect', 'docx'),
    pdfUrl: resumeAssetUrl('civic-tech-solution-architect', 'pdf'),
    accent: 'green',
    recommendedFor: ['build'],
  },
  {
    id: 'highlights',
    role: 'Highlights (One-Page)',
    headline: 'One-page best-of across every profile (civic platform delivery, applied AI, optimisation, and drone-swarm coordination) for preference forms and general applications.',
    keywords: ['One Page', 'Full Stack', 'AI/ML', 'Singpass/Myinfo', 'Defence Tech'],
    docxUrl: resumeAssetUrl('highlights', 'docx'),
    pdfUrl: resumeAssetUrl('highlights', 'pdf'),
    accent: 'cyan',
    recommendedFor: ['build', 'secure'],
  },
  {
    id: 'general',
    role: 'General / Master CV',
    headline: 'Two-page master CV unifying every profile (optimisation, AI/ML, software, and architecture) for broad job search.',
    keywords: ['Full Stack', 'AI/ML', 'Operations Research', 'Solution Architecture', 'Two Pages'],
    docxUrl: resumeAssetUrl('general', 'docx'),
    pdfUrl: resumeAssetUrl('general', 'pdf'),
    accent: 'amber',
    recommendedFor: ['build', 'secure'],
  },
];

export const coreCompetencies: CompetencyCluster[] = [
  {
    id: 'software-systems',
    title: 'Software & Systems Engineering',
    summary: 'Builds production-minded software with typed frontends, Python services, async libraries, automated tests, CI/CD, and maintainable public artifacts.',
    tools: ['Python', 'TypeScript', 'React', 'Next.js', 'FastAPI', 'aiohttp', 'Docker', 'GitHub Actions'],
    proof: ['AsyncDDGS', 'Interactive Portfolio', 'SmartExam', 'Churp'],
    accent: 'cyan',
  },
  {
    id: 'solution-architecture',
    title: 'Solution Architecture',
    summary: 'Turns ambiguous operational and civic problems into deployable architectures with cloud hosting, containerization, product requirements, and stakeholder feedback loops.',
    tools: ['Azure', 'Docker', 'Bitbucket CI/CD', 'GitHub Actions', 'API Design', 'Singpass/Myinfo', 'OAuth2', 'Supabase', 'Manufacturing Systems'],
    proof: ['APC Simulator Cloud Operations', 'Churp', 'Project Utopia', 'Volt Pulse SG'],
    accent: 'blue',
  },
  {
    id: 'ai-engineering',
    title: 'AI Engineering',
    summary: 'Ships applied AI across tool-calling LLM agents, NLP, RAG, vector search, multi-view geometry, and high-performance training, on classical AI foundations (search, constraint satisfaction and probabilistic reasoning), without losing sight of evaluation and deployment constraints.',
    // The agent stack leads (Dec 2026): the mobile registry's row line shows
    // only tools[0..3]; the rest appear once the row is opened.
    tools: ['Tool-calling LLMs', 'MCP', 'LangGraph', 'OpenAI Agents SDK', 'llama.cpp', 'BERT', 'RAG', 'AI Agents', 'Claude Code', 'OpenAI GPT-4', 'ChatGPT', 'Gemini', 'Codex', 'ComfyUI', 'Vector Search', 'ASPIRE 2A', 'SEALION', 'Camera Calibration', 'Absolute Pose (PnP)', 'Structure-from-Motion', 'Bayesian Networks', 'Constraint Satisfaction'],
    proof: ['ADAM (Abbott)', 'Swarmline', 'Maritime BERT/DNN', 'AgeWellLah.AI', 'SmartExam'],
    accent: 'violet',
  },
  {
    id: 'operations-research',
    title: 'Operations Research',
    summary: 'Connects ISE modelling with practical optimisation: scheduling, discrete-event simulation with input modelling and output analysis, graph algorithms, inferential statistics, robust-optimisation research, and automation inside real operating constraints.',
    tools: ['CP-SAT', 'HiGHS', 'Hybrid Flow Shop', 'SimPy', 'Discrete-Event Simulation', 'Queuing Systems', 'Robust Optimisation', 'SLSQP', 'Sensitivity & Shadow Prices', 'Warehouse Slotting', 'Dijkstra', 'Hypothesis Testing', 'Maximum Likelihood', 'ANOVA', 'Excel VBA'],
    proof: ['ADAM APC solver engine (Abbott)', 'Warehouse put-away engine (STMicroelectronics)', 'Hybrid Flow Shop Digital Twin', 'Changeover Data Pipeline', 'IE2110 Graph Optimisation'],
    accent: 'amber',
  },
  {
    id: 'cybersecurity',
    title: 'Cybersecurity',
    summary: 'Applies an adversarial engineering lens through bug bounty research, secure design, traffic analysis, exploit automation, and responsible disclosure reporting.',
    tools: ['Burp Suite', 'Wireshark', 'SSRF', 'CSRF', 'SQL/NoSQL Injection', 'OAuth2/JWT', 'Python', 'Bash', 'Rust'],
    proof: ['GovTech GBBP12/13', 'LTA Bug Bounty', 'DSTA BrainHack'],
    accent: 'red',
  },
  {
    id: 'data-product',
    title: 'Data & Product Analytics',
    summary: 'Pairs analytics with product judgment: auditable data pipelines, workforce enablement, user testing, operational dashboards, civic feedback workflows, and decision-ready reporting.',
    tools: ['Data Quality', 'Excel VBA', 'Process Analytics', 'AI Enablement', 'User Testing', 'Stakeholder Mapping'],
    proof: ['15-Stage Changeover Pipeline', 'Abbott AI Upskilling', 'Churp', 'Volt Pulse SG'],
    accent: 'green',
  },
];

export const projectHighlights: ProjectHighlight[] = [
  {
    // OPFORGE, the repository behind it, is private, so the only public link is the
    // demo from Rahul's LinkedIn post. Every simulation figure here is from OPFORGE's
    // docs/SDTH-2026/evidence/opf0067_comparison_metrics.md (10 seeds). The event
    // facts (finalist, five-person team, the Chief Defence Scientist) are from the
    // post; 1,300+ applicants and Rahul's role as team lead are from his master CV
    // of 2026-10-02, which supersedes the post's "1,000+".
    id: 'swarmline',
    title: 'Swarmline',
    category: 'Drone Swarms & Defence Tech',
    description: 'Team lead and finalist at the Singapore Defence Tech Hackathon 2026 (1,300+ applicants): decentralised drone-swarm coordination, demonstrated in a deterministic simulation. With the ground link jammed 15 seconds in, 30 drones confirmed all 8 walking targets in 10 of 10 runs, against 2.1 on average for an operator-in-the-loop baseline.',
    tags: ['C++', 'Unreal Engine 5.8', 'Swarm Robotics', 'Decentralised Coordination', 'Gossip Protocols', 'Claude Code', 'Simulation'],
    liveUrl: 'https://lnkd.in/g9SNkSVS',
    dateLabel: 'Sep 2026',
    sortDate: '2026-09-27',
    accent: 'blue',
    linkedEventIds: ['singapore-defense-tech-hackathon-2026'],
    npcRole: 'swarm coordination guide',
    spotlight: {
      context: "Singapore Defence Tech Hackathon 2026, Interceptors challenge, layer 3 (onboard autonomy and swarm deployment). The brief's premise: drones must coordinate among themselves, because the ground link is the first thing an adversary removes.",
      contribution: 'Team lead of a five-person team: chose the swarm-robotics approach and directed the team’s architecture of the swarm coordination; implemented the deterministic Unreal Engine 5.8 C++ simulation with Claude Code, directing the agents that wrote and reviewed the core swarm algorithm; designed the capture rule for moving targets; built the jammed-link comparison against an operator-in-the-loop baseline.',
      approach: "Five local rules from Heiko Hamann's Swarm Robotics: A Formal Approach (correlated random-walk search, gradient-flow dispersion, delay-tolerant gossip, cross-inhibition consensus, response-threshold task allocation) in a fixed-timestep C++ field on Unreal Engine 5.8, where each drone sees only its own sensor, its neighbours' broadcasts and its memory. Every input is a SHA-256-pinned text record, and one seeded random stream per drone makes each headless run replay byte for byte.",
      outcome: "With the ground link jammed 15 seconds in, 30 simulated drones confirmed all 8 walking targets in 10 of 10 runs (105 s on average). The operator-in-the-loop baseline, whose drones loiter, return and land when the link drops, confirmed 2.1 on average and had 29 of its 30 drones on the ground by 41.2 s. The cost is speed: with a perfect link, an idealised central planner finishes in 28.7 s on average. Finalist from 1,300+ applicants; the team presented to Singapore's Chief Defence Scientist.",
    },
  },
  {
    id: 'on-the-spectrum',
    title: 'OnTheSpectrum',
    category: 'Hackathon Build',
    description: 'A game of AI-driven infinite levels built in 7 hours at AI Engineer Hackathon 2026, wiring Codex and Blender MCP into a local-first Blender-to-Three.js pipeline.',
    tags: ['Python', 'Three.js', 'Blender MCP', 'Codex', 'GLB', 'Game', '7-Hour Build'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/OnTheSpectrum',
    dateLabel: 'May 2026',
    sortDate: '2026-05-31',
    imageUrl: '/renders/on_the_spectrum-painter-chibi-preview-720.webp',
    accent: 'cyan',
    linkedEventIds: ['january-gauntlet-2026'],
    npcRole: '3D world architect',
    featuredPriority: 2,
    spotlight: {
      context: 'AI Engineer Hackathon 2026, with 7 hours on the clock: could a game generate its own levels end to end rather than shipping authored ones?',
      contribution: 'Created the game and the pipeline under it, wiring Codex and Blender MCP into a local-first Blender-to-Three.js workflow.',
      approach: 'Python orchestration, Blender MCP, Three.js runtime integration, GLB assets with metadata, previews, playable-world QA, and Remotion video workflows.',
      outcome: 'A playable game of AI-driven infinite levels inside the 7-hour window, and the reusable pipeline that supplied this site’s earlier 3D asset library.',
    },
  },
  {
    id: 'geometry',
    title: 'Geometry',
    category: 'Mathematics Knowledge Lab',
    description: 'A living undergraduate-to-graduate geometry notebook and visual reference space for mathematical modeling foundations.',
    tags: ['Mathematics', 'Geometry', 'HTML', 'Learning Systems'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/Geometry',
    dateLabel: 'Apr 2026',
    sortDate: '2026-04-30',
    accent: 'blue',
    linkedEventIds: ['nus-education'],
    npcRole: 'mathematics map guide',
  },
  {
    id: 'information-lab',
    title: 'Information Lab',
    category: 'Rust Systems Research',
    description: 'A Rust-forward information systems lab for experimenting with fast local tooling, data structures, and systems-level interfaces.',
    tags: ['Rust', 'Systems', 'Information Retrieval', 'Tooling'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/Information-Lab',
    dateLabel: 'Apr 2026',
    sortDate: '2026-04-30',
    accent: 'cyan',
    linkedEventIds: ['certification-trail'],
    npcRole: 'information systems guide',
  },
  {
    id: 'arcane',
    title: 'Arcane',
    category: 'Security Tooling',
    description: 'A Rust-forward security and red-team tooling family connected to Arcane, Arcane-PP, Arcane-GLM, and Arcane-OCR experiments.',
    tags: ['Rust', 'Security', 'Automation', 'OCR'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/Arcane',
    dateLabel: 'Mar 2026',
    sortDate: '2026-03-31',
    links: [
      { label: 'Arcane-PP', url: 'https://github.com/Rah-Rah-Mitra/Arcane-PP' },
      { label: 'Arcane-GLM', url: 'https://github.com/Rah-Rah-Mitra/Arcane-GLM' },
      { label: 'Arcane-OCR', url: 'https://github.com/Rah-Rah-Mitra/Arcane-OCR' },
    ],
    imageUrl: '/images/generated/arcane-security.webp',
    accent: 'violet',
    linkedEventIds: ['certification-trail'],
    npcRole: 'security tooling guide',
    featuredPriority: 7,
    spotlight: {
      context: 'A family of responsible security and red-team tooling experiments.',
      contribution: 'Developed Rust-forward automation, OCR, and adversarial workflow prototypes across the Arcane repositories.',
      approach: 'Systems programming, automation, OCR experiments, and responsible security research practices.',
      outcome: 'A public tooling family that demonstrates the engineering side of the security profile.',
    },
  },
  {
    id: 'hailo-training',
    title: 'Hailo Edge AI Training and Deployment',
    category: 'Edge AI Training',
    description: 'YOLO26 trained through transfer learning and reshaped with the Hailo Dataflow Compiler, running document detection on a Hailo-8L rated 13 TOPS at 1.5 W to speed up large-batch scanning.',
    tags: ['Edge AI', 'YOLO26', 'Transfer Learning', 'Hailo Dataflow Compiler', 'Hailo-8L', 'OCR', 'Object Detection'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/Hailo-Training',
    dateLabel: 'Mar 2026',
    sortDate: '2026-03-31',
    accent: 'amber',
    linkedEventIds: ['certification-trail'],
    npcRole: 'edge inference guide',
  },
  {
    // The Amazon Robotics work as a project (career-amazon-vision links it).
    // Every figure is from that record's bullets; no repository is public.
    id: 'unetsr-upscaler',
    title: 'UNetSR Upscaler (Amazon Robotics super-resolution)',
    category: 'Computer Vision Research',
    description: 'A published UNet super-resolution model reproduced in PyTorch from broken author code for the BlendED AI+X Global Challenge Amazon Robotics project: 12 models trained, reported results matched at 8x and within 0.78 dB at 2x and 4x, randomised-blur fine-tuning recovering up to 0.7 dB under unseen blur, and 3 models served as a public web app through a Flask inference API.',
    tags: ['Super-Resolution', 'UNet', 'PyTorch', 'PSNR', 'Flask', 'Computer Vision'],
    dateLabel: 'Jul 2026-Oct 2026',
    sortDate: '2026-10-31',
    accent: 'violet',
  },
  {
    id: 'hybrid-flow-shop-digital-twin',
    title: 'Hybrid Flow Shop Digital Twin Optimiser',
    category: 'Operations Research & Manufacturing AI',
    description: 'An Abbott manufacturing project modeling a complex hybrid flow-shop scheduling problem through SimPy discrete-event simulation and OR-Tools CP-SAT, alongside research into robust optimisation for uncertainty-aware decisions.',
    tags: ['Python', 'SimPy', 'CP-SAT', 'Robust Optimisation', 'Scheduling', 'Manufacturing'],
    dateLabel: '2026',
    sortDate: '2026-01-01',
    accent: 'amber',
    linkedEventIds: ['abbott-internship'],
    npcRole: 'operations research optimiser',
    featuredPriority: 1,
    spotlight: {
      context: 'A professional manufacturing scheduling problem with hybrid flow-shop constraints and real operating complexity.',
      contribution: 'Built the event-driven production model, optimisation workflow, and validation outputs; researched robust-optimisation approaches for operational uncertainty.',
      approach: 'SimPy discrete-event simulation, OR-Tools CP-SAT, interval and precedence constraints, heuristic baselines, and decision-ready schedule generation.',
      outcome: 'A deployment-oriented decision-support workflow; confidential operating details remain intentionally abstracted.',
    },
  },
  {
    id: 'azure-apc-web-simulator',
    title: 'APC Simulator Cloud Operations',
    category: 'Cloud Solution Architecture',
    description: 'Productionized and operated an internal Advanced Process Control simulator built by another team: Docker-packaged for Azure App Service and actively used by manufacturing teams and for engineer training.',
    tags: ['Azure App Service', 'Docker', 'Cloud Operations', 'APC', 'Manufacturing Training'],
    dateLabel: '2026',
    sortDate: '2026-01-01',
    accent: 'blue',
    linkedEventIds: ['abbott-internship'],
    npcRole: 'manufacturing cloud operations guide',
    spotlight: {
      context: 'A simulator created by another team needed a controlled, supportable cloud runtime for real internal use.',
      contribution: 'Handled hosting and production support, resolved runtime and request-flow issues, and packaged the application as a Docker container for Azure App Service.',
      approach: 'Flask and JavaScript debugging, containerization, sessions and request tracking, access restrictions, deployment documentation, and handover.',
      outcome: 'An actively used internal simulator supporting manufacturing work and engineer training; the originating team retains credit for building the application.',
    },
  },
  {
    id: 'changeover-data-quality-pipeline',
    title: 'Manufacturing Changeover Data Pipeline',
    category: 'Data Quality & Industrial Automation',
    description: 'A non-destructive 15-stage cleaning and transformation pipeline for complex changeover matrices, handling human- and machine-generated data errors and processing five years of previously unseen, unclean data with zero execution failures.',
    tags: ['Data Quality', 'Excel VBA', 'Python', 'Audit Trail', 'Manufacturing'],
    dateLabel: '2026',
    sortDate: '2026-01-01',
    accent: 'green',
    linkedEventIds: ['abbott-internship'],
    npcRole: 'manufacturing data-quality guide',
    spotlight: {
      context: 'Operational matrices encoded meaning through values, labels, colours, merged regions, blanks, and exception rules accumulated over years.',
      contribution: 'Designed a 15-stage, non-destructive workflow that exposes intermediate repair and transformation states instead of silently mutating source data.',
      approach: 'Controlled staging sheets, normalization, repair passes, From-To edge-list conversion, correction tables, audit outputs, and explicit exception handling.',
      outcome: 'Processed five years of previously unseen, unclean data with zero execution failures across both human- and machine-generated data issues.',
    },
  },
  {
    id: 'project-utopia',
    title: 'Project Utopia',
    category: 'Situational Awareness',
    description: 'A real-time global intelligence dashboard for AI-powered news aggregation, geopolitical monitoring, and infrastructure tracking.',
    tags: ['Dashboard', 'OSINT', 'Geospatial', 'AI'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/Project-Utopia',
    dateLabel: 'Mar 2026',
    sortDate: '2026-03-31',
    imageUrl: '/images/generated/project-utopia.webp',
    accent: 'amber',
    linkedEventIds: ['january-gauntlet-2026'],
    npcRole: 'global-systems analyst',
    featuredPriority: 3,
    spotlight: {
      context: 'A need to combine fast-moving global news, geopolitical signals, and infrastructure context in one view.',
      contribution: 'Built the real-time situational-awareness dashboard and its AI-assisted aggregation workflow.',
      approach: 'Geospatial visualization, AI news aggregation, infrastructure tracking, and dashboard system design.',
      outcome: 'A public experimental platform for exploring global events and infrastructure signals.',
    },
  },
  {
    id: 'volt-pulse-sg',
    title: 'Volt Pulse SG',
    category: 'Agentic AI & Sustainability',
    description: 'Top 8 finalist of 50+ teams at SMU Hack For Cities 2026: an autonomous loop managing electricity and utility savings across multiple HDB households at once.',
    tags: ['Agentic AI', 'SEALION', 'Supabase', 'RRF', 'Net Zero'],
    dateLabel: 'Jan 2026',
    sortDate: '2026-01-31',
    imageUrl: '/images/generated/volt-pulse-sg.webp',
    accent: 'green',
    linkedEventIds: ['smu-hack-for-cities-2026'],
    npcRole: 'sustainability systems guide',
    featuredPriority: 6,
    spotlight: {
      context: 'Household energy information is fragmented and difficult to translate into timely action.',
      contribution: 'Built an autonomous loop managing electricity and utility savings across multiple HDB households at once.',
      approach: 'SEALION embeddings, Supabase vector search, reciprocal-rank fusion for multilingual retrieval, and scheduler-agent planning for recommendation routing.',
      outcome: 'Top 8 finalist of 50+ teams at SMU Hack For Cities 2026.',
    },
  },
  {
    id: 'smart-exam',
    title: 'SmartExam',
    category: 'AI Agents & RAG',
    description: 'Exam practice from a student’s own notes at adaptive difficulty, replacing hundreds of dollars of past-year paper purchases. Built for the GovTech x NTUPC Product Hackathon.',
    tags: ['Next.js', 'RAG', 'AI Agents', 'System Design', 'Adaptive Difficulty', 'Education'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/SmartExam',
    dateLabel: '2025',
    sortDate: '2025-01-01',
    imageUrl: assets.SE_ACHIEVEMENT_SMARTEXAM,
    accent: 'blue',
    linkedEventIds: ['january-gauntlet-2026'],
    npcRole: 'education-agent guide',
  },
  {
    id: 'waaah-comics',
    title: 'Waaah Comics',
    category: 'Generative AI & Computer Vision',
    description: 'A 24-hour build turning physical hand gestures into digital comic strips with MediaPipe 3D landmarks, Gemini, Veo, and canvas tooling.',
    tags: ['MediaPipe', 'Gemini 2.0 Flash', 'Veo 3', 'Konva.js', 'Computer Vision', '3D Landmarks', 'Generative Video'],
    liveUrl: 'https://lnkd.in/gneUG9fj',
    dateLabel: 'Jan 2026',
    sortDate: '2026-01-31',
    imageUrl: '/images/generated/waaah-comics.webp',
    accent: 'violet',
    linkedEventIds: ['january-gauntlet-2026', 'waaah-comics'],
    npcRole: 'gesture-to-story creator',
    spotlight: {
      context: 'A 24-hour build asking whether physical hand movement could drive a generated comic strip end to end.',
      contribution: 'Built the gesture-tracking, generation, and composition pipeline that turns hand movement into finished panels.',
      approach: 'MediaPipe 3D hand landmarks feeding Gemini 2.0 Flash for panel generation, Veo 3 for generated video, and Konva.js canvas tooling for composition: several generative models exercised in one interactive workflow.',
      outcome: 'A working gesture-to-comic demo produced inside the 24-hour window.',
    },
  },
  {
    id: 'ethos-lens',
    title: 'EthosLens',
    category: 'AI Research Engine',
    description: 'An automated research engine scoring brands on ethical and sustainability practices, built at LifeHack 2025.',
    tags: ['FastAPI', 'Python', 'LangChain', 'Sustainability'],
    dateLabel: '2025',
    sortDate: '2025-01-01',
    imageUrl: assets.SE_ACHIEVEMENT_ETHOSLENS,
    accent: 'red',
    linkedEventIds: ['january-gauntlet-2026'],
    npcRole: 'ethical intelligence guide',
  },
  {
    id: 'agewelllah-ai',
    title: 'AgeWellLah.AI',
    category: 'AI & HealthTech',
    description: 'A HealthHack 2025 elderly patient triage system using RAG, InterSystems IRIS vector search, Flask, OAuth2, and PDPA-aware architecture.',
    tags: ['RAG', 'HealthTech', 'Flask', 'OAuth2', 'Vector Search'],
    repoUrl: 'https://github.com/ZulfaqarHafez/AgeWellLah.AI',
    dateLabel: '2025',
    sortDate: '2025-01-01',
    imageUrl: assets.SE_ACHIEVEMENT_AGEWELLAI,
    accent: 'green',
    linkedEventIds: ['january-gauntlet-2026'],
    npcRole: 'healthtech triage guide',
  },
  {
    id: 'maritime-deficiency-severity',
    title: 'Maritime Deficiency Severity Forecasting',
    category: 'AI & NLP',
    description: 'A Maritime Hackathon 2025 predictive system using a fine-tuned 109M-parameter BERT model, DNN layers, and ASPIRE 2A supercomputing.',
    tags: ['BERT', 'DNN', 'NLP', 'HPC', 'Maritime'],
    dateLabel: 'Jun 2025',
    sortDate: '2025-06-01',
    links: [
      { label: 'Certificate of submission', url: '/certificates/maritime-hackathon-2025-submission.pdf' },
    ],
    imageUrl: assets.SE_ACHIEVEMENT_MARITIME,
    accent: 'blue',
    linkedEventIds: ['january-gauntlet-2026'],
    npcRole: 'maritime AI guide',
    featuredPriority: 5,
    spotlight: {
      context: 'Forecasting the severity of maritime inspection deficiencies from complex operational logs.',
      contribution: 'Led the multidisciplinary team and model-training work for the predictive system.',
      approach: 'A fine-tuned 109M-parameter BERT model, DNN layers, gradient clipping, hyperparameter optimisation, and ASPIRE 2A HPC.',
      outcome: 'A completed Maritime Hackathon 2025 submission with certificate evidence.',
    },
  },
  {
    id: 'churp',
    title: 'Churp',
    category: 'Citizen Developer Platform',
    description: 'An end-to-end digital garden-plot balloting platform for People\'s Association - admin and public frontends, GIS-based allocation, and Singpass Login + Myinfo identity verification - launched in Tengah on 29 Nov 2026, with national rollout planned.',
    tags: ['Civic Tech', 'Singpass', 'AWS Fargate', 'Terraform', 'GIS', 'RDS', 'WAFv2', 'Route 53', 'Cloud Security', 'Balloting', 'Smart Nation', 'Product Ownership', 'User Support'],
    dateLabel: 'Sep 2025 - Present',
    sortDate: '2025-09-01',
    imageUrl: '/images/generated/churp-community.webp',
    accent: 'green',
    linkedEventIds: ['sparks-by-pa-churp'],
    npcRole: 'community systems guide',
    featuredPriority: 4,
    spotlight: {
      context: 'Community garden-plot allocation needed a complete civic workflow rather than another isolated form.',
      contribution: 'Built the admin and public surfaces, backend, GIS allocation, Singpass/Myinfo identity flow, and the AWS deployment behind it. Singpass secures the sign-in; Myinfo is what keeps the ballot fair. Since the 29 Nov 2026 launch, runs most of the engineering and resident-facing support, as the first point of contact for residents, garden operators, and PA staff.',
      approach: 'Full-stack delivery, GIS-based allocation, OIDC identity, and Terraform-provisioned AWS infrastructure (ECS Fargate, Multi-AZ RDS Postgres with PostGIS, ALB fronted by WAFv2, Route 53, ACM, KMS, and Secrets Manager), with stakeholder coordination, rollout planning, and post-launch user support feeding fixes back through CI/CD.',
      outcome: 'Launched 29 Nov 2026 alongside Tengah\'s first allotment garden plots: within a day, 350+ users had signed up and 80 households had entered the first ballot cycle for 44 plots, with national rollout planned. Project funded by a S$20K Sparks Community Innovation Fund award.',
    },
  },
  {
    id: 'kaogenie',
    title: 'KaoGenie',
    category: 'AI Experiment',
    description: 'A Python experimentation repo for fast AI prototyping, prompt workflows, and applied model exploration.',
    tags: ['Python', 'AI', 'Prototype', 'Automation'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/KaoGenie',
    dateLabel: 'Jul 2025',
    sortDate: '2025-07-31',
    accent: 'violet',
    linkedEventIds: ['january-gauntlet-2026'],
    npcRole: 'rapid prototype guide',
  },
  {
    id: 'asyncddgs',
    title: 'AsyncDDGS',
    category: 'Open-Source Engineering',
    description: 'An asyncio-first DuckDuckGo search client built with aiohttp, maintained with pytest CI/CD and referenced in AI tooling projects.',
    tags: ['Python', 'asyncio', 'aiohttp', 'PyPI', 'Open Source'],
    dateLabel: '2024-Present',
    sortDate: '2026-05-14',
    accent: 'cyan',
    linkedEventIds: ['software-achievement-6'],
    npcRole: 'open-source systems guide',
    featuredPriority: 3,
    spotlight: {
      context: 'Search-enabled Python systems needed an asyncio-first DuckDuckGo client built around aiohttp.',
      contribution: 'Authored and maintain the AsyncDDGS package and its public release workflow.',
      approach: 'Python asyncio, aiohttp, pytest, GitHub Actions, and PyPI packaging.',
      outcome: 'A maintained public library referenced by AI tooling, search projects, and Discord bot frameworks.',
    },
  },
];

export const projectArchive: ProjectHighlight[] = [
  {
    id: 'portfolio-repo',
    title: 'Portfolio',
    category: 'Portfolio Infrastructure',
    description: 'The interactive portfolio itself: a React and TypeScript blueprint workbench with an AI page assistant, an MCP résumé builder, and in-browser labs for camera calibration, flow-shop sequencing, an N-body gravity field, and a WebGL2 fluid.',
    tags: ['TypeScript', 'React', 'WebGL2', 'Portfolio'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/Portfolio',
    dateLabel: '2026',
    sortDate: '2026-01-01',
    accent: 'cyan',
  },
  {
    id: 'github-profile-repo',
    archive: true,
    title: 'Rah-Rah-Mitra Profile Repo',
    category: 'GitHub Profile',
    description: 'Personal GitHub profile repository and public profile automation surface.',
    tags: ['Python', 'GitHub', 'Profile'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/Rah-Rah-Mitra',
    dateLabel: '2026',
    sortDate: '2026-01-01',
    accent: 'blue',
  },
  {
    id: 'kalidokit-fork',
    title: 'kalidokit',
    category: 'Computer Vision Fork',
    description: 'A fork around MediaPipe/TensorFlow.js pose, face, eye, and finger tracking kinematics.',
    tags: ['TypeScript', 'MediaPipe', 'Kinematics', 'Fork'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/kalidokit',
    dateLabel: '2026',
    sortDate: '2026-01-01',
    accent: 'violet',
  },
  {
    id: 'tp-java',
    archive: true,
    title: 'tp',
    category: 'Coursework Archive',
    description: 'Java coursework repository preserved as part of the learning and software engineering archive.',
    tags: ['Java', 'Coursework', 'Software Engineering'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/tp',
    dateLabel: '2025',
    sortDate: '2025-01-01',
    accent: 'amber',
  },
  {
    id: 'ip-java',
    archive: true,
    title: 'ip',
    category: 'Coursework Archive',
    description: 'Java individual project repository from the software engineering coursework trail.',
    tags: ['Java', 'Coursework', 'CLI'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/ip',
    dateLabel: '2025',
    sortDate: '2025-01-01',
    accent: 'amber',
  },
  {
    id: 'crawl4ai-deepseek-example',
    archive: true,
    title: 'crawl4ai-deepseek-example',
    category: 'AI Experiment Archive',
    description: 'A small crawl4ai and DeepSeek example repository kept as an experimentation reference.',
    tags: ['AI', 'Crawling', 'DeepSeek'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/crawl4ai-deepseek-example',
    dateLabel: '2025',
    sortDate: '2025-01-01',
    accent: 'green',
  },
  {
    id: 'ie2110-grp-13',
    title: 'IE2110 Operations Research I',
    category: 'Operations Research Coursework',
    description: 'Operations Research I coursework applying foundational OR concepts: linear programming, network flow models, nonlinear programming, and engineering-management decision applications, with a Jupyter graph-optimisation project for SSSP/APSP analysis.',
    tags: ['Jupyter Notebook', 'Operations Research', 'Network Flow', 'Dijkstra', 'ISE'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/IE2110-GRP-13',
    dateLabel: '2024',
    sortDate: '2024-01-01',
    accent: 'blue',
  },
  {
    id: 'fine-tuning-llms-cybersecurity',
    archive: true,
    title: 'Fine-tuning LLMs for Cybersecurity',
    category: 'Learning Archive',
    description: 'Course repository connected to Mistral, LLaMA, AutoTrain, and AutoGen fine-tuning workflows for cybersecurity.',
    tags: ['LLM', 'Cybersecurity', 'Fine-Tuning', 'Learning'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/fine-tuning-llms-for-cybersecurity-mistral-llama-autotrain-autogen-3893128',
    dateLabel: '2024',
    sortDate: '2024-01-01',
    accent: 'red',
  },
  {
    id: 'references',
    archive: true,
    title: 'References',
    category: 'Notebook Archive',
    description: 'Python and Jupyter notebook references from the broader learning archive.',
    tags: ['Jupyter Notebook', 'Python', 'References'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/References',
    dateLabel: '2024',
    sortDate: '2024-01-01',
    accent: 'violet',
  },
  {
    id: 'eg1311-project',
    archive: true,
    title: 'EG1311 Project',
    category: 'Engineering Coursework',
    description: 'C++ group project repository from the early engineering project trail.',
    tags: ['C++', 'Engineering', 'Coursework'],
    repoUrl: 'https://github.com/Rah-Rah-Mitra/EG1311_Project',
    dateLabel: '2023',
    sortDate: '2023-01-01',
    accent: 'green',
  },
];

export const allProjects: ProjectHighlight[] = Array.from(
  new Map([...projectHighlights, ...projectArchive].map((project) => [project.id, project])).values(),
).sort((a, b) => (b.sortDate ?? '').localeCompare(a.sortDate ?? ''));

export const eventHighlights: EventHighlight[] = [
  {
    id: 'singapore-defense-tech-hackathon-2026',
    title: 'Singapore Defence Tech Hackathon 2026 - Swarmline',
    dateLabel: 'Sep 25-27, 2026',
    exactDateRange: '2026-09-25 to 2026-09-27',
    source: 'LinkedIn',
    summary: "Finalist at the inaugural Singapore Defence Tech Hackathon (NUS Enterprise @ i3): out of 1,300+ applicants, the five-person team Rahul led reached the finals and presented Swarmline, decentralised coordination software for interceptor drones, to Singapore's Chief Defence Scientist. In a simulated search task with the ground link jammed, its 30 drones confirmed all 8 walking targets in every run, against 2.1 on average for an operator-in-the-loop baseline.",
    tags: ['Finalist', 'Defence Tech', 'Swarm Robotics', 'Interceptors Challenge', 'Hackathon'],
    people: ['Zulfaqar Hafez', 'Kevan Soon', 'Jeric Toh', 'Guo Anxiang'],
    // The organisers' own spellings (event poster and deck); NUSX is from Rahul's post.
    organizations: ['NUSX', 'NUS Enterprise', 'TUM Venture Labs', 'European Defense Tech Hub', 'NUS Defense Tech Venture Lab'],
    linkedProjectIds: ['swarmline'],
    linkUrl: 'https://lnkd.in/g9SNkSVS',
    npcDialogue: 'Swarmline is the defence bench: thirty simulated drones, a jammed ground link, and a swarm that keeps sharing what it sees drone to drone until every target is confirmed.',
  },
  {
    id: 'nus-3d-cv-award',
    title: 'NUS 3D Computer Vision - Certificate of Outstanding Performance',
    dateLabel: 'Jul 2026',
    exactDateRange: '2026-07-03',
    source: 'Portfolio',
    summary: 'Awarded the NUS School of Computing Certificate of Outstanding Performance in 3D Computer Vision (CS4277) as the top student in a class of 24 for AY2025/26 Semester 2, covering projective geometry, camera models, epipolar geometry, absolute pose estimation, structure-from-motion with bundle adjustment, and multi-view stereo.',
    tags: ['3D Vision', 'Multi-View Geometry', 'Structure-from-Motion', 'Bundle Adjustment', 'NUS', 'Top Student'],
    organizations: ['NUS School of Computing'],
    linkedProjectIds: ['on-the-spectrum', 'geometry'],
    linkUrl: '/certificates/nus-3d-computer-vision-outstanding-performance-2026.pdf',
    npcDialogue: 'This is the geometry bench: cameras, epipolar lines, and bundle adjustment. Top of a class of 24 - the maths behind the spatial and digital-twin work everywhere else on this map.',
  },
  {
    id: 'smu-hack-for-cities-2026',
    title: 'SMU Hack For Cities 2026 - Volt Pulse SG',
    dateLabel: 'Jan 26-29, 2026',
    exactDateRange: '2026-01-26 to 2026-01-29',
    source: 'LinkedIn',
    summary: 'Top 8 finalist of 50+ teams: an autonomous loop managing electricity and utility savings across multiple Singapore HDB households at once, combining SEALION embeddings, Supabase vector storage, RRF agent routing, and scheduler-agent planning for proactive sustainability nudges.',
    tags: ['Top 8 Finalist', 'Agentic AI', 'RAG', 'Sustainability', 'Net Zero'],
    people: ['Kevan Soon', 'Zulfaqar Hafez', 'Kwa Guang Hao'],
    organizations: ['SMU Smart City Society', 'SMU Institute of Innovation & Entrepreneurship', 'IBM', 'AI Singapore', 'IMDA'],
    linkedProjectIds: ['volt-pulse-sg'],
    npcDialogue: 'Volt Pulse SG was where the agentic stack grew teeth: multilingual retrieval, RRF routing, and scheduler agents that anticipate household energy needs before users ask.',
  },
  {
    id: 'january-gauntlet-2026',
    title: 'January Gauntlet 2026',
    dateLabel: 'Jan 10-31, 2026',
    exactDateRange: '2026-01-10 to 2026-01-31',
    source: 'LinkedIn',
    summary: 'A month-long sprint across Gemini Hackathon, Hack4Good NUS, HacknRoll, Build For Impact, Hack For Cities SMU, and ManusAI ideation, battle-testing Next.js, FastAPI, Cloudflare Workers, Supabase, Clerk, Vercel, Render, SeaLion, LangGraph, Gemini, Veo, MediaPipe, and OpenAI Vision.',
    tags: ['Hackathon', 'Generative AI', 'Computer Vision', 'Singapore Tech'],
    people: ['Kevan Soon', 'Zulfaqar Hafez'],
    organizations: ['NUS', 'SMU', 'SIT', 'ManusAI'],
    linkedProjectIds: ['waaah-comics', 'volt-pulse-sg', 'smart-exam', 'project-utopia', 'on-the-spectrum'],
    npcDialogue: 'The January Gauntlet is the lore board: six events in one month, a lot of caffeine, and a toolchain that went from geospatial systems to gesture-driven comics.',
  },
  {
    id: 'waaah-comics',
    title: 'Waaah Comics',
    dateLabel: 'Jan 2026',
    source: 'LinkedIn',
    summary: 'A 24-hour highlight project that transformed physical hand gestures into digital comic strips using MediaPipe 3D landmarks, Gemini 2.0 Flash, Veo 3, and canvas tooling.',
    tags: ['MediaPipe', 'Gemini', 'Veo', 'Konva.js', 'Creative AI'],
    linkedProjectIds: ['waaah-comics'],
    linkUrl: 'https://lnkd.in/gneUG9fj',
    npcDialogue: 'Waaah Comics is the motion lab: wave your hands, calibrate landmarks, and watch the pipeline turn awkward arm movements into generated comic frames.',
  },
  {
    id: 'abbott-internship',
    title: 'Abbott - Data Analytics to Operational AI',
    dateLabel: 'Jan 2026 - Dec 2026',
    exactDateRange: '2026-01-01 to 2026-12',
    source: 'LinkedIn',
    summary: 'Built a SimPy and CP-SAT hybrid flow-shop digital twin, researched robust optimisation, and engineered a 15-stage changeover-data pipeline that processed five years of unseen, unclean data with zero execution failures. Productionized and operated a team-built APC simulator for live internal manufacturing and engineer-training use through Docker and Azure App Service, and trained regional engineering teams across Asia and Europe on repeatable AI workflows. Then built an air-gapped process-intelligence platform for globally distributed spray-drying plants (GPU document parsing, ONNX embeddings, a Chroma vector store, and a locally hosted quantized Gemma model), alongside a Seeq-backed multi-site data layer and a setpoint engine that converted 4 sites’ Advanced Process Control models into 7 steady-state gain models solved by HiGHS and SLSQP.',
    tags: ['Air-Gapped RAG', 'PyTorch', 'ONNX', 'Chroma', 'LangChain', 'llama.cpp', 'Seeq', 'HiGHS', 'SciPy', 'STUMPY', 'Data Quality', 'CP-SAT', 'Robust Optimisation', 'Cloud Operations', 'AI Upskilling'],
    organizations: ['Abbott'],
    linkedProjectIds: ['hybrid-flow-shop-digital-twin', 'changeover-data-quality-pipeline', 'azure-apc-web-simulator'],
    npcDialogue: 'The Abbott node connects operations research, reliable data engineering, cloud operations, and workforce enablement: a scheduling digital twin, a 15-stage changeover pipeline, supported APC simulator hosting, and AI-workflow training for regional engineering teams.',
  },
  {
    id: 'sparks-by-pa-churp',
    title: 'Sparks by PA - Churp',
    dateLabel: '2025 - 2026',
    source: 'LinkedIn',
    summary: 'Built Churp into an end-to-end digital garden-plot balloting platform - admin and public frontends, GIS mapping, and Singpass Login + Myinfo identity verification - launched in Tengah on 29 Nov 2026 with national rollout planned. Project funded by a S$20K Sparks Community Innovation Fund award.',
    tags: ['Citizen Developer', 'Singpass', 'GIS', 'Balloting', 'Smart Nation'],
    organizations: ['PA', 'Tengah Town'],
    linkedProjectIds: ['churp'],
    npcDialogue: 'Churp is the community systems corner: it treats gardening plots like a civic product problem, with feedback loops and smarter allocation for residents.',
  },
  {
    id: 'nvidia-disaster-risk',
    title: 'NVIDIA Disaster Risk Monitoring Certification',
    dateLabel: '2023',
    source: 'LinkedIn',
    summary: 'Completed NVIDIA Disaster Risk Monitoring Using Satellite Imagery, adding geospatial AI and disaster-risk monitoring to the portfolio.',
    tags: ['NVIDIA', 'Geospatial AI', 'Satellite Imagery', 'Deep Learning'],
    linkedProjectIds: ['project-utopia'],
    npcDialogue: 'The NVIDIA certification is the geospatial anchor: satellite imagery, risk monitoring, and the roots of the global-awareness systems work.',
  },
  {
    id: 'certification-trail',
    title: 'Early AI, Security, and Tooling Certifications',
    dateLabel: '2022-2024',
    source: 'LinkedIn',
    summary: 'A certification trail covering Docker, Windows executable reverse engineering, CNNs, RNNs, Unity/C# game development, Excel 2019 Advanced, and reinforcement learning/deep RL.',
    tags: ['Docker', 'Reverse Engineering', 'CNN', 'RNN', 'Unity', 'Deep RL'],
    linkedProjectIds: ['arcane', 'on-the-spectrum'],
    npcDialogue: 'This wall is the skill-tree archive: Docker, reverse engineering, CNNs, RNNs, Unity, Excel automation, and deep reinforcement learning before the newer agentic systems arc.',
  },
];

const achievementProjectLinks: Record<string, string[]> = {
  'Finalist: Singapore Defence Tech Hackathon 2026 (Swarmline)': ['swarmline'],
  'AsyncDDGS: Open-Source PyPI Library': ['asyncddgs'],
  'Maritime Hackathon 2025: Team Lead & Model Trainer': ['maritime-deficiency-severity'],
  'SmartExam @ GovTech x NTUPC Hackathon 2025': ['smart-exam'],
  'EthosLens @ LifeHack 2025': ['ethos-lens'],
  'AgeWellLah.AI @ HealthHack 2025': ['agewelllah-ai'],
  'Disaster Risk Monitoring Using Satellite Imagery (NVIDIA)': ['project-utopia'],
  'Active Bug Bounty Hunter: GovTech & LTA': ['arcane'],
  'CTF @ DSTA BrainHack 2025': ['arcane'],
  'Bespoke Vulnerability Automation Tooling': ['arcane'],
};

const projectSortDates: Record<string, string> = {
  swarmline: '2026-09-27',
  'on-the-spectrum': '2026-05-12',
  geometry: '2026-05-12',
  'information-lab': '2026-04-24',
  arcane: '2026-03-31',
  'hailo-training': '2026-03-26',
  'hybrid-flow-shop-digital-twin': '2026-02-15',
  'azure-apc-web-simulator': '2026-02-14',
  'changeover-data-quality-pipeline': '2026-04-30',
  'project-utopia': '2026-03-12',
  'volt-pulse-sg': '2026-01-29',
  'waaah-comics': '2026-01-18',
  'smart-exam': '2025-07-01',
  'ethos-lens': '2025-06-01',
  'agewelllah-ai': '2025-05-01',
  'maritime-deficiency-severity': '2025-06-01',
  churp: '2025-10-01',
  kaogenie: '2025-07-27',
  asyncddgs: '2026-05-01',
};

const projectToFieldNote = (project: ProjectHighlight): FieldNote => ({
  id: `project-${project.id}`,
  title: project.title,
  kind: 'project',
  kinds: ['project'],
  dateLabel: project.dateLabel ?? 'Project',
  sortDate: projectSortDates[project.id] ?? '2025-01-01',
  source: project.repoUrl ? 'GitHub' : 'Portfolio',
  summary: project.description,
  tags: [project.category, ...project.tags],
  linkedProjectIds: [project.id],
  links: [
    ...(project.repoUrl ? [{ label: 'Open repository', url: project.repoUrl }] : []),
    ...(project.liveUrl ? [{ label: 'Open live work', url: project.liveUrl }] : []),
    ...(project.links ?? []),
  ],
  imageUrl: project.imageUrl,
  npcDialogue: `${project.title}: ${project.description}`,
});

const achievementSortDates: Record<string, string> = {
  'Finalist: Singapore Defence Tech Hackathon 2026 (Swarmline)': '2026-09-27',
  'Top Student: 3D Computer Vision @ NUS School of Computing': '2026-07-03',
  'AsyncDDGS: Open-Source PyPI Library': '2026-05-01',
  'Maritime Hackathon 2025: Team Lead & Model Trainer': '2025-06-01',
  'SmartExam @ GovTech x NTUPC Hackathon 2025': '2025-07-01',
  'EthosLens @ LifeHack 2025': '2025-06-01',
  'AgeWellLah.AI @ HealthHack 2025': '2025-05-01',
  'Disaster Risk Monitoring Using Satellite Imagery (NVIDIA)': '2023-12-01',
  'Active Bug Bounty Hunter: GovTech & LTA': '2026-03-01',
  'CTF @ DSTA BrainHack 2025': '2025-02-01',
  'Bespoke Vulnerability Automation Tooling': '2026-02-01',
};

const achievementToFieldNote = (
  profile: 'software' | 'cyber',
  achievement: PortfolioData['achievements'][number],
): FieldNote => ({
  id: `${profile}-achievement-${achievement.id}`,
  title: achievement.title,
  kind: 'achievement',
  kinds: ['achievement'],
  dateLabel: achievement.date,
  sortDate: achievementSortDates[achievement.title] ?? '2025-01-01',
  source: 'Portfolio',
  summary: achievement.description,
  tags: [achievement.category, ...(achievement.tags ?? [])].filter((tag): tag is string => Boolean(tag)),
  linkedProjectIds: achievementProjectLinks[achievement.title],
  imageUrl: achievement.imageUrl,
  npcDialogue: `${achievement.title}: ${achievement.description}`,
});

const eventToFieldNote = (event: EventHighlight): FieldNote => {
  const kindByEvent: Partial<Record<string, FieldNote['kind']>> = {
    // 'abbott-internship' used to be promoted to 'career' here, which made one
    // merged Abbott record (Jan 2026 - Present) where the résumés carry two
    // distinct roles. The two are now authored records in careerAndEducationNotes,
    // so this stays an event and the timeline matches the documents.
    'nus-3d-cv-award': 'certification',
    'nvidia-disaster-risk': 'certification',
    'certification-trail': 'certification',
  };
  const kind = kindByEvent[event.id] ?? 'event';

  return {
    id: event.id,
    title: event.title,
    kind,
    kinds: [kind],
    dateLabel: event.dateLabel,
    sortDate: event.exactDateRange?.slice(0, 10) ?? (
      event.id === 'waaah-comics' ? '2026-01-18' :
      event.id === 'sparks-by-pa-churp' ? '2025-10-01' :
      event.id === 'certification-trail' ? '2024-01-01' :
      event.id === 'nvidia-disaster-risk' ? '2023-12-01' :
      '2025-01-01'
    ),
    source: event.source,
    summary: event.summary,
    tags: event.tags,
    people: event.people,
    organizations: event.organizations,
    linkedProjectIds: event.linkedProjectIds,
    links: event.linkUrl
      ? [{ label: kind === 'certification' ? 'View certificate' : 'View linked media', url: event.linkUrl }]
      : undefined,
    imageUrl: event.imageUrl,
    npcDialogue: event.npcDialogue,
  };
};

const careerAndEducationNotes: FieldNote[] = [
  {
    id: 'career-stmicro-or',
    title: 'STMicroelectronics (NUS IE3100R Capstone) - Warehouse AI & Optimisation Engineer',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Aug 2026-Present',
    sortDate: '2026-08-01',
    source: 'LinkedIn',
    summary: 'Layout-agnostic AI put-away optimisation for STMicroelectronics warehouses worldwide.',
    tags: ['STMicroelectronics', 'Operations Research', 'Warehouse Optimisation', 'Demand Forecasting', 'AI'],
  },
  {
    // Runs Jan to May 2027. Listed as present since 2026-12-28 at Rahul's word, so
    // it needs no edit when it starts; add the work itself once there is some.
    id: 'career-astar-artc',
    title: 'A*STAR ARTC (Advanced Remanufacturing and Technology Centre) - Research Intern, Digital Supply Chain Group',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Jan 2027-Present',
    sortDate: '2027-01-01',
    source: 'Portfolio',
    summary: "Part-time research attachment (2 days/week) in ARTC's Digital Supply Chain Group, Jan to May 2027, alongside final-semester studies.",
    tags: ['A*STAR', 'ARTC', 'Digital Supply Chain', 'Research'],
  },
  {
    // Never put an internally mixed-case token ("BlendED") in the job title: an
    // ATS marks the whole Job Position field as inconsistently styled. It lives
    // in the organisation, and "Amazon" never stands alone there.
    id: 'career-amazon-vision',
    title: 'BlendED AI+X Global Challenge (Amazon Robotics project) - Computer Vision Researcher',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Jul 2026-Oct 2026',
    sortDate: '2026-07-01',
    source: 'LinkedIn',
    summary: 'Built vision systems across camera ISP, super-resolution, and image restoration under real-world blur, and deployed three trained super-resolution models as a public web app.',
    tags: ['Amazon Robotics', 'Computer Vision', 'Robotics', 'Camera ISP', 'Image Restoration', 'Super-Resolution', 'UNet', 'PyTorch', 'PSNR', 'Flask'],
    linkedProjectIds: ['unetsr-upscaler'],
  },
  {
    id: 'career-abbott-contract',
    title: 'Abbott Laboratories (Contract, Part-Time) - Global Operational AI Systems & Data Engineer',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Jun 2026-Dec 2026',
    sortDate: '2026-06-01',
    source: 'LinkedIn',
    summary: 'Built ADAM, an offline tool-calling assistant on a locally hosted Gemma 4 E4B model answering spray-dryer setpoint, process, and signal questions for 6 dryers across 4 global sites, over 7 steady-state gain models solved as HiGHS linear programs and SLSQP tracking QPs.',
    tags: ['Abbott', 'Gemma', 'Offline RAG', 'PyTorch', 'ONNX', 'Chroma', 'LangChain', 'Seeq', 'HiGHS', 'SLSQP', 'SciPy', 'STUMPY', 'Manufacturing AI'],
    linkedProjectIds: ['changeover-data-quality-pipeline'],
  },
  {
    id: 'career-abbott-intern',
    title: 'Abbott Laboratories (Converted to Contract) - Data Analytics & Product Management Intern',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Jan 2026-Jun 2026',
    sortDate: '2026-01-01',
    source: 'LinkedIn',
    summary: 'Developed a SimPy discrete-event digital twin and OR-Tools CP-SAT solver for hybrid flow-shop scheduling, validated a 15-stage changeover-data pipeline against five years of unseen raw data, and productionized the team-built APC simulator on Azure App Service.',
    tags: ['Abbott', 'SimPy', 'CP-SAT', 'Digital Twin', 'Robust Optimisation', 'Data Quality', 'Azure', 'Docker', 'AI Upskilling'],
    linkedProjectIds: ['hybrid-flow-shop-digital-twin', 'changeover-data-quality-pipeline', 'azure-apc-web-simulator'],
  },
  {
    // Co-founded Sep 2025, run since the 29 Nov 2026 launch: the funded build
    // phase is career-pa-churp below.
    // Its title names Churp and it links the churp project, so it needs its own
    // merge key (fieldNoteMergeKeyById) or it would fold into the project's card.
    id: 'career-churp-founding',
    title: 'Churp - Co-Founder & Software Engineer',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Sep 2025-Present',
    sortDate: '2025-09-01',
    source: 'LinkedIn',
    summary: 'Co-founded Churp, the volunteer civic-tech team behind Tengah\'s first allotment-garden balloting platform, and run most of its engineering and resident-facing support since the 29 Nov 2026 launch.',
    tags: ['Churp', 'People\'s Association', 'Civic Tech', 'Product Ownership', 'User Support', 'Stakeholder Management', 'Production Operations', 'Singpass', 'Myinfo'],
    linkedProjectIds: ['churp'],
  },
  {
    // The site had no People's Association record at all: the work existed only
    // as the Churp project card and an event note, and events are filtered out of
    // experienceNotes. The Experience window is labelled "FULL RECORD - NO GAPS",
    // so a role the résumés carry had to be here too.
    id: 'career-pa-churp',
    title: 'People\'s Association - Software Engineer (Sparks Citizen Developer)',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Sep 2025-Aug 2026',
    sortDate: '2025-09-01',
    source: 'LinkedIn',
    summary: 'Designed, built and deployed Churp pro bono under PA\'s Sparks Citizen Developer programme, funded by a S$20K Sparks Community Innovation Fund award until Aug 2026.',
    tags: ['People\'s Association', 'Civic Tech', 'Singpass', 'Myinfo', 'GIS', 'AWS Fargate', 'Terraform', 'RDS', 'WAFv2', 'Cloud Security'],
    linkedProjectIds: ['churp'],
  },
  {
    // On every résumé since edition 2026-09 but missing here until the Oct 2026
    // master CV sync. Wording is the CV's, in the past tense: the role ended.
    id: 'career-ntuc-active-ageing',
    title: 'NTUC Health (Active Ageing Centre) - Active Ageing Centre Volunteer',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Sep 2025-Sep 2026',
    sortDate: '2025-09-01',
    source: 'Portfolio',
    summary: 'Coordinated weekly senior-engagement activities, including home visits to check on residents\' wellbeing, hear life stories, and help with everyday tasks, building empathy for accessible, community-focused product design.',
    tags: ['NTUC Health', 'Volunteering', 'Elderly Care', 'Community', 'Accessibility'],
  },
  {
    id: 'nus-education',
    title: 'National University of Singapore',
    kind: 'education',
    kinds: ['education'],
    dateLabel: 'Aug 2023-Jul 2027',
    sortDate: '2023-08-01',
    source: 'Education',
    summary: 'Final-year undergraduate in Industrial and Systems Engineering with a Second Major in Computer Science and a Mathematics Minor.',
    tags: ['NUS', 'ISE', 'Computer Science', 'Mathematics', '3D Computer Vision', 'Multi-View Geometry', 'Undergraduate'],
    linkedProjectIds: ['geometry', 'information-lab', 'project-utopia'],
  },
  {
    id: 'career-yeswehack-independent-researcher',
    title: 'Independent Bug Bounty Researcher - YesWeHack',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'May 2024-Present',
    sortDate: '2024-05-01',
    source: 'Portfolio',
    summary: 'Active vulnerability research across government and transport targets, with work spanning SSRF, CSRF, SQL/NoSQL injection, authentication bypass, Burp Suite, Wireshark, and custom Python/Bash automation.',
    tags: ['Bug Bounty', 'YesWeHack', 'GovTech', 'LTA', 'Security'],
    linkedProjectIds: ['arcane'],
  },
  {
    id: 'career-singapore-navy',
    title: 'Republic of Singapore Navy (Full-time National Service) - Naval Chef & Base Support Assistant',
    kind: 'career',
    kinds: ['career'],
    dateLabel: 'Jan 2021-Jan 2023',
    sortDate: '2023-01-01',
    source: 'Portfolio',
    summary: 'Automated operational food-waste reporting with Excel VBA, compressing a month-long manual analysis of 6 months of food-waste data into a 3-minute workflow inside a security-constrained environment.',
    tags: ['Singapore Navy', 'Excel VBA', 'Operations', 'Automation', 'Process Improvement'],
    linkedProjectIds: ['information-lab'],
  },
  {
    id: 'education-asrjc-stem',
    title: 'Anderson Serangoon Junior College - A Levels',
    kind: 'education',
    kinds: ['education'],
    dateLabel: 'Feb 2019-Dec 2020',
    sortDate: '2020-12-01',
    source: 'Education',
    summary: 'Led astronomy outreach, competed in Singapore’s 7th Astronomical Olympiad, engineered an autonomous robot for the National Robotics Challenge, and received the ASRJC Outstanding Contribution Award.',
    tags: ['ASRJC', 'STEM Inc.', 'Astronomy', 'Robotics', 'Leadership'],
    linkedProjectIds: ['on-the-spectrum'],
  },
];

// Dates are derived from the certificates themselves (lib/certifications.ts),
// never written here: six of these seven were hand-entered and wrong — Docker
// was recorded as Aug 2024 against a Jul 2023 certificate, Excel as Jul 2023
// against a Jan 2023 one. `source` stays 'LinkedIn' because it records where a
// note is surfaced, not who issued it; the issuer lives on the Certification.
type CertificationNoteSeed = Omit<FieldNote, 'dateLabel' | 'sortDate'> & { certId: string };

const certificationNoteSeeds: CertificationNoteSeed[] = [
  {
    id: 'cert-docker-absolute-beginner',
    title: 'Docker for the Absolute Beginner - Hands-On',
    kind: 'certification',
    kinds: ['certification'],
    certId: 'packt-docker-for-the-absolute-beginner-hands-on',
    source: 'LinkedIn',
    summary: 'Packt certification covering Docker fundamentals and hands-on container workflows.',
    tags: ['Docker', 'Containers', 'DevOps'],
    linkedProjectIds: ['portfolio-repo'],
  },
  {
    id: 'cert-reverse-engineering-windows',
    title: 'Reverse Engineering Windows Executables',
    kind: 'certification',
    kinds: ['certification'],
    certId: 'stone-river-reverse-engineering-windows-executables-digital-forensics-for-cyber-professionals',
    source: 'LinkedIn',
    summary: 'Digital forensics certification for cyber professionals focused on Windows executable reverse engineering.',
    tags: ['Reverse Engineering', 'Digital Forensics', 'Windows', 'Cybersecurity'],
    linkedProjectIds: ['arcane'],
  },
  {
    id: 'cert-cnn-python',
    title: 'Deep Learning CNN with Python',
    kind: 'certification',
    kinds: ['certification'],
    certId: 'packt-deep-learning-cnn-convolutional-neural-networks-with-python',
    source: 'LinkedIn',
    summary: 'Packt certification covering convolutional neural networks, deep learning foundations, and Python model workflows.',
    tags: ['CNN', 'Deep Learning', 'Python'],
    linkedProjectIds: ['maritime-deficiency-severity', 'hailo-training'],
  },
  {
    id: 'cert-rnn-python',
    title: 'Deep Learning RNN with Python',
    kind: 'certification',
    kinds: ['certification'],
    certId: 'packt-deep-learning-recurrent-neural-networks-with-python',
    source: 'LinkedIn',
    summary: 'Packt certification covering recurrent neural networks and sequence-modeling foundations.',
    tags: ['RNN', 'Deep Learning', 'Python'],
    linkedProjectIds: ['maritime-deficiency-severity'],
  },
  {
    id: 'cert-unity-csharp-games',
    title: 'Learning C# by Developing Games with Unity',
    kind: 'certification',
    kinds: ['certification'],
    certId: 'packt-learning-csharp-by-developing-games-with-unity',
    source: 'LinkedIn',
    summary: 'Packt certification connecting C# fundamentals with Unity game-development workflows.',
    tags: ['Unity', 'C#', 'Game Development'],
    linkedProjectIds: ['on-the-spectrum'],
  },
  {
    id: 'cert-excel-advanced',
    title: 'Excel 2019 Advanced',
    kind: 'certification',
    kinds: ['certification'],
    certId: 'intellezy-excel-2019-advanced',
    source: 'LinkedIn',
    summary: 'Intellezy certification supporting the Excel and VBA automation work used in operations reporting.',
    tags: ['Excel', 'Analytics', 'Automation'],
    linkedProjectIds: ['information-lab'],
  },
  {
    id: 'cert-reinforcement-learning',
    title: 'Reinforcement Learning and Deep RL Python',
    kind: 'certification',
    kinds: ['certification'],
    certId: 'packt-reinforcement-learning-and-deep-rl-python-theory-and-projects',
    source: 'LinkedIn',
    summary: 'Packt certification covering reinforcement learning theory and Python implementation projects.',
    tags: ['Reinforcement Learning', 'Deep RL', 'Python'],
    linkedProjectIds: ['on-the-spectrum'],
  },
];

const certificationNotes: FieldNote[] = certificationNoteSeeds.map((seed) => {
  const certification = certificationById.get(seed.certId);
  if (!certification) throw new Error(`Unknown certification id: ${seed.certId}`);
  return { ...seed, dateLabel: certificationDateLabel(certification), sortDate: certification.date };
});

const fieldNoteMergeKeyById: Record<string, string> = {
  'project-maritime-deficiency-severity': 'project:maritime-deficiency-severity',
  'software-achievement-5': 'project:maritime-deficiency-severity',
  'nvidia-disaster-risk': 'certification:nvidia-disaster-risk',
  'software-achievement-1': 'certification:nvidia-disaster-risk',
  'career-yeswehack-independent-researcher': 'career:bug-bounty',
  'cyber-achievement-3': 'career:bug-bounty',
  'career-churp-founding': 'career:churp-founding',
};

const normalizeMergeText = (value: string) => (
  value
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '')
);

const normalizeTagText = (value: string) => normalizeMergeText(value);

const projectTitleById = new Map(projectHighlights.map((project) => [project.id, normalizeMergeText(project.title)]));

const stableUnique = <T,>(values: T[], getKey: (value: T) => string): T[] => {
  const seen = new Set<string>();
  return values.filter((value) => {
    const key = getKey(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const mergeLinks = (current?: FieldNoteLink[], next?: FieldNoteLink[]) => {
  const links = stableUnique([...(current ?? []), ...(next ?? [])], (link) => link.url);
  return links.length ? links : undefined;
};

const getFieldNoteMergeKey = (note: FieldNote) => {
  const explicitKey = fieldNoteMergeKeyById[note.id];
  if (explicitKey) return explicitKey;

  const primaryProjectId = note.linkedProjectIds?.length === 1 ? note.linkedProjectIds[0] : undefined;
  const projectTitle = primaryProjectId ? projectTitleById.get(primaryProjectId) : undefined;
  const noteTitle = normalizeMergeText(note.title);

  if (primaryProjectId && projectTitle && (noteTitle.includes(projectTitle) || projectTitle.includes(noteTitle))) {
    return `project:${primaryProjectId}`;
  }

  return `title:${noteTitle}`;
};

const mergeFieldNotes = (notes: FieldNote[]) => {
  const mergedByKey = new Map<string, FieldNote>();

  notes.forEach((note) => {
    const key = getFieldNoteMergeKey(note);
    const existing = mergedByKey.get(key);
    if (!existing) {
      mergedByKey.set(key, { ...note, aliases: note.aliases ?? [] });
      return;
    }

    const aliases = stableUnique(
      [existing.id, ...(existing.aliases ?? []), note.id, ...(note.aliases ?? [])],
      (alias) => alias,
    ).filter((alias) => alias !== existing.id);
    const kinds = stableUnique([...existing.kinds, ...note.kinds], (kind) => kind);
    const tags = stableUnique([...existing.tags, ...note.tags], normalizeTagText);
    const linkedProjectIds = stableUnique(
      [...(existing.linkedProjectIds ?? []), ...(note.linkedProjectIds ?? [])],
      (projectId) => projectId,
    );
    const people = stableUnique([...(existing.people ?? []), ...(note.people ?? [])], (person) => person);
    const organizations = stableUnique(
      [...(existing.organizations ?? []), ...(note.organizations ?? [])],
      (organization) => organization,
    );
    const nextIsNewer = note.sortDate.localeCompare(existing.sortDate) > 0;

    mergedByKey.set(key, {
      ...existing,
      sortDate: nextIsNewer ? note.sortDate : existing.sortDate,
      summary: note.summary.length > existing.summary.length ? note.summary : existing.summary,
      tags,
      kinds,
      aliases,
      linkedProjectIds: linkedProjectIds.length ? linkedProjectIds : undefined,
      people: people.length ? people : undefined,
      organizations: organizations.length ? organizations : undefined,
      links: mergeLinks(existing.links, note.links),
      imageUrl: existing.imageUrl ?? note.imageUrl,
      npcDialogue: (note.npcDialogue?.length ?? 0) > (existing.npcDialogue?.length ?? 0)
        ? note.npcDialogue
        : existing.npcDialogue,
    });
  });

  return Array.from(mergedByKey.values()).sort((a, b) => b.sortDate.localeCompare(a.sortDate));
};

const rawFieldNotes: FieldNote[] = [
  ...eventHighlights.map(eventToFieldNote),
  ...projectHighlights.map(projectToFieldNote),
  ...softwareEngineerData.achievements.map((achievement) => achievementToFieldNote('software', achievement)),
  ...cybersecurityData.achievements.map((achievement) => achievementToFieldNote('cyber', achievement)),
  ...careerAndEducationNotes,
  ...certificationNotes,
];

export const fieldNotes: FieldNote[] = mergeFieldNotes(rawFieldNotes);

export const experienceNotes: FieldNote[] = fieldNotes.filter((note) => (
  note.kinds.includes('career') || note.kinds.includes('education')
));

// What each role involved (`responsibilities`) is not here: the site never
// renders it, and this file is in the main bundle, whose cap is fixed. It lives
// in lib/experienceResponsibilities.ts, which only the MCP snapshot reads.
const experienceDetailById: Record<string, Omit<ExperienceRecord, 'id' | 'dateLabel' | 'sortDate' | 'tags' | 'linkedProjectIds'>> = {
  'career-stmicro-or': {
    kind: 'professional',
    role: 'Warehouse AI & Optimisation Engineer',
    organization: 'STMicroelectronics (NUS IE3100R Capstone)',
    location: 'Singapore',
    scope: 'Layout-agnostic AI put-away optimisation for STMicroelectronics warehouses worldwide.',
    outcomes: ['Targets replacing experience-based slotting decisions with systematic, capacity-aware storage recommendations. The NUS Capstone is still running, so there is no measured result yet.'],
  },
  'career-astar-artc': {
    kind: 'professional',
    role: 'Research Intern, Digital Supply Chain Group',
    organization: 'A*STAR ARTC (Advanced Remanufacturing and Technology Centre)',
    location: 'Singapore',
    scope: "Part-time research attachment (2 days/week) in ARTC's Digital Supply Chain Group, Jan to May 2027, alongside final-semester studies.",
    outcomes: [],
  },
  'career-amazon-vision': {
    kind: 'research',
    role: 'Computer Vision Researcher',
    organization: 'BlendED AI+X Global Challenge (Amazon Robotics project)',
    location: 'Singapore',
    scope: 'Vision systems for robotic perception image quality: camera ISP, super-resolution, and restoration.',
    outcomes: [
      'Matched reported results at 8x and came within 0.78 dB at 2x and 4x; fine-tuning recovered up to 0.7 dB under real-world blur.',
      "Named by the project lead as one of the project's biggest contributors.",
    ],
  },
  // One merged Abbott record used to cover both roles. Split to match the
  // documents. The contract ended in Dec 2026; both read in the past tense.
  'career-abbott-contract': {
    kind: 'professional',
    role: 'Global Operational AI Systems & Data Engineer',
    organization: 'Abbott Laboratories (Contract, Part-Time)',
    location: 'Singapore',
    scope: 'Offline process intelligence, multi-site historian analytics, setpoint optimisation, and manufacturing decision support.',
    outcomes: [
      'Consolidated globally distributed plants’ Advanced Process Control models into one solver-backed engine with no commercial licence, back-tested against the production system’s own historical targets.',
      'Matched live APC move direction in 83% of cases and temperature setpoints within 0.12 °C over 24 readings.',
    ],
  },
  'career-abbott-intern': {
    kind: 'professional',
    role: 'Data Analytics & Product Management Intern',
    organization: 'Abbott Laboratories (Converted to Contract)',
    location: 'Singapore',
    scope: 'Production scheduling under uncertainty, changeover data quality, internal simulator operations, and regional AI enablement.',
    outcomes: [
      'Processed five years of previously unseen, unclean operational data with zero execution failures.',
      'Supported an actively used manufacturing and engineer-training simulator while preserving the originating team’s authorship.',
    ],
  },
  // Churp, co-founded Sep 2025 and still running; the launch-day numbers live
  // here only (career-pa-churp carries the build).
  'career-churp-founding': {
    kind: 'professional',
    role: 'Co-Founder & Software Engineer',
    organization: 'Churp',
    location: 'Singapore',
    scope: "Co-founded Churp, a nine-person volunteer civic-tech team that came out of PA's Sparks programme in 2025 and built the Singpass-integrated balloting platform behind Tengah's first allotment gardens. Since the 29 Nov 2026 launch I run most of the engineering and the resident-facing support. Funded under PA's Sparks Citizen Developer programme until Aug 2026, volunteer-run since.",
    outcomes: ['350+ users signed up within a day of the 29 Nov 2026 launch; 80 households balloted for 44 plots in the first cycle.'],
  },
  'career-pa-churp': {
    kind: 'professional',
    role: 'Software Engineer (Sparks Citizen Developer)',
    organization: "People's Association",
    location: 'Singapore',
    scope: 'Funded build phase of Churp under PA\'s Sparks Citizen Developer programme (S$20K Sparks Community Innovation Fund), pro bono: admin and public Next.js frontends, NestJS backend, GIS allocation, Singpass and Myinfo identity, Terraform-provisioned AWS. Funding ended Aug 2026; the team carried Churp to its Nov 2026 launch as volunteers (see Churp).',
    outcomes: ['Built and deployed the platform that launched on 29 Nov 2026 alongside Tengah\'s first allotment garden plots.'],
  },
  'career-ntuc-active-ageing': {
    kind: 'volunteering',
    role: 'Active Ageing Centre Volunteer',
    organization: 'NTUC Health (Active Ageing Centre)',
    location: 'Singapore',
    scope: 'Weekly senior-engagement activities at an active ageing centre.',
    outcomes: [],
  },
  'career-yeswehack-independent-researcher': {
    kind: 'professional',
    role: 'Independent Bug Bounty Researcher',
    organization: 'YesWeHack',
    location: 'Singapore / remote',
    scope: 'Responsible security research across public and private vulnerability-disclosure programs.',
    outcomes: ['Submitted responsible disclosures across government, transport, and other public/private programs without publishing sensitive target details.'],
  },
  'career-singapore-navy': {
    kind: 'national-service',
    role: 'Naval Chef & Base Support Assistant',
    organization: 'Republic of Singapore Navy (Full-time National Service)',
    location: 'Singapore',
    scope: 'Operational reporting and process improvement inside a security-constrained environment.',
    outcomes: ['Reduced a month-long manual analysis of 6 months of food-waste data to a repeatable 3-minute workflow.'],
  },
  'nus-education': {
    kind: 'education',
    role: 'BEng, Industrial and Systems Engineering',
    organization: 'National University of Singapore',
    location: 'Singapore',
    scope: 'Second Major in Computer Science and Minor in Mathematics, connecting systems engineering with computing and quantitative methods.',
    outcomes: ['Awarded the NUS School of Computing Certificate of Outstanding Performance in 3D Computer Vision (CS4277), top of a class of 24, AY2025/26 Semester 2.'],
  },
  'education-asrjc-stem': {
    kind: 'education',
    role: 'A Levels',
    organization: 'Anderson Serangoon Junior College',
    location: 'Singapore',
    scope: 'CCA: Astronomy Head and Robotics Member, STEM Inc. (astronomy outreach, autonomous robotics, competition work, and technical leadership).',
    outcomes: ['Received the ASRJC Outstanding Contribution Award.'],
  },
};

const experienceStartById: Record<string, string> = {
  'career-stmicro-or': '2026-08-01',
  'career-amazon-vision': '2026-07-01',
  'career-abbott-contract': '2026-06-01',
  'career-abbott-intern': '2026-01-01',
  'career-churp-founding': '2025-09-01',
  'career-pa-churp': '2025-09-01',
  'career-ntuc-active-ageing': '2025-09-01',
  'nus-education': '2023-08-01',
  'career-yeswehack-independent-researcher': '2024-05-01',
  'career-singapore-navy': '2021-01-01',
  'education-asrjc-stem': '2019-02-01',
};

// Rahul's order (2026-12-28): A*STAR, Churp and People's Association lead, then every
// other record by start date, newest first. The résumés' `lead` is the same call.
const LEAD = ['career-astar-artc', 'career-churp-founding', 'career-pa-churp'];
const leadRank = (id: string) => LEAD.length - (LEAD.indexOf(id) + 1 || LEAD.length + 1);

export const experienceRecords: ExperienceRecord[] = experienceNotes.map((note) => {
  const detail = experienceDetailById[note.id]
    ?? note.aliases?.map((alias) => experienceDetailById[alias]).find(Boolean);
  const experienceStart = experienceStartById[note.id]
    ?? note.aliases?.map((alias) => experienceStartById[alias]).find(Boolean)
    ?? note.sortDate;
  return {
    id: note.id,
    dateLabel: note.dateLabel,
    sortDate: experienceStart,
    tags: note.tags,
    linkedProjectIds: note.linkedProjectIds ?? [],
    ...(detail ?? {
      kind: note.kind === 'education' ? 'education' as const : 'professional' as const,
      role: note.title,
      organization: note.organizations?.join(' · ') ?? 'Independent',
      location: 'Singapore',
      scope: note.summary,
      outcomes: [],
    }),
  };
}).sort((a, b) => leadRank(b.id) - leadRank(a.id) || b.sortDate.localeCompare(a.sortDate));

export const unifiedPortfolioData: PortfolioData & Required<Pick<PortfolioData, 'experience' | 'projects' | 'capabilities' | 'resumes'>> = {
  ...softwareEngineerData,
  // One self-description, not three. The site hero, the mobile hero and the MCP
  // tagline used to say three different things; this is the one a recruiter sees
  // first, so it is the one the other surfaces read. Middle dot rather than an em
  // dash because this string reaches /api/portfolio and export_profile.
  tagline: 'Optimisation & AI Systems Engineer · ISE × CS × Mathematics',
  bio: 'I build optimisation and AI systems that run in real operations: an offline LLM assistant and solver engine for six spray dryers across four Abbott sites, a layout-agnostic warehouse put-away engine for STMicroelectronics, and Churp, the Singpass-integrated balloting platform behind Tengah\'s first allotment gardens. Final-year NUS Industrial and Systems Engineering student (Computer Science second major, Mathematics minor), top of class in CS4277 3D Computer Vision. From January 2027, research intern in A*STAR ARTC\'s Digital Supply Chain Group.',
  achievements: [...softwareEngineerData.achievements, ...cybersecurityData.achievements],
  skills: [...softwareEngineerData.skills, ...cybersecurityData.skills],
  experience: experienceRecords,
  projects: allProjects,
  capabilities: coreCompetencies,
  resumes: resumeProfiles,
};

export const fieldNoteByIdOrAlias = new Map<string, FieldNote>(
  fieldNotes.flatMap((note) => (
    [note.id, ...(note.aliases ?? [])].map((id) => [id, note] as const)
  )),
);
