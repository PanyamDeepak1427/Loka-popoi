export interface DocFeatureSection {
  id: string;
  number: string;
  title: string;
  category: string;
  overview: string;
  whereToFind: string;
  howItWorks: string[];
  capabilities: string[];
}

export const POPOI_FEATURE_DOCS: DocFeatureSection[] = [
  {
    id: 'workflow-overview',
    number: '01',
    title: 'POPOI End-to-End Product Workflow',
    category: 'Core Platform',
    overview:
      'POPOI is an AI-powered product design, development, and automated QA platform built around a 5-stage lifecycle: Prompt > Design > Development > Testing > Deployment.',
    whereToFind: 'Displayed across the welcome flow, canvas workspace, Code Mode, Test Run, and Preview.',
    howItWorks: [
      'Prompt: Describe what you want to build in the AI Assistant, import a PRD, clone a website, or upload an existing codebase.',
      'Design: POPOI generates structured multi-page UI screens arranged on an interactive infinite canvas.',
      'Development: Switch to Code Mode to inspect and edit the generated source files in a VS Code-style workspace.',
      'Testing: Open Test Run from the top-right bar to run automated QA checks and apply AI-generated fixes.',
      'Deployment & Preview: Launch your app in a standalone localhost tab or export the full project package.',
    ],
    capabilities: [
      'Single-workspace flow from idea to tested application',
      'Pitch-black dark UI with high-contrast white typography and icons',
      'Persistent local workspace state across projects and chat sessions',
    ],
  },
  {
    id: 'my-workplace',
    number: '02',
    title: 'My WorkPlace (Project Dashboard)',
    category: 'Project Management',
    overview:
      'My WorkPlace is a full-page project management dashboard showing all active and previously worked-on projects in medium-sized cards with timestamps and team member counts.',
    whereToFind: 'Top item of the left navigation bar (above Select & Move).',
    howItWorks: [
      'Click My WorkPlace in the left navbar to open the full-page project dashboard.',
      'Browse existing project cards showing project name, company, last updated date/time, and team member count.',
      'Click any project card to load it onto the Design Canvas, or click New Project to open the right-side creation drawer.',
      'Fill in Project Name, Company Name, and Add Members, then click Save to initialize the project.',
    ],
    capabilities: [
      'Medium card layout for active and historical projects',
      'Date, time, and team member count indicators per project',
      'Slide-over New Project form from the right side',
    ],
  },
  {
    id: 'design-canvas',
    number: '03',
    title: 'Design Canvas & Screen Hierarchy',
    category: 'Design & Layout',
    overview:
      'The Design Canvas lets you view, organize, connect, and inspect every generated screen in a structured hierarchy: Main Home page > subpages > subpages inside subpages.',
    whereToFind: 'Main workspace area, paired with the left Screens Panel and right Inspector Panel.',
    howItWorks: [
      'Generate or import a product to populate interconnected screen cards on the canvas.',
      'Use the Screens Panel to navigate the parent-child hierarchy of pages and subpages.',
      'Use the zoom controls positioned above the prompt bar (middle-bottom of the canvas) to zoom in, zoom out, or reset view.',
      'Click the down-arrow button on the prompt box whenever you want to collapse and hide the prompt bar for more canvas space.',
    ],
    capabilities: [
      'Infinite pan and zoom canvas with interactive Minimap',
      'Hierarchical multi-page screen generation (Home > Subpages > Nested Subpages)',
      'Screen Card editing, Screen Editor Modal, and Inspector Panel controls',
    ],
  },
  {
    id: 'left-toolbar',
    number: '04',
    title: 'Left Navigation Bar & Canvas Tools',
    category: 'Navigation',
    overview:
      'The collapsible left toolbar provides quick access to project switching, canvas manipulation tools, and your Profile menu.',
    whereToFind: 'Left edge of the workspace.',
    howItWorks: [
      'Click the Collapse Arrow button at the top-right edge of the left navbar to expand or collapse labels.',
      'Access My WorkPlace at the top, followed by Select & Move, Hand/Pan, Connect, and Comment tools.',
      'Access the Profile button pinned at the bottom of the left navbar for Settings, Provider Settings, Documentation, and Logout.',
    ],
    capabilities: [
      'Compact icon-only or expanded labeled sidebar modes',
      'Quick canvas tools for selection, panning, screen linking, and annotations',
      'Direct access to Profile, Settings, Provider Settings, and Documentation',
    ],
  },
  {
    id: 'code-mode',
    number: '05',
    title: 'Code Mode (VS Code Workspace)',
    category: 'Development',
    overview:
      'Code Mode transforms the canvas into a VS Code-style development workspace so you can browse project folders, inspect generated code, and edit files directly.',
    whereToFind: 'Top navigation bar mode switcher (Code Mode).',
    howItWorks: [
      'Click Code Mode in the top bar to switch from the visual canvas to the code editor.',
      'Browse the file tree on the left and click any file to view or edit its source code.',
      'Use the AI Assistant alongside Code Mode to request refactors, bug fixes, or new components.',
    ],
    capabilities: [
      'Multi-file project explorer and syntax-highlighted editor',
      'Supports both AI-generated projects and uploaded external codebases',
      'Seamless switching back to Design Canvas at any time',
    ],
  },
  {
    id: 'standalone-preview',
    number: '06',
    title: 'Standalone Localhost Preview',
    category: 'Development',
    overview:
      'Preview renders your built POPOI application in a clean, isolated localhost browser tab—without showing POPOI editor chrome—just like previewing a live VS Code dev server.',
    whereToFind: 'Top navigation bar → Preview button.',
    howItWorks: [
      'Click Preview in the top navigation bar after generating or importing screens.',
      'POPOI opens a new browser tab pointing to the dedicated localhost preview route.',
      'Interact with the rendered application pages and navigation directly in the browser.',
    ],
    capabilities: [
      'Clean full-page application preview without canvas UI clutter',
      'Opens in a separate localhost tab for realistic end-user testing',
    ],
  },
  {
    id: 'ai-assistant',
    number: '07',
    title: 'AI Assistant & Prompt Bar',
    category: 'AI Interaction',
    overview:
      'The right-side AI Assistant handles real-time conversation, screen generation, code updates, and multi-model execution with persistent chat history.',
    whereToFind: 'Right side of the workspace (and in Code Mode).',
    howItWorks: [
      'Type any greeting, question, or build instruction in the prompt box and press Send.',
      'Simple greetings (e.g., "Hi" or "Hello") receive fast, natural conversational replies.',
      'Build requests display a "Processing" status while generating screens and code.',
      'All messages are saved with timestamps in your chat history so you can scroll back and recall earlier responses.',
    ],
    capabilities: [
      'Real-time conversational replies plus full project/screen generation',
      'Persisted chat history with user/POPOI labels and timestamps',
      'Add (+) popup menu for Website Cloner, Upload Codebase, PRD Upload, and Templates',
    ],
  },
  {
    id: 'website-cloner',
    number: '08',
    title: 'Website Cloner (Import Live Website)',
    category: 'Import Tools',
    overview:
      'Website Cloner fetches live websites by URL and reconstructs their pages, layout structure, visual elements, and animations onto the POPOI canvas.',
    whereToFind: 'AI Assistant Add (+) menu → Import Website.',
    howItWorks: [
      'Click the Add (+) button in the prompt bar and select Import Website.',
      'Paste the target website URL and start the import.',
      'POPOI fetches and parses the site structure, routes, and styles, then generates editable screens on your canvas.',
    ],
    capabilities: [
      'Extracts multi-page structure and visual styling from live URLs',
      'Converts imported pages into editable POPOI screens and code',
    ],
  },
  {
    id: 'upload-codebase',
    number: '09',
    title: 'Upload Codebase (Import Existing Project)',
    category: 'Import Tools',
    overview:
      'Upload Codebase allows you to bring a half-built or external project into POPOI. POPOI reads the uploaded codebase end-to-end and renders it on the canvas so you can continue building.',
    whereToFind: 'AI Assistant Add (+) menu → Upload Code File / Project.',
    howItWorks: [
      'Click the Add (+) button in the prompt bar and choose Upload Codebase.',
      'Select your project files or archive (supports large project uploads).',
      'POPOI reads the files end-to-end, maps routes/components, and implements the product directly on your canvas and in Code Mode.',
    ],
    capabilities: [
      'End-to-end parsing of uploaded source files and project archives',
      'Continue developing external or half-finished projects inside POPOI',
    ],
  },
  {
    id: 'prd-templates',
    number: '10',
    title: 'PRD Upload & Built-in Templates',
    category: 'Import Tools',
    overview:
      'Jumpstart new applications by uploading Product Requirement Documents (PRDs) or choosing from ready-made POPOI templates.',
    whereToFind: 'AI Assistant Add (+) menu → Upload PRD / Templates.',
    howItWorks: [
      'Select Upload PRD to attach a specification document and let POPOI turn requirements into screens.',
      'Or select Templates to browse pre-built starter layouts and load one onto the canvas immediately.',
    ],
    capabilities: [
      'Requirement-to-screen generation from uploaded documents',
      'Instant starter templates across common app categories',
    ],
  },
  {
    id: 'provider-settings',
    number: '11',
    title: 'Provider Settings Dashboard',
    category: 'AI Configuration',
    overview:
      'Provider Settings is a dedicated full-page control center for managing AI providers, API keys, live model catalogs, token usage analytics, and custom model lists.',
    whereToFind: 'Left Navbar → Profile → Provider Settings.',
    howItWorks: [
      'Dashboard: View total providers, total free vs. paid models, total input/output tokens, and usage graphs.',
      'Providers & Models: Select any Free Provider (OpenRouter, Google AI Studio, Groq, Cerebras, NVIDIA NIM, Cloudflare Workers AI, SambaNova) or Paid Provider (OpenAI, Anthropic, DeepSeek, Mistral AI).',
      'Click a provider to open its key/login page, paste your API key, and click Save Key & Load Models. The "Need to Login" badge disappears only after a valid key is connected and models load.',
      'Click + Add Provider to register additional custom OpenAI-compatible providers.',
      'Usages: Inspect token usage bar charts, provider/model breakdowns, and success/error request logs.',
    ],
    capabilities: [
      'Supports both Free and Paid AI providers with live model discovery',
      'Strict "Need to Login" status until API key verification completes',
      'Real-time token input/output tracking and error/success usage logs',
    ],
  },
  {
    id: 'my-models',
    number: '12',
    title: 'My Models & Smart Model Selection',
    category: 'AI Configuration',
    overview:
      'My Models lets you curate custom lists of models from different providers, assign each model to a specific type of work, and enable automatic model routing in the prompt bar.',
    whereToFind: 'Profile → Provider Settings → My Models (and in the Prompt Bar Model selector).',
    howItWorks: [
      'In My Models, browse the 4 compact scrollable columns: Providers, Models, My List, and Assign Work.',
      'Select a provider in column 1, click + on any model in column 2 to add it to My List, and assign its work role (e.g., Design, Development, Testing, Code Review) in column 4.',
      'Click Create List to open the right sidebar, enter a List Name and Project Name, and click Save. Created lists appear with a Delete button.',
      'In the AI Assistant model popup, select your saved list or turn on the "Smart Model Selection" toggle so POPOI automatically chooses the assigned model and handles failover for each task.',
    ],
    capabilities: [
      '4-column visual builder with internal scrollbars',
      'Named project-specific model lists with Save and Delete controls',
      'Task-based model routing (Design, Development, Testing, etc.) via Auto toggle',
    ],
  },
  {
    id: 'test-run',
    number: '13',
    title: 'Test Run (AI-Powered QA & Auto-Fix)',
    category: 'Testing & QA',
    overview:
      'Test Run is a full-screen automated testing engine that analyzes your POPOI project or an uploaded external ZIP, generates test scripts, runs 8 testing categories, and provides AI Auto-Fix.',
    whereToFind: 'Top navigation bar (top-right) → Test Run button.',
    howItWorks: [
      'Choose Project Source: Test Current POPOI Project or upload an External Project ZIP.',
      'Select a Testing Model from the Testing Model Pool dropdown (Flint 1.1, Nemotron 3.5 Lightning, Nemotron 3 Nano Omni, Raven-1) and configure categories, environment, and viewport.',
      'Click Run the Test to execute Functional, Performance, Code Quality, SEO, Security, Compatibility, Accessibility, and Regression tests.',
      'Use the built-in QA Assistant prompt box inside Test Run to ask questions or trigger targeted checks.',
      'Inspect overall quality score, category cards, generated test scripts, execution logs, and detected issues.',
      'Use AI Auto-Fix to Review, Approve, Reject, Apply Approved Fixes, Re-run Regression Tests, compare Testing History, and Export PDF Reports.',
    ],
    capabilities: [
      '8 comprehensive testing categories with individual scores and logs',
      'Generated test scripts stored per test case',
      'Safe AI Auto-Fix workflow with user approval and regression re-testing',
      'Testing History comparison and downloadable PDF QA reports',
    ],
  },
  {
    id: 'share-export',
    number: '14',
    title: 'Share, Invite & Export',
    category: 'Collaboration & Delivery',
    overview:
      'Collaborate with teammates and export your finished application code or shareable preview links.',
    whereToFind: 'Top navigation bar → Share / Invite / Export buttons.',
    howItWorks: [
      'Click Invite to add team members to your project.',
      'Click Share to generate a shareable link to the shared project view.',
      'Click Export to package and download your generated project files.',
    ],
    capabilities: [
      'Shareable project view route (/shared)',
      'Team member invitations',
      'Project source code export',
    ],
  },
  {
    id: 'profile-auth',
    number: '15',
    title: 'Authentication, Profile Settings & Shortcuts',
    category: 'Account & System',
    overview:
      'Manage your POPOI account, login methods, security credentials, support complaints, and keyboard shortcuts.',
    whereToFind: 'Left Navbar → Profile → Settings (and /login, /signup).',
    howItWorks: [
      'Authentication: Sign up with Email, Password, and Re-enter Password, or log in via Email, Google, or X. Clicking Logout clears the session and redirects to /login.',
      'Profile Settings: Update your User Name and Mail Address, inspect/change your password with a live strength meter, or submit a complaint/support ticket.',
      'Keyboard Tab & Data Tab: View all canvas/editor shortcuts, configure grid/minimap preferences, or clear/reset project data.',
    ],
    capabilities: [
      'Full Login, Signup (with password confirmation), Social Auth links, and Logout',
      'Password strength validation and built-in Complaint Ticket tracker',
      'Dark-only pitch-black interface across the entire app',
    ],
  },
];

export function buildPopoiDocumentationMarkdown(): string {
  const header = [
    '# POPOI — Complete Product Documentation',
    '',
    '> Comprehensive feature-by-feature guide to POPOI (`Prompt > Design > Development > Testing > Deployment`).',
    '',
    '---',
    '',
  ];

  const body = POPOI_FEATURE_DOCS.flatMap((sec) => [
    `## ${sec.number}. ${sec.title}`,
    `**Category:** ${sec.category}  `,
    `**Where to Find:** ${sec.whereToFind}`,
    '',
    sec.overview,
    '',
    '### How It Works',
    ...sec.howItWorks.map((step, i) => `${i + 1}. ${step}`),
    '',
    '### Key Capabilities',
    ...sec.capabilities.map((cap) => `- ${cap}`),
    '',
    '---',
    '',
  ]);

  return [...header, ...body].join('\n');
}
