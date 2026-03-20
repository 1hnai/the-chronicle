import { inngest } from '@/lib/inngest'
import { prisma } from '@/lib/prisma'

type HandlerArgs = {
  event: { data: { jobId: string } }
  step: { run: (name: string, fn: () => unknown) => unknown }
}

/**
 * Compute the median of an array of gap values (in seconds).
 * For even-length arrays, returns the average of the two middle values.
 */
export function computeMedianIntervalSeconds(gaps: number[]): number {
  if (gaps.length === 0) return 0
  const sorted = [...gaps].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  if (sorted.length % 2 === 1) {
    return sorted[mid]
  }
  return (sorted[mid - 1] + sorted[mid]) / 2
}

export async function inferScheduleHandler({ event }: HandlerArgs): Promise<void> {
  const { jobId } = event.data

  // Fetch last 10 ping events, most recent first
  const pings = await prisma.pingEvent.findMany({
    where: { jobId },
    orderBy: { createdAt: 'desc' },
    take: 10,
  })

  // Need at least 3 pings to compute a reliable interval
  if (pings.length < 3) return

  // Sort oldest first so we can compute gaps between consecutive pings
  const sorted = [...pings].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())

  const gapsSeconds: number[] = []
  for (let i = 1; i < sorted.length; i++) {
    const gapMs = sorted[i].createdAt.getTime() - sorted[i - 1].createdAt.getTime()
    gapsSeconds.push(gapMs / 1000)
  }

  const median = computeMedianIntervalSeconds(gapsSeconds)
  const expectedInterval = Math.round(median)

  await prisma.job.update({
    where: { id: jobId },
    data: { expectedInterval },
  })
}

export const inferSchedule = inngest.createFunction(
  { id: 'infer-schedule', name: 'Infer Schedule from Ping History', triggers: [{ event: 'chronicle/ping.received' }] },
  async (args: HandlerArgs) => inferScheduleHandler(args)
)

export default inferSchedule
