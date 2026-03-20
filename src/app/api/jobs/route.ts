import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { prisma } from '@/lib/prisma'
import { authOptions } from '@/lib/auth'
import { getPlanLimit } from '@/lib/plans'

export async function GET(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = (session.user as { id?: string }).id
  const sessionTeamId = (session as { teamId?: string }).teamId

  const membership = await prisma.teamMember.findFirst({
    where: { userId },
  })

  const teamId = sessionTeamId ?? membership?.teamId
  if (!teamId) {
    return NextResponse.json({ error: 'No team found' }, { status: 404 })
  }

  const jobs = await prisma.job.findMany({
    where: { teamId },
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json(jobs)
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = (session.user as { id?: string }).id

  const membership = await prisma.teamMember.findFirst({
    where: { userId },
    include: { team: true },
  })

  if (!membership) {
    return NextResponse.json({ error: 'No team found' }, { status: 404 })
  }

  const { teamId } = membership
  const plan = (membership as { team?: { plan?: string } }).team?.plan ?? 'free'

  // Enforce plan limits
  const limit = getPlanLimit(plan)
  const currentCount = await prisma.job.count({ where: { teamId } })

  if (currentCount >= limit) {
    return NextResponse.json({ error: 'plan_limit_reached' }, { status: 403 })
  }

  const body = await request.json()
  const { name, gracePeriod } = body

  const job = await prisma.job.create({
    data: {
      name,
      gracePeriod: gracePeriod ?? 300,
      teamId,
    },
  })

  return NextResponse.json(job, { status: 201 })
}
