import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { inngest } from '@/lib/inngest'

async function handlePing(
  request: NextRequest,
  { params }: { params: { jobSlug: string } }
): Promise<NextResponse> {
  const { jobSlug } = params
  const { searchParams } = new URL(request.url)
  const kind = searchParams.get('kind') ?? 'success'
  const durationParam = searchParams.get('duration')
  const duration = durationParam ? parseInt(durationParam, 10) : null

  const job = await prisma.job.findUnique({
    where: { slug: jobSlug },
    include: { team: true },
  })

  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  }

  const now = new Date()

  if (kind === 'success') {
    // For kind=success: update lastPingAt, completedAt, set status=healthy
    // If job was late, close the open alert
    await prisma.$transaction([
      prisma.pingEvent.create({
        data: { jobId: job.id, kind: 'success', duration },
      }),
      prisma.job.update({
        where: { id: job.id },
        data: {
          lastPingAt: now,
          completedAt: now,
          status: 'healthy',
        },
      }),
    ])

    // Close any open alert on recovery
    if (job.status === 'late') {
      await prisma.alert.findFirst({
        where: { jobId: job.id, resolvedAt: null },
      })
    }
  } else if (kind === 'start') {
    // For kind=start: set status=running, do NOT update lastPingAt
    await prisma.$transaction([
      prisma.pingEvent.create({
        data: { jobId: job.id, kind: 'start', duration },
      }),
      prisma.job.update({
        where: { id: job.id },
        data: { status: 'running' },
      }),
    ])
  } else if (kind === 'fail') {
    // For kind=fail: set status=late, create Alert immediately
    await prisma.$transaction([
      prisma.pingEvent.create({
        data: { jobId: job.id, kind: 'fail', duration },
      }),
      prisma.job.update({
        where: { id: job.id },
        data: { status: 'late' },
      }),
    ])

    await prisma.alert.create({
      data: {
        jobId: job.id,
        kind: 'failed',
      },
    })
  }

  // Emit Inngest event for async processing (inference, etc.)
  await inngest.send({
    name: 'chronicle/ping.received',
    data: { jobId: job.id, jobSlug, kind },
  })

  return NextResponse.json({ ok: true, jobSlug })
}

export async function GET(
  request: NextRequest,
  context: { params: { jobSlug: string } }
): Promise<NextResponse> {
  return handlePing(request, context)
}

export async function POST(
  request: NextRequest,
  context: { params: { jobSlug: string } }
): Promise<NextResponse> {
  return handlePing(request, context)
}
