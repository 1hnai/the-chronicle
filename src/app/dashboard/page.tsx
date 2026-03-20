// Protected dashboard — authentication gate goes here (NextAuth session check)
// TODO: wrap with auth middleware in src/middleware.ts

export default function DashboardPage() {
  return (
    <main className="min-h-screen bg-[#0a0a0a] text-white font-mono p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <span className="text-[#00ff88] font-bold text-lg">the-chronicle</span>
            <span className="text-[#444] ml-1 text-sm">.run</span>
          </div>
          <button className="text-[#888] hover:text-white text-sm transition-colors">
            Sign out
          </button>
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Total jobs', value: '0' },
            { label: 'Healthy', value: '0', color: 'text-[#00ff88]' },
            { label: 'Late', value: '0', color: 'text-[#ffcc00]' },
            { label: 'Failed', value: '0', color: 'text-[#ff4444]' },
          ].map((stat) => (
            <div key={stat.label} className="bg-[#111] border border-[#222] rounded-lg p-4">
              <div className={`text-2xl font-bold mb-1 ${stat.color ?? ''}`}>{stat.value}</div>
              <div className="text-[#888] text-xs">{stat.label}</div>
            </div>
          ))}
        </div>

        {/* Jobs table */}
        <div className="bg-[#111] border border-[#222] rounded-lg">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#222]">
            <h2 className="font-semibold text-sm">Monitored jobs</h2>
            <button className="bg-[#00ff88] text-black px-4 py-1.5 rounded text-xs font-semibold hover:bg-[#00dd77] transition-colors">
              + Add job
            </button>
          </div>
          <div className="px-6 py-12 text-center text-[#444] text-sm">
            No jobs yet. Add your first job to start monitoring.
          </div>
        </div>
      </div>
    </main>
  )
}
