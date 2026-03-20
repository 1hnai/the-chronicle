import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(
  request: NextRequest,
  { params }: { params: { jobId: string } }
) {
  const job = await prisma.job.findUnique({
    where: { slug: params.jobId }
  })

  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  }

  await prisma.$transaction([
    prisma.pingEvent.create({
      data: { jobId: job.id, kind: 'success' }
    }),
    prisma.job.update({
      where: { id: job.id },
      data: { lastPingAt: new Date(), status: 'healthy' }
    })
  ])

  return NextResponse.json({ ok: true, jobId: params.jobId })
}

export async function POST(
  request: NextRequest,
  { params }: { params: { jobId: string } }
) {
  return GET(request, { params })
}
