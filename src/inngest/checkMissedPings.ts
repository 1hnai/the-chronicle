import { inngest } from '@/lib/inngest'
import { prisma } from '@/lib/prisma'
import { sendSlackAlert } from '@/lib/alerts'

type HandlerArgs = {
  event: Record<string, unknown>
  step: { run: (name: string, fn: () => unknown) => unknown; sleep?: (name: string, duration: string) => unknown }
}

type JobWithTeam = {
  id: string
  name: string
  slug: string
  status: string
  expectedInterval: number | null
  gracePeriod: number
  alertsEnabled: boolean
  teamId: string
  lastPingAt: Date | null
  completedAt?: Date | null
  dependsOn?: Array<{ id: string }>
  team: {
    id: string
    plan: string
    slackWebhookUrl: string | null
    pagerDutyKey?: string | null
  }
}

export async function checkMissedPingsHandler(_args: HandlerArgs): Promise<void> {
  const now = Date.now()

  // Fetch all active (non-paused) jobs that have an expectedInterval set
  const jobs = await prisma.job.findMany({
    where: {
      status: { not: 'paused' },
      expectedInterval: { not: null },
    },
    include: {
      team: true,
      dependsOn: {
        select: { id: true },
      },
    },
  }) as JobWithTeam[]

  for (const job of jobs) {
    // Skip if alerts disabled
    if (!job.alertsEnabled) continue

    // Skip if no expectedInterval or no lastPingAt (can't compute deadline)
    if (job.expectedInterval === null || job.expectedInterval === undefined) continue
    if (!job.lastPingAt) continue

    // Compute deadline: lastPingAt + expectedInterval (sec) + gracePeriod (sec) in ms
    const deadline = job.lastPingAt.getTime() + (job.expectedInterval * 1000) + (job.gracePeriod * 1000)

    if (now <= deadline) continue

    // Job has missed its deadline — check for an existing open Alert to avoid duplicates
    const existingAlert = await prisma.alert.findFirst({
      where: {
        jobId: job.id,
        resolvedAt: null,
      },
    })

    if (existingAlert) continue

    // Check job dependencies — if any dependency has NOT completed within its current window, skip
    if (job.dependsOn && job.dependsOn.length > 0) {
      let blocked = false
      for (const dep of job.dependsOn) {
        // Look for a recent success ping for this dependency within current interval window
        const recentSuccess = await prisma.pingEvent.findFirst({
          where: {
            jobId: dep.id,
            kind: 'success',
            createdAt: {
              gte: new Date(now - (job.expectedInterval * 1000)),
            },
          },
          orderBy: { createdAt: 'desc' },
        })

        if (!recentSuccess) {
          blocked = true
          break
        }
      }
      if (blocked) continue
    }

    // Fire the alert: update job status, create Alert record, send Slack notification
    await prisma.job.update({
      where: { id: job.id },
      data: { status: 'late' },
    })

    await prisma.alert.create({
      data: {
        jobId: job.id,
        kind: 'missed',
      },
    })

    await sendSlackAlert(job.team.slackWebhookUrl, job)
  }
}

export const checkMissedPings = inngest.createFunction(
  { id: 'check-missed-pings', name: 'Check Missed Pings', triggers: [{ cron: '* * * * *' }] },
  async (args: HandlerArgs) => checkMissedPingsHandler(args)
)

export default checkMissedPings
