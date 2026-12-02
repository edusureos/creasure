import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Blocks,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  Compass,
  ClipboardCheck,
  Code2,
  GraduationCap,
  Layers3,
  Lightbulb,
  LockKeyhole,
  Menu,
  Network,
  Pause,
  Play,
  Rocket,
  ShieldCheck,
  Sparkles,
  Users,
  WalletCards,
  Workflow,
  X,
} from 'lucide-react';
import { motion, useReducedMotion, useSpring } from 'framer-motion';
import './technology-site.css';

const navigation = [
  { label: 'About', href: '/about', key: 'about' },
  { label: 'Services', href: '/services', key: 'services' },
  { label: 'Products', href: '/products', key: 'products' },
  { label: 'Projects', href: '/projects', key: 'projects' },
  { label: 'Team', href: '/team', key: 'team' },
  { label: 'Innovation Lab', href: '/lab', key: 'lab' },
  { label: 'News', href: '/news', key: 'news' },
  { label: 'Careers', href: '/careers', key: 'careers' },
  { label: 'Contact', href: '/contact', key: 'contact' },
];
const copyrightYear = new Date().getFullYear();

const genesisSteps = [
  { title: 'Idea', icon: Lightbulb, detail: 'Start with a clear problem or a possibility worth exploring.' },
  { title: 'Design', icon: Compass, detail: 'Shape the experience around the people who will use it.' },
  { title: 'Development', icon: Code2, detail: 'Build the right-sized solution with a thoughtful technical foundation.' },
  { title: 'Innovation', icon: Sparkles, detail: 'Test, learn, and improve the idea as it takes form.' },
  { title: 'Impact', icon: Network, detail: 'Connect the finished experience to the people and work it is meant to support.' },
];

const serviceAreas = [
  {
    title: 'Software & product development',
    description: 'Turn a defined need into a considered software experience, from early structure through implementation.',
    icon: Blocks,
    tag: 'Build',
  },
  {
    title: 'Websites & web applications',
    description: 'Create responsive, accessible websites and web applications with clear user journeys.',
    icon: Code2,
    tag: 'Web',
  },
  {
    title: 'Education technology',
    description: 'Design connected tools for students, educators, and the institutions that support them.',
    icon: GraduationCap,
    tag: 'EdTech',
  },
  {
    title: 'Workflow automation',
    description: 'Explore practical ways to simplify repetitive steps and make everyday processes easier to follow.',
    icon: Workflow,
    tag: 'Automation',
  },
  {
    title: 'AI exploration',
    description: 'Assess AI-assisted ideas against a real use case. No public AI product is currently represented here.',
    icon: Sparkles,
    tag: 'Exploratory',
  },
];

const portalModules = [
  { title: 'Attendance', icon: ClipboardCheck },
  { title: 'Timetable', icon: CalendarDays },
  { title: 'Fee management', icon: WalletCards },
  { title: 'Progress reports', icon: BookOpen },
];

const team = [
  { name: 'Prince Chaudhary', role: 'Founder', description: 'Leads the company vision, ideas, and direction.', image: '/team/prince-chaudhary.jpg' },
  { name: 'Rajkumar Kushwaha', role: 'Manager', description: 'Coordinates teams, responsibilities, and project delivery.', image: '/team/rajkumar-kushwaha.jpg' },
  { name: 'Anushka Sharma', role: 'Frontend Head', description: 'Shapes polished, accessible, and interactive user experiences.', image: '/team/anushka-sharma.jpg' },
  { name: 'Radhika Singhal', role: 'Backend Head', description: 'Builds reliable systems, APIs, and application foundations.', image: '/team/radhika-singhal.jpg' },
];

const routes = {
  '/': 'home',
  '/about': 'about',
  '/services': 'services',
  '/solutions': 'services',
  '/institutions': 'services',
  '/products': 'products',
  '/projects': 'projects',
  '/team': 'team',
  '/lab': 'lab',
  '/innovation-lab': 'lab',
  '/idea-studio': 'ideaStudio',
  '/careers': 'careers',
  '/news': 'news',
  '/contact': 'contact',
  '/privacy': 'privacy',
  '/terms': 'terms',
};

const pageMetadata = {
  home: ['Creasure Technologies — Creating Ideas. Building the Future.', 'Creasure Technologies develops thoughtful digital experiences, including the CreaSure education portal.'],
  about: ['About Creasure Technologies', 'Learn about Creasure Technologies, its direction, values, and evolution from EduSure OS to CreaSure.'],
  services: ['Services — Creasure Technologies', 'Explore Creasure Technologies service areas in software, web applications, education technology, and automation.'],
  products: ['Products — Creasure Technologies', 'Explore the existing CreaSure education portal and its available student and institution workflows.'],
  projects: ['Projects — Creasure Technologies', 'See the currently documented CreaSure portal project and its verified frontend technologies.'],
  team: ['Our Team — Creasure Technologies', 'Meet the Creasure Technologies team using the names and roles provided by the company.'],
  lab: ['Innovation Lab — Creasure Technologies', 'Explore the public-facing Genesis, Universe, and Idea Studio concepts, with experimental work clearly identified.'],
  ideaStudio: ['Idea Studio — Creasure Technologies', 'Create a structured project brief locally in your browser. Briefs are not submitted to a server.'],
  careers: ['Careers — Creasure Technologies', 'See current career and collaboration information from Creasure Technologies.'],
  news: ['News — Creasure Technologies', 'Official Creasure Technologies announcements and updates.'],
  contact: ['Contact — Creasure Technologies', 'Find current collaboration options and learn which contact channels are not yet configured.'],
  privacy: ['Privacy — Creasure Technologies', 'Privacy information for the Creasure Technologies public website.'],
  terms: ['Terms — Creasure Technologies', 'Terms information for the Creasure Technologies public website.'],
};

function Brand() {
  return (
    <a className="ct-brand" href="/" aria-label="Creasure Technologies home">
      <img className="ct-brand-logo" src="/creasure-technologies-logo.png" alt="" />
    </a>
  );
}

function SiteHeader({ active }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="ct-header">
      <div className="ct-header-inner">
        <Brand />
        <button
          className="ct-menu-toggle"
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="ct-primary-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav id="ct-primary-navigation" className={`ct-nav${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
          {navigation.map((item) => (
            <a
              key={item.key}
              href={item.href}
              aria-current={active === item.key ? 'page' : undefined}
              onClick={() => setMenuOpen(false)}
            >
              {item.label}
            </a>
          ))}
          <a className="ct-nav-portal" href="/login.html">
            Portal login <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </nav>
      </div>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="ct-footer">
      <div className="ct-footer-main ct-container">
        <div className="ct-footer-intro">
          <Brand />
          <p>Creating ideas. Building the future — with technology shaped around real people and needs.</p>
          <a className="ct-footer-idea-link" href="/idea-studio">Bring an idea to the studio <ArrowUpRight size={15} /></a>
        </div>
        <div className="ct-footer-link-group">
          <strong>Explore</strong>
          {navigation.slice(0, 5).map((item) => <a key={item.key} href={item.href}>{item.label}</a>)}
        </div>
        <div className="ct-footer-link-group">
          <strong>Company</strong>
          {navigation.slice(5).map((item) => <a key={item.key} href={item.href}>{item.label}</a>)}
        </div>
        <div className="ct-footer-link-group">
          <strong>Portal</strong>
          <a href="/login.html">Existing portal login <ArrowUpRight size={13} /></a>
          <a href="/privacy">Privacy information</a>
          <a href="/terms">Terms information</a>
        </div>
      </div>
      <div className="ct-footer-bottom ct-container">
        <span>© {copyrightYear} Creasure Technologies</span>
        <span>Creating Ideas. Building the Future.</span>
      </div>
    </footer>
  );
}

