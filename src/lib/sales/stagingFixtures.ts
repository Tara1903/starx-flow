export interface SyntheticStagingLead {
  id: string;
  business_id: string;
  name: string;
  company_name: string;
  company_domain: string | null;
  email: string;
  phone: string;
  status: 'new' | 'contacted' | 'qualified' | 'converted' | 'lost';
  score: number;
  version: number;
  contactability: 'contactable' | 'replied_stop' | 'suppressed' | 'bounced' | 'unsubscribed';
  suppression_reason: string | null;
  qualification_note: string;
  source_ref: string;
}

export const STAGING_SYNTHETIC_LEADS: SyntheticStagingLead[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    business_id: '22222222-2222-4222-8222-222222222101',
    name: 'Dr. Elena Rostova',
    company_name: 'Apex Dental Studio',
    company_domain: 'apexdental.example',
    email: 'elena@apexdental.example',
    phone: '+14155550101',
    status: 'qualified',
    score: 84,
    version: 1,
    contactability: 'contactable',
    suppression_reason: null,
    qualification_note: 'Multi-chair dental clinic evaluating WhatsApp + Google Calendar front desk automation.',
    source_ref: 'staging-fixture:inbound-demo',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    business_id: '22222222-2222-4222-8222-222222222102',
    name: 'Marcus Vance',
    company_name: 'Lumen MedSpa Group',
    company_domain: 'lumenmedspa.example',
    email: 'mvance@lumenmedspa.example',
    phone: '+14155550102',
    status: 'contacted',
    score: 72,
    version: 1,
    contactability: 'contactable',
    suppression_reason: null,
    qualification_note: 'Requested Founding 100 Growth Annual comparison against current receptionist tool.',
    source_ref: 'staging-fixture:outbound-finder',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    business_id: '22222222-2222-4222-8222-222222222103',
    name: 'Hannah Kim',
    company_name: 'Northwind Salon DNC',
    company_domain: 'northwindsalon.example',
    email: 'hannah@northwindsalon.example',
    phone: '+14155550103',
    status: 'lost',
    score: 18,
    version: 2,
    contactability: 'suppressed',
    suppression_reason: 'Owner opted out via reply STOP',
    qualification_note: 'Suppressed fixture lead — outbound & follow-up creation must remain blocked.',
    source_ref: 'staging-fixture:suppression-test',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    business_id: '22222222-2222-4222-8222-222222222104',
    name: 'Rohan Patel',
    company_name: 'Patel Physio Clinic',
    company_domain: null,
    email: 'patel.physio.demo@gmail.com',
    phone: '+14155550104',
    status: 'new',
    score: 61,
    version: 1,
    contactability: 'contactable',
    suppression_reason: null,
    qualification_note: 'Uses gmail.com — verifies conservative deduplication ignores free email domains.',
    source_ref: 'staging-fixture:free-email-test',
  },
];
