'use client';
import Link from 'next/link';
import { TAX_CATEGORY_LABELS, UNIT_DIMENSION_LABELS } from '@erp/shared';
import { useCan, useOrg } from '@/components/shared/org-context';
import { cn } from '@/lib/utils';
import type { Lookups } from '../queries';
import { MASTER_TABS, type MasterTab } from '../tabs';
import { LookupSection } from './lookup-section';
import { BrandForm, CategoryForm, HsCodeForm, UnitForm, WarehouseForm } from './lookup-forms';

export function MasterDataView({ tab, lookups }: { tab: MasterTab; lookups: Lookups }) {
  const { org } = useOrg();
  const canEdit = useCan('masterData.write');
  const canEditHs = useCan('hsCodes.write');
  const catName = new Map(lookups.categories.map((c) => [c.id, c.name]));

  return (
    <div className="grid gap-4">
      <nav aria-label="Master data" className="flex gap-1 overflow-x-auto border-b">
        {MASTER_TABS.map((t) => (
          <Link
            key={t.key}
            href={`/${org.slug}/master-data?tab=${t.key}`}
            aria-current={tab === t.key ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap',
              tab === t.key
                ? 'border-primary font-medium text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === 'categories' && (
        <LookupSection
          table="categories"
          noun="category"
          title="Categories"
          description="Group products for filters and reports."
          canEdit={canEdit}
          rows={lookups.categories}
          columns={[
            { label: 'Name', render: (r) => r.name },
            { label: 'Code', render: (r) => r.code ?? '—' },
            {
              label: 'Parent',
              render: (r) => (r.parent_id ? (catName.get(r.parent_id) ?? '—') : '—'),
            },
          ]}
          renderForm={({ row, onDone }) => (
            <CategoryForm
              row={row}
              onDone={onDone}
              categories={lookups.categories.filter((c) => !c.archived_at)}
            />
          )}
        />
      )}
      {tab === 'brands' && (
        <LookupSection
          table="brands"
          noun="brand"
          title="Brands"
          description="Manufacturer or brand names."
          canEdit={canEdit}
          rows={lookups.brands}
          columns={[{ label: 'Name', render: (r) => r.name }]}
          renderForm={({ row, onDone }) => <BrandForm row={row} onDone={onDone} />}
        />
      )}
      {tab === 'hs-codes' && (
        <LookupSection
          table="hs_codes"
          noun="HS code"
          title="HS codes"
          description="Harmonized System codes printed per invoice line, with the default tax treatment."
          canEdit={canEditHs}
          rows={lookups.hsCodes}
          columns={[
            { label: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
            { label: 'Description', render: (r) => r.description },
            {
              label: 'Tax',
              render: (r) =>
                `${TAX_CATEGORY_LABELS[r.default_tax_category]}${r.default_tax_rate !== null ? ` · ${String(r.default_tax_rate)}%` : ''}`,
            },
            {
              label: 'FBR UoM',
              render: (r) => r.uom_code ?? '—',
              className: 'hidden md:table-cell',
            },
          ]}
          renderForm={({ row, onDone }) => <HsCodeForm row={row} onDone={onDone} />}
        />
      )}
      {tab === 'units' && (
        <LookupSection
          table="units"
          noun="unit"
          title="Units of measure"
          description="Standard units are built in. Packaging units (drum, bag, IBC…) get their size per product."
          canEdit={canEdit}
          rows={lookups.units}
          columns={[
            { label: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
            { label: 'Name', render: (r) => r.name },
            {
              label: 'Measures',
              render: (r) => UNIT_DIMENSION_LABELS[r.dimension],
            },
            {
              label: 'Size',
              render: (r) => String(r.factor),
              className: 'text-right tabular-nums',
            },
          ]}
          renderForm={({ row, onDone }) => <UnitForm row={row} onDone={onDone} />}
        />
      )}
      {tab === 'warehouses' && (
        <LookupSection
          table="warehouses"
          noun="warehouse"
          title="Warehouses"
          description="Locations where stock is held."
          canEdit={canEdit}
          rows={lookups.warehouses}
          columns={[
            { label: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
            {
              label: 'Name',
              render: (r) => (
                <>
                  {r.name}
                  {r.is_default && (
                    <span className="ml-2 text-xs text-muted-foreground">(default)</span>
                  )}
                </>
              ),
            },
            {
              label: 'Address',
              render: (r) => r.address ?? '—',
              className: 'hidden md:table-cell',
            },
          ]}
          renderForm={({ row, onDone }) => <WarehouseForm row={row} onDone={onDone} />}
        />
      )}
    </div>
  );
}
