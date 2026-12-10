import { z } from 'zod';
import { uuid } from './common';

/** Entries an owner may delete outright (see delete_record in the database). */
export const DELETABLE_KINDS = [
  'invoice',
  'payment',
  'production',
  'trip',
  'stock_movement',
  'product',
  'party',
  'vehicle',
  'recipe',
  'warehouse',
] as const;
export type DeletableKind = (typeof DELETABLE_KINDS)[number];

export const deleteRecordSchema = z.object({
  organizationId: uuid,
  kind: z.enum(DELETABLE_KINDS),
  id: uuid,
});

/** Owner clears every record of the organization (fresh start). */
export const resetOrganizationSchema = z.object({
  organizationId: uuid,
  confirmName: z.string().trim().min(1, 'Type the organization name'),
  includeMaster: z.boolean().default(false),
});
