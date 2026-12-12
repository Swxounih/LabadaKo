import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock,
  Droplets,
  Package,
  Search,
  ShieldCheck,
  Shirt,
  Sparkles,
  WashingMachine,
} from 'lucide-react';
import { Button, Logo } from '../components/ui';
import heroBg from '../assets/landing/hero-bg.jpg';
import servicesBg from '../assets/landing/services-bg.jpg';
import trackBg from '../assets/landing/track-bg.jpg';

const services = [
  {
    key: 'wash_dry_fold',
    label: 'Wash, Dry & Fold',
    description: 'The full service: washed, machine dried, and folded into a neat stack.',
    price: 60,
    icon: Shirt,
    popular: true,
  },
  {
    key: 'wash_dry',
    label: 'Wash & Dry',
    description: 'Washed and dried. We hand it back ready for your own folding.',
    price: 45,
    icon: WashingMachine,
  },
  {
    key: 'wash_only',
    label: 'Wash Only',
    description: 'A clean wash cycle, for clothes you would rather dry at home.',
    price: 30,
    icon: Droplets,
  },
  {
    key: 'dry_clean',
    label: 'Dry Clean',
    description: 'Careful dry cleaning for delicate garments, suits, and formal wear.',
    price: 120,
    icon: Sparkles,
  },
  {
    key: 'ironing',
    label: 'Ironing Only',
    description: 'Crisp, pressed clothes without another wash.',
    price: 40,
    icon: Package,
  },
];

const steps = [
  {
    title: 'Drop off',
    description: 'Bring the bag to the counter. We weigh it and confirm the service.',
  },
  {
    title: 'We clean',
    description: 'Washer, dryer, fold — with the add-ons you asked for.',
  },
  {
    title: 'It gets ready',
    description: 'Your order is marked ready and waits on the shelf under your claim number.',
  },
  {
    title: 'Pick up',
    description: 'Show the stub, pay if you have not yet, and take home clean laundry.',
  },
];

const addons = [
  { label: 'Fabric conditioner', price: 15 },
  { label: 'Stain treatment', price: 25 },
  { label: 'Extra detergent', price: 10 },
];

/**
 * Landing — the public face of the shop. Fresh, factual, and easy to act on.
 */
