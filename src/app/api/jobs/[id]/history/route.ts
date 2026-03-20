import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { prisma } from '@/lib/prisma'
import { authOptions } from '@/lib/auth'

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
): Promise<NextResponse> {
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const userId = (session.user as { id?: string }).id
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

  const { searchParams } = new URL(request.url)
  const limit = parseInt(searchParams.get('limit') ?? '50', 10)
  const page = parseInt(searchParams.get('page') ?? '1', 10)
  const skip = (page - 1) * limit

  const pings = await prisma.pingEvent.findMany({
    where: { jobId: params.id },
    orderBy: { createdAt: 'desc' },
    take: limit,
    skip,
  })

  return NextResponse.json({ pings, page, limit })
}
