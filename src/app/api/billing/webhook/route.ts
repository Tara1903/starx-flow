import { processCreemWebhook } from '@/lib/billing/creemWebhookHandler';

export async function POST(request: Request) {
  return processCreemWebhook(request);
}
