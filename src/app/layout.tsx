import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'The Chronicle — Cron Job Monitoring',
  description: 'Never miss a cron job failure again. Heartbeat monitoring for scheduled jobs.',
  metadataBase: new URL('https://thechronicle.run'),
  openGraph: {
    title: 'The Chronicle',
    description: 'Never miss a cron job failure again.',
    url: 'https://thechronicle.run',
    siteName: 'The Chronicle',
    locale: 'en_GB',
    type: 'website',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-chronicle-bg text-white font-mono antialiased">
        {children}
      </body>
    </html>
  )
}
