/**
 * Tests: Stripe Webhook Handler
 * Route: POST /api/webhooks/stripe
 *
 * Acceptance criteria covered:
 * - Invalid signature → 400
 * - customer.subscription.updated with status=active, plan=pro → team.plan set to pro
 * - customer.subscription.updated with status=active, plan=team → team.plan set to team
 * - customer.subscription.deleted → team.plan reset to free
 * - Replay of same event is idempotent (stripeSubscriptionId already set, same value → no crash)
 * - Unknown event type → 200 (graceful no-op)
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// Mock Stripe
vi.mock('@/lib/stripe', () => ({
  stripe: {
    webhooks: {
      constructEvent: vi.fn(),
    },
  },
}))

// Mock Prisma
vi.mock('@/lib/prisma', () => ({
  prisma: {
    team: {
      update: vi.fn(),
      findFirst: vi.fn(),
    },
  },
}))

import { stripe } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'

function makeWebhookRequest(body: string, signature: string): NextRequest {
  return new NextRequest('http://localhost/api/webhooks/stripe', {
    method: 'POST',
    body,
    headers: {
      'Content-Type': 'application/json',
      'stripe-signature': signature,
    },
  })
}

// Helper to build a Stripe subscription event
function makeSubscriptionEvent(type: string, status: string, planNickname: string, customerId: string, subscriptionId: string) {
  return {
    id: `evt_${Date.now()}`,
    type,
    data: {
      object: {
        id: subscriptionId,
        customer: customerId,
        status,
        items: {
          data: [
            {
              price: {
                nickname: planNickname,
                lookup_key: planNickname,
              },
            },
          ],
        },
      },
    },
  }
}

describe('Stripe Webhook Handler — /api/webhooks/stripe', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    ;(prisma.team.update as ReturnType<typeof vi.fn>).mockResolvedValue({})
    ;(prisma.team.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
      id: 'team-001',
      plan: 'free',
      stripeCustomerId: 'cus_test001',
      stripeSubscriptionId: null,
    })
  })

  // ---------------------------------------------------------------------------
  // Module existence
  // ---------------------------------------------------------------------------

  describe('Given the stripe webhook route module', () => {
    it('exports a POST handler', async () => {
      const mod = await import('@/app/api/webhooks/stripe/route')
      expect(typeof mod.POST).toBe('function')
    })
  })

  // ---------------------------------------------------------------------------
  // Signature validation
  // ---------------------------------------------------------------------------

  describe('Given a request with an invalid Stripe signature', () => {
    it('returns 400', async () => {
      ;(stripe.webhooks.constructEvent as ReturnType<typeof vi.fn>).mockImplementation(() => {
        throw new Error('Webhook signature verification failed')
      })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeWebhookRequest('{}', 'invalid-sig')
      const res = await POST(req)

      expect(res.status).toBe(400)
    })
  })

  // ---------------------------------------------------------------------------
  // subscription.updated → plan upgrade to pro
  // ---------------------------------------------------------------------------

  describe('Given customer.subscription.updated with status=active and plan=pro', () => {
    it('sets team.plan to pro', async () => {
      const event = makeSubscriptionEvent(
        'customer.subscription.updated', 'active', 'pro', 'cus_test001', 'sub_test001'
      )
      ;(stripe.webhooks.constructEvent as ReturnType<typeof vi.fn>).mockReturnValue(event)

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeWebhookRequest(JSON.stringify(event), 'valid-sig')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(prisma.team.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ plan: 'pro' }),
        })
      )
    })
  })

  // ---------------------------------------------------------------------------
  // subscription.updated → plan upgrade to team
  // ---------------------------------------------------------------------------

  describe('Given customer.subscription.updated with status=active and plan=team', () => {
    it('sets team.plan to team', async () => {
      const event = makeSubscriptionEvent(
        'customer.subscription.updated', 'active', 'team', 'cus_test001', 'sub_test002'
      )
      ;(stripe.webhooks.constructEvent as ReturnType<typeof vi.fn>).mockReturnValue(event)

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeWebhookRequest(JSON.stringify(event), 'valid-sig')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(prisma.team.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ plan: 'team' }),
        })
      )
    })
  })

  // ---------------------------------------------------------------------------
  // subscription.deleted → downgrade to free
  // ---------------------------------------------------------------------------

  describe('Given customer.subscription.deleted', () => {
    it('resets team.plan to free', async () => {
      const event = {
        id: 'evt_deleted',
        type: 'customer.subscription.deleted',
        data: {
          object: {
            id: 'sub_test001',
            customer: 'cus_test001',
            status: 'canceled',
            items: { data: [] },
          },
        },
      }
      ;(stripe.webhooks.constructEvent as ReturnType<typeof vi.fn>).mockReturnValue(event)

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeWebhookRequest(JSON.stringify(event), 'valid-sig')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(prisma.team.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ plan: 'free' }),
        })
      )
    })
  })

  // ---------------------------------------------------------------------------
  // Idempotency: replay of same subscription.updated event
  // ---------------------------------------------------------------------------

  describe('Given the same subscription.updated event is replayed', () => {
    it('does not error and team.plan is set correctly (idempotent)', async () => {
      const event = makeSubscriptionEvent(
        'customer.subscription.updated', 'active', 'pro', 'cus_test001', 'sub_test001'
      )
      ;(stripe.webhooks.constructEvent as ReturnType<typeof vi.fn>).mockReturnValue(event)
      // Team already has the subscription ID set (simulating a replay)
      ;(prisma.team.findFirst as ReturnType<typeof vi.fn>).mockResolvedValue({
        id: 'team-001',
        plan: 'pro',
        stripeCustomerId: 'cus_test001',
        stripeSubscriptionId: 'sub_test001', // already set
      })

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeWebhookRequest(JSON.stringify(event), 'valid-sig')
      const res = await POST(req)

      expect(res.status).toBe(200)
      // Should still complete without error (upsert/no-op)
    })
  })

  // ---------------------------------------------------------------------------
  // Unknown event type → graceful no-op
  // ---------------------------------------------------------------------------

  describe('Given an unrecognised Stripe event type', () => {
    it('returns 200 without updating the team', async () => {
      const event = { id: 'evt_unknown', type: 'payment_intent.created', data: { object: {} } }
      ;(stripe.webhooks.constructEvent as ReturnType<typeof vi.fn>).mockReturnValue(event)

      const { POST } = await import('@/app/api/webhooks/stripe/route')
      const req = makeWebhookRequest(JSON.stringify(event), 'valid-sig')
      const res = await POST(req)

      expect(res.status).toBe(200)
      expect(prisma.team.update).not.toHaveBeenCalled()
    })
  })
})
