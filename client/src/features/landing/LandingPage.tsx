import {
  EXPENSE_CATEGORY_LABELS,
  computeGroupBalances,
  computeRawTransfers,
  formatMoney,
  formatSignedMoney,
  optimizeSettlements,
  parseNaturalExpense,
} from '@spliteasy/shared';
import {
  Activity,
  Archive,
  ArrowRight,
  BarChart3,
  Check,
  ChevronDown,
  Command,
  FileSpreadsheet,
  Link2,
  MessageSquare,
  Minus,
  Moon,
  QrCode,
  Repeat,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppConfig } from '../../app/useAppConfig';
import { useAuth } from '../../app/useAuth';
import { useTheme } from '../../app/useTheme';
import { BrandMark } from '../../components/layout/BrandMark';
import { Badge } from '../../components/ui/Badge';
import { balanceToneClass } from '../../lib/format';

interface HeroScenario {
  id: 'flat' | 'trip' | 'hostel';
  label: string;
  subtitle: string;
  members: Array<{ userId: string; name: string; email: string }>;
  expenses: Array<{
    paidByUserId: string;
    amountPaise: number;
    splits: Array<{ userId: string; amountPaise: number }>;
  }>;
}

const HERO_SCENARIOS: HeroScenario[] = [
  {
    id: 'flat',
    label: 'Flat 4B',
    subtitle: 'Rent, Wi-Fi, power, groceries',
    members: [
      { userId: 'a', name: 'Aarav', email: '' },
      { userId: 'b', name: 'Maya', email: '' },
      { userId: 'c', name: 'Kabir', email: '' },
      { userId: 'd', name: 'Neha', email: '' },
    ],
    expenses: [
      {
        paidByUserId: 'b',
        amountPaise: 3200000,
        splits: [
          { userId: 'a', amountPaise: 800000 },
          { userId: 'b', amountPaise: 800000 },
          { userId: 'c', amountPaise: 800000 },
          { userId: 'd', amountPaise: 800000 },
        ],
      },
      {
        paidByUserId: 'a',
        amountPaise: 120000,
        splits: [
          { userId: 'a', amountPaise: 30000 },
          { userId: 'b', amountPaise: 30000 },
          { userId: 'c', amountPaise: 30000 },
          { userId: 'd', amountPaise: 30000 },
        ],
      },
      {
        paidByUserId: 'c',
        amountPaise: 240000,
        splits: [
          { userId: 'a', amountPaise: 60000 },
          { userId: 'b', amountPaise: 60000 },
          { userId: 'c', amountPaise: 60000 },
          { userId: 'd', amountPaise: 60000 },
        ],
      },
      {
        paidByUserId: 'd',
        amountPaise: 180000,
        splits: [
          { userId: 'a', amountPaise: 45000 },
          { userId: 'b', amountPaise: 45000 },
          { userId: 'c', amountPaise: 45000 },
          { userId: 'd', amountPaise: 45000 },
        ],
      },
    ],
  },
  {
    id: 'trip',
    label: 'Weekend Trip',
    subtitle: 'Homestay, fuel, meals',
    members: [
      { userId: 'a', name: 'Aarav', email: '' },
      { userId: 'b', name: 'Diya', email: '' },
      { userId: 'c', name: 'Kabir', email: '' },
      { userId: 'd', name: 'Riya', email: '' },
    ],
    expenses: [
      {
        paidByUserId: 'a',
        amountPaise: 960000,
        splits: [
          { userId: 'a', amountPaise: 240000 },
          { userId: 'b', amountPaise: 240000 },
          { userId: 'c', amountPaise: 240000 },
          { userId: 'd', amountPaise: 240000 },
        ],
      },
      {
        paidByUserId: 'c',
        amountPaise: 320000,
        splits: [
          { userId: 'a', amountPaise: 80000 },
          { userId: 'b', amountPaise: 80000 },
          { userId: 'c', amountPaise: 80000 },
          { userId: 'd', amountPaise: 80000 },
        ],
      },
      {
        paidByUserId: 'b',
        amountPaise: 200000,
        splits: [
          { userId: 'a', amountPaise: 50000 },
          { userId: 'b', amountPaise: 50000 },
          { userId: 'c', amountPaise: 50000 },
          { userId: 'd', amountPaise: 50000 },
        ],
      },
    ],
  },
  {
    id: 'hostel',
    label: 'Hostel Mess',
    subtitle: 'Late-night food, chai, water',
    members: [
      { userId: 'a', name: 'Aarav', email: '' },
      { userId: 'b', name: 'Maya', email: '' },
      { userId: 'c', name: 'Kabir', email: '' },
    ],
    expenses: [
      {
        paidByUserId: 'a',
        amountPaise: 90000,
        splits: [
          { userId: 'a', amountPaise: 30000 },
          { userId: 'b', amountPaise: 30000 },
          { userId: 'c', amountPaise: 30000 },
        ],
      },
      {
        paidByUserId: 'b',
        amountPaise: 45000,
        splits: [
          { userId: 'a', amountPaise: 15000 },
          { userId: 'b', amountPaise: 15000 },
          { userId: 'c', amountPaise: 15000 },
        ],
      },
    ],
  },
];

