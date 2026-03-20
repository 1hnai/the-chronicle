type JobLike = {
  id: string
  name: string
  slug: string
  status: string
  lastPingAt?: Date | null
  expectedInterval?: number | null
  gracePeriod?: number
}

export async function sendSlackAlert(webhookUrl: string | null | undefined, job: JobLike): Promise<void> {
  if (!webhookUrl) return

  const payload = {
    text: `Chronicle Alert: Job *${job.name}* (${job.slug}) has missed its schedule and is now *${job.status}*.`,
    blocks: [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Chronicle Alert*\nJob *${job.name}* (\`${job.slug}\`) is *${job.status}*.\nLast ping: ${job.lastPingAt ? job.lastPingAt.toISOString() : 'never'}`,
        },
      },
    ],
  }

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    throw new Error(`Slack webhook failed: ${res.status} ${res.statusText}`)
  }
}

export async function sendPagerDutyAlert(_integrationKey: string | null | undefined, _job: JobLike): Promise<void> {
  // PagerDuty integration is a v2 feature
}
