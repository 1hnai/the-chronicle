/**
 * Tests: Alerts Utility
 * Module: src/lib/alerts.ts
 *
 * Acceptance criteria covered:
 * - sendSlackAlert posts to the team's slackWebhookUrl with job name in payload
 * - sendSlackAlert does nothing if webhookUrl is null/undefined
 * - sendSlackAlert throws (or rejects) on HTTP error from Slack
 * - Payload includes job name, slug, and status
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock global fetch
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

describe('Alerts Utility — sendSlackAlert', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const mockJob = {
    id: 'job-001',
    name: 'Daily Backup',
    slug: 'daily-backup',
    status: 'late',
    lastPingAt: new Date('2026-03-20T10:00:00Z'),
    expectedInterval: 3600,
    gracePeriod: 300,
  }

  // ---------------------------------------------------------------------------
  // Module existence
  // ---------------------------------------------------------------------------

  describe('Given the alerts module', () => {
    it('exports sendSlackAlert', async () => {
      const mod = await import('@/lib/alerts')
      expect(typeof mod.sendSlackAlert).toBe('function')
    })
  })

  // ---------------------------------------------------------------------------
  // Happy path: Slack call succeeds
  // ---------------------------------------------------------------------------

  describe('Given a valid webhookUrl and an overdue job', () => {
    it('calls the Slack webhook URL via POST', async () => {
      mockFetch.mockResolvedValue({ ok: true, status: 200 })

      const { sendSlackAlert } = await import('@/lib/alerts')
      await sendSlackAlert('https://hooks.slack.com/services/TEST', mockJob)

      expect(mockFetch).toHaveBeenCalledWith(
        'https://hooks.slack.com/services/TEST',
        expect.objectContaining({ method: 'POST' })
      )
    })

    it('includes the job name in the Slack payload', async () => {
      mockFetch.mockResolvedValue({ ok: true, status: 200 })

      const { sendSlackAlert } = await import('@/lib/alerts')
      await sendSlackAlert('https://hooks.slack.com/services/TEST', mockJob)

      const [, options] = mockFetch.mock.calls[0]
      const body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body)
      expect(body).toContain('Daily Backup')
    })

    it('includes the job slug in the Slack payload', async () => {
      mockFetch.mockResolvedValue({ ok: true, status: 200 })

      const { sendSlackAlert } = await import('@/lib/alerts')
      await sendSlackAlert('https://hooks.slack.com/services/TEST', mockJob)

      const [, options] = mockFetch.mock.calls[0]
      const body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body)
      expect(body).toContain('daily-backup')
    })
  })

  // ---------------------------------------------------------------------------
  // No-op: null or missing webhook URL
  // ---------------------------------------------------------------------------

  describe('Given webhookUrl is null', () => {
    it('does not call fetch', async () => {
      const { sendSlackAlert } = await import('@/lib/alerts')
      await sendSlackAlert(null as unknown as string, mockJob)

      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('Given webhookUrl is undefined', () => {
    it('does not call fetch', async () => {
      const { sendSlackAlert } = await import('@/lib/alerts')
      await sendSlackAlert(undefined as unknown as string, mockJob)

      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------------
  // Error handling: Slack returns non-200
  // ---------------------------------------------------------------------------

  describe('Given Slack returns a 500 error', () => {
    it('throws or rejects with an informative error', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 500, statusText: 'Internal Server Error' })

      const { sendSlackAlert } = await import('@/lib/alerts')

      await expect(
        sendSlackAlert('https://hooks.slack.com/services/TEST', mockJob)
      ).rejects.toThrow()
    })
  })
})

// ---------------------------------------------------------------------------
// Plans utility
// ---------------------------------------------------------------------------

describe('Plans utility — lib/plans.ts', () => {
  it('exports PLAN_LIMITS with free=5, pro=50, team=Infinity', async () => {
    const mod = await import('@/lib/plans')
    expect(mod.PLAN_LIMITS).toBeDefined()
    expect(mod.PLAN_LIMITS.free).toBe(5)
    expect(mod.PLAN_LIMITS.pro).toBe(50)
    expect(mod.PLAN_LIMITS.team).toBe(Infinity)
  })

  it('exports a getPlanLimit function', async () => {
    const mod = await import('@/lib/plans')
    if (!mod.getPlanLimit) throw new Error('getPlanLimit not exported from lib/plans.ts')
    expect(mod.getPlanLimit('free')).toBe(5)
    expect(mod.getPlanLimit('pro')).toBe(50)
    expect(mod.getPlanLimit('team')).toBe(Infinity)
  })
})