const CYCLE_STEPS = [
  {
    num: '01',
    title: 'Create or join',
    short: '8-char invite code',
    detail:
      'Spin up a dedicated ledger for your flat, hostel mess, or weekend trip in seconds. Friends join with an invite code or email — each group locks its currency after the first entry so sums stay spotless.',
    tech: 'POST /api/groups · POST /api/groups/join',
    previewLabel: 'Group created',
    previewValue: 'Code: FLAT4B26 · INR · Monthly budget ₹45,000',
  },
  {
    num: '02',
    title: 'Log expenses',
    short: '4 split modes + Ctrl+K',
    detail:
      'Add expenses via natural language ("Dinner at MTR 1240 paid by Maya"), quick-pick templates, or the full form supporting Equal, Exact, Percentage (basis points), and Weighted Shares (e.g. 2:1:1 for AC rooms).',
    tech: 'computeSplits() · parseNaturalExpense()',
    previewLabel: 'Electricity Bill · ₹2,480.00',
    previewValue: 'Shares 1:2:1:1 → ₹496 · ₹992 · ₹496 · ₹496',
  },
  {
    num: '03',
    title: 'Live ledger math',
    short: 'Zero-sum invariant',
    detail:
      'Every rupee is stored as integer paise in MongoDB — zero floating-point drift. Deleting an entry moves it safely to Trash with 1-click restore. Comments let roommates clarify tax or tip right on the bill.',
    tech: 'sum(netBalancePaise) === 0 guaranteed',
    previewLabel: 'Group balance check',
    previewValue: '+₹7,450 · -₹2,900 · -₹2,400 · -₹2,150 = ₹0.00',
  },
  {
    num: '04',
    title: 'Simplify & pay',
    short: 'Greedy + UPI QR',
    detail:
      'Our greedy min-cash-flow engine collapses tangled IOUs into the fewest possible transfers. Toggle Direct vs. Optimized to see the proof, then scan a client-side UPI QR code and report the transfer with a UTR reference.',
    tech: 'optimizeSettlements() · upi://pay QR',
    previewLabel: 'Debt simplified',
    previewValue: '6 direct transfers → 3 optimal payments',
  },
  {
    num: '05',
    title: 'Verify & repeat',
    short: 'Confirm, audit, recur',
    detail:
      'The recipient receives an in-app notification and clicks Confirm receipt — only confirmed payments alter balances. Export CSV, share a redacted printable link, or trigger next month’s recurring bills with one click.',
    tech: 'POST /settlements/:id/confirm · ActivityLog',
    previewLabel: 'Cycle continues',
    previewValue: 'Confirmed · Audited · Next rent bill scheduled',
  },
] as const;

const PARSER_MEMBERS = [
  { userId: 'u1', name: 'Aarav' },
  { userId: 'u2', name: 'Maya' },
  { userId: 'u3', name: 'Kabir' },
  { userId: 'u4', name: 'Neha' },
];

