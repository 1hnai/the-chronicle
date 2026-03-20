import Link from 'next/link'

const PLANS = [
  {
    name: 'Free',
    price: '£0',
    period: '/month',
    description: 'For individuals and small projects.',
    features: ['5 monitored jobs', 'Email alerts', '30-day history', 'Public status page'],
    cta: 'Get started',
    highlight: false,
  },
  {
    name: 'Pro',
    price: '£19',
    period: '/month',
    description: 'For teams running production workloads.',
    features: ['50 monitored jobs', 'Slack alerts', '1-year history', 'Custom grace periods', 'API access'],
    cta: 'Start free trial',
    highlight: true,
  },
  {
    name: 'Team',
    price: '£49',
    period: '/month',
    description: 'For organisations with complex pipelines.',
    features: [
      'Unlimited jobs',
      'PagerDuty integration',
      'Job dependency graphs',
      'Team access controls',
      'Unlimited history',
      'Priority support',
    ],
    cta: 'Start free trial',
    highlight: false,
  },
]

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-white font-mono">
      {/* Nav */}
      <nav className="border-b border-[#222] px-6 py-4 flex items-center justify-between max-w-6xl mx-auto">
        <span className="text-[#00ff88] font-bold text-lg tracking-tight">
          the-chronicle
          <span className="text-[#444] ml-1 text-sm">.run</span>
        </span>
        <div className="flex items-center gap-6 text-sm text-[#888]">
          <Link href="#pricing" className="hover:text-white transition-colors">Pricing</Link>
          <Link href="/dashboard" className="hover:text-white transition-colors">Sign in</Link>
          <Link
            href="/dashboard"
            className="bg-[#00ff88] text-black px-4 py-1.5 rounded text-sm font-semibold hover:bg-[#00dd77] transition-colors"
          >
            Get started
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-4xl mx-auto px-6 pt-24 pb-20 text-center">
        <div className="inline-flex items-center gap-2 bg-[#111] border border-[#222] rounded-full px-4 py-1.5 text-xs text-[#888] mb-8">
          <span className="w-2 h-2 rounded-full bg-[#00ff88] animate-pulse" />
          Zero manual ops required
        </div>
        <h1 className="text-5xl font-bold leading-tight mb-6 text-balance">
          Never miss a<br />
          <span className="text-[#00ff88]">cron job failure</span> again.
        </h1>
        <p className="text-[#888] text-lg max-w-2xl mx-auto mb-10 text-balance">
          Wrap any scheduled job with a one-line ping. Chronicle alerts you when it doesn&apos;t fire — before your customers notice.
        </p>
        <div className="bg-[#111] border border-[#222] rounded-lg p-4 max-w-xl mx-auto mb-10 text-left">
          <div className="text-[#444] text-xs mb-2"># add to your crontab</div>
          <code className="text-[#00ff88] text-sm">
            curl -fsS https://thechronicle.run/ping/YOUR-JOB-ID &gt; /dev/null
          </code>
        </div>
        <div className="flex items-center justify-center gap-4">
          <Link
            href="/dashboard"
            className="bg-[#00ff88] text-black px-8 py-3 rounded font-semibold hover:bg-[#00dd77] transition-colors"
          >
            Start free — no card required
          </Link>
          <Link
            href="#pricing"
            className="text-[#888] hover:text-white transition-colors text-sm"
          >
            View pricing
          </Link>
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-6 py-16 grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            icon: '⏱',
            title: 'Heartbeat monitoring',
            body: 'Send a ping when your job runs. If we don\'t hear from it, we alert you. Simple.',
          },
          {
            icon: '🔗',
            title: 'Job dependencies',
            body: 'Model "Job B can\'t start until Job A succeeds." The only monitor that understands your pipeline.',
          },
          {
            icon: '📊',
            title: 'Schedule inference',
            body: 'No need to configure a cron expression. Chronicle learns your job\'s rhythm from ping history.',
          },
        ].map((f) => (
          <div key={f.title} className="bg-[#111] border border-[#222] rounded-lg p-6">
            <div className="text-2xl mb-3">{f.icon}</div>
            <h3 className="font-semibold mb-2">{f.title}</h3>
            <p className="text-[#888] text-sm leading-relaxed">{f.body}</p>
          </div>
        ))}
      </section>

      {/* Pricing */}
      <section id="pricing" className="max-w-6xl mx-auto px-6 py-20">
        <h2 className="text-3xl font-bold text-center mb-4">Simple pricing</h2>
        <p className="text-[#888] text-center mb-12">Start free. Upgrade when your pipeline grows.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`rounded-lg p-6 border ${
                plan.highlight
                  ? 'border-[#00ff88] bg-[#0d1a10]'
                  : 'border-[#222] bg-[#111]'
              }`}
            >
              {plan.highlight && (
                <div className="text-[#00ff88] text-xs font-semibold mb-3 uppercase tracking-wider">
                  Most popular
                </div>
              )}
              <div className="mb-4">
                <span className="text-3xl font-bold">{plan.price}</span>
                <span className="text-[#888] text-sm">{plan.period}</span>
              </div>
              <div className="font-semibold mb-1">{plan.name}</div>
              <div className="text-[#888] text-sm mb-6">{plan.description}</div>
              <ul className="space-y-2 mb-8">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm">
                    <span className="text-[#00ff88]">✓</span>
                    <span className="text-[#ccc]">{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href="/dashboard"
                className={`block text-center py-2 rounded font-semibold text-sm transition-colors ${
                  plan.highlight
                    ? 'bg-[#00ff88] text-black hover:bg-[#00dd77]'
                    : 'border border-[#333] text-white hover:border-[#555]'
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#222] px-6 py-8 text-center text-[#444] text-xs max-w-6xl mx-auto">
        <p>The Chronicle — built by 1HnAI. All rights reserved.</p>
      </footer>
    </main>
  )
}
