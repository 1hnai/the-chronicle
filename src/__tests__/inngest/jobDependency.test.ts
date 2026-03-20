/**
 * Tests: Job Dependency Logic (v1 stretch goal)
 * Part of: checkMissedPings Inngest function
 *
 * Acceptance criteria covered:
 * - Job B depends on Job A: when Job A has NOT completed within window, Job B is NOT alerted
 * - Job B depends on Job A: when Job A DID complete (kind=success ping within window), Job B resumes normal alerting
 * - Dependency is resolved by checking Job A's last ping kind=success completedAt within current window
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    job: {
      findMany: vi.fn(),
      update: vi.fn(),
    },
    alert: {
      findFirst: vi.fn(),
      create: vi.fn(),
    },
    pingEvent: {
      findFirst: vi.fn(),
    },
  },
}))

// Mock alerts
vi.mock('@/lib/alerts', () => ({
  sendSlackAlert: vi.fn().mockResolvedValue({ ok: true }),
}))

import { prisma } from '@/lib/prisma'
import { sendSlackAlert } from '@/lib/alerts'

// Fixed time: 2026-03-20T12:00:00Z
const FIXED_NOW = new Date('2026-03-20T12:00:00Z').getTime()

describe('Job Dependency Logic', () => {
  const jobA = {
    id: 'job-A',
    name: 'Job A (dependency)',
    slug: 'job-a',
    status: 'healthy',
    expectedInterval: 3600,
    gracePeriod: 300,
    alertsEnabled: true,
    teamId: 'team-001',
    completedAt: null as Date | null,
    lastPingAt: new Date(FIXED_NOW - 3600_000),
    dependsOn: [],
    team: { id: 'team-001', plan: 'team', slackWebhookUrl: 'https://hooks.slack.com/services/X', pagerDutyKey: null },
  }

  const jobB = {
    id: 'job-B',
    name: 'Job B (dependent)',
    slug: 'job-b',
    status: 'healthy',
    expectedInterval: 3600,
    gracePeriod: 300,
    alertsEnabled: true,
    teamId: 'team-001',
    completedAt: null as Date | null,
    lastPingAt: new Date(FIXED_NOW - 2 * 3600_000), // overdue
    dependsOn: [{ id: 'job-A' }],
    team: { id: 'team-001', plan: 'team', slackWebhookUrl: 'https://hooks.slack.com/services/X', pagerDutyKey: null },
  }

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)
    ;(prisma.alert.create as ReturnType<typeof vi.fn>).mockResolvedValue({})
    ;(prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({})
    ;(prisma.alert.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // ---------------------------------------------------------------------------
  // Job B is blocked when Job A has not completed within the current window
  // ---------------------------------------------------------------------------

  describe('Given Job B depends on Job A, and Job A has NOT completed in the current window', () => {
    it('does NOT alert Job B (blocked by incomplete dependency)', async () => {
      // Job A's last success ping is outside the current window (stale completion)
      const jobANotCompleted = {
        ...jobA,
        completedAt: new Date(FIXED_NOW - 5 * 3600_000), // completed 5 hours ago — outside current interval
      }
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([jobANotCompleted, jobB])
      ;(prisma.pingEvent.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null) // No recent success ping for Job A

      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      // Job B should NOT trigger an alert because its dependency (Job A) has not completed
      const alertCreates = (prisma.alert.create as ReturnType<typeof vi.fn>).mock.calls
      const jobBAlerted = alertCreates.some(
        (call: [{ data: { jobId: string } }]) => call[0]?.data?.jobId === 'job-B'
      )
      expect(jobBAlerted).toBe(false)
    })

    it('does NOT call Slack webhook for Job B', async () => {
      const jobANotCompleted = {
        ...jobA,
        completedAt: new Date(FIXED_NOW - 5 * 3600_000),
      }
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([jobANotCompleted, jobB])
      ;(prisma.pingEvent.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null)

      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      const slackCalls = (sendSlackAlert as ReturnType<typeof vi.fn>).mock.calls
      const jobBSlacked = slackCalls.some(
        (call: unknown[]) => {
          const job = call[1] as { id?: string } | undefined
          return job?.id === 'job-B'
        }
      )
      expect(jobBSlacked).toBe(false)
    })
  })

  // ---------------------------------------------------------------------------
  // Job B resumes alerting when Job A HAS completed within the current window
  // ---------------------------------------------------------------------------

  describe('Given Job B depends on Job A, and Job A DID complete within the current window', () => {
    it('DOES alert Job B (dependency satisfied, Job B is still overdue)', async () => {
      const jobACompleted = {
        ...jobA,
        status: 'healthy',
        completedAt: new Date(FIXED_NOW - 1800_000), // completed 30 mins ago — within current interval window
      }
      // Job B is overdue even though dependency is satisfied
      const jobBOverdue = {
        ...jobB,
        lastPingAt: new Date(FIXED_NOW - 2 * 3600_000), // 2 hours ago — past deadline
      }
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([jobACompleted, jobBOverdue])
      ;(prisma.pingEvent.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'p-latest',
        jobId: 'job-A',
        kind: 'success',
        createdAt: new Date(FIXED_NOW - 1800_000),
      })

      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      const alertCreates = (prisma.alert.create as ReturnType<typeof vi.fn>).mock.calls
      const jobBAlerted = alertCreates.some(
        (call: [{ data: { jobId: string } }]) => call[0]?.data?.jobId === 'job-B'
      )
      expect(jobBAlerted).toBe(true)
    })
  })
})