const PARSER_PRESETS = [
  'Dinner at cafe 1240 paid by Maya',
  'Wifi bill 999 utilities paid by me',
  'Auto ₹280 split with Kabir, Neha',
  'Groceries 1865.50 paid by Neha',
];

const FEATURE_ITEMS = [
  {
    icon: SlidersHorizontal,
    title: '4 split modes',
    desc: 'Equal, Exact, Percentage (basis points), and Weighted Shares (2:1:1) — all balanced to the exact paisa.',
  },
  {
    icon: Wallet,
    title: 'Greedy optimizer + proof',
    desc: 'Side-by-side Direct vs. Optimized view shows the exact number of redundant transfers removed.',
  },
  {
    icon: ShieldCheck,
    title: 'Two-step verification',
    desc: 'Report payment with UTR reference, notify recipient, and only update balances after Confirm receipt.',
  },
  {
    icon: QrCode,
    title: 'Instant UPI QR codes',
    desc: 'Client-side upi://pay QR code and mobile app deep link pre-filled with the exact settlement amount.',
  },
  {
    icon: Command,
    title: 'Quick Add (Ctrl+K)',
    desc: 'Deterministic offline natural-language parser extracts amount, payer, category, and split participants.',
  },
  {
    icon: Repeat,
    title: 'Recurring bills',
    desc: 'Schedule monthly rent, broadband, utilities, or mess charges and post them in a single click.',
  },
  {
    icon: UserRound,
    title: 'Cross-group Friends view',
    desc: 'Aggregate net balances per person across every shared flat or trip with expandable group breakdowns.',
  },
  {
    icon: MessageSquare,
    title: 'Expense discussions',
    desc: 'Threaded comments right under any expense to confirm GST, delivery fees, or payment notes.',
  },
  {
    icon: BarChart3,
    title: 'Analytics & budgets',
    desc: '6-month spending trend, category breakdown, payer leaderboard, and monthly group budget progress bars.',
  },
  {
    icon: RotateCcw,
    title: 'Trash & undo recovery',
    desc: 'Soft-delete moves expenses to Trash so accidental deletions can be restored in one click.',
  },
  {
    icon: Link2,
    title: 'Read-only share links',
    desc: 'Generate printable /share/:token summaries without login. Emails and UPI IDs stay hidden.',
  },
  {
    icon: FileSpreadsheet,
    title: 'CSV export & audit trail',
    desc: 'Excel-safe CSV ledger downloads and filterable chronological history of every action.',
  },
] as const;

const COMPARISON_ROWS: Array<{
  capability: string;
  spliteasy: boolean;
  basic: boolean;
  sheet: boolean;
}> = [
  {
    capability: 'Integer minor-unit math (no float drift)',
    spliteasy: true,
    basic: false,
    sheet: false,
  },
  {
    capability: 'Greedy settlement optimizer + Direct proof',
    spliteasy: true,
    basic: false,
    sheet: false,
  },
  {
    capability: 'Equal, Exact, % & Weighted Shares (2:1:1)',
    spliteasy: true,
    basic: true,
    sheet: false,
  },
  {
    capability: 'Two-step payment confirmation (Report → Confirm)',
    spliteasy: true,
    basic: false,
    sheet: false,
  },
  {
    capability: 'Client-side UPI QR & mobile deep link',
    spliteasy: true,
    basic: false,
    sheet: false,
  },
  {
    capability: 'Offline natural-language Quick Add (Ctrl+K)',
    spliteasy: true,
    basic: false,
    sheet: false,
  },
  {
    capability: 'Recurring bills & monthly group budgets',
    spliteasy: true,
    basic: false,
    sheet: false,
  },
  {
    capability: 'Soft-delete Trash with 1-click restore',
    spliteasy: true,
    basic: false,
    sheet: false,
  },
  {
    capability: 'Redacted read-only shareable statement',
    spliteasy: true,
    basic: false,
    sheet: true,
  },
  {
    capability: 'Zero external AI / payment API keys needed',
    spliteasy: true,
    basic: false,
    sheet: true,
  },
];

