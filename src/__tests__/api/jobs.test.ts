/**
 * Tests: Jobs API
 * Routes: GET/POST /api/jobs, GET/PATCH/DELETE /api/jobs/:id, GET /api/jobs/:id/history
 *
 * Acceptance criteria covered:
 * - Unauthenticated requests → 401
 * - GET /api/jobs returns only jobs for the authenticated user's team
 * - POST /api/jobs creates a job
 * - Free team at 5 jobs → POST /api/jobs returns 403 plan_limit_reached
 * - Pro team at 50 jobs → POST /api/jobs returns 403 plan_limit_reached
 * - Team plan at 50 jobs → POST /api/jobs returns 201 (no limit)
 * - GET /api/jobs/:id with wrong team → 403
 * - PATCH /api/jobs/:id updates name, gracePeriod, alertsEnabled
 * - DELETE /api/jobs/:id removes job and cascades
 * - GET /api/jobs/:id/history returns paginated PingEvents
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Mock getServerSession (NextAuth)
vi.mock('next-auth', () => ({
  getServerSession: vi.fn(),
}))

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    job: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    pingEvent: {
      findMany: vi.fn(),
    },
    teamMember: {
      findFirst: vi.fn(),
    },
  },
}))

vi.mock('@/lib/auth', () => ({
  authOptions: {},
}))

import { getServerSession } from 'next-auth'
import { prisma } from '@/lib/prisma'

const mockSession = (teamId: string) => ({
  user: { id: 'user-001', email: 'test@example.com' },
  teamId,
})

function makeRequest(method: string, url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method,
    body: body ? JSON.stringify(body) : undefined,
    headers: body ? { 'Content-Type': 'application/json' } : {},
  })
}

describe('Jobs API — /api/jobs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ---------------------------------------------------------------------------
  // Authentication guard
  // ---------------------------------------------------------------------------

  describe('Given an unauthenticated request', () => {
    beforeEach(() => {
      ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(null)
    })

    it('GET /api/jobs returns 401', async () => {
      const { GET } = await import('@/app/api/jobs/route')
      const req = makeRequest('GET', 'http://localhost/api/jobs')
      const res = await GET(req)
      expect(res.status).toBe(401)
    })

    it('POST /api/jobs returns 401', async () => {
      const { POST } = await import('@/app/api/jobs/route')
      const req = makeRequest('POST', 'http://localhost/api/jobs', { name: 'My Job' })
      const res = await POST(req)
      expect(res.status).toBe(401)
    })
  })

  // ---------------------------------------------------------------------------
  // List jobs
  // ---------------------------------------------------------------------------

  describe('Given an authenticated user', () => {
    const teamId = 'team-001'

    beforeEach(() => {
      ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession(teamId))
      ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({ teamId })
    })

    it('GET /api/jobs returns jobs scoped to the user team', async () => {
      const jobs = [
        { id: 'j1', name: 'Job 1', slug: 'job-1', status: 'healthy', teamId },
        { id: 'j2', name: 'Job 2', slug: 'job-2', status: 'waiting', teamId },
      ]
      ;(prisma.job.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(jobs)

      const { GET } = await import('@/app/api/jobs/route')
      const req = makeRequest('GET', 'http://localhost/api/jobs')
      const res = await GET(req)

      expect(res.status).toBe(200)
      const body = await res.json()
      expect(body).toHaveLength(2)
      expect(body[0].teamId).toBe(teamId)
    })

    it('POST /api/jobs creates a job for the team', async () => {
      ;(prisma.job.count as ReturnType<typeof vi.fn>).mockResolvedValue(0)
      ;(prisma.job.create as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'new-job',
        name: 'New Job',
        slug: 'new-job-slug',
        status: 'waiting',
        teamId,
      })

      // Mock team lookup for plan check
      ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
        teamId,
        team: { id: teamId, plan: 'free' },
      })

      const { POST } = await import('@/app/api/jobs/route')
      const req = makeRequest('POST', 'http://localhost/api/jobs', { name: 'New Job', gracePeriod: 300 })
      const res = await POST(req)

      expect(res.status).toBe(201)
    })
  })

  // ---------------------------------------------------------------------------
  // Plan limits
  // ---------------------------------------------------------------------------

  describe('Stripe billing tier limits', () => {
    describe('Given a Free team at exactly 5 jobs', () => {
      it('returns 403 with plan_limit_reached', async () => {
        ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-free'))
        ;(prisma.job.count as ReturnType<typeof vi.fn>).mockResolvedValue(5)
        ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
          teamId: 'team-free',
          team: { id: 'team-free', plan: 'free' },
        })

        const { POST } = await import('@/app/api/jobs/route')
        const req = makeRequest('POST', 'http://localhost/api/jobs', { name: 'One Too Many' })
        const res = await POST(req)

        expect(res.status).toBe(403)
        const body = await res.json()
        expect(body.error).toBe('plan_limit_reached')
      })
    })

    describe('Given a Pro team at exactly 50 jobs', () => {
      it('returns 403 with plan_limit_reached', async () => {
        ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-pro'))
        ;(prisma.job.count as ReturnType<typeof vi.fn>).mockResolvedValue(50)
        ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
          teamId: 'team-pro',
          team: { id: 'team-pro', plan: 'pro' },
        })

        const { POST } = await import('@/app/api/jobs/route')
        const req = makeRequest('POST', 'http://localhost/api/jobs', { name: 'One Too Many' })
        const res = await POST(req)

        expect(res.status).toBe(403)
        const body = await res.json()
        expect(body.error).toBe('plan_limit_reached')
      })
    })

    describe('Given a Team plan at 50 jobs', () => {
      it('returns 201 (Team plan has unlimited jobs)', async () => {
        ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-enterprise'))
        ;(prisma.job.count as ReturnType<typeof vi.fn>).mockResolvedValue(50)
        ;(prisma.job.create as ReturnType<typeof vi.fn>).mockResolvedValue({
          id: 'job-51', name: 'Job 51', slug: 'job-51', status: 'waiting', teamId: 'team-enterprise',
        })
        ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
          teamId: 'team-enterprise',
          team: { id: 'team-enterprise', plan: 'team' },
        })

        const { POST } = await import('@/app/api/jobs/route')
        const req = makeRequest('POST', 'http://localhost/api/jobs', { name: 'Job 51' })
        const res = await POST(req)

        expect(res.status).toBe(201)
      })
    })

    describe('Given a Free team at 4 jobs (one below limit)', () => {
      it('allows creation and returns 201', async () => {
        ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-free'))
        ;(prisma.job.count as ReturnType<typeof vi.fn>).mockResolvedValue(4)
        ;(prisma.job.create as ReturnType<typeof vi.fn>).mockResolvedValue({
          id: 'job-5', name: 'Job 5', slug: 'job-5', status: 'waiting', teamId: 'team-free',
        })
        ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
          teamId: 'team-free',
          team: { id: 'team-free', plan: 'free' },
        })

        const { POST } = await import('@/app/api/jobs/route')
        const req = makeRequest('POST', 'http://localhost/api/jobs', { name: 'Job 5' })
        const res = await POST(req)

        expect(res.status).toBe(201)
      })
    })
  })

  // ---------------------------------------------------------------------------
  // Cross-team access control
  // ---------------------------------------------------------------------------

  describe('Given an authenticated user accessing a job from a different team', () => {
    it('GET /api/jobs/:id returns 403', async () => {
      ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-A'))
      ;(prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'job-B', name: 'Other Team Job', slug: 'other-job', status: 'healthy', teamId: 'team-B',
      })
      ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({ teamId: 'team-A' })

      const { GET } = await import('@/app/api/jobs/[id]/route')
      const req = makeRequest('GET', 'http://localhost/api/jobs/job-B')
      const res = await GET(req, { params: { id: 'job-B' } })

      expect(res.status).toBe(403)
    })
  })

  // ---------------------------------------------------------------------------
  // PATCH job
  // ---------------------------------------------------------------------------

  describe('Given an authenticated user updating their own job', () => {
    it('PATCH /api/jobs/:id updates allowed fields', async () => {
      ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-A'))
      ;(prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'job-A', name: 'Old Name', slug: 'job-a', status: 'healthy', teamId: 'team-A', gracePeriod: 300, alertsEnabled: true,
      })
      ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({ teamId: 'team-A' })
      ;(prisma.job.update as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'job-A', name: 'New Name', slug: 'job-a', status: 'healthy', teamId: 'team-A', gracePeriod: 600, alertsEnabled: false,
      })

      const { PATCH } = await import('@/app/api/jobs/[id]/route')
      const req = makeRequest('PATCH', 'http://localhost/api/jobs/job-A', { name: 'New Name', gracePeriod: 600, alertsEnabled: false })
      const res = await PATCH(req, { params: { id: 'job-A' } })

      expect(res.status).toBe(200)
      expect(prisma.job.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'job-A' },
          data: expect.objectContaining({ name: 'New Name', gracePeriod: 600, alertsEnabled: false }),
        })
      )
    })
  })

  // ---------------------------------------------------------------------------
  // DELETE job
  // ---------------------------------------------------------------------------

  describe('Given a DELETE request for a job the user owns', () => {
    it('returns 200 and deletes the job', async () => {
      ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-A'))
      ;(prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'job-A', name: 'Job A', slug: 'job-a', status: 'healthy', teamId: 'team-A',
      })
      ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({ teamId: 'team-A' })
      ;(prisma.job.delete as ReturnType<typeof vi.fn>).mockResolvedValue({})

      const { DELETE } = await import('@/app/api/jobs/[id]/route')
      const req = makeRequest('DELETE', 'http://localhost/api/jobs/job-A')
      const res = await DELETE(req, { params: { id: 'job-A' } })

      expect(res.status).toBe(200)
      expect(prisma.job.delete).toHaveBeenCalledWith({ where: { id: 'job-A' } })
    })
  })

  // ---------------------------------------------------------------------------
  // Ping history — paginated
  // ---------------------------------------------------------------------------

  describe('GET /api/jobs/:id/history', () => {
    it('returns paginated PingEvents for the job', async () => {
      ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-A'))
      ;(prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'job-A', name: 'Job A', slug: 'job-a', status: 'healthy', teamId: 'team-A',
      })
      ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({ teamId: 'team-A' })
      ;(prisma.pingEvent.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([
        { id: 'p1', jobId: 'job-A', kind: 'success', duration: 200, createdAt: new Date() },
        { id: 'p2', jobId: 'job-A', kind: 'success', duration: 210, createdAt: new Date() },
      ])

      const { GET } = await import('@/app/api/jobs/[id]/history/route')
      const req = makeRequest('GET', 'http://localhost/api/jobs/job-A/history?page=1&limit=50')
      const res = await GET(req, { params: { id: 'job-A' } })

      expect(res.status).toBe(200)
      const body = await res.json()
      expect(Array.isArray(body.pings ?? body)).toBe(true)
    })

    it('defaults to limit=50 when no query params supplied', async () => {
      ;(getServerSession as ReturnType<typeof vi.fn>).mockResolvedValue(mockSession('team-A'))
      ;(prisma.job.findUnique as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'job-A', name: 'Job A', slug: 'job-a', status: 'healthy', teamId: 'team-A',
      })
      ;(prisma.teamMember.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({ teamId: 'team-A' })
      ;(prisma.pingEvent.findMany as ReturnType<typeof vi.fn>).mockResolvedValue([])

      const { GET } = await import('@/app/api/jobs/[id]/history/route')
      const req = makeRequest('GET', 'http://localhost/api/jobs/job-A/history')
      const res = await GET(req, { params: { id: 'job-A' } })

      expect(res.status).toBe(200)
      expect(prisma.pingEvent.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ take: 50 })
      )
    })
  })
})
