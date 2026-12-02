import { NextResponse } from 'next/server';

function retiredPolarResponse() {
  return NextResponse.json(
    {
      received: false,
      retired: true,
      provider: 'polar',
      error: 'Polar billing has been permanently retired. Configure Creem webhooks at /api/billing/webhook.',
    },
    {
      status: 410,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export async function POST() {
  return retiredPolarResponse();
}

export async function GET() {
  return retiredPolarResponse();
}

export async function PUT() {
  return retiredPolarResponse();
}

export async function PATCH() {
  return retiredPolarResponse();
}

export async function DELETE() {
  return retiredPolarResponse();
}