const FAQ_ITEMS = [
  {
    q: 'Why does integer paise math actually matter?',
    a: 'Standard JavaScript floats fail simple checks like 0.1 + 0.2 or ₹100 ÷ 3 (leaving ₹0.01 missing). SplitEasy stores every value as an integer in minor units (paise/cents) and distributes remainders deterministically so every group always sums to exactly zero.',
  },
  {
    q: 'Are emails or UPI IDs exposed on public share links?',
    a: 'No. The /share/:token statement endpoint intentionally omits emails, UPI IDs, invite codes, and internal user IDs — showing only display names, totals, balances, simplified transfers, and expense titles.',
  },
  {
    q: 'How does payment verification prevent fake “settled” clicks?',
    a: 'When a payer scans a UPI QR code or transfers cash, they can choose “Require receiver confirmation” with a UTR reference. Balances stay unchanged until the recipient clicks Confirm receipt.',
  },
  {
    q: 'What happens if I accidentally delete an expense?',
    a: 'Deleting moves the expense to the group’s Trash tab (soft-delete) and recalculates balances right away. Any group member can restore it in one click without losing notes or comment history.',
  },
  {
    q: 'Can I deploy it as a restricted public preview?',
    a: 'Yes. Setting DEMO_MODE=true in the server environment enforces backend HTTP 403 limits on groups, expenses, exports, public sharing, recurring schedules, password changes, and deletions — and displays your configured contact details in the upgrade modal.',
  },
];

function ComparisonCell({ supported }: { supported: boolean }) {
  return supported ? (
    <Check className="mx-auto h-4 w-4 text-positive" aria-label="Included" />
  ) : (
    <Minus className="mx-auto h-4 w-4 text-muted/60" aria-label="Not included" />
  );
}

