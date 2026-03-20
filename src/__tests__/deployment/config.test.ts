/**
 * Tests: Deployment Configuration
 *
 * Acceptance criteria covered:
 * - Dockerfile exists at project root
 * - Dockerfile has a FROM node:20 base image
 * - Dockerfile copies prisma dir and runs prisma generate
 * - railway.json exists at project root
 * - railway.json specifies DOCKERFILE builder
 * - railway.json start command includes prisma migrate deploy
 * - railway.json restart policy is ON_FAILURE
 * - next.config.ts has output: standalone (required for Railway Docker build)
 */

import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'

const ROOT = resolve(process.cwd())

describe('Deployment Configuration', () => {
  // ---------------------------------------------------------------------------
  // Dockerfile
  // ---------------------------------------------------------------------------

  describe('Dockerfile', () => {
    const dockerfilePath = resolve(ROOT, 'Dockerfile')

    it('exists at the project root', () => {
      expect(existsSync(dockerfilePath)).toBe(true)
    })

    it('uses node:20 base image', () => {
      const content = readFileSync(dockerfilePath, 'utf-8')
      expect(content).toMatch(/FROM node:20/)
    })

    it('copies the prisma directory', () => {
      const content = readFileSync(dockerfilePath, 'utf-8')
      expect(content).toContain('prisma')
    })

    it('exposes port 3000', () => {
      const content = readFileSync(dockerfilePath, 'utf-8')
      expect(content).toContain('EXPOSE 3000')
    })
  })

  // ---------------------------------------------------------------------------
  // railway.json
  // ---------------------------------------------------------------------------

  describe('railway.json', () => {
    const railwayJsonPath = resolve(ROOT, 'railway.json')

    it('exists at the project root', () => {
      expect(existsSync(railwayJsonPath)).toBe(true)
    })

    it('specifies DOCKERFILE as the builder', () => {
      const config = JSON.parse(readFileSync(railwayJsonPath, 'utf-8'))
      expect(config.build?.builder).toBe('DOCKERFILE')
    })

    it('start command includes prisma migrate deploy', () => {
      const config = JSON.parse(readFileSync(railwayJsonPath, 'utf-8'))
      expect(config.deploy?.startCommand).toContain('prisma migrate deploy')
    })

    it('restart policy is ON_FAILURE', () => {
      const config = JSON.parse(readFileSync(railwayJsonPath, 'utf-8'))
      expect(config.deploy?.restartPolicyType).toBe('ON_FAILURE')
    })
  })

  // ---------------------------------------------------------------------------
  // next.config.ts — standalone output mode
  // ---------------------------------------------------------------------------

  describe('next.config.ts', () => {
    const nextConfigPath = resolve(ROOT, 'next.config.ts')
    const nextConfigJsPath = resolve(ROOT, 'next.config.js')

    it('exists (as next.config.ts or next.config.js)', () => {
      const exists = existsSync(nextConfigPath) || existsSync(nextConfigJsPath)
      expect(exists).toBe(true)
    })

    it('sets output to standalone (required for Railway Dockerfile build)', () => {
      const path = existsSync(nextConfigPath) ? nextConfigPath : nextConfigJsPath
      const content = readFileSync(path, 'utf-8')
      expect(content).toContain('standalone')
    })
  })

  // ---------------------------------------------------------------------------
  // Schema: @@index on Job for alert check performance
  // ---------------------------------------------------------------------------

  describe('Prisma schema', () => {
    const schemaPath = resolve(ROOT, 'prisma/schema.prisma')

    it('exists', () => {
      expect(existsSync(schemaPath)).toBe(true)
    })

    it('contains the Job model with expectedInterval field', () => {
      const content = readFileSync(schemaPath, 'utf-8')
      expect(content).toContain('expectedInterval')
    })

    it('contains the PingEvent model with @@index on [jobId, createdAt]', () => {
      const content = readFileSync(schemaPath, 'utf-8')
      expect(content).toContain('@@index([jobId, createdAt])')
    })

    it('contains Alert model', () => {
      const content = readFileSync(schemaPath, 'utf-8')
      expect(content).toMatch(/model Alert\s*\{/)
    })

    it('Team model has slackWebhookUrl field (not on Job)', () => {
      const content = readFileSync(schemaPath, 'utf-8')
      // Find the Team model block
      const teamBlockMatch = content.match(/model Team \{[\s\S]*?\}/)
      expect(teamBlockMatch).not.toBeNull()
      const teamBlock = teamBlockMatch![0]
      // slackWebhookUrl should be in Team block
      expect(teamBlock).toContain('slackWebhookUrl')
    })

    it('Job model does NOT have slackWebhook field (moved to Team)', () => {
      const content = readFileSync(schemaPath, 'utf-8')
      // Find the Job model block
      const jobBlockMatch = content.match(/model Job \{[\s\S]*?\}/)
      expect(jobBlockMatch).not.toBeNull()
      const jobBlock = jobBlockMatch![0]
      // The old per-job slackWebhook should NOT be in Job
      expect(jobBlock).not.toContain('slackWebhook   String')
    })

    it('contains @@index([status, lastPingAt]) on Job model for alert check performance', () => {
      const content = readFileSync(schemaPath, 'utf-8')
      const jobBlockMatch = content.match(/model Job \{[\s\S]*?\}/)
      expect(jobBlockMatch).not.toBeNull()
      const jobBlock = jobBlockMatch![0]
      expect(jobBlock).toContain('@@index([status, lastPingAt])')
    })

    it('ping route directory is named [jobSlug] (not [jobId])', () => {
      const { existsSync } = require('fs')
      const { resolve } = require('path')
      const slugDir = resolve(ROOT, 'src/app/api/ping/[jobSlug]')
      expect(existsSync(slugDir)).toBe(true)
    })
  })
})
