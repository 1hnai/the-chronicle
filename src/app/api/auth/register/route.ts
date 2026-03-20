import { NextRequest, NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await request.json()
  const { email, password, name } = body

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 })
  }

  // Check for existing user
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing) {
    return NextResponse.json({ error: 'Email already registered' }, { status: 409 })
  }

  // Hash password
  const passwordHash = await bcrypt.hash(password, 10)

  // Create user
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name: name ?? null,
    },
  })

  // Create personal team
  const teamSlug = `${(name ?? email).toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now()}`
  const team = await prisma.team.create({
    data: {
      name: name ? `${name}'s Team` : `${email}'s Team`,
      slug: teamSlug,
      plan: 'free',
    },
  })

  // Add user as team owner
  await prisma.teamMember.create({
    data: {
      userId: user.id,
      teamId: team.id,
      role: 'owner',
    },
  })

  return NextResponse.json(
    { id: user.id, email: user.email, name: user.name, teamId: team.id },
    { status: 201 }
  )
}