export function LandingPage() {
  const { user } = useAuth();
  const { config } = useAppConfig();
  const { theme, toggleTheme } = useTheme();

  const [scenarioId, setScenarioId] = useState<HeroScenario['id']>('flat');
  const [viewMode, setViewMode] = useState<'optimized' | 'raw'>('optimized');
  const [activeStep, setActiveStep] = useState(0);
  const [parserText, setParserText] = useState(PARSER_PRESETS[0] ?? '');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const scenario = useMemo(
    () => HERO_SCENARIOS.find((s) => s.id === scenarioId) ?? HERO_SCENARIOS[0]!,
    [scenarioId],
  );

  const heroCalc = useMemo(() => {
    const balances = computeGroupBalances(scenario.members, scenario.expenses, []);
    const optimized = optimizeSettlements(balances);
    const raw = computeRawTransfers(scenario.members, scenario.expenses, []);
    const total = scenario.expenses.reduce((sum, e) => sum + e.amountPaise, 0);
    return { balances, optimized, raw, total };
  }, [scenario]);

  const parsedDemo = useMemo(
    () => parseNaturalExpense(parserText, PARSER_MEMBERS, 'u1'),
    [parserText],
  );

  const parsedPayerName =
    PARSER_MEMBERS.find((m) => m.userId === parsedDemo.paidByUserId)?.name ?? 'Aarav';

  const currentCycleStep = CYCLE_STEPS[activeStep] ?? CYCLE_STEPS[0];

  const primaryCtaTo = user ? '/' : '/register';
  const primaryCtaLabel = user ? 'Open dashboard' : 'Start free';

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link
            to="/"
            className="flex items-center gap-2 text-sm font-semibold tracking-tight text-ink"
          >
            <BrandMark />
            <span>SplitEasy</span>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-medium text-muted md:flex">
            <a href="#flow" className="transition-colors hover:text-ink">
              How it works
            </a>
            <a href="#difference" className="transition-colors hover:text-ink">
              Why different
            </a>
            <a href="#features" className="transition-colors hover:text-ink">
              Features
            </a>
            <a href="#compare" className="transition-colors hover:text-ink">
              Compare
            </a>
            <a href="#faq" className="transition-colors hover:text-ink">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="cursor-pointer rounded-md p-2 text-muted transition-colors hover:bg-canvas hover:text-ink"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to="/calculator"
              className="hidden h-8 items-center rounded-md px-2.5 text-xs font-medium text-muted transition-colors hover:bg-canvas hover:text-ink sm:inline-flex"
            >
              Sandbox
            </Link>
            {!user && (
              <Link
                to="/login"
                className="inline-flex h-8 items-center rounded-md border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-canvas"
              >
                Sign in
              </Link>
            )}
            <Link
              to={primaryCtaTo}
              className="inline-flex h-8 items-center gap-1 rounded-md bg-accent px-3 text-xs font-medium text-accent-fg transition-opacity hover:opacity-90"
            >
              {primaryCtaLabel}
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </header>

      {/* HERO */}
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-md border border-border bg-canvas px-2.5 py-1 text-[11px] font-medium text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-positive" />
              MERN · TypeScript · Integer minor-unit engine
            </div>

            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl">
              Shared expenses, settled to the last paisa.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-7 text-muted">
              SplitEasy replaces messy chats and fragile spreadsheets with a calm, audit-ready
              ledger. Log flat rent, hostel mess bills, or trips, collapse tangled debts with greedy
              optimization, pay via UPI QR, and confirm every rupee on record.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={primaryCtaTo}
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-accent px-5 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90"
              >
                {user ? 'Go to dashboard' : 'Create free account'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/calculator"
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-canvas"
              >
                Try interactive sandbox
              </Link>
            </div>

            {config.demoMode && config.demoEmail && !user && (
              <p className="mt-4 text-xs text-muted">
                Exploring the preview? Sign in on{' '}
                <Link to="/login" className="font-mono text-ink underline underline-offset-2">
                  /login
                </Link>{' '}
                with <span className="font-mono text-ink">{config.demoEmail}</span>.
              </p>
            )}

            <dl className="mt-10 grid grid-cols-2 gap-4 border-t border-border pt-6 sm:grid-cols-4">
              <div>
                <dt className="text-[11px] text-muted">Split modes</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">4 precise types</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Rounding error</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink tabular-nums">₹0.00</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">Payouts</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">UPI QR + Verify</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted">External keys</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">Zero required</dd>
              </div>
            </dl>
          </div>

          {/* LIVE Interactive Ledger Preview */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-lg border border-border bg-canvas">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-3">
                <div className="flex gap-1">
                  {HERO_SCENARIOS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setScenarioId(item.id)}
                      className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        scenarioId === item.id
                          ? 'bg-accent text-accent-fg'
                          : 'text-muted hover:bg-canvas hover:text-ink'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <span className="text-[11px] text-muted tabular-nums">
                  Total {formatMoney(heroCalc.total, 'INR')}
                </span>
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{scenario.subtitle}</span>
                  <span className="text-muted">Live engine output</span>
                </div>

                {/* Member balances */}
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {heroCalc.balances.map((b) => (
                    <div
                      key={b.userId}
                      className="rounded-md border border-border bg-surface px-3 py-2"
                    >
                      <p className="text-[11px] text-muted">{b.name}</p>
                      <p
                        className={`mt-0.5 text-xs font-semibold tabular-nums ${balanceToneClass(b.netBalancePaise)}`}
                      >
                        {formatSignedMoney(b.netBalancePaise, 'INR')}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Direct vs Optimized toggle */}
                <div className="mt-4 rounded-md border border-border bg-surface">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
                    <span className="text-xs font-semibold text-ink">
                      {viewMode === 'optimized' ? 'Greedy simplified plan' : 'Direct pairwise IOUs'}
                    </span>
                    <div className="inline-flex rounded border border-border bg-canvas p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setViewMode('optimized')}
                        className={`cursor-pointer rounded px-2 py-0.5 font-medium ${
                          viewMode === 'optimized'
                            ? 'bg-surface text-ink'
                            : 'text-muted hover:text-ink'
                        }`}
                      >
                        Optimized ({heroCalc.optimized.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('raw')}
                        className={`cursor-pointer rounded px-2 py-0.5 font-medium ${
                          viewMode === 'raw' ? 'bg-surface text-ink' : 'text-muted hover:text-ink'
                        }`}
                      >
                        Direct ({heroCalc.raw.length})
                      </button>
                    </div>
                  </div>

                  <ul className="divide-y divide-border">
                    {(viewMode === 'optimized' ? heroCalc.optimized : heroCalc.raw).map(
                      (transfer, idx) => (
                        <li
                          key={`${transfer.fromUserId}-${transfer.toUserId}-${idx}`}
                          className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                        >
                          <span>
                            <strong className="font-medium text-ink">{transfer.fromName}</strong>{' '}
                            <span className="text-muted">pays</span>{' '}
                            <strong className="font-medium text-ink">{transfer.toName}</strong>
                          </span>
                          <span className="font-semibold text-ink tabular-nums">
                            {formatMoney(transfer.amountPaise, 'INR')}
                          </span>
                        </li>
                      ),
                    )}
                  </ul>
                </div>

                {heroCalc.raw.length > heroCalc.optimized.length && (
                  <p className="mt-3 text-center text-[11px] font-medium text-positive">
                    Eliminated {heroCalc.raw.length - heroCalc.optimized.length} redundant{' '}
                    {heroCalc.raw.length - heroCalc.optimized.length === 1 ? 'payment' : 'payments'}{' '}
                    — running live with zero-sum verification (Σ = ₹0.00).
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* COMPLETE FLOW & CYCLE */}
      <section id="flow" className="border-b border-border py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              The SplitEasy cycle
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              From first bill to confirmed settlement in five clean steps.
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              Click any stage below to see how expenses move through SplitEasy — and loop cleanly
              into the next month without losing a single paisa or audit record.
            </p>
          </div>

          {/* Connected 5-step flow */}
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {CYCLE_STEPS.map((step, idx) => {
              const selected = idx === activeStep;
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={`relative cursor-pointer rounded-lg border p-4 text-left transition-colors ${
                    selected
                      ? 'border-ink bg-surface'
                      : 'border-border bg-surface/60 hover:border-ink/40 hover:bg-surface'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-xs font-semibold ${
                        selected ? 'text-ink' : 'text-muted'
                      }`}
                    >
                      {step.num}
                    </span>
                    {idx < CYCLE_STEPS.length - 1 ? (
                      <ArrowRight className="hidden h-3.5 w-3.5 text-muted lg:block" />
                    ) : (
                      <Repeat className="hidden h-3.5 w-3.5 text-muted lg:block" />
                    )}
                  </div>
                  <h3 className="mt-3 text-sm font-semibold text-ink">{step.title}</h3>
                  <p className="mt-1 text-xs text-muted">{step.short}</p>
                </button>
              );
            })}
          </div>

          {/* Active step detail panel */}
          <div className="mt-4 grid gap-6 rounded-lg border border-border bg-surface p-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="flex items-center gap-2">
                <Badge>Step {currentCycleStep.num}</Badge>
                <span className="font-mono text-[11px] text-muted">{currentCycleStep.tech}</span>
              </div>
              <h3 className="mt-3 text-lg font-semibold text-ink">{currentCycleStep.title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{currentCycleStep.detail}</p>
            </div>
            <div className="rounded-md border border-border bg-canvas p-4 lg:col-span-5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted">
                {currentCycleStep.previewLabel}
              </p>
              <p className="mt-2 font-mono text-xs font-medium leading-5 text-ink">
                {currentCycleStep.previewValue}
              </p>
              <div className="mt-4 flex items-center gap-1.5 text-[11px] text-muted">
                <Activity className="h-3.5 w-3.5" />
                <span>
                  {activeStep === CYCLE_STEPS.length - 1
                    ? 'Loops back to Step 01 via recurring bills & archive'
                    : `Next: ${CYCLE_STEPS[activeStep + 1]?.title}`}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WHY DIFFERENT: EXACT MATH + LIVE PARSER */}
      <section id="difference" className="border-b border-border bg-surface py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              Why SplitEasy is different
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Engineered for accuracy, not just pretty cards.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {/* Exact integer math card */}
            <div className="rounded-lg border border-border bg-canvas p-6">
              <h3 className="text-sm font-semibold text-ink">
                1. No floating-point rounding drift
              </h3>
              <p className="mt-1.5 text-xs leading-5 text-muted">
                Most student apps store rupees as decimals (<code className="text-ink">Number</code>
                ), so uneven splits lose paise. SplitEasy stores integer minor units and distributes
                remainders deterministically.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border border-border bg-surface p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-negative">
                    Naive float math
                  </p>
                  <p className="mt-2 font-mono text-xs text-muted">100 / 3 = 33.33</p>
                  <p className="mt-1 font-mono text-xs text-muted">33.33 × 3 = 99.99</p>
                  <p className="mt-2 border-t border-border pt-2 font-mono text-xs font-medium text-negative">
                    Lost: ₹0.01 per bill
                  </p>
                </div>
                <div className="rounded-md border border-border bg-surface p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-positive">
                    SplitEasy minor units
                  </p>
                  <p className="mt-2 font-mono text-xs text-muted">10000 paise ÷ 3</p>
                  <p className="mt-1 font-mono text-xs text-muted">3334 + 3333 + 3333</p>
                  <p className="mt-2 border-t border-border pt-2 font-mono text-xs font-medium text-positive">
                    Exact sum: ₹100.00
                  </p>
                </div>
              </div>
            </div>

            {/* Live offline natural-language parser */}
            <div className="rounded-lg border border-border bg-canvas p-6">
              <h3 className="text-sm font-semibold text-ink">
                2. Try Quick Add natural-language parsing right now
              </h3>
              <p className="mt-1.5 text-xs leading-5 text-muted">
                No AI API key required. Runs instantaneously using our shared TypeScript parser.
              </p>

              <input
                type="text"
                value={parserText}
                onChange={(e) => setParserText(e.target.value)}
                placeholder='Type e.g. "Cab 450 paid by Maya"'
                className="mt-4 h-10 w-full rounded-md border border-border bg-surface px-3.5 text-sm text-ink placeholder:text-muted/70 focus:border-ink focus:outline-none"
              />

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {PARSER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setParserText(preset)}
                    className="cursor-pointer rounded border border-border bg-surface px-2 py-0.5 text-[11px] text-muted transition-colors hover:border-ink/40 hover:text-ink"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-md border border-border bg-surface p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-ink">{parsedDemo.description}</span>
                  <span className="font-semibold text-ink tabular-nums">
                    {parsedDemo.amountPaise
                      ? formatMoney(parsedDemo.amountPaise, 'INR')
                      : 'Add an amount'}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <Badge>{EXPENSE_CATEGORY_LABELS[parsedDemo.category]}</Badge>
                  <Badge>Paid by {parsedPayerName}</Badge>
                  <Badge>
                    {parsedDemo.participantIds.length}{' '}
                    {parsedDemo.participantIds.length === 1 ? 'person' : 'people'}
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURE ARCHITECTURE GRID */}
      <section id="features" className="border-b border-border py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              12 real modules
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Everything you need to run a shared ledger cleanly.
            </h2>
          </div>

          <div className="mt-10 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_ITEMS.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="bg-surface p-6">
                <Icon className="h-4 w-4 text-ink" />
                <h3 className="mt-3 text-sm font-semibold text-ink">{title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-muted">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* COMPARISON TABLE */}
      <section id="compare" className="border-b border-border bg-surface py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">
              Head-to-head comparison
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              How SplitEasy stacks up against alternatives.
            </h2>
          </div>

          <div className="mt-8 overflow-hidden rounded-lg border border-border">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-canvas text-xs font-medium text-muted">
                  <tr>
                    <th className="px-5 py-3">Capability</th>
                    <th className="px-4 py-3 text-center font-semibold text-ink">SplitEasy</th>
                    <th className="px-4 py-3 text-center">Basic split apps</th>
                    <th className="px-4 py-3 text-center">Spreadsheets</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-surface text-xs">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.capability}>
                      <td className="px-5 py-3 font-medium text-ink">{row.capability}</td>
                      <td className="bg-canvas/40 px-4 py-3">
                        <ComparisonCell supported={row.spliteasy} />
                      </td>
                      <td className="px-4 py-3">
                        <ComparisonCell supported={row.basic} />
                      </td>
                      <td className="px-4 py-3">
                        <ComparisonCell supported={row.sheet} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* BUILT FOR REAL USE CASES */}
      <section className="border-b border-border py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-muted">Use cases</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              One ledger for every shared living setup.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <div className="rounded-lg border border-border bg-surface p-6">
              <Badge>Flatmates & rent</Badge>
              <h3 className="mt-3 text-sm font-semibold text-ink">Monthly household finances</h3>
              <p className="mt-2 text-xs leading-5 text-muted">
                Schedule recurring rent and broadband bills, split electricity by AC room shares
                (2:1:1), track monthly budgets, and keep every payment receipt verified.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-6">
              <Badge>Hostel mess</Badge>
              <h3 className="mt-3 text-sm font-semibold text-ink">Fast everyday splits</h3>
              <p className="mt-2 text-xs leading-5 text-muted">
                Hit{' '}
                <kbd className="rounded border border-border bg-canvas px-1 font-mono text-[10px]">
                  Ctrl+K
                </kbd>{' '}
                to log chai, groceries, and auto rides in seconds. Settle month-end balances cleanly
                with a scannable UPI QR code.
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface p-6">
              <Badge>Trips & events</Badge>
              <h3 className="mt-3 text-sm font-semibold text-ink">Clean post-trip wrap-up</h3>
              <p className="mt-2 text-xs leading-5 text-muted">
                Let everyone join via invite code, share a redacted read-only summary link, settle
                in minimal transfers, and archive the trip when everyone reaches ₹0.00.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-b border-border bg-surface py-20">
        <div className="mx-auto max-w-3xl px-5 sm:px-8">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">FAQ</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Common questions
          </h2>

          <div className="mt-8 divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-ink transition-colors hover:bg-canvas/60"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-muted transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-border bg-canvas/40 px-5 py-3.5 text-xs leading-6 text-muted">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-5 sm:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-lg border border-border bg-surface p-8 sm:flex-row sm:items-center sm:p-10">
            <div className="max-w-xl">
              <h2 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
                Ready to stop guessing who owes whom?
              </h2>
              <p className="mt-2 text-sm text-muted">
                Test the math in the live sandbox or open your first shared ledger right away.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/calculator"
                className="inline-flex h-10 items-center rounded-md border border-border bg-surface px-4 text-sm font-medium text-ink transition-colors hover:bg-canvas"
              >
                Open sandbox
              </Link>
              <Link
                to={primaryCtaTo}
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-accent px-5 text-sm font-medium text-accent-fg transition-opacity hover:opacity-90"
              >
                {primaryCtaLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {(config.contactEmail || config.contactUrl) && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-canvas px-6 py-4 text-xs text-muted">
              <span>Need a custom deployment, white-label setup, or full commercial license?</span>
              <div className="flex gap-4 font-medium text-ink">
                {config.contactEmail && (
                  <a
                    href={`mailto:${config.contactEmail}?subject=SplitEasy%20Inquiry`}
                    className="underline underline-offset-2"
                  >
                    {config.contactEmail}
                  </a>
                )}
                {config.contactUrl && (
                  <a
                    href={config.contactUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-2"
                  >
                    Contact us
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* FOOTER */}
      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6 text-xs text-muted sm:px-8">
          <div className="flex items-center gap-2 text-ink">
            <BrandMark size={16} />
            <span className="font-semibold">SplitEasy</span>
            <span className="text-muted">· Precision shared expense ledger</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/calculator" className="hover:text-ink">
              Split sandbox
            </Link>
            <Link to="/login" className="hover:text-ink">
              Sign in
            </Link>
            <Link to="/register" className="hover:text-ink">
              Create account
            </Link>
            <span className="inline-flex items-center gap-1">
              <Archive className="h-3 w-3" />
              MERN + TypeScript
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
