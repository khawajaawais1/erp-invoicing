import type { NextRequest } from 'next/server';
import {
  IMPORT_TEMPLATE,
  INVOICE_KINDS,
  INVOICE_KIND_LABELS,
  INVOICE_STATUS_LABELS,
  MOVEMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  PRODUCTION_STATUS_LABELS,
  TRIP_STATUS_LABELS,
  TAX_CATEGORY_LABELS,
  can,
  type InvoiceKind,
} from '@erp/shared';
import { fileResponse, type Cell } from '@/lib/export';
import { logger } from '@/lib/logger';
import type { SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { productListQuery } from '@/features/products/queries';
import { partyListQuery } from '@/features/parties/queries';
import { movementListQuery, stockListQuery } from '@/features/inventory/queries';
import { invoiceListQuery } from '@/features/invoices/queries';
import { partyAging, partyStatement, paymentListQuery } from '@/features/payments/queries';
import { productionList } from '@/features/manufacturing/queries';
import { tripList } from '@/features/logistics/queries';

const ENTITIES = [
  'products',
  'customers',
  'suppliers',
  'stock',
  'movements',
  'invoices',
  'payments',
  'production',
  'trips',
  'aging',
  'statement',
  'template',
] as const;
type Entity = (typeof ENTITIES)[number];
const LIMIT = 10_000;

/**
 * GET /api/export/:entity?org=<uuid>&format=csv|xlsx&<same filters as the list page>
 * Runs as the signed-in user, so RLS limits rows to that user's organization.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ entity: string }> },
) {
  const { entity } = await params;
  const sp = Object.fromEntries(request.nextUrl.searchParams.entries()) as SearchParams;
  const org = typeof sp.org === 'string' ? sp.org : '';
  const format = sp.format === 'csv' ? 'csv' : 'xlsx';
  if (!(ENTITIES as readonly string[]).includes(entity) || !/^[0-9a-f-]{36}$/i.test(org)) {
    return new Response('Not found', { status: 404 });
  }

  const supabase = await createClient();
  const { data: role } = await supabase.rpc('current_org_role', { p_org_id: org });
  if (!role) return new Response('Not found', { status: 404 });
  const cost = can(role, 'stock.viewCost');

  try {
    switch (entity as Entity) {
      case 'template':
        return await fileResponse(
          format,
          'product-import-template',
          IMPORT_TEMPLATE.headers,
          IMPORT_TEMPLATE.examples,
        );

      case 'products': {
        const { rows } = await productListQuery(org, sp, { paged: false, limit: LIMIT });
        const headers = [
          'SKU',
          'Name',
          'Category',
          'Brand',
          'HS code',
          'Base unit',
          'Tax category',
          'Sale rate',
          'Retail price',
          ...(cost ? ['Purchase rate', 'Average cost'] : []),
          'On hand',
          ...(cost ? ['Stock value'] : []),
          'Reorder level',
          'Barcode',
          'Status',
        ];
        const data: Cell[][] = rows.map((r) => [
          r.sku,
          r.name,
          r.category_name,
          r.brand_name,
          r.hs_code,
          r.base_unit_code,
          TAX_CATEGORY_LABELS[r.tax_category],
          r.sale_rate,
          r.retail_price,
          ...(cost ? [r.purchase_rate, r.avg_cost] : []),
          r.qty_on_hand,
          ...(cost ? [r.stock_value] : []),
          r.reorder_level,
          r.barcode,
          r.archived_at ? 'Archived' : 'Active',
        ]);
        return await fileResponse(format, 'products', headers, data);
      }

      case 'customers':
      case 'suppliers': {
        const { rows } = await partyListQuery(org, entity as 'customers' | 'suppliers', sp, {
          paged: false,
          limit: LIMIT,
        });
        const headers = [
          'Code',
          'Name',
          'Legal name',
          'Tax status',
          'NTN',
          'STRN',
          'CNIC',
          'Contact',
          'Phone',
          'Email',
          'City',
          'Credit limit',
          'Opening balance',
          'Balance type',
          'Status',
        ];
        const data: Cell[][] = rows.map((r) => {
          const addr = r.address as Record<string, string | undefined>;
          return [
            r.code,
            r.name,
            r.legal_name,
            r.tax_status,
            r.ntn,
            r.strn,
            r.cnic,
            r.contact_person,
            r.phone,
            r.email,
            addr.city,
            r.credit_limit,
            r.opening_balance,
            r.opening_balance_direction,
            r.archived_at ? 'Archived' : 'Active',
          ];
        });
        return await fileResponse(format, entity, headers, data);
      }

      case 'stock': {
        const { rows } = await stockListQuery(org, sp, { paged: false, limit: LIMIT });
        const headers = [
          'SKU',
          'Product',
          'Warehouse',
          'Quantity',
          'Unit',
          ...(cost ? ['Average cost', 'Value'] : []),
          'Reorder level',
        ];
        const data: Cell[][] = rows.map((r) => [
          r.sku,
          r.product_name,
          r.warehouse_name,
          r.qty,
          r.base_unit_code,
          ...(cost ? [r.avg_cost, r.value] : []),
          r.reorder_level,
        ]);
        return await fileResponse(format, 'stock', headers, data);
      }

      case 'movements': {
        const { rows } = await movementListQuery(org, sp, { paged: false, limit: LIMIT });
        const headers = [
          'Date',
          'Type',
          'SKU',
          'Product',
          'Warehouse',
          'Quantity',
          'Unit',
          ...(cost ? ['Unit cost', 'Value'] : []),
          'Reason',
          'By',
        ];
        const data: Cell[][] = rows.map((r) => [
          r.movement_date,
          MOVEMENT_LABELS[r.movement_type],
          r.sku,
          r.product_name,
          r.warehouse_name,
          r.qty,
          r.base_unit_code,
          ...(cost ? [r.unit_cost, r.value] : []),
          r.reason,
          r.created_by_name,
        ]);
        return await fileResponse(format, 'stock-ledger', headers, data);
      }

      case 'payments': {
        const direction = sp.type === 'payment' ? 'payment' : 'receipt';
        const { rows } = await paymentListQuery(org, direction, sp, { paged: false, limit: LIMIT });
        const headers = [
          'Number',
          'Date',
          'Party code',
          'Party',
          'Method',
          'Reference',
          'Amount',
          'Tax withheld',
          'Allocated',
          'On account',
          'Invoices',
          'Status',
        ];
        const data: Cell[][] = rows.map((r) => [
          r.number,
          r.payment_date,
          r.party_code,
          r.party_name,
          PAYMENT_METHOD_LABELS[r.method],
          r.reference,
          r.amount,
          r.withheld_amount,
          r.allocated_total,
          r.unallocated,
          r.invoice_numbers,
          r.status === 'void' ? 'Void' : 'Active',
        ]);
        return await fileResponse(
          format,
          direction === 'receipt' ? 'receipts' : 'supplier-payments',
          headers,
          data,
        );
      }

      case 'production': {
        const { rows } = await productionList(org, sp, { paged: false, limit: LIMIT });
        const headers = [
          'Number',
          'Date',
          'SKU',
          'Product',
          'Quantity',
          'Unit',
          'Warehouse',
          'Materials',
          'Status',
          ...(cost ? ['Material cost', 'Extra costs', 'Total cost', 'Cost per base unit'] : []),
        ];
        const data: Cell[][] = rows.map((r) => [
          r.number,
          r.doc_date,
          r.sku,
          r.product_name,
          r.output_qty,
          r.unit_code,
          r.warehouse_name,
          r.materials,
          PRODUCTION_STATUS_LABELS[r.status],
          ...(cost ? [r.material_cost, r.extra_cost, r.total_cost, r.unit_cost] : []),
        ]);
        return await fileResponse(format, 'production', headers, data);
      }

      case 'trips': {
        const { rows } = await tripList(org, sp, { paged: false, limit: LIMIT });
        const headers = [
          'Trip',
          'Date',
          'Vehicle',
          'Driver',
          'Route',
          'Customers',
          'Invoices',
          'Delivered',
          'Litres',
          'Kg',
          'Invoice value',
          'Km',
          'Status',
          ...(cost ? ['Expenses'] : []),
        ];
        const data: Cell[][] = rows.map((r) => [
          r.number,
          r.trip_date,
          r.registration_no,
          r.driver_name,
          r.route,
          r.customers,
          r.stops,
          r.delivered,
          r.liters,
          r.kg,
          r.invoice_value,
          r.distance_km,
          TRIP_STATUS_LABELS[r.status],
          ...(cost ? [r.expenses] : []),
        ]);
        return await fileResponse(format, 'trips', headers, data);
      }

      case 'aging': {
        const side = sp.side === 'payment' ? 'payment' : 'receipt';
        const asOf =
          typeof sp.asOf === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.asOf) ? sp.asOf : undefined;
        const rows = await partyAging(org, side, asOf);
        const headers = [
          'Party code',
          'Party',
          'Not due',
          '1-30 days',
          '31-60 days',
          '61-90 days',
          '90+ days',
          'On account',
          'Balance',
          'Oldest due date',
        ];
        const data: Cell[][] = rows.map((r) => [
          r.party_code,
          r.party_name,
          r.not_due,
          r.d1_30,
          r.d31_60,
          r.d61_90,
          r.d90_plus,
          r.on_account,
          r.total,
          r.oldest_due,
        ]);
        return await fileResponse(
          format,
          side === 'receipt' ? 'receivables-aging' : 'payables-aging',
          headers,
          data,
        );
      }

      case 'statement': {
        const party =
          typeof sp.party === 'string' && /^[0-9a-f-]{36}$/i.test(sp.party) ? sp.party : null;
        if (!party) return new Response('Not found', { status: 404 });
        const isDate = (v: unknown) =>
          typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
        const rows = await partyStatement(party, isDate(sp.from), isDate(sp.to));
        const headers = ['Date', 'Document', 'Details', 'Debit', 'Credit', 'Balance'];
        const data: Cell[][] = rows.map((r) => [
          r.entry_date,
          r.number,
          r.description,
          r.debit,
          r.credit,
          r.balance,
        ]);
        return await fileResponse(format, 'statement', headers, data);
      }

      case 'invoices': {
        const kind = (INVOICE_KINDS as readonly string[]).includes(String(sp.type))
          ? (sp.type as InvoiceKind)
          : 'sale';
        const { rows } = await invoiceListQuery(org, kind, sp, { paged: false, limit: LIMIT });
        const headers = [
          'Number',
          'Type',
          'Date',
          'Due date',
          'Party code',
          'Party',
          'Supplier ref',
          'Against',
          'Status',
          'Value excl. tax',
          'Sales tax & levies',
          'Withheld',
          'Total',
          'Paid',
          'Credited',
          'Balance',
        ];
        const data: Cell[][] = rows.map((r) => [
          r.number,
          INVOICE_KIND_LABELS[r.kind],
          r.doc_date,
          r.due_date,
          r.party_code,
          r.party_name,
          r.supplier_reference,
          r.original_number,
          INVOICE_STATUS_LABELS[r.status],
          r.value_total,
          r.tax_total,
          r.withheld_total,
          r.grand_total,
          r.amount_paid,
          r.credited_total,
          r.balance,
        ]);
        return await fileResponse(
          format,
          INVOICE_KIND_LABELS[kind].toLowerCase().replace(/\s+/g, '-') + 's',
          headers,
          data,
        );
      }
    }
  } catch (e) {
    logger.error('export.failed', { entity, error: e instanceof Error ? e.message : String(e) });
    return new Response('Export failed', { status: 500 });
  }
  return new Response('Not found', { status: 404 });
}
