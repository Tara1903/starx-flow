import { NextRequest, NextResponse } from 'next/server';
import { processFounding100Webhook } from '@/lib/sales/founding100Engine';

export async function POST(req: NextRequest) {
  const webhookSecret = (process.env.CREEM_STAGING_WEBHOOK_SECRET || process.env.CREEM_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) {
    return NextResponse.json(
      { ok: false, error: 'CREEM_WEBHOOK_SECRET_NOT_CONFIGURED' },
      { status: 503 }
    );
  }

  const rawBody = await req.text();
  const signatureHeader = req.headers.get('creem-signature');
  const expectedEnv = process.env.FOUNDING100_ENVIRONMENT === 'production' ? 'production' : 'staging';

  const result = await processFounding100Webhook({
    rawBody,
    signatureHeader,
    webhookSecret,
    expectedEnvironment: expectedEnv,
  });

  return NextResponse.json(result.body, { status: result.status });
}