function Reveal({ children, className = '', delay = 0, as = 'div', pop = false, animateOnMount = false, ...props }) {
  const reduceMotion = useReducedMotion();
  const Component = motion[as] || motion.div;
  const visibleState = { opacity: 1, y: 0, ...(pop ? { scale: 1 } : {}) };
  return (
    <Component
      className={className}
      initial={reduceMotion ? false : { opacity: 0, y: pop ? 24 : 18, ...(pop ? { scale: 0.9 } : {}) }}
      animate={animateOnMount ? visibleState : undefined}
      whileInView={animateOnMount ? undefined : visibleState}
      viewport={animateOnMount ? undefined : { once: true, amount: pop ? 0.55 : 0.14 }}
      transition={{ duration: reduceMotion ? 0 : 0.55, delay: reduceMotion ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
      {...props}
    >
      {children}
    </Component>
  );
}

function Eyebrow({ children, className = '' }) {
  return <span className={`ct-eyebrow ${className}`}>{children}</span>;
}

function SectionHeading({ eyebrow, title, copy, className = '' }) {
  return (
    <div className={`ct-section-heading ${className}`}>
      {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
      <h2>{title}</h2>
      {copy && <p>{copy}</p>}
    </div>
  );
}

function PageIntro({ eyebrow, title, copy, children, visual, className = '' }) {
  return (
    <section className={`ct-page-intro ct-container ${className}`}>
      <Reveal>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1>{title}</h1>
        <p>{copy}</p>
        {children && <div className="ct-page-intro-actions">{children}</div>}
      </Reveal>
      {visual}
    </section>
  );
}

function ButtonLink({ href, children, secondary = false, ...props }) {
  const reduceMotion = useReducedMotion();
  const x = useSpring(0, { stiffness: 220, damping: 22 });
  const y = useSpring(0, { stiffness: 220, damping: 22 });

  const handlePointerMove = (event) => {
    if (secondary || reduceMotion || event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    x.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 7);
    y.set(((event.clientY - bounds.top) / bounds.height - 0.5) * 7);
  };

  const resetPointer = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.a
      className={`ct-button${secondary ? ' ct-button-secondary' : ''}`}
      href={href}
      style={secondary ? undefined : { x, y }}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
      {...props}
    >
      {children}
    </motion.a>
  );
}

function TextRevealLine({ children, accent = false, delay = 0 }) {
  const reduceMotion = useReducedMotion();

  return (
    <span className={`ct-home-title-line${accent ? ' is-accent' : ''}`}>
      <motion.span
        initial={reduceMotion ? false : { y: '110%' }}
        animate={{ y: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.72, delay: reduceMotion ? 0 : delay, ease: [0.22, 1, 0.36, 1] }}
      >
        {children}
      </motion.span>
    </span>
  );
}

function GenesisVisual({ compact = false }) {
  const [activeStep, setActiveStep] = useState(0);
  const active = genesisSteps[activeStep];
  const ActiveIcon = active.icon;

  return (
    <div className={`ct-genesis${compact ? ' ct-genesis-compact' : ''}`} role="group" aria-label="Interactive Creasure Genesis idea journey">
      <div className="ct-genesis-glow" aria-hidden="true" />
      <div className="ct-genesis-orbit ct-genesis-orbit-outer" aria-hidden="true" />
      <div className="ct-genesis-orbit ct-genesis-orbit-inner" aria-hidden="true" />
      <div className="ct-genesis-core">
        <div className="ct-genesis-book-buddy" aria-hidden="true">
          <span className="ct-genesis-book-page book-page-left"><ActiveIcon size={compact ? 16 : 19} /></span>
          <span className="ct-genesis-book-page book-page-right">
            <i className="book-eye eye-one" /><i className="book-eye eye-two" />
            <i className="book-cheek cheek-one" /><i className="book-cheek cheek-two" />
            <i className="book-smile" />
          </span>
        </div>
        <strong>{active.title}</strong>
        <small>IDEA TO IMPACT</small>
      </div>
      <div className="ct-genesis-step-list" role="group" aria-label="Choose a stage">
        {genesisSteps.map(({ title, icon: Icon }, index) => (
          <button
            className={`ct-genesis-step${activeStep === index ? ' is-active' : ''}`}
            type="button"
            key={title}
            aria-pressed={activeStep === index}
            onClick={() => setActiveStep(index)}
          >
            <span className="ct-genesis-step-icon"><Icon size={15} /></span>
            <span>{title}</span>
            {index < genesisSteps.length - 1 && <ArrowRight className="ct-genesis-step-arrow" size={13} aria-hidden="true" />}
          </button>
        ))}
      </div>
      <p className="ct-genesis-detail" aria-live="polite">{active.detail}</p>
    </div>
  );
}

function PortalPreview() {
  return (
    <div className="ct-portal-preview" aria-label="Illustrative preview of the CreaSure education portal">
      <div className="ct-preview-topbar">
        <span className="ct-preview-mark"><Layers3 size={15} /></span>
        <strong>CreaSure <small>PORTAL</small></strong>
        <span className="ct-preview-status"><i /> PREVIEW</span>
      </div>
      <div className="ct-preview-body">
        <aside className="ct-preview-sidebar">
          <span className="ct-preview-user"><GraduationCap size={16} /> Student view</span>
          {portalModules.map(({ title, icon: Icon }, index) => (
            <span className={index === 0 ? 'is-selected' : ''} key={title}><Icon size={14} /> {title}</span>
          ))}
        </aside>
        <div className="ct-preview-content">
          <div className="ct-preview-greeting">
            <div><small>EDUCATION, CONNECTED</small><h3>Your school, in view.</h3></div>
            <span className="ct-preview-avatar"><Users size={16} /></span>
          </div>
          <div className="ct-preview-cards">
            {portalModules.slice(0, 3).map(({ title, icon: Icon }) => (
              <div className="ct-preview-card" key={title}>
                <Icon size={16} />
                <span>{title}</span>
                <i className="ct-preview-line" /><i className="ct-preview-line short" />
              </div>
            ))}
          </div>
          <div className="ct-preview-chart">
            <div><strong>Academic overview</strong><small>ILLUSTRATIVE</small></div>
            <svg viewBox="0 0 480 96" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id="ct-preview-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#38bdf8" stopOpacity=".3" /><stop offset="100%" stopColor="#38bdf8" stopOpacity="0" /></linearGradient></defs>
              <path d="M0 72 C54 68 64 54 112 61 S168 48 204 48 S250 58 294 34 S352 49 390 25 S442 37 480 10 V96 H0 Z" fill="url(#ct-preview-fill)" />
              <path d="M0 72 C54 68 64 54 112 61 S168 48 204 48 S250 58 294 34 S352 49 390 25 S442 37 480 10" fill="none" stroke="#38bdf8" strokeWidth="2" />
            </svg>
          </div>
        </div>
      </div>
      <p className="ct-preview-disclaimer">Illustrative interface · not live student data</p>
    </div>
  );
}

function UniverseCard({ number, icon: Icon, title, description, href, status }) {
  return (
    <Reveal className="ct-universe-card">
      <a href={href} aria-label={`${title}: ${description}`}>
        <span className="ct-universe-number">{number}</span>
        <span className="ct-universe-icon"><Icon size={21} /></span>
        <span className="ct-universe-status">{status}</span>
        <strong>{title}</strong>
        <span className="ct-universe-description">{description}</span>
        <span className="ct-card-link">Explore <ArrowUpRight size={15} /></span>
      </a>
    </Reveal>
  );
}

function TeamCards({ preview = false }) {
  const visibleTeam = preview ? team.slice(0, 3) : team;
  return (
    <div className={`ct-team-grid${preview ? ' ct-team-grid-preview' : ' ct-team-path-stations'}`}>
      {visibleTeam.map((member, index) => {
        const initials = member.name.split(' ').map((part) => part[0]).join('');
        return (
          <Reveal className={`ct-team-card${preview ? '' : ' ct-team-card-featured'}`} key={member.name} delay={index * 0.28} pop={!preview} animateOnMount={!preview}>
            {preview ? (
              <div className={`ct-team-monogram ct-team-monogram-${index + 1}`} aria-hidden="true">
                <span>{initials}</span><i />
              </div>
            ) : (
              <img className="ct-team-photo" src={member.image} alt={`Portrait of ${member.name}`} loading={preview ? 'lazy' : 'eager'} />
            )}
            <div className="ct-team-card-copy">
              {preview && <span className="ct-team-index">0{index + 1} / TEAM</span>}
              <h3>{member.name}</h3>
              <p>{member.role}</p>
              {!preview && <small>{member.description}</small>}
            </div>
            <ArrowUpRight className="ct-team-arrow" size={16} aria-hidden="true" />
          </Reveal>
        );
      })}
    </div>
  );
}

function TeamScrollSection({ children }) {
  const reduceMotion = useReducedMotion();
  const [isPaused, setIsPaused] = useState(false);

  const sectionClass = `ct-team-scroll-section${reduceMotion ? ' is-static' : ' is-active'}${isPaused ? ' is-paused' : ''}`;

  return (
    <section className={sectionClass}>
      <div className="ct-team-scroll-viewport ct-container">
        <div className="ct-team-scroll-cue">
          <p>Profiles move continuously along the path</p>
          {!reduceMotion && (
            <button
              className="ct-team-scroll-toggle"
              type="button"
              aria-label={isPaused ? 'Resume team profile scroll' : 'Pause team profile scroll'}
              aria-pressed={isPaused}
              onClick={() => setIsPaused((paused) => !paused)}
            >
              {isPaused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
              <span>{isPaused ? 'Play' : 'Pause'}</span>
            </button>
          )}
        </div>
        <div className="ct-team-scroll-track">
          {Array.from({ length: reduceMotion ? 1 : 2 }, (_, index) => (
            <div key={index} className="ct-team-scroll-content" aria-hidden={index > 0}>
              <svg className="ct-team-path-art" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id={`ct-team-path-gradient-${index}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#f43f5e" />
                    <stop offset="16.67%" stopColor="#fb923c" />
                    <stop offset="33.33%" stopColor="#facc15" />
                    <stop offset="50%" stopColor="#4ade80" />
                    <stop offset="66.67%" stopColor="#38bdf8" />
                    <stop offset="83.33%" stopColor="#8b5cf6" />
                    <stop offset="100%" stopColor="#f43f5e" />
                  </linearGradient>
                </defs>
                <path className="ct-team-path-outline ct-team-path-desktop" d="M0 380 C45 380 45 210 95 210 C165 210 220 380 345 380 C470 380 520 210 595 210 C670 210 720 380 845 380 C900 380 950 380 1000 380" />
                <path className="ct-team-path-line ct-team-path-desktop" style={{ stroke: `url(#ct-team-path-gradient-${index})` }} d="M0 380 C45 380 45 210 95 210 C165 210 220 380 345 380 C470 380 520 210 595 210 C670 210 720 380 845 380 C900 380 950 380 1000 380" />
                <path className="ct-team-path-highlight ct-team-path-desktop" style={{ stroke: `url(#ct-team-path-gradient-${index})` }} d="M0 380 C45 380 45 210 95 210 C165 210 220 380 345 380 C470 380 520 210 595 210 C670 210 720 380 845 380 C900 380 950 380 1000 380" />
                <path className="ct-team-path-outline ct-team-path-mobile" d="M0 330 C50 330 55 190 110 190 C170 190 220 330 345 330 C470 330 520 190 585 190 C650 190 710 330 825 330 C890 330 950 330 1000 330" />
                <path className="ct-team-path-line ct-team-path-mobile" style={{ stroke: `url(#ct-team-path-gradient-${index})` }} d="M0 330 C50 330 55 190 110 190 C170 190 220 330 345 330 C470 330 520 190 585 190 C650 190 710 330 825 330 C890 330 950 330 1000 330" />
                <path className="ct-team-path-highlight ct-team-path-mobile" style={{ stroke: `url(#ct-team-path-gradient-${index})` }} d="M0 330 C50 330 55 190 110 190 C170 190 220 330 345 330 C470 330 520 190 585 190 C650 190 710 330 825 330 C890 330 950 330 1000 330" />
              </svg>
              {children}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HeroGrowthIllustration() {
  const reduceMotion = useReducedMotion();
  const rotateX = useSpring(0, { stiffness: 120, damping: 22 });
  const rotateY = useSpring(0, { stiffness: 120, damping: 22 });
  const offsetX = useSpring(0, { stiffness: 120, damping: 22 });
  const offsetY = useSpring(0, { stiffness: 120, damping: 22 });

  const handlePointerMove = (event) => {
    if (reduceMotion || event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const horizontal = (event.clientX - bounds.left) / bounds.width - 0.5;
    const vertical = (event.clientY - bounds.top) / bounds.height - 0.5;
    rotateY.set(horizontal * 8);
    rotateX.set(vertical * -6);
    offsetX.set(horizontal * 5);
    offsetY.set(vertical * 5);
  };

  const resetPointer = () => {
    rotateX.set(0);
    rotateY.set(0);
    offsetX.set(0);
    offsetY.set(0);
  };

  return (
    <motion.div
      className="ct-hero-growth-model"
      aria-hidden="true"
      style={reduceMotion ? undefined : { rotateX, rotateY, x: offsetX, y: offsetY }}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
    >
      <span className="ct-hero-model-particle particle-one" />
      <span className="ct-hero-model-particle particle-two" />
      <span className="ct-hero-model-particle particle-three" />
      <svg viewBox="0 0 360 250" focusable="false">
        <defs>
          <filter id="ct-growth-shadow" x="-20%" y="-20%" width="150%" height="155%">
            <feDropShadow dx="0" dy="5" stdDeviation="3" floodColor="#0a192f" floodOpacity=".18" />
          </filter>
          <linearGradient id="ct-growth-blue" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#38bdf8" />
            <stop offset="1" stopColor="#0284c7" />
          </linearGradient>
          <linearGradient id="ct-growth-navy" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#0284c7" />
            <stop offset="1" stopColor="#0a192f" />
          </linearGradient>
        </defs>
        <g filter="url(#ct-growth-shadow)" stroke="#0a192f" strokeWidth="3" strokeLinejoin="round">
          <g transform="translate(7 8)" opacity=".55">
            <path d="M22 43h38c-4-13 3-22 14-22s18 9 14 22h39v38c13-4 22 3 22 14s-9 18-22 14v39H89c4-13-3-22-14-22s-18 9-14 22H22v-39c-13 4-22-3-22-14s9-18 22-14z" fill="#0a192f" transform="translate(9 17)" />
            <path d="M111 43h39v38c13-4 22 3 22 14s-9 18-22 14v39h-39c4-13-3-22-14-22s-18 9-14 22H45v-39c13 4 22-3 22-14s-9-18-22-14V43h38c-4-13 3-22 14-22s18 9 14 22z" fill="#0a192f" transform="translate(9 17)" />
          </g>
          <path d="M22 43h38c-4-13 3-22 14-22s18 9 14 22h39v38c13-4 22 3 22 14s-9 18-22 14v39H89c4-13-3-22-14-22s-18 9-14 22H22v-39c-13 4-22-3-22-14s9-18 22-14z" fill="url(#ct-growth-blue)" transform="translate(9 17)" />
          <path d="M111 43h39v38c13-4 22 3 22 14s-9 18-22 14v39h-39c4-13-3-22-14-22s-18 9-14 22H45v-39c13 4 22-3 22-14s-9-18-22-14V43h38c-4-13 3-22 14-22s18 9 14 22z" fill="url(#ct-growth-navy)" transform="translate(9 17)" />
          <path d="M42 67h24m-10 88h28m55-88h13" fill="none" stroke="#fffdf6" strokeWidth="3" strokeLinecap="round" opacity=".55" />
        </g>
        <g stroke="#0a192f" strokeWidth="3" strokeLinejoin="round" filter="url(#ct-growth-shadow)">
          <path d="m179 192 7 6h25l-7-6z" fill="#0a192f" />
          <path d="m213 192 7 6h25l-7-6z" fill="#0a192f" />
          <path d="m247 192 7 6h25l-7-6z" fill="#0a192f" />
          <path d="m281 192 7 6h25l-7-6z" fill="#0a192f" />
          <path d="M179 192v-30h25v30z" fill="url(#ct-growth-blue)" />
          <path d="M213 192v-49h25v49z" fill="url(#ct-growth-navy)" />
          <path d="M247 192v-69h25v69z" fill="url(#ct-growth-blue)" />
          <path d="M281 192V94h25v98z" fill="url(#ct-growth-navy)" />
          <path d="M160 184c38-3 71-15 97-38 20-18 36-39 49-69" fill="none" stroke="#0a192f" strokeWidth="11" strokeLinecap="round" />
          <path d="m287 78 22-25 16 28z" fill="#0284c7" strokeLinecap="round" />
        </g>
        <path d="M164 206h155" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" opacity=".55" />
        <path d="M337 108l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM174 25l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#38bdf8" />
      </svg>
    </motion.div>
  );
}

function HomePage() {
  return (
    <>
      <section className="ct-hero">
        <div className="ct-hero-backdrop" aria-hidden="true" />
        <div className="ct-hero-inner ct-container">
          <div className="ct-hero-copy">
            <Reveal><Eyebrow><span className="ct-eyebrow-dot" /> CREASURE TECHNOLOGIES / IDEA TO IMPACT</Eyebrow></Reveal>
            <h1 className="ct-home-title">
              <TextRevealLine>Building an intelligent</TextRevealLine>
              <TextRevealLine accent delay={0.1}>education ecosystem</TextRevealLine>
            </h1>
            <Reveal delay={0.12}><p>We shape thoughtful digital experiences and technology for real needs — with the CreaSure education portal as our current product.</p></Reveal>
            <Reveal className="ct-hero-actions" delay={0.18}>
              <ButtonLink href="/idea-studio">Bring an idea <ArrowRight size={16} /></ButtonLink>
              <a className="ct-text-link" href="#universe">Explore Creasure <ArrowDownRight size={16} /></a>
            </Reveal>
            <Reveal className="ct-hero-meta" delay={0.24}>
              <span><i /> Creativity</span><ArrowRight size={13} /><span>Innovation</span><ArrowRight size={13} /><span>Transformation</span>
            </Reveal>
          </div>
          <Reveal className="ct-hero-visual" delay={0.12}><HeroGrowthIllustration /></Reveal>
        </div>
        <div className="ct-hero-bottom ct-container"><span>IDEA / DESIGN / DEVELOPMENT / IMPACT</span><span>SCROLL TO EXPLORE <ArrowDownRight size={14} /></span></div>
      </section>

      <div className="ct-module-marquee" role="img" aria-label={`CreaSure portal areas: ${portalModules.map(({ title }) => title).join(', ')}`}>
        <div className="ct-module-marquee-track" aria-hidden="true">
          {[0, 1].map((copy) => (
            <span key={copy}>
              {portalModules.map(({ title }) => <span className="ct-marquee-item" key={title}>{title}<i>✦</i></span>)}
            </span>
          ))}
        </div>
      </div>

      <section className="ct-section ct-intro-section ct-container">
        <Reveal className="ct-section-index"><span>01</span> / THE CREASURE IDEA</Reveal>
        <Reveal className="ct-intro-main"><h2>Technology should make <span>good ideas useful.</span></h2><p>Creasure Technologies is building a home for practical software, connected experiences, and products that make complex work feel clearer.</p></Reveal>
        <Reveal className="ct-intro-aside"><span className="ct-aside-icon"><Network size={20} /></span><strong>Creativity → Innovation → Transformation</strong><p>A direction for what we make — not a claim about outcomes we haven't measured.</p></Reveal>
      </section>

      <section className="ct-section ct-universe-section" id="universe">
        <div className="ct-container">
          <div className="ct-section-topline"><Eyebrow>02 / CREASURE UNIVERSE</Eyebrow><span>Explore what exists — and what is taking shape</span></div>
          <SectionHeading title={<>Connected by ideas.<br /><span>Grounded in real work.</span></>} copy="A connected view of the product, services, and project areas currently represented by Creasure." />
          <div className="ct-universe-grid">
            <UniverseCard number="01" icon={GraduationCap} title="CreaSure Portal" description="The existing student and institution education portal." href="/products" status="Existing product" />
            <UniverseCard number="02" icon={Code2} title="Technology services" description="Web, software, education technology, and workflow ideas." href="/services" status="Service areas" />
            <UniverseCard number="03" icon={Rocket} title="Projects & experiments" description="See the current project and the public concepts in the Lab." href="/projects" status="In progress" />
          </div>
        </div>
      </section>

      <section className="ct-section ct-product-section">
        <div className="ct-product-layout ct-container">
          <Reveal className="ct-product-copy">
            <Eyebrow>03 / OUR CURRENT PRODUCT</Eyebrow>
            <h2>A more connected view of <span>school life.</span></h2>
            <p>CreaSure brings student-facing academic information and institution workflows into one portal experience.</p>
            <ul className="ct-feature-list">
              {portalModules.map(({ title }) => <li key={title}><Check size={15} /> {title}</li>)}
            </ul>
            <div className="ct-product-actions"><ButtonLink href="/products">Explore the product <ArrowRight size={16} /></ButtonLink><a className="ct-text-link" href="/login.html"><LockKeyhole size={15} /> Existing portal login</a></div>
          </Reveal>
          <Reveal className="ct-product-art"><PortalPreview /></Reveal>
        </div>
      </section>

      <section className="ct-section ct-genesis-section ct-container" id="genesis">
        <div className="ct-genesis-heading">
          <Reveal><Eyebrow>04 / CREASURE GENESIS</Eyebrow><h2>From the first spark<br />to <span>something useful.</span></h2><p>Explore the stages of an idea becoming a considered digital experience.</p></Reveal>
        </div>
        <Reveal className="ct-genesis-demo"><GenesisVisual compact /></Reveal>
      </section>

      <section className="ct-section ct-services-band">
        <div className="ct-services-band-inner ct-container">
          <Reveal><Eyebrow>05 / HOW WE CAN HELP</Eyebrow><h2>Build what your idea <span>needs next.</span></h2><p>From a website to a connected product, start with the problem and shape the right-sized solution.</p><ButtonLink href="/services">Explore services <ArrowRight size={16} /></ButtonLink></Reveal>
          <Reveal className="ct-service-orbit" aria-hidden="true"><div className="ct-service-orbit-ring" /><span><Code2 size={21} /></span><i className="ct-service-orbit-node node-a"><Layers3 size={15} /></i><i className="ct-service-orbit-node node-b"><Workflow size={15} /></i><i className="ct-service-orbit-node node-c"><GraduationCap size={15} /></i></Reveal>
        </div>
      </section>

      <section className="ct-section ct-home-team ct-container">
        <div className="ct-home-team-heading">
          <Reveal><Eyebrow>06 / THE PEOPLE BEHIND CREASURE</Eyebrow><h2>Creative minds.<br /><span>Shared ambition.</span></h2></Reveal>
          <Reveal delay={0.08}><p>Meet the founder, manager, and technology leads guiding Creasure's growth.</p><ButtonLink href="/team" secondary>Meet our team <ArrowRight size={15} /></ButtonLink></Reveal>
        </div>
        <TeamCards preview />
      </section>

      <section className="ct-section ct-updates-section">
        <div className="ct-updates-inner ct-container">
          <div><Eyebrow>07 / NEWS & UPDATES</Eyebrow><h2>Good work deserves <span>good updates.</span></h2><p>Official announcements will appear here when they are ready to share.</p></div>
          <div className="ct-empty-update"><span className="ct-empty-icon"><CalendarDays size={19} /></span><strong>No public announcements yet</strong><span>We will share confirmed milestones and product news here.</span><a href="/news">Visit News & Updates <ArrowRight size={15} /></a></div>
        </div>
      </section>
      <FinalCta />
    </>
  );
}

function AboutPage() {
  return (
    <>
      <PageIntro
        eyebrow="About Creasure Technologies"
        title={<>Creating ideas.<br /><span>Building the future.</span></>}
        copy="Creasure Technologies is growing from an education technology foundation into a broader home for useful software and connected digital experiences."
        className="ct-about-page-intro"
        visual={
          <div className="ct-about-hero-art" aria-hidden="true">
            <span className="ct-about-hero-orbit ct-about-hero-orbit-outer" />
            <span className="ct-about-hero-orbit ct-about-hero-orbit-inner" />
            <div className="ct-about-hero-core"><Blocks size={42} /></div>
            <span className="ct-about-hero-node node-idea"><Lightbulb size={18} /></span>
            <span className="ct-about-hero-node node-build"><Code2 size={18} /></span>
            <span className="ct-about-hero-node node-connect"><Network size={18} /></span>
          </div>
        }
      />
      <section className="ct-section ct-about-purpose ct-container">
        <Reveal className="ct-about-purpose-lead"><Eyebrow>OUR PURPOSE</Eyebrow><h2>Make technology feel <span>more human.</span></h2></Reveal>
        <div className="ct-purpose-grid">
          <Reveal><span>01 / MISSION</span><h3>Turn useful ideas into technology that helps people move forward.</h3><p>We start with real needs, keep the experience clear, and build with care.</p></Reveal>
          <Reveal delay={0.08}><span>02 / VISION</span><h3>A future shaped by creativity, innovation, and meaningful transformation.</h3><p>Our ambition is to create practical digital experiences with room to grow.</p></Reveal>
        </div>
      </section>
      <section className="ct-section ct-values-section">
        <div className="ct-container"><SectionHeading eyebrow="WHAT GUIDES US" title={<>Make progress with <span>purpose.</span></>} />
          <div className="ct-values-grid">
            {[
              ['01', Sparkles, 'Curiosity', 'Stay open to better questions and new possibilities.'],
              ['02', ShieldCheck, 'Responsibility', 'Be clear about what a product does and how it is used.'],
              ['03', Users, 'People first', 'Design around the people who will use and depend on the work.'],
              ['04', Network, 'Connection', 'Bring ideas, disciplines, and useful systems closer together.'],
            ].map(([number, Icon, title, copy]) => <Reveal className="ct-value-card" key={number}><span>{number}</span><Icon size={20} /><h3>{title}</h3><p>{copy}</p></Reveal>)}
          </div>
        </div>
      </section>
      <section className="ct-section ct-journey-section ct-container">
        <Reveal className="ct-journey-copy"><Eyebrow>OUR JOURNEY</Eyebrow><h2>One foundation.<br /><span>A broader horizon.</span></h2><p>The steps below describe the company evolution shared in this brief. Specific dates and milestone claims have not been supplied.</p></Reveal>
        <div className="ct-journey-list">
          <Reveal className="ct-journey-item"><span className="ct-journey-marker">01</span><div><Eyebrow>FOUNDATION</Eyebrow><h3>EduSure OS</h3><p>The education portal's earlier identity and starting point.</p></div><span className="ct-journey-status">Earlier name</span></Reveal>
          <Reveal className="ct-journey-item" delay={0.06}><span className="ct-journey-marker">02</span><div><Eyebrow>EXISTING PRODUCT</Eyebrow><h3>CreaSure</h3><p>The current education portal for student and institution workflows.</p></div><span className="ct-journey-status">Portal</span></Reveal>
          <Reveal className="ct-journey-item" delay={0.12}><span className="ct-journey-marker">03</span><div><Eyebrow>COMPANY DIRECTION</Eyebrow><h3>Creasure Technologies</h3><p>A wider company identity for building technology beyond a single product.</p></div><span className="ct-journey-status">Now taking shape</span></Reveal>
        </div>
      </section>
      <section className="ct-section ct-founder-note ct-container">
        <Reveal><span className="ct-founder-icon"><Users size={19} /></span><Eyebrow>FOUNDER'S MESSAGE</Eyebrow><h2>A personal message from the founder is <span>not yet published.</span></h2><p>We will add approved words from Prince Chaudhary when they are available.</p></Reveal>
        <ButtonLink href="/team">Meet the team <ArrowRight size={16} /></ButtonLink>
      </section>
      <section className="ct-section ct-future-section ct-container">
        <Reveal><Eyebrow>LOOKING FORWARD</Eyebrow><h2>Build broader capabilities.<br /><span>Stay grounded in real needs.</span></h2></Reveal>
        <div className="ct-future-grid">
          <Reveal><Rocket size={21} /><h3>Expand useful products</h3><p>Grow beyond the current education portal into thoughtfully selected technology opportunities.</p></Reveal>
          <Reveal delay={0.06}><Network size={21} /><h3>Strengthen partnerships</h3><p>Collaborate with institutions and teams seeking clear, practical digital solutions.</p></Reveal>
          <Reveal delay={0.12}><Sparkles size={21} /><h3>Explore emerging technology</h3><p>Research AI and automation only where a verified use case supports their adoption.</p></Reveal>
        </div>
      </section>
    </>
  );
}

function StudentCharacter() {
  return (
    <svg className="ct-student-character" viewBox="0 0 280 340" aria-hidden="true">
      <ellipse cx="141" cy="320" rx="72" ry="11" fill="var(--ct-border)" />
      <path d="M88 166c-13 8-20 23-19 42l5 54h33l5-54-4-38z" fill="var(--ct-panel-raised)" stroke="var(--ct-border-strong)" strokeWidth="5" strokeLinejoin="round" />
      <path d="M108 246l-8 57 29 1 17-52m-7-8 12 59 30-4-9-56" fill="var(--ct-blue-dark)" stroke="var(--ct-border-strong)" strokeWidth="5" strokeLinejoin="round" />
      <path d="M96 296c-2 12-1 18 2 22h35l2-12-10-4-1-8zm55 3 2 14 35 1c3-5 2-12-3-18l-17 1-3-6z" fill="var(--ct-panel)" stroke="var(--ct-border-strong)" strokeWidth="5" strokeLinejoin="round" />
      <path d="M106 151c12-10 57-12 72 2l18 89c-27 17-79 18-108 0l6-63c1-13 4-22 12-28z" fill="var(--ct-blue)" stroke="var(--ct-border-strong)" strokeWidth="5" strokeLinejoin="round" />
      <path d="M106 165c-10 8-18 25-26 39l-15-6 14-35c7-15 17-22 28-20m68 20c13 4 25 15 34 31l-15 11-27-24" fill="var(--ct-blue)" stroke="var(--ct-border-strong)" strokeWidth="5" strokeLinejoin="round" />
      <path d="M78 198c-5 4-9 10-8 15 1 5 7 6 12 1l8-10m99-3c7-2 12 0 15 5 3 5 0 10-6 12l-12-5" fill="var(--ct-panel)" stroke="var(--ct-border-strong)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M39 184l58-8 5 27-58 10z" fill="var(--ct-violet)" stroke="var(--ct-border-strong)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M45 215l59-8 4 25-59 8z" fill="var(--ct-panel-raised)" stroke="var(--ct-border-strong)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M52 245l57-9 4 24-57 9z" fill="var(--ct-blue)" stroke="var(--ct-border-strong)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M66 188l24-3m-17 34 26-4m-19 34 24-4" stroke="var(--ct-border-strong)" strokeWidth="3" strokeLinecap="round" />
      <path d="M120 144v16l21 17 20-18-1-19z" fill="var(--ct-panel)" stroke="var(--ct-border-strong)" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="142" cy="89" r="39" fill="var(--ct-panel)" stroke="var(--ct-border-strong)" strokeWidth="5" />
      <path d="M104 87c-2-26 14-47 39-48 24-1 41 16 41 43-12-9-21-12-34-10-15 10-28 15-46 15z" fill="var(--ct-blue-dark)" stroke="var(--ct-border-strong)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M126 96h1m28 0h1" stroke="var(--ct-border-strong)" strokeWidth="6" strokeLinecap="round" />
      <path d="M133 110c6 5 12 5 18 0" fill="none" stroke="var(--ct-blue)" strokeWidth="4" strokeLinecap="round" />
      <path d="M104 83c-5 18-2 36 7 47m74-48c4 18 1 34-8 46" fill="none" stroke="var(--ct-border-strong)" strokeWidth="4" strokeLinecap="round" />
      <path d="M93 151c6-11 13-16 21-18m57 2c8 2 15 8 20 17" fill="none" stroke="var(--ct-border-strong)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function ServicesShowcaseVisual() {
  return (
    <Reveal className="ct-services-showcase-art" delay={0.12} aria-hidden="true">
      <div className="ct-services-showcase-scene">
        <div className="ct-services-showcase-orbit ct-services-showcase-orbit-outer" />
        <div className="ct-services-showcase-orbit ct-services-showcase-orbit-inner" />
        <div className="ct-student-hero-character"><StudentCharacter /></div>
        <div className="ct-service-float-card ct-service-float-card-learning">
          <BookOpen size={17} /><span>Curiosity begins</span>
        </div>
        <div className="ct-service-float-card ct-service-float-card-ideas">
          <Sparkles size={17} /><span>Ideas take shape</span>
        </div>
        <span className="ct-service-showcase-stamp"><Sparkles size={15} /> IDEA<br />INTO IMPACT</span>
      </div>
    </Reveal>
  );
}

function ServiceCard({ children, className, delay }) {
  const reduceMotion = useReducedMotion();
  const rotateX = useSpring(0, { stiffness: 180, damping: 22 });
  const rotateY = useSpring(0, { stiffness: 180, damping: 22 });

  const handlePointerMove = (event) => {
    if (reduceMotion || event.pointerType !== 'mouse') return;
    const bounds = event.currentTarget.getBoundingClientRect();
    rotateX.set(((event.clientY - bounds.top) / bounds.height - 0.5) * -5);
    rotateY.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 5);
  };

  const resetPointer = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <Reveal
      className={className}
      delay={delay}
      pop
      style={reduceMotion ? undefined : { rotateX, rotateY, transformPerspective: 900 }}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPointer}
    >
      {children}
    </Reveal>
  );
}

function ServicesShowcase() {
  return (
    <section className="ct-services-showcase ct-container" aria-labelledby="ct-services-showcase-title">
      <div className="ct-services-showcase-copy">
        <Reveal className="ct-services-showcase-eyebrow">
          <Eyebrow>CREASURE TECHNOLOGIES / SERVICES</Eyebrow>
        </Reveal>
        <h1 id="ct-services-showcase-title">
          <Reveal as="span" className="ct-services-showcase-title-banner" delay={0.08}>Technology that</Reveal>
          <Reveal as="span" className="ct-services-showcase-title-accent" delay={0.18}>moves ideas forward.</Reveal>
        </h1>
        <Reveal as="p" className="ct-services-showcase-description" delay={0.25}>
          Explore thoughtful software, web, and workflow solutions shaped around real needs.
        </Reveal>
        <Reveal className="ct-services-showcase-actions" delay={0.32}>
          <ButtonLink href="#service-areas">Explore services <ArrowDownRight size={16} /></ButtonLink>
          <ButtonLink href="/idea-studio" secondary>Describe your project <ArrowUpRight size={15} /></ButtonLink>
        </Reveal>
      </div>
      <ServicesShowcaseVisual />
    </section>
  );
}

function ServicesPage() {
  return (
    <>
      <ServicesShowcase />
      <section id="service-areas" className="ct-section ct-services-section ct-container">
        <Reveal delay={0.04}>
          <SectionHeading
            eyebrow="WHAT WE CAN HELP WITH"
            title={<>The right capability<br /><span>for what comes next.</span></>}
            copy="Start with the need. We will shape the technology around it."
          />
        </Reveal>
        <div className="ct-service-grid">
          {serviceAreas.map(({ title, description, icon: Icon, tag }, index) => (
            <ServiceCard className={`ct-service-card${index === 0 ? ' is-featured' : ''}`} key={title} delay={index * 0.08}>
              <span className="ct-service-icon"><Icon size={21} /></span><span className="ct-service-tag">{tag}</span><h2>{title}</h2><p>{description}</p><a href="/idea-studio">Discuss this area <ArrowUpRight size={14} /></a>
            </ServiceCard>
          ))}
        </div>
        <p className="ct-honesty-note">Service scope, delivery approach, and availability are confirmed during project discovery.</p>
      </section>
      <section className="ct-section ct-services-process">
        <div className="ct-container"><SectionHeading eyebrow="A CLEAR STARTING POINT" title={<>Start with the problem.<br /><span>Shape the right response.</span></>} copy="A useful project begins with context, not a preselected technology stack." />
          <div className="ct-process-grid">
            {[
              ['01', 'Understand', 'Share the opportunity, constraint, or everyday task you want to improve.'],
              ['02', 'Shape', 'Clarify the people, requirements, scope, and practical next steps.'],
              ['03', 'Build', 'Agree an approach before implementation begins.'],
            ].map(([number, title, copy]) => <Reveal className="ct-process-card" key={number}><span>{number}</span><h3>{title}</h3><p>{copy}</p></Reveal>)}
          </div>
        </div>
      </section>
    </>
  );
}

function ProductsPage() {
  return (
    <>
      <PageIntro eyebrow="Products" title={<>One connected school<br /><span>experience.</span></>} copy="CreaSure is the existing education portal in the Creasure Technologies product story." >
        <ButtonLink href="/login.html">Open the existing portal <ArrowUpRight size={15} /></ButtonLink>
      </PageIntro>
      <section className="ct-section ct-product-detail-section ct-container">
        <Reveal className="ct-product-detail-copy">
          <span className="ct-product-status"><i /> EXISTING PORTAL</span>
          <h2>CreaSure<br /><span>Education Portal</span></h2>
          <p>A student and institution portal with academic and administrative workflows. Information and access depend on each institution's setup and published records.</p>
          <div className="ct-product-specs"><span>Product type<strong>Education platform</strong></span><span>Access<strong>Student & institution portal</strong></span><span>Preview<strong>Illustrative, not live data</strong></span></div>
          <div className="ct-product-actions"><ButtonLink href="/login.html"><LockKeyhole size={15} /> Portal login</ButtonLink><ButtonLink secondary href="/contact">Ask about CreaSure <ArrowRight size={15} /></ButtonLink></div>
        </Reveal>
        <Reveal className="ct-product-detail-art"><PortalPreview /></Reveal>
      </section>
      <section className="ct-section ct-product-modules-section">
        <div className="ct-container"><SectionHeading eyebrow="CURRENT PORTAL AREAS" title={<>The essentials, <span>in one place.</span></>} copy="These modules are represented in the existing portal. Availability varies by institution." />
          <div className="ct-product-module-grid">{portalModules.map(({ title, icon: Icon }, index) => <Reveal className="ct-product-module" key={title} delay={index * 0.04}><span>0{index + 1}</span><Icon size={21} /><h3>{title}</h3><p>Available through the existing portal, subject to institution configuration.</p></Reveal>)}</div>
        </div>
      </section>
      <section className="ct-section ct-product-status-section ct-container">
        <Reveal className="ct-product-update"><Eyebrow>DEVELOPMENT STATUS</Eyebrow><h2>Available now.<br /><span>Continuously improving.</span></h2><p>The CreaSure education portal is the current Creasure product. Screenshots and demonstrations shown here are product previews, not live institution data.</p></Reveal>
        <Reveal className="ct-product-update-list" delay={0.08}><div><span>01</span><strong>Live product</strong><i>Portal access available</i></div><div><span>02</span><strong>Updates</strong><i>Published when confirmed</i></div><div><span>03</span><strong>New modules</strong><i>Subject to institution setup</i></div></Reveal>
      </section>
    </>
  );
}

function ProjectsPage() {
  return (
    <>
      <PageIntro eyebrow="Projects & portfolio" title={<>A portfolio built on<br /><span>what we can show.</span></>} copy="We only list work that is represented in the current project or has been confirmed for publication." />
      <section className="ct-section ct-projects-section ct-container">
        <Reveal className="ct-project-card">
          <div className="ct-project-visual"><PortalPreview /></div>
          <div className="ct-project-info">
            <span className="ct-project-status"><i /> EXISTING PRODUCT</span>
            <span className="ct-project-number">PROJECT / 001</span>
            <h2>CreaSure Education Portal</h2>
            <p>A student and institution portal bringing education workflows into a shared product experience.</p>
            <div className="ct-tech-tags"><span>React</span><span>Vite</span><span>Education technology</span></div>
            <p className="ct-project-stack-note">React and Vite are verified in the frontend project manifest. No client case studies or outcome metrics are published here.</p>
            <a className="ct-text-link" href="/products">View product details <ArrowRight size={15} /></a>
          </div>
        </Reveal>
        <div className="ct-projects-footnote"><span><ShieldCheck size={16} /></span><p>Additional completed projects, client permissions, and demonstration links have not been provided for publication.</p></div>
        <div className="ct-project-status-grid">
          <Reveal><span>01</span><div><Eyebrow>COMPLETED</Eyebrow><h3>CreaSure Education Portal</h3><p>Current frontend product represented in this public website.</p></div></Reveal>
          <Reveal delay={0.06}><span>02</span><div><Eyebrow>ONGOING</Eyebrow><h3>Product improvements</h3><p>Feature, interface, and workflow updates continue through confirmed project work.</p></div></Reveal>
          <Reveal delay={0.12}><span>03</span><div><Eyebrow>UPCOMING</Eyebrow><h3>Future portfolio work</h3><p>Additional projects will appear only after details and demonstration assets are approved.</p></div></Reveal>
        </div>
      </section>
    </>
  );
}

function TeamPage() {
  return (
    <>
      <PageIntro eyebrow="Our team" title={<>People bringing<br /><span>ideas to life.</span></>} copy="Meet the people behind our work as their profiles move continuously along the curved path." />
      <TeamScrollSection>
        <TeamCards />
      </TeamScrollSection>
      <section className="ct-section ct-team-page-section ct-container">
        <div className="ct-team-note"><Users size={17} /><p>Names, roles, and portraits are shared by the Creasure Technologies team.</p></div>
      </section>
    </>
  );
}

function InnovationLabPage() {
  return (
    <>
      <PageIntro eyebrow="Creasure Innovation Lab" title={<>A place for the<br /><span>next useful idea.</span></>} copy="The Lab is a home for experiments, prototypes, and research as they become ready to share. We don't list unverified prototypes or research results." >
        <ButtonLink href="/idea-studio"><Lightbulb size={16} /> Explore the Idea Studio</ButtonLink>
      </PageIntro>
      <section className="ct-section ct-lab-section ct-container">
        <Reveal className="ct-lab-status-card"><span className="ct-lab-orb"><Sparkles size={25} /></span><Eyebrow>PUBLIC LAB STATUS</Eyebrow><h2>The public Lab is <span>taking shape.</span></h2><p>No separate prototypes or research initiatives have been supplied for publication yet. The interactive concepts on this website demonstrate the direction, not released products.</p><span className="ct-status-pill"><i /> In formation</span></Reveal>
        <div className="ct-lab-concepts">
          <SectionHeading eyebrow="INTERACTIVE WEBSITE CONCEPTS" title={<>Ideas you can <span>explore now.</span></>} />
          <div className="ct-lab-concept-grid">
            <Reveal><span>01</span><h3>Creasure Genesis</h3><p>An interactive journey from idea to impact, represented on this website.</p><a href="/#genesis">Explore on Home <ArrowUpRight size={14} /></a></Reveal>
            <Reveal delay={0.06}><span>02</span><h3>Creasure Universe</h3><p>A connected map of the current product, service areas, and projects.</p><a href="/#universe">Explore on Home <ArrowUpRight size={14} /></a></Reveal>
            <Reveal delay={0.12}><span>03</span><h3>The Idea Studio</h3><p>A client-side tool to structure a project brief without sending or storing it.</p><a href="/idea-studio">Open Idea Studio <ArrowUpRight size={14} /></a></Reveal>
          </div>
        </div>
      </section>
    </>
  );
}

function IdeaStudioPage() {
  const [projectType, setProjectType] = useState('Website or web application');
  const [idea, setIdea] = useState('');
  const [requirements, setRequirements] = useState([]);
  const [brief, setBrief] = useState('');
  const [error, setError] = useState('');
  const [copyStatus, setCopyStatus] = useState('');

  function toggleRequirement(value) {
    setRequirements((current) => current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value]);
  }

  function generateBrief(event) {
    event.preventDefault();
    const description = idea.trim();
    if (description.length < 20) {
      setError('Add at least 20 characters so the brief has enough context.');
      setBrief('');
      setCopyStatus('');
      return;
    }

    setError('');
    setCopyStatus('');
    setBrief([
      'CREASURE TECHNOLOGIES — PROJECT BRIEF',
      '',
      `Project type: ${projectType}`,
      `Idea or problem: ${description}`,
      `Requirements to explore: ${requirements.length ? requirements.join(', ') : 'To be discussed'}`,
      '',
      'Next step: confirm scope, users, constraints, and delivery requirements.',
    ].join('\n'));
  }

  async function copyBrief() {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is not available in this browser. You can select and copy the brief manually.');
      }
      await navigator.clipboard.writeText(brief);
      setCopyStatus('Brief copied to clipboard.');
    } catch (copyError) {
      setCopyStatus(copyError instanceof Error ? copyError.message : 'Unable to copy the brief. Select and copy it manually.');
    }
  }

  const requirementOptions = ['Discovery & planning', 'Product design', 'Web frontend', 'Backend or integrations', 'Automation', 'Mobile experience'];

  return (
    <>
      <PageIntro eyebrow="The Idea Studio" title={<>Bring the idea.<br /><span>Shape the brief.</span></>} copy="A simple way to put a project idea into words. Your brief is generated in this browser only." />
      <section className="ct-section ct-studio-section ct-container">
        <form className="ct-studio-form" onSubmit={generateBrief}>
          <div className="ct-studio-form-heading"><span>01 / PROJECT CONTEXT</span><h2>Start with what you know.</h2><p>You don't need a complete specification. A clear problem is a good starting point.</p></div>
          <label className="ct-form-field">
            <span>What are you looking to create?</span>
            <select value={projectType} onChange={(event) => setProjectType(event.target.value)}>
              <option>Website or web application</option>
              <option>Education technology</option>
              <option>Software product</option>
              <option>Workflow automation</option>
              <option>Early-stage idea</option>
              <option>Something else</option>
            </select>
          </label>
          <label className="ct-form-field">
            <span>Describe your idea or the problem</span>
            <textarea value={idea} onChange={(event) => setIdea(event.target.value)} maxLength={1500} rows={6} placeholder="Who is it for, what is difficult today, and what would a better experience look like?" aria-describedby="ct-idea-help ct-idea-count" />
            <span className="ct-field-helper" id="ct-idea-help">20 characters minimum. Don't include passwords or sensitive personal information.</span>
            <span className="ct-field-count" id="ct-idea-count">{idea.length}/1500</span>
          </label>
          <fieldset className="ct-requirements">
            <legend>What might the project need?</legend>
            <div className="ct-requirement-options">
              {requirementOptions.map((option) => (
                <label key={option} className={requirements.includes(option) ? 'is-selected' : ''}>
                  <input type="checkbox" checked={requirements.includes(option)} onChange={() => toggleRequirement(option)} />
                  <span><Check size={13} /></span>{option}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="ct-studio-actions"><button className="ct-button" type="submit">Generate project brief <ArrowRight size={16} /></button><span>Generated locally · not submitted</span></div>
          {error && <p className="ct-form-error" role="alert">{error}</p>}
        </form>
        <div className={`ct-studio-output${brief ? ' has-brief' : ''}`}>
          <div className="ct-studio-output-heading"><span>02 / YOUR BRIEF</span><span className="ct-output-state">{brief ? 'READY' : 'WAITING FOR YOUR IDEA'}</span></div>
          {brief
            ? <><pre aria-live="polite">{brief}</pre><button className="ct-copy-button" type="button" onClick={copyBrief}>Copy brief <ArrowUpRight size={14} /></button>{copyStatus && <p className="ct-copy-status" role="status">{copyStatus}</p>}</>
            : <div className="ct-studio-empty"><span><Lightbulb size={21} /></span><strong>Your idea, made clearer.</strong><p>Complete the project context and generate a structured brief. It stays in this page and is not sent or stored.</p></div>}
          <div className="ct-studio-disclaimer"><ShieldCheck size={15} /><p>This feature has no backend connection. It does not submit enquiries, save data, or contact the Creasure team.</p></div>
        </div>
      </section>
    </>
  );
}

function CareersPage() {
  const submitInterest = (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const subject = encodeURIComponent(`Career enquiry: ${data.get('interest')}`);
    const body = encodeURIComponent([
      `Name: ${data.get('name')}`,
      `Email: ${data.get('email')}`,
      `Interest: ${data.get('interest')}`,
      `Details: ${data.get('details')}`,
    ].join('\n'));
    window.location.href = `mailto:creasuretechnologies@gmail.com?subject=${subject}&body=${body}`;
  };

  return (
    <>
      <PageIntro eyebrow="Careers & opportunities" title={<>Make room for<br /><span>good work.</span></>} copy="We welcome interest in future internships, roles, and collaborations. No active positions or application process have been supplied for publication." />
      <section className="ct-section ct-careers-section ct-container">
        <Reveal className="ct-careers-status"><span className="ct-careers-icon"><BriefcaseBusiness size={22} /></span><Eyebrow>OPPORTUNITIES</Eyebrow><h2>No open roles <span>announced.</span></h2><p>When a position is confirmed, this page will include its responsibilities, eligibility, and application route.</p><span className="ct-status-pill"><i /> No active listings</span></Reveal>
        <Reveal className="ct-collab-card"><Eyebrow>COLLABORATE</Eyebrow><h2>Have a project or a learning opportunity in mind?</h2><p>Use the Idea Studio to prepare a brief locally. It won't be sent until an official enquiry channel is connected.</p><ButtonLink href="/idea-studio">Prepare a project brief <ArrowRight size={16} /></ButtonLink></Reveal>
      </section>
      <section className="ct-section ct-career-form-section ct-container">
        <Reveal className="ct-career-form-copy"><Eyebrow>EXPRESS YOUR INTEREST</Eyebrow><h2>Tell us where you'd like to <span>contribute.</span></h2><p>This form prepares an email using your default email application. No personal data is stored by the website.</p></Reveal>
        <Reveal as="form" className="ct-career-form" onSubmit={submitInterest}>
          <label><span>Your name</span><input name="name" type="text" required placeholder="Full name" /></label>
          <label><span>Email address</span><input name="email" type="email" required placeholder="you@example.com" /></label>
          <label className="ct-career-form-wide"><span>Opportunity</span><select name="interest" defaultValue="Internship"><option>Internship</option><option>Career opportunity</option><option>Collaboration</option><option>Project enquiry</option></select></label>
          <label className="ct-career-form-wide"><span>About you</span><textarea name="details" required rows="5" placeholder="Skills, interests, experience, or what you'd like to explore" /></label>
          <button className="ct-button ct-career-form-wide" type="submit">Send opportunity email <ArrowUpRight size={15} /></button>
        </Reveal>
      </section>
    </>
  );
}

function NewsPage() {
  return (
    <>
      <PageIntro eyebrow="News & updates" title={<>Only the real story.<br /><span>When it's ready.</span></>} copy="This is where confirmed company announcements, product updates, and milestones will be published." />
      <section className="ct-section ct-news-section ct-container">
        <Reveal className="ct-news-empty"><span className="ct-news-icon"><CalendarDays size={22} /></span><Eyebrow>OFFICIAL UPDATES</Eyebrow><h2>No announcements <span>published yet.</span></h2><p>There are no verified news items to share at this time. We won't fill the page with placeholder achievements or dates.</p></Reveal>
      </section>
    </>
  );
}

function ContactPage() {
  const submitEnquiry = (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const subject = encodeURIComponent(`Website enquiry: ${data.get('topic')}`);
    const body = encodeURIComponent([
      `Name: ${data.get('name')}`,
      `Email: ${data.get('email')}`,
      `Topic: ${data.get('topic')}`,
      `Message: ${data.get('message')}`,
    ].join('\n'));
    window.location.href = `mailto:creasuretechnologies@gmail.com?subject=${subject}&body=${body}`;
  };

  return (
    <>
      <PageIntro eyebrow="Contact" title="Contact Us" copy="Reach Creasure Technologies through any of the channels below." />
      <section className="ct-section ct-contact-section ct-container" aria-label="Contact details">
        <a className="ct-contact-method" href="tel:7310680106">
          <span>Contact No</span>
          <strong>7310680106</strong>
        </a>
        <a className="ct-contact-method" href="mailto:creasuretechnologies@gmail.com">
          <span>Email</span>
          <strong>creasuretechnologies@gmail.com</strong>
        </a>
        <a className="ct-contact-method" href="https://www.instagram.com/creasure_technologies?evlk=MzA5NWRpOHVwMnlt" target="_blank" rel="noopener noreferrer">
          <span>Instagram</span>
          <strong>@creasure_technologies</strong>
        </a>
        <a className="ct-contact-method" href="https://youtube.com/@creasuretechnologies?si=2F8uVjipwNLb4ZPJ" target="_blank" rel="noopener noreferrer">
          <span>YouTube</span>
          <strong>@creasuretechnologies</strong>
        </a>
      </section>
      <section className="ct-section ct-enquiry-section ct-container">
        <Reveal className="ct-enquiry-copy"><Eyebrow>START A CONVERSATION</Eyebrow><h2>Have an idea or a <span>clear challenge?</span></h2><p>Tell us what you want to create. This opens an email draft in your email application.</p></Reveal>
        <Reveal as="form" className="ct-enquiry-form" onSubmit={submitEnquiry}>
          <label><span>Your name</span><input name="name" type="text" required placeholder="Full name" /></label>
          <label><span>Email address</span><input name="email" type="email" required placeholder="you@example.com" /></label>
          <label className="ct-enquiry-wide"><span>How can we help?</span><select name="topic" defaultValue="Software development"><option>Software development</option><option>Website or web application</option><option>Education technology</option><option>Workflow automation</option><option>Collaboration</option></select></label>
          <label className="ct-enquiry-wide"><span>Your message</span><textarea name="message" required rows="6" placeholder="Share a little about your goal, timeline, or challenge" /></label>
          <button className="ct-button ct-enquiry-wide" type="submit">Prepare enquiry <ArrowUpRight size={15} /></button>
        </Reveal>
      </section>
    </>
  );
}

function NewsOrLegalPage({ type }) {
  const isPrivacy = type === 'privacy';
  return (
    <section className="ct-section ct-legal-section ct-container">
      <Eyebrow>CREASURE TECHNOLOGIES / {isPrivacy ? 'PRIVACY' : 'TERMS'}</Eyebrow>
      <h1>{isPrivacy ? 'Privacy information' : 'Terms information'}</h1>
      <p>Official {isPrivacy ? 'privacy' : 'terms'} copy for the public website has not been supplied. We won't publish invented legal text. For existing portal account policies, use the information provided by your institution.</p>
      <a className="ct-text-link" href="/">Return home <ArrowRight size={15} /></a>
    </section>
  );
}

function FinalCta() {
  return (
    <section className="ct-final-cta">
      <div className="ct-final-cta-inner ct-container">
        <Reveal><Eyebrow>THE NEXT IDEA STARTS HERE</Eyebrow><h2>Let's build something <span>that matters.</span></h2><p>Bring a challenge, a possibility, or just the first question.</p><div className="ct-final-actions"><ButtonLink href="/idea-studio">Visit the Idea Studio <ArrowRight size={16} /></ButtonLink><a className="ct-text-link" href="/contact">Explore collaboration <ArrowUpRight size={15} /></a></div></Reveal>
        <span className="ct-final-symbol" aria-hidden="true"><Network size={76} strokeWidth={0.8} /></span>
      </div>
    </section>
  );
}

export default function TechnologySite() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const page = routes[path] || 'home';

  useEffect(() => {
    const [title, description] = pageMetadata[page];
    document.title = title;
    let metaDescription = document.querySelector('meta[name="description"]');
    if (!metaDescription) {
      metaDescription = document.createElement('meta');
      metaDescription.name = 'description';
      document.head.append(metaDescription);
    }
    metaDescription.content = description;
  }, [page]);

  useEffect(() => {
    const field = document.querySelector('.ct-ambient-field');
    if (!field || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const particles = Array.from(field.querySelectorAll('span'));
    let frameId = 0;

    const updateParticleOffsets = () => {
      frameId = 0;
      const scrollY = window.scrollY;

      particles.forEach((particle, index) => {
        const phase = index * 0.71;
        const rate = 0.0045 + (index % 6) * 0.00045;
        const amplitude = index < 18 ? 26 : 44;
        const offset = (Math.sin(scrollY * rate + phase) - Math.sin(phase)) * amplitude;
        particle.style.setProperty('--ct-scroll-offset', `${offset.toFixed(2)}px`);
      });
    };

    const handleScroll = () => {
      if (!frameId) frameId = window.requestAnimationFrame(updateParticleOffsets);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    updateParticleOffsets();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, []);

  let content;
  if (page === 'about') content = <AboutPage />;
  else if (page === 'services') content = <ServicesPage />;
  else if (page === 'products') content = <ProductsPage />;
  else if (page === 'projects') content = <ProjectsPage />;
  else if (page === 'team') content = <TeamPage />;
  else if (page === 'lab') content = <InnovationLabPage />;
  else if (page === 'ideaStudio') content = <IdeaStudioPage />;
  else if (page === 'careers') content = <CareersPage />;
  else if (page === 'news') content = <NewsPage />;
  else if (page === 'contact') content = <ContactPage />;
  else if (page === 'privacy' || page === 'terms') content = <NewsOrLegalPage type={page} />;
  else content = <HomePage />;

  const showFinalCta = page !== 'home' && page !== 'ideaStudio' && page !== 'privacy' && page !== 'terms' && page !== 'contact';

  return (
    <div className="ct-site">
      <div className="ct-ambient-field" aria-hidden="true">
        {Array.from({ length: 18 }, (_, index) => <span key={`star-${index}`} className={`ct-ambient-star ct-ambient-star-${index + 1}`} />)}
        {Array.from({ length: 6 }, (_, index) => <span key={`orb-${index}`} className={`ct-ambient-orb ct-ambient-orb-${index + 1}`} />)}
      </div>
      <a className="ct-skip-link" href="#ct-main">Skip to content</a>
      <SiteHeader active={page} />
      <main id="ct-main">{content}</main>
      {showFinalCta && <FinalCta />}
      <SiteFooter />
    </div>
  );
}
