import type { Client } from './types.ts';

/**
 * Tax deductions a client may lawfully make from a service invoice.
 * Rates were unchanged by the Income-tax Act 2025. A chartered accountant should review this table every quarter.
 * Reference numbers point to the shared list in 01-research/evidence-ledger.md.
 */
export interface TaxRate {
  percent: number;
  label: string;
  note: string;
  source: string;
}

export const TDS_RATES: TaxRate[] = [
  { percent: 10, label: 'TDS at 10%', note: 'professional fees', source: '194J, now s.393(1) [21][22]' },
  { percent: 2, label: 'TDS at 2%', note: 'contracts and technical services', source: '194C and 194J, now s.393(1) [21][23]' },
  { percent: 1, label: 'TDS at 1%', note: 'contracts with individuals and HUFs', source: '194C, now s.393(1) [21][23]' },
];

/** Government bodies also deduct 2% GST-TDS on the value before GST (CGST Act s.51). */
export const GST_TDS_PERCENT = 2;

export const deductsGstTds = (client: Pick<Client, 'kind'>): boolean => client.kind === 'government';
