/**
 * Tests: Schedule Inference Engine
 * Inngest function: inferSchedule
 * Fires on: chronicle/ping.received
 *
 * Acceptance criteria covered:
 * - Fewer than 3 pings → expectedInterval NOT set (insufficient data)
 * - Exactly 3 pings → expectedInterval IS set (minimum threshold)
 * - 10 pings with uniform gap → expectedInterval = that gap (median)
 * - 10 pings with one outlier → outlier does not skew median
 * - expectedInterval is written back to job in seconds
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock Prisma
vi.mock('@/lib/prisma', () => {
  return {
    prisma: {
      pingEvent: {
        findMany: vi.fn(),
      },
      job: {
        update: vi.fn(),
      },
    },
  }
})

// Mock Inngest client
vi.mock('@/lib/inngest', () => ({
  inngest: {
    createFunction: vi.fn((config: unknown, trigger: unknown, handler: unknown) => ({ config, trigger, handler })),
  },
}))

import { prisma } from '@/lib/prisma'

// Helper: generate PingEvents with known intervals
function makePingEvents(baseTimeMs: number, intervalMs: number, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `ping-${i}`,
    jobId: 'job-001',
    kind: 'success',
    duration: null,
    createdAt: new Date(baseTimeMs + i * intervalMs),
  })).reverse() // Most recent first, as DB would return
}

describe('Schedule Inference — inferSchedule Inngest function', () => {
  const jobId = 'job-001'

  beforeEach(() => {
    vi.clearAllMocks()
    ;(prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({})
  })

  // ---------------------------------------------------------------------------
  // Module existence
  // ---------------------------------------------------------------------------

  describe('Given the inferSchedule module', () => {
    it('exports a default Inngest function', async () => {
      const mod = await import('@/inngest/inferSchedule')
      expect(mod.inferSchedule ?? mod.default).toBeDefined()
    })
  })

  // ---------------------------------------------------------------------------
  // Fewer than 3 pings — insufficient data
  // ---------------------------------------------------------------------------

  describe('Given fewer than 3 PingEvents exist for the job', () => {
    it('does NOT update expectedInterval when only 1 ping exists', async () => {
      ;(prisma.pingEvent.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(
        makePingEvents(Date.now(), 3600_000, 1)
      )

      // Import handler and call it directly with a simulated event
      const mod = await import('@/inngest/inferSchedule')
      const handler = mod.inferScheduleHandler ?? mod.handler
      if (!handler) throw new Error('inferScheduleHandler not exported — module not yet implemented')

      await handler({ event: { data: { jobId } }, step: { run: vi.fn() } })

      expect(prisma.job.update).not.toHaveBeenCalled()
    })

    it('does NOT update expectedInterval when only 2 pings exist', async () => {
      ;(prisma.pingEvent.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(
        makePingEvents(Date.now(), 3600_000, 2)
      )

      const mod = await import('@/inngest/inferSchedule')
      const handler = mod.inferScheduleHandler ?? mod.handler
      if (!handler) throw new Error('inferScheduleHandler not exported — module not yet implemented')

      await handler({ event: { data: { jobId } }, step: { run: vi.fn() } })

      expect(prisma.job.update).not.toHaveBeenCalled()
    })
  })

  // ---------------------------------------------------------------------------
  // Exactly 3 pings — minimum threshold
  // ---------------------------------------------------------------------------

  describe('Given exactly 3 PingEvents with a 1-hour gap', () => {
    it('sets expectedInterval to 3600 seconds', async () => {
      const oneHourMs = 3600_000
      ;(prisma.pingEvent.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(
        makePingEvents(Date.now() - 2 * oneHourMs, oneHourMs, 3)
      )

      const mod = await import('@/inngest/inferSchedule')
      const handler = mod.inferScheduleHandler ?? mod.handler
      if (!handler) throw new Error('inferScheduleHandler not exported — module not yet implemented')

      await handler({ event: { data: { jobId } }, step: { run: vi.fn() } })

      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: jobId },
          data: expect.objectContaining({ expectedInterval: 3600 }),
        })
      )
    })
  })

  // ---------------------------------------------------------------------------
  // 10 pings with uniform interval
  // ---------------------------------------------------------------------------

  describe('Given 10 PingEvents with a uniform 24-hour gap', () => {
    it('sets expectedInterval to 86400 seconds (median = mean when uniform)', async () => {
      const oneDayMs = 86_400_000
      ;(prisma.pingEvent.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(
        makePingEvents(Date.now() - 9 * oneDayMs, oneDayMs, 10)
      )

      const mod = await import('@/inngest/inferSchedule')
      const handler = mod.inferScheduleHandler ?? mod.handler
      if (!handler) throw new Error('inferScheduleHandler not exported — module not yet implemented')

      await handler({ event: { data: { jobId } }, step: { run: vi.fn() } })

      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ expectedInterval: 86400 }),
        })
      )
    })
  })

  // ---------------------------------------------------------------------------
  // 10 pings with one large outlier — median is outlier-resistant
  // ---------------------------------------------------------------------------

  describe('Given 10 PingEvents where 9 have a 1-hour gap and 1 has a 10-hour gap', () => {
    it('sets expectedInterval to 3600 (median is not skewed by outlier)', async () => {
      const oneHourMs = 3600_000
      const base = Date.now() - 9 * oneHourMs

      // 9 pings spaced 1 hour apart, then 1 gap of 10 hours
      const pings = [
        ...makePingEvents(base, oneHourMs, 9),
        // One outlier: 10 hours before the base
        {
          id: 'ping-outlier',
          jobId,
          kind: 'success',
          duration: null,
          createdAt: new Date(base - 10 * oneHourMs),
        },
      ]
      ;(prisma.pingEvent.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(pings)

      const mod = await import('@/inngest/inferSchedule')
      const handler = mod.inferScheduleHandler ?? mod.handler
      if (!handler) throw new Error('inferScheduleHandler not exported — module not yet implemented')

      await handler({ event: { data: { jobId } }, step: { run: vi.fn() } })

      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ expectedInterval: 3600 }),
        })
      )
    })
  })

  // ---------------------------------------------------------------------------
  // Pure unit test for median computation (if exported)
  // ---------------------------------------------------------------------------

  describe('computeMedianIntervalSeconds (pure function)', () => {
    it('computes median of an odd-length array of gaps', async () => {
      const mod = await import('@/inngest/inferSchedule')
      if (!mod.computeMedianIntervalSeconds) {
        // Function not yet exported — this test will fail, which is correct
        throw new Error('computeMedianIntervalSeconds not exported')
      }
      const gaps = [3600, 3600, 7200, 3600, 3600] // median = 3600
      expect(mod.computeMedianIntervalSeconds(gaps)).toBe(3600)
    })

    it('computes median of an even-length array (average of two middle values)', async () => {
      const mod = await import('@/inngest/inferSchedule')
      if (!mod.computeMedianIntervalSeconds) {
        throw new Error('computeMedianIntervalSeconds not exported')
      }
      const gaps = [3600, 3600, 7200, 7200] // median = (3600+7200)/2 = 5400
      expect(mod.computeMedianIntervalSeconds(gaps)).toBe(5400)
    })
  })
})
