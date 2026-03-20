import { NextRequest, NextResponse } from 'next/server'
import { stripe } from '@/lib/stripe'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await request.text()
  const signature = request.headers.get('stripe-signature') ?? ''

  let event: ReturnType<typeof stripe.webhooks.constructEvent>

  try {
    event = stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET ?? '')
  } catch {
    return NextResponse.json({ error: 'Webhook signature verification failed' }, { status: 400 })
  }

  if (event.type === 'customer.subscription.updated') {
    const subscription = event.data.object as {
      id: string
      customer: string
      status: string
      items: { data: Array<{ price: { nickname?: string; lookup_key?: string } }> }
    }

    const customerId = subscription.customer
    const status = subscription.status
    const priceItem = subscription.items?.data?.[0]
    const planNickname = priceItem?.price?.nickname ?? priceItem?.price?.lookup_key ?? 'free'

    if (status === 'active') {
      const team = await prisma.team.findFirst({
        where: { stripeCustomerId: customerId },
      })

      if (team) {
        await prisma.team.update({
          where: { id: team.id },
          data: {
            plan: planNickname,
            stripeSubscriptionId: subscription.id,
          },
        })
      }
    }
  } else if (event.type === 'customer.subscription.deleted') {
    const subscription = event.data.object as {
      id: string
      customer: string
    }

    const customerId = subscription.customer
    const team = await prisma.team.findFirst({
      where: { stripeCustomerId: customerId },
    })

    if (team) {
      await prisma.team.update({
        where: { id: team.id },
        data: {
          plan: 'free',
          stripeSubscriptionId: null,
        },
      })
    }
  }
  // All other event types: graceful no-op, return 200

  return NextResponse.json({ received: true })
}
