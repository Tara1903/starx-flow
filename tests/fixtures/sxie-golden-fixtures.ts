import type { ExtractedFact } from '../../src/lib/sxie/knowledge/factExtractor';

/**
 * Deterministic golden synthetic business fixtures (Zero production PII/credentials)
 * used as behavioral reference for SXIE 2.0 Scenarios A–H and future Rust parity replay.
 */
export const GOLDEN_BUSINESS_FIXTURE = {
  organizationId: '11111111-1111-4111-8111-111111111111',
  siblingOrganizationId: '22222222-2222-4222-8222-222222222222',
  ownerUserId: 'aaaa1111-1111-4111-8111-111111111111',
  returningLeadId: '33331111-1111-4111-8111-111111111111',
  siblingLeadId: '33332222-2222-4222-8222-222222222222',
  businessName: 'Apex Dental Clinic',
  businessType: 'Dental Clinic',
  timezone: 'UTC',
  preferredEmployee: 'Dr. Patel',
  authoritativeService: {
    name: 'Teeth Whitening',
    priceFormatted: '$180',
    cancellationWindow: '24 hours',
    location: '42 Oak Clinic Avenue, Austin',
  },
  expectedExtractedFacts: [
    { factKey: 'pricing.teeth-whitening', normalizedValue: '$180' },
    { factKey: 'policy.cancellation_window', normalizedValue: '24 hours' },
    { factKey: 'location.address', normalizedValue: '42 oak clinic avenue, austin' },
  ] satisfies Array<Pick<ExtractedFact, 'factKey' | 'normalizedValue'>>,
  historicalBookingSeries: [4, 5, 6, 5, 7, 8, 9, 10, 11, 10, 12, 11, 13, 14],
} as const;
