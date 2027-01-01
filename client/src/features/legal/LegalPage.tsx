import React from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { ZeqonLogo } from '../../components/icons/ZeqonLogo';

export type LegalDocId = 'terms' | 'privacy' | 'cookies';

interface LegalPageProps {
  page: LegalDocId;
  onNavigateLegal: (page: LegalDocId) => void;
  onBack: () => void;
}

const EFFECTIVE_DATE = 'December 28, 2026';

const TABS: Array<{ id: LegalDocId; label: string }> = [
  { id: 'terms', label: 'Terms of Service' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'cookies', label: 'Cookie Notice' },
];

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <section className="space-y-2">
    <h2 className="text-sm font-semibold tracking-tight text-zeqon-ink">
      {title}
    </h2>
    <div className="text-xs leading-relaxed text-zeqon-muted space-y-2">
      {children}
    </div>
  </section>
);

export const LegalPage: React.FC<LegalPageProps> = ({
  page,
  onNavigateLegal,
  onBack,
}) => {
  return (
    <div className="min-h-screen bg-zeqon-base text-zeqon-ink px-4 py-8 sm:py-12">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-ink inline-flex items-center gap-1.5"
          >
            <GlossIcon name="chevron-left" size={14} />
            Back to Zeqon
          </button>
          <div className="flex items-center gap-2">
            <ZeqonLogo size={22} className="text-zeqon-ink" />
            <span className="font-serif font-semibold text-lg">Zeqon</span>
          </div>
        </div>

        <div className="neu-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-black/[0.06] dark:border-white/[0.06]">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zeqon-subtle">
                Legal &amp; Compliance
              </p>
              <h1 className="font-serif font-semibold text-2xl sm:text-3xl tracking-tight text-zeqon-ink mt-1">
                {page === 'terms'
                  ? 'Terms of Service'
                  : page === 'privacy'
                    ? 'Privacy Policy'
                    : 'Cookie & Storage Notice'}
              </h1>
              <p className="text-[11px] text-zeqon-subtle mt-1">
                Effective date: {EFFECTIVE_DATE}
              </p>
            </div>

            <div className="neu-inset rounded-xl p-1 flex flex-wrap gap-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onNavigateLegal(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors duration-75 ${
                    page === t.id
                      ? 'neu-card text-zeqon-accent'
                      : 'text-zeqon-muted hover:text-zeqon-ink'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {page === 'terms' && (
            <div className="space-y-5">
              <Section title="1. Acceptance & Eligibility">
                <p>
                  By creating an account or using Zeqon (&ldquo;the Service&rdquo;), you
                  agree to these Terms of Service and our Privacy Policy. You must be
                  at least 13 years old (or the minimum digital consent age in your
                  country, whichever is higher) to use Zeqon.
                </p>
              </Section>

              <Section title="2. Account Security">
                <p>
                  You are responsible for keeping your password confidential and for
                  all activity occurring under your account. Notify us immediately if
                  you suspect unauthorized access. Do not share credentials or create
                  accounts using false or infringing information.
                </p>
              </Section>

              <Section title="3. Acceptable Use">
                <p>You agree not to:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Attempt to exploit, reverse-engineer, scrape, overload, or bypass
                    authentication, rate limits, or security controls.
                  </li>
                  <li>
                    Upload unlawful, hateful, harassing, malicious, or infringing
                    content (including profile avatars).
                  </li>
                  <li>
                    Manipulate squads, nudges, XP, or leaderboard standings using
                    automation or fraudulent requests.
                  </li>
                  <li>Harass or spam other users through squad invites or nudges.</li>
                </ul>
              </Section>

              <Section title="4. Health & Fitness Disclaimer">
                <p>
                  Zeqon provides habit, goal, calisthenics, and yoga tracking tools
                  for personal informational and motivational purposes only.{' '}
                  <strong className="text-zeqon-ink">
                    Zeqon is not a medical provider and does not offer medical,
                    physical therapy, or clinical advice.
                  </strong>{' '}
                  Consult a qualified healthcare professional before starting or
                  modifying any exercise routine, and stop immediately if you
                  experience pain, dizziness, or injury. You train at your own risk.
                </p>
              </Section>

              <Section title="5. Your Content & Data Ownership">
                <p>
                  You retain full ownership of the habits, goals, to-do items,
                  workout logs, benchmarks, and avatars you submit. You grant Zeqon a
                  limited, non-exclusive license to store, process, and display that
                  data solely to operate the Service (including displaying your
                  display name, avatar, streak, and XP within squads or leaderboards
                  you participate in).
                </p>
              </Section>

              <Section title="6. Service Availability, Suspension & Termination">
                <p>
                  We strive to keep Zeqon reliable, but the Service is provided
                  &ldquo;as is&rdquo; and &ldquo;as available&rdquo; without warranties
                  of uninterrupted availability or accuracy. We may modify features,
                  suspend accounts that violate these Terms, or discontinue the
                  Service with reasonable notice. You may export your data anytime
                  from Settings and stop using the Service at any time.
                </p>
              </Section>

              <Section title="7. Limitation of Liability">
                <p>
                  To the maximum extent permitted by applicable law, Zeqon and its
                  operator shall not be liable for any indirect, incidental, special,
                  consequential, or punitive damages, or loss of data, profits, or
                  health outcomes arising out of your use of the Service.
                </p>
              </Section>

              <Section title="8. Changes & Contact">
                <p>
                  We may update these Terms from time to time and will revise the
                  effective date above. Continued use after changes take effect
                  constitutes acceptance. For legal or support inquiries, contact{' '}
                  <a
                    href="mailto:avinav.business@gmail.com"
                    className="text-zeqon-ink font-medium hover:text-zeqon-accent underline underline-offset-2"
                  >
                    avinav.business@gmail.com
                  </a>{' '}
                  (operated by{' '}
                  <span className="text-zeqon-ink font-medium">
                    Avinav Raj
                  </span>
                  ).
                </p>
              </Section>
            </div>
          )}

          {page === 'privacy' && (
            <div className="space-y-5">
              <Section title="1. What We Collect">
                <p>We collect only what is needed to run Zeqon:</p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong className="text-zeqon-ink">Account details:</strong>{' '}
                    email address, display name, handle, and a salted password hash
                    (stored using <code className="text-zeqon-ink">scrypt</code> —
                    we never store plaintext passwords).
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Profile avatar:</strong>{' '}
                    optional image uploaded by you, stored privately in S3-compatible
                    object storage and served via short-lived signed URLs.
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Workspace data:</strong>{' '}
                    habits, check-in/miss dates, to-do items, workouts, goals,
                    milestones, Self-Gap benchmarks, theme/pillar settings, and
                    optional timezone preference.
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Squad &amp; social data:</strong>{' '}
                    squad membership, invite codes, accountability nudges, and
                    computed leaderboard stats (name, handle, avatar, XP, streak).
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Security logs:</strong>{' '}
                    session token hashes, IP-based rate-limit buckets, failed login
                    counters, and minimal operational request logs to protect against
                    abuse.
                  </li>
                </ul>
              </Section>

              <Section title="2. How We Use Your Data">
                <p>
                  We use your information strictly to authenticate you, sync your
                  personal workspace across devices, calculate streaks/XP/achievements,
                  power squads and leaderboards, prevent fraud/abuse, and maintain
                  reliability.
                </p>
                <p>
                  <strong className="text-zeqon-ink">We do not sell your data,</strong>{' '}
                  do not run third-party advertising networks, and do not embed ad
                  tracking pixels. We use cookieless, aggregated Vercel Web Analytics
                  to measure anonymous page views and performance.
                </p>
              </Section>

              <Section title="3. Visibility to Other Users">
                <p>
                  Your display name, handle, optional avatar, XP totals, and streak
                  days may be visible to members of your active squad and on the
                  Zeqon Leaderboard. Private items such as your email address,
                  password hash, to-do notes, personal habit names, and workout logs
                  are never exposed to other users.
                </p>
              </Section>

              <Section title="4. Storage & Security">
                <p>
                  Data is transmitted over encrypted HTTPS/TLS connections to our
                  hosting and PostgreSQL database infrastructure (such as Vercel and
                  Neon Postgres). Sessions use 256-bit random tokens hashed with
                  SHA-256 server-side, <code className="text-zeqon-ink">HttpOnly</code>{' '}
                  cookies, CSRF verification, parameterized SQL queries, and
                  per-route rate limiting. No online system can guarantee 100%
                  security, but we follow modern defense-in-depth practices.
                </p>
              </Section>

              <Section title="5. Your Rights (GDPR, CCPA &amp; DPDP)">
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong className="text-zeqon-ink">Access &amp; Portability:</strong>{' '}
                    download your complete workspace as JSON or your habits as CSV
                    anytime under Settings → Export Your Data.
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Correction:</strong> update
                    your profile, pillars, habits, and records directly in the app.
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Deletion:</strong> wipe all
                    workspace records or permanently delete your account under
                    Settings → Workspace Data, or email us below for assistance.
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Withdraw Consent:</strong>{' '}
                    disable nudge alerts in Settings or remove your avatar anytime.
                  </li>
                </ul>
              </Section>

              <Section title="6. Retention & Contact">
                <p>
                  We retain your data for as long as your account remains active or
                  as needed for security, abuse prevention, or legal obligations. For
                  privacy requests, data deletion, or questions, email{' '}
                  <a
                    href="mailto:avinav.business@gmail.com"
                    className="text-zeqon-ink font-medium hover:text-zeqon-accent underline underline-offset-2"
                  >
                    avinav.business@gmail.com
                  </a>
                  .
                </p>
              </Section>
            </div>
          )}

          {page === 'cookies' && (
            <div className="space-y-5">
              <Section title="1. Strictly Essential Cookies Only">
                <p>
                  Zeqon uses <strong className="text-zeqon-ink">no advertising or cross-site tracking cookies.</strong>{' '}
                  Anonymous page-view analytics are collected without cookies via
                  Vercel Web Analytics. We only store the minimal cookies and browser
                  entries required to keep you signed in safely and preserve your
                  preferences:
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    <strong className="text-zeqon-ink">
                      Session Cookie (<code className="text-zeqon-ink">HttpOnly</code>):
                    </strong>{' '}
                    authenticates your signed-in session securely.
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">CSRF Token Cookie:</strong>{' '}
                    protects state-changing requests against cross-site request
                    forgery.
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Local Storage Cache:</strong>{' '}
                    temporarily stores your theme preference and signed-in workspace
                    snapshot for instant loading. It is cleared automatically when
                    you sign out.
                  </li>
                  <li>
                    <strong className="text-zeqon-ink">Service Worker Cache:</strong>{' '}
                    caches static app shell assets only (never caches API responses
                    or private data).
                  </li>
                </ul>
              </Section>

              <Section title="2. Managing Cookies">
                <p>
                  You can clear or block cookies and site storage in your browser
                  settings at any time. Blocking essential session or CSRF cookies
                  will prevent you from signing into Zeqon.
                </p>
              </Section>
            </div>
          )}

          <div className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] text-[10.5px] text-zeqon-subtle flex flex-wrap items-center justify-between gap-2">
            <span>
              Questions about these policies? Contact{' '}
              <a
                href="mailto:avinav.business@gmail.com"
                className="text-zeqon-muted hover:text-zeqon-accent underline underline-offset-2"
              >
                avinav.business@gmail.com
              </a>
              .
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
