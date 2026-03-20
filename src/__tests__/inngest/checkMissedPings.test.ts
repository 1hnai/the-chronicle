/**
 * Tests: Alert Engine — checkMissedPings Inngest cron function
 * Fires: every 60 seconds
 *
 * Acceptance criteria covered:
 * - Job past deadline → Alert created, status set to late, Slack webhook called
 * - Job already late → second run does NOT create duplicate Alert
 * - Job with status=paused → NOT alerted
 * - Job with expectedInterval=null → NOT alerted (not enough ping history)
 * - Job with alertsEnabled=false → NOT alerted
 * - Slack webhook receives correct payload (job name, team webhook URL)
 * - Alert uses team's slackWebhookUrl (not a per-job field)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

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
  },
}))

// Mock alerts utility
vi.mock('@/lib/alerts', () => ({
  sendSlackAlert: vi.fn().mockResolvedValue({ ok: true }),
  sendPagerDutyAlert: vi.fn().mockResolvedValue({ ok: true }),
}))

import { prisma } from '@/lib/prisma'
import { sendSlackAlert } from '@/lib/alerts'

// Fixed "now" for deterministic tests: 2026-03-20T12:00:00Z
const FIXED_NOW = new Date('2026-03-20T12:00:00Z').getTime()

describe('Alert Engine — checkMissedPings Inngest cron', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(FIXED_NOW)
    ;(prisma.alert.create as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'alert-001',
      kind: 'missed',
      firedAt: new Date(FIXED_NOW),
      resolvedAt: null,
    })
    ;(prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({})
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // ---------------------------------------------------------------------------
  // Module existence
  // ---------------------------------------------------------------------------

  describe('Given the checkMissedPings module', () => {
    it('exports a default Inngest function', async () => {
      const mod = await import('@/inngest/checkMissedPings')
      expect(mod.checkMissedPings ?? mod.default).toBeDefined()
    })
  })

  // ---------------------------------------------------------------------------
  // Job past deadline → alert fires
  // ---------------------------------------------------------------------------

  describe('Given a healthy job that has missed its deadline', () => {
    const overdueJob = {
      id: 'job-overdue',
      name: 'Nightly Report',
      slug: 'nightly-report',
      status: 'healthy',
      expectedInterval: 3600,    // 1 hour in seconds
      gracePeriod: 300,           // 5 minutes
      alertsEnabled: true,
      teamId: 'team-001',
      lastPingAt: new Date(FIXED_NOW - 2 * 3600_000), // 2 hours ago — well past deadline
      team: {
        id: 'team-001',
        plan: 'pro',
        slackWebhookUrl: 'https://hooks.slack.com/services/TEAM001',
        pagerDutyKey: null,
      },
    }

    beforeEach(() => {
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([overdueJob])
      ;(prisma.alert.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null) // No existing open alert
    })

    it('creates an Alert record with kind=missed', async () => {
      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(prisma.alert.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            jobId: overdueJob.id,
            kind: 'missed',
          }),
        })
      )
    })

    it('sets job status to late', async () => {
      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: overdueJob.id },
          data: expect.objectContaining({ status: 'late' }),
        })
      )
    })

    it('calls Slack webhook with the team webhook URL', async () => {
      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(sendSlackAlert).toHaveBeenCalledWith(
        overdueJob.team.slackWebhookUrl,
        expect.objectContaining({ id: overdueJob.id, name: overdueJob.name })
      )
    })

    it('uses the TEAM slackWebhookUrl, not a per-job field', async () => {
      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      // Webhook URL must come from job.team.slackWebhookUrl
      const [webhookUrl] = (sendSlackAlert as ReturnType<typeof vi.fn>).mock.calls[0]
      expect(webhookUrl).toBe('https://hooks.slack.com/services/TEAM001')
    })
  })

  // ---------------------------------------------------------------------------
  // Job already late → no duplicate alert
  // ---------------------------------------------------------------------------

  describe('Given a job already in late status with an open Alert', () => {
    const alreadyLateJob = {
      id: 'job-late',
      name: 'Hourly Sync',
      slug: 'hourly-sync',
      status: 'late',
      expectedInterval: 3600,
      gracePeriod: 300,
      alertsEnabled: true,
      teamId: 'team-001',
      lastPingAt: new Date(FIXED_NOW - 3 * 3600_000),
      team: {
        id: 'team-001',
        plan: 'pro',
        slackWebhookUrl: 'https://hooks.slack.com/services/TEAM001',
        pagerDutyKey: null,
      },
    }

    beforeEach(() => {
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([alreadyLateJob])
      ;(prisma.alert.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'alert-existing',
        jobId: alreadyLateJob.id,
        kind: 'missed',
        firedAt: new Date(FIXED_NOW - 3600_000),
        resolvedAt: null,
      })
    })

    it('does NOT create a second Alert', async () => {
      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(prisma.alert.create).not.toHaveBeenCalled()
    })

    it('does NOT call Slack webhook again', async () => {
      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(sendSlackAlert).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------------
  // Paused job → no alert
  // ---------------------------------------------------------------------------

  describe('Given a job with status=paused', () => {
    it('is skipped and no alert is created', async () => {
      const pausedJob = {
        id: 'job-paused',
        name: 'Weekly Export',
        slug: 'weekly-export',
        status: 'paused',
        expectedInterval: 604800,
        gracePeriod: 3600,
        alertsEnabled: true,
        teamId: 'team-001',
        lastPingAt: new Date(FIXED_NOW - 8 * 86400_000), // 8 days ago
        team: { id: 'team-001', plan: 'pro', slackWebhookUrl: 'https://hooks.slack.com/services/X', pagerDutyKey: null },
      }
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([pausedJob])

      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(prisma.alert.create).not.toHaveBeenCalled()
      expect(sendSlackAlert).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------------
  // expectedInterval=null → no alert (not enough ping history yet)
  // ---------------------------------------------------------------------------

  describe('Given a job where expectedInterval is null', () => {
    it('is skipped because schedule has not been inferred yet', async () => {
      const newJob = {
        id: 'job-new',
        name: 'New Job',
        slug: 'new-job',
        status: 'waiting',
        expectedInterval: null,
        gracePeriod: 300,
        alertsEnabled: true,
        teamId: 'team-001',
        lastPingAt: null,
        team: { id: 'team-001', plan: 'free', slackWebhookUrl: null, pagerDutyKey: null },
      }
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([newJob])

      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(prisma.alert.create).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------------
  // alertsEnabled=false → no alert
  // ---------------------------------------------------------------------------

  describe('Given a job with alertsEnabled=false', () => {
    it('does not fire an alert even when overdue', async () => {
      const silentJob = {
        id: 'job-silent',
        name: 'Silent Job',
        slug: 'silent-job',
        status: 'healthy',
        expectedInterval: 3600,
        gracePeriod: 300,
        alertsEnabled: false,
        teamId: 'team-001',
        lastPingAt: new Date(FIXED_NOW - 5 * 3600_000),
        team: { id: 'team-001', plan: 'pro', slackWebhookUrl: 'https://hooks.slack.com/services/X', pagerDutyKey: null },
      }
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([silentJob])
      ;(prisma.alert.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null)

      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(prisma.alert.create).not.toHaveBeenCalled()
      expect(sendSlackAlert).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------------
  // Deadline boundary: job that is within grace period → no alert
  // ---------------------------------------------------------------------------

  describe('Given a job that is past expectedInterval but still within gracePeriod', () => {
    it('does NOT fire an alert (still within grace period)', async () => {
      const withinGraceJob = {
        id: 'job-grace',
        name: 'Grace Period Job',
        slug: 'grace-period-job',
        status: 'healthy',
        expectedInterval: 3600,
        gracePeriod: 600,           // 10-minute grace
        alertsEnabled: true,
        teamId: 'team-001',
        // last ping was 65 minutes ago — overdue by 5 mins but within 10-min grace
        lastPingAt: new Date(FIXED_NOW - 65 * 60_000),
        team: { id: 'team-001', plan: 'pro', slackWebhookUrl: 'https://hooks.slack.com/services/X', pagerDutyKey: null },
      }
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([withinGraceJob])
      ;(prisma.alert.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue(null)

      const mod = await import('@/inngest/checkMissedPings')
      const handler = mod.checkMissedPingsHandler ?? mod.handler
      if (!handler) throw new Error('checkMissedPingsHandler not exported')

      await handler({ event: {}, step: { run: vi.fn(), sleep: vi.fn() } })

      expect(prisma.alert.create).not.toHaveBeenCalled()
    })
  })
})