export function Landing() {
  const navigate = useNavigate();
  const [claimNo, setClaimNo] = useState('');

  const handleTrack = (event) => {
    event.preventDefault();
    const trimmed = claimNo.trim().toUpperCase();
    navigate(trimmed ? `/track?c=${encodeURIComponent(trimmed)}` : '/track');
  };

  return (
    <div className="min-h-screen bg-cotton">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-line bg-cotton/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="LabadaKo home" className="rounded-md">
            <Logo />
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Public">
            <a
              href="#services"
              className="hidden rounded-field px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-cloth-2 hover:text-ink sm:inline-flex"
            >
              Services
            </a>
            <a
              href="#how-it-works"
              className="hidden rounded-field px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-cloth-2 hover:text-ink md:inline-flex"
            >
              How it works
            </a>
            <Link
              to="/track"
              className="rounded-field px-3 py-2 text-[13px] font-medium text-ink-2 transition-colors hover:bg-cloth-2 hover:text-ink"
            >
              Track order
            </Link>
            <Link
              to="/dashboard"
              className="rounded-field border border-line px-3 py-1.5 text-[12.5px] font-medium text-muted transition-colors hover:bg-cloth-2 hover:text-ink"
            >
              Staff
            </Link>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-line">
          {/* TEMP background: replace src/assets/landing/hero-bg.jpg to change (same filename). */}
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center"
            aria-hidden="true"
            style={{ backgroundImage: `url(${heroBg})` }}
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-cotton/90 via-cotton/55 to-cotton/20"
            aria-hidden="true"
          />
          <div className="relative mx-auto grid w-full max-w-6xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:py-20">
            <div className="animate-rise">
              <p className="inline-flex items-center gap-2 rounded-full border border-brand-line bg-brand-soft px-3 py-1 text-[11.5px] font-medium text-brand">
                <span className="h-1.5 w-1.5 rounded-full bg-brand" aria-hidden="true" />
                Laundry service · Metro Manila
              </p>

              <h1 className="mt-5 font-display text-[38px] leading-[1.04] tracking-[-0.02em] text-ink sm:text-[52px]">
                Laundry day,
                <br />
                without the <span className="text-brand">guesswork.</span>
              </h1>

              <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-ink-2 sm:text-[16.5px]">
                We wash, dry, and fold by the kilo. You get a claim stub and a clear answer to the only
                question that matters — <span className="font-medium text-ink">is it ready yet?</span>
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <Link to="/track">
                  <Button size="lg">
                    Track my order
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <a href="#services">
                  <Button size="lg" variant="secondary">
                    See services &amp; prices
                  </Button>
                </a>
              </div>

              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[12.5px] text-muted">
                <li className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-ready" aria-hidden="true" />
                  24-hour standard turnaround
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-ready" aria-hidden="true" />
                  3 kg minimum per load
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-ready" aria-hidden="true" />
                  Pay upfront or on pickup
                </li>
              </ul>
            </div>

            {/* Claim stub illustration */}
            <div className="relative mx-auto w-full max-w-sm lg:mx-0 lg:ml-auto">
              <div
                className="absolute inset-x-6 -bottom-3 h-full rounded-stub border border-line bg-cloth-2/80"
                style={{ transform: 'rotate(-2.5deg)' }}
                aria-hidden="true"
              />

              <div className="relative animate-rise rounded-stub border border-line bg-cloth p-5 shadow-float sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <Logo />
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-brand">
                    Claim stub
                  </span>
                </div>

                <p className="mt-5 font-mono text-[22px] font-medium tracking-wide text-ink sm:text-[25px]">
                  LS-20261211-0042
                </p>
                <p className="mt-1 text-[12px] text-muted">Keep this number. It is your order.</p>

                <div className="ticket-tear my-4" />

                <dl className="space-y-2 text-[12.5px]">
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Service</dt>
                    <dd className="text-right font-medium text-ink">Wash, Dry &amp; Fold</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Weight</dt>
                    <dd className="text-right text-ink">6.5 kg</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Add-on</dt>
                    <dd className="text-right text-ink">Fabric conditioner</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Ready</dt>
                    <dd className="text-right text-ink">Tomorrow, 4:00 PM</dd>
                  </div>
                </dl>

                <div className="ticket-tear my-4" />

                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] text-muted">Total</p>
                    <p className="tnum font-display text-[26px] leading-tight text-ink">₱405.00</p>
                  </div>
                  <span className="rounded-full bg-ready-soft px-2.5 py-1 text-[11px] font-semibold text-ready">
                    Ready for pickup
                  </span>
                </div>

                <div className="mt-5 flex h-7 items-end gap-[3px]" aria-hidden="true">
                  {[6, 2, 5, 2, 4, 6, 2, 5, 3, 6, 2, 4, 6, 2, 5, 2, 6, 3, 5, 2, 4, 6, 2, 6, 2, 5].map(
                    (width, index) => (
                      <span
                        key={index}
                        className="bg-ink/70"
                        style={{ width: `${width}px`, height: index % 3 === 0 ? '100%' : '76%' }}
                      />
                    )
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Facts strip */}
        <section className="border-b border-line bg-cloth">
          <div className="mx-auto grid w-full max-w-6xl grid-cols-2 divide-line px-4 sm:grid-cols-4 sm:divide-x sm:px-6">
            {[
              { value: '24h', label: 'Standard turnaround' },
              { value: '₱30', label: 'Starting price per kg' },
              { value: '3 kg', label: 'Minimum per load' },
              { value: '+25%', label: 'Rush, when you need it' },
            ].map((fact) => (
              <div key={fact.label} className="px-2 py-5 text-center sm:px-6">
                <p className="tnum font-display text-[24px] leading-none text-brand">{fact.value}</p>
                <p className="mt-1.5 text-[11.5px] leading-snug text-muted">{fact.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Services */}
        <section id="services" className="relative scroll-mt-20 overflow-hidden">
          {/* TEMP background: replace src/assets/landing/services-bg.jpg to change (same filename). */}
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center"
            aria-hidden="true"
            style={{ backgroundImage: `url(${servicesBg})` }}
          />
          <div
            className="pointer-events-none absolute inset-0 bg-cotton/80"
            aria-hidden="true"
          />
          <div className="relative mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="max-w-2xl">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-muted">Services</p>
              <h2 className="mt-2 font-display text-[30px] leading-tight text-ink sm:text-[36px]">
                Pick how much of the job you want to keep.
              </h2>
              <p className="mt-3 text-[14px] leading-relaxed text-muted">
                Every price is per kilogram, with a 3 kg minimum. No weighing surprises at the counter.
              </p>
            </div>

            <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {services.map((service) => (
                <article
                  key={service.key}
                  className="group relative flex flex-col rounded-panel border border-line bg-cloth p-5 shadow-panel transition-colors hover:border-line-strong"
                >
                  {service.popular && (
                    <span className="absolute right-4 top-4 rounded-full bg-ticket-soft px-2 py-0.5 text-[10px] font-semibold text-ticket">
                      Most chosen
                    </span>
                  )}
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-soft text-brand">
                    <service.icon className="h-4.5 w-4.5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-[16px] font-semibold text-ink">{service.label}</h3>
                  <p className="mt-1 flex-1 text-[13px] leading-relaxed text-muted">{service.description}</p>
                  <p className="mt-4 flex items-baseline gap-1.5">
                    <span className="tnum font-display text-[24px] leading-none text-ink">₱{service.price}</span>
                    <span className="text-[12px] text-muted">/ kg</span>
                  </p>
                </article>
              ))}

              <article className="flex flex-col justify-between rounded-panel border border-brand-line bg-brand-soft p-5">
                <div>
                  <h3 className="text-[16px] font-semibold text-brand">Add-ons</h3>
                  <p className="mt-1 text-[13px] leading-relaxed text-brand/80">
                    Small extras, added to the same ticket.
                  </p>
                  <ul className="mt-3 space-y-1.5 text-[12.5px] text-brand">
                    {addons.map((addon) => (
                      <li key={addon.label} className="flex justify-between gap-3">
                        <span>{addon.label}</span>
                        <span className="tnum font-medium">+₱{addon.price}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="mt-4 text-[11.5px] leading-snug text-brand/70">
                  Add ₱15–₱25 per load. Rush service adds 25% to the base wash price.
                </p>
              </article>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-20 border-y border-line bg-cloth-2">
          <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 lg:py-20">
            <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
              <div>
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-muted">How it works</p>
                <h2 className="mt-2 font-display text-[30px] leading-tight text-ink sm:text-[36px]">
                  Four steps. One claim number.
                </h2>
                <p className="mt-3 max-w-sm text-[14px] leading-relaxed text-muted">
                  The stub ties the bag to the order. It goes with you, and the shop works from the same number.
                </p>
                <Link
                  to="/track"
                  className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-brand hover:underline"
                >
                  Track an order now
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <ol className="grid gap-3 sm:grid-cols-2">
                {steps.map((step, index) => (
                  <li key={step.title} className="rounded-panel border border-line bg-cloth p-4">
                    <span className="tnum font-mono text-[11px] text-ticket">0{index + 1}</span>
                    <h3 className="mt-1.5 text-[15px] font-semibold text-ink">{step.title}</h3>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{step.description}</p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* Track band */}
        <section className="relative overflow-hidden border-b border-line bg-cotton text-ink">
          {/* TEMP background: replace src/assets/landing/track-bg.jpg to change (same filename). */}
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center"
            aria-hidden="true"
            style={{ backgroundImage: `url(${trackBg})` }}
          />
          <div
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-cotton/95 via-cotton/90 to-cotton/80"
            aria-hidden="true"
          />
          <div className="relative mx-auto grid w-full max-w-6xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:items-center lg:py-16">
            <div>
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.16em] text-muted">
                Already dropped off?
              </p>
              <h2 className="mt-2 font-display text-[28px] leading-tight text-ink sm:text-[34px]">
                Know where your laundry is.
              </h2>
              <p className="mt-3 max-w-md text-[14px] leading-relaxed text-muted">
                Enter the claim number from your stub. We will tell you whether it is waiting, washing, or ready
                on the shelf.
              </p>
            </div>

            <form onSubmit={handleTrack} className="w-full max-w-md lg:ml-auto">
              <label htmlFor="landing-claim" className="mb-1.5 block text-[12.5px] font-medium text-muted">
                Claim number
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="landing-claim"
                    value={claimNo}
                    onChange={(event) => setClaimNo(event.target.value.toUpperCase())}
                    placeholder="LS-20261211-0001"
                    spellCheck="false"
                    className="h-11 w-full rounded-field border border-line bg-cloth pl-9 pr-3 font-mono text-[14px] uppercase tracking-wide text-ink placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-muted/70 focus:border-ink focus:outline-none focus:ring-2 focus:ring-black/10"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-field bg-brand px-4 text-[14px] font-medium text-white transition-colors hover:bg-brand-hover"
                >
                  Check status
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-2 text-[11.5px] text-muted">
                No sign-in. The number is all we need.
              </p>
            </form>
          </div>
        </section>

        {/* Assurance */}
        <section className="bg-cotton">
          <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-14 sm:grid-cols-3 sm:px-6 lg:py-16">
            {[
              {
                icon: ShieldCheck,
                title: 'Careful by default',
                body: 'Clothes are sorted, washed with measured detergent, and handled the same way every shift.',
              },
              {
                icon: Search,
                title: 'Visible from anywhere',
                body: 'Every status change is recorded, so the counter and the customer see the same story.',
              },
              {
                icon: Clock,
                title: 'Rush when it matters',
                body: 'Same-day service is available for a 25% surcharge, arranged at drop-off.',
              },
            ].map((item) => (
              <article key={item.title} className="rounded-panel border border-line bg-cloth p-5">
                <item.icon className="h-5 w-5 text-brand" strokeWidth={1.8} aria-hidden="true" />
                <h3 className="mt-3 text-[15px] font-semibold text-ink">{item.title}</h3>
                <p className="mt-1 text-[13px] leading-relaxed text-muted">{item.body}</p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-cloth">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <Logo />
            <p className="mt-2 text-[12px] text-muted">Wash, dry, fold — and know where it is.</p>
          </div>
          <nav className="flex flex-wrap items-center gap-4 text-[12.5px] text-muted" aria-label="Footer">
            <a href="#services" className="hover:text-ink">
              Services
            </a>
            <Link to="/track" className="hover:text-ink">
              Track order
            </Link>
            <Link to="/dashboard" className="hover:text-ink">
              Staff
            </Link>
            <span className="text-line-strong" aria-hidden="true">
              ·
            </span>
            <span>© {new Date().getFullYear()} LabadaKo</span>
          </nav>
        </div>
      </footer>
    </div>
  );
}

export default Landing;
