# The Chronicle

> Never miss a cron job failure again.

Heartbeat monitoring for scheduled jobs. Wrap any cron with a one-line ping. Chronicle alerts you when it doesn't fire.

**Live**: [thechronicle.run](https://thechronicle.run)

## Quick start

```bash
# Add to your cron job:
curl -fsS https://thechronicle.run/ping/YOUR-JOB-ID > /dev/null

# Or with start/finish tracking:
curl -fsS https://thechronicle.run/ping/YOUR-JOB-ID/start && your-job && curl -fsS https://thechronicle.run/ping/YOUR-JOB-ID
```

## Tech Stack

- Next.js 14 (App Router)
- Tailwind CSS
- Prisma + PostgreSQL
- Railway (hosting)
- Stripe (billing)

## Local development

```bash
cp .env.example .env.local
# Fill in DATABASE_URL, NEXTAUTH_SECRET, STRIPE_SECRET_KEY

npm install
npm run db:push
npm run dev
```

## Deployment

Deploys automatically to Railway on push to `main`. Uses the `Dockerfile` for builds.

Environment variables required on Railway:
- `DATABASE_URL` — PostgreSQL connection string
- `NEXTAUTH_URL` — https://thechronicle.run
- `NEXTAUTH_SECRET` — random secret
- `STRIPE_SECRET_KEY` — Stripe secret key
- `STRIPE_WEBHOOK_SECRET` — Stripe webhook secret

## Pricing

| Plan | Price | Jobs |
|------|-------|------|
| Free | £0/mo | 5 |
| Pro | £19/mo | 50 |
| Team | £49/mo | Unlimited |
