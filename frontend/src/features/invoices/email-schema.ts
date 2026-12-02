import { z } from 'zod';

export const emailList = z
  .string()
  .trim()
  .transform((v) => v.split(/[,;\s]+/).filter(Boolean))
  .pipe(
    z
      .array(z.email('Enter valid email addresses, separated by commas'))
      .max(10, 'At most 10 addresses'),
  );

export const emailInvoiceSchema = z.object({
  organizationId: z.uuid(),
  id: z.uuid(),
  to: emailList.pipe(z.array(z.string()).min(1, 'Enter at least one recipient')),
  cc: emailList.optional(),
  subject: z.string().trim().min(1).max(300),
  message: z.string().trim().max(4000).default(''),
});
