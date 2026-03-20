import { serve } from 'inngest/next'
import { inngest } from '@/lib/inngest'
import { inferSchedule } from '@/inngest/inferSchedule'
import { checkMissedPings } from '@/inngest/checkMissedPings'

const handler = serve({
  client: inngest,
  functions: [inferSchedule, checkMissedPings],
})

export const { GET, POST, PUT } = handler
