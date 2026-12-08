import { NextResponse } from 'next/server';
import { getPublicSystemHealth } from '@/lib/integrations/healthService';

export async function GET() {
  const health = getPublicSystemHealth();
  return NextResponse.json(health, { status: 200 });
}
