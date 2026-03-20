export const PLAN_LIMITS: Record<string, number> = {
  free: 5,
  pro: 50,
  team: Infinity,
}

export function getPlanLimit(plan: string): number {
  return PLAN_LIMITS[plan] ?? PLAN_LIMITS.free
}
