/**
 * Global test setup for The Chronicle
 *
 * Tests run against a real test database (DATABASE_URL from .env.test).
 * Each test file is responsible for seeding and tearing down its own data.
 *
 * External services (Slack, Stripe, Inngest, Resend) are mocked at the
 * module boundary — no real network calls are made.
 */

import { vi } from 'vitest'

// Ensure test environment variables are loaded.
// When running tests, DATABASE_URL should point to a test DB.
process.env.NODE_ENV = 'test'
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/chronicle_test'
process.env.NEXTAUTH_SECRET = 'test-secret-do-not-use-in-production'
process.env.NEXTAUTH_URL = 'http://localhost:3000'
process.env.STRIPE_SECRET_KEY = 'sk_test_mock'
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_mock'
process.env.INNGEST_EVENT_KEY = 'test-inngest-key'
process.env.INNGEST_SIGNING_KEY = 'test-signing-key'

// Silence console noise during tests unless explicitly needed.
vi.spyOn(console, 'error').mockImplementation(() => {})
vi.spyOn(console, 'warn').mockImplementation(() => {})
