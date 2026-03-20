import { NextRequest, NextResponse } from 'next/server'
import { getServerSession, Session } from 'next-auth'
import { prisma } from '@/lib/prisma'
import { authOptions } from '@/lib/auth'

async function getSessionAndMembership(session: Session | null) {
  if (!session?.user) return null
  const userId = session.user.id
  return prisma.teamMember.findFirst({ where: { userId } })
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = session.user.id
  const membership = await prisma.teamMember.findFirst({ where: { userId } })
  if (!membership) {
    return NextResponse.json({ error: 'No team found' }, { status: 404 })
  }

  const job = await prisma.job.findUnique({ where: { id: params.id } })
  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  }

  if (job.teamId !== membership.teamId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  return NextResponse.json(job)
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = session.user.id
  const membership = await prisma.teamMember.findFirst({ where: { userId } })
  if (!membership) {
    return NextResponse.json({ error: 'No team found' }, { status: 404 })
  }

  const job = await prisma.job.findUnique({ where: { id: params.id } })
  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  }

  if (job.teamId !== membership.teamId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await request.json()
  const { name, gracePeriod, alertsEnabled } = body

  const updated = await prisma.job.update({
    where: { id: params.id },
    data: {
      ...(name !== undefined && { name }),
      ...(gracePeriod !== undefined && { gracePeriod }),
      ...(alertsEnabled !== undefined && { alertsEnabled }),
    },
  })

  return NextResponse.json(updated)
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = session.user.id
  const membership = await prisma.teamMember.findFirst({ where: { userId } })
  if (!membership) {
    return NextResponse.json({ error: 'No team found' }, { status: 404 })
  }

  const job = await prisma.job.findUnique({ where: { id: params.id } })
  if (!job) {
    return NextResponse.json({ error: 'Job not found' }, { status: 404 })
  }

  if (job.teamId !== membership.teamId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  await prisma.job.delete({ where: { id: params.id } })

  return NextResponse.json({ ok: true })
}
