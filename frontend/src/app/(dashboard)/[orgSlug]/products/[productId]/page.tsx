import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { can } from '@erp/shared';
import { activeLookups, getLookups } from '@/features/master-data/queries';
import { getSignedAssetUrl } from '@/features/organizations/queries';
import { ProductForm } from '@/features/products/components/product-form';
import { ProductHeader } from '@/features/products/components/product-header';
import { ProductHistory } from '@/features/products/components/product-history';
import { ProductStockPanel } from '@/features/products/components/product-stock-panel';
import { UnitsEditor } from '@/features/products/components/units-editor';
import { ProductManufacturingPanel } from '@/features/manufacturing/pages';
import { getProduct, getProductHistory, getProductMovements } from '@/features/products/queries';
import { requireOrg } from '@/lib/auth';
import { param, type SearchParams } from '@/lib/list';
import { cn } from '@/lib/utils';

const TABS = [
  { key: 'details', label: 'Details' },
  { key: 'units', label: 'Units & packaging' },
  { key: 'stock', label: 'Stock' },
  { key: 'manufacturing', label: 'Manufacturing' },
  { key: 'history', label: 'History' },
] as const;
type Tab = (typeof TABS)[number]['key'];

export const metadata: Metadata = { title: 'Product' };

export default async function ProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; productId: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ orgSlug, productId }, sp] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(productId)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  const detail = await getProduct(org.id, productId);
  if (!detail) notFound();
  const { product: p, units, levels } = detail;
  const raw = param(sp, 'tab');
  const tab: Tab = TABS.some((t) => t.key === raw) ? (raw as Tab) : 'details';
  const lookups = await getLookups(org.id);
  const active = activeLookups(lookups);
  const imageUrl = await getSignedAssetUrl(p.image_path);

  const searchResult = {
    id: p.id,
    sku: p.sku ?? '',
    name: p.name,
    saleRate: p.sale_rate,
    purchaseRate: p.purchase_rate,
    units: units
      .map((u) => ({
        unitId: u.unit_id,
        code: u.units.code,
        factor: u.factor,
        isBase: u.is_base,
      }))
      .sort((a, b) => a.factor - b.factor),
  };

  return (
    <>
      <ProductHeader
        id={p.id}
        name={p.name}
        sku={p.sku ?? ''}
        archived={!!p.archived_at}
        imageUrl={imageUrl}
      />
      <nav aria-label="Product sections" className="mb-6 flex gap-1 overflow-x-auto border-b">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/${org.slug}/products/${productId}?tab=${t.key}`}
            aria-current={tab === t.key ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap',
              tab === t.key
                ? 'border-primary font-medium'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="max-w-5xl">
        {tab === 'details' && (
          <ProductForm
            productId={productId}
            lookups={{
              ...active,
              // keep the current (possibly archived) selections visible
              categories: lookups.categories.filter(
                (c) => !c.archived_at || c.id === p.category_id,
              ),
              brands: lookups.brands.filter((b) => !b.archived_at || b.id === p.brand_id),
              hsCodes: lookups.hsCodes.filter((h) => !h.archived_at || h.id === p.hs_code_id),
            }}
            baseUnitLocked={Number(p.qty_on_hand) !== 0 || levels.length > 0}
            defaults={{
              sku: p.sku ?? '',
              name: p.name,
              description: p.description ?? '',
              barcode: p.barcode ?? '',
              categoryId: p.category_id ?? '',
              brandId: p.brand_id ?? '',
              hsCodeId: p.hs_code_id ?? '',
              baseUnitId: p.base_unit_id,
              taxCategory: p.tax_category,
              saleRate: String(p.sale_rate),
              purchaseRate: String(p.purchase_rate),
              retailPrice: p.retail_price === null ? '' : String(p.retail_price),
              reorderLevel: String(p.reorder_level),
              trackInventory: p.track_inventory,
            }}
          />
        )}
        {tab === 'units' && (
          <UnitsEditor
            productId={productId}
            rows={units}
            baseCode={p.base_unit_code ?? ''}
            saleRate={p.sale_rate}
            purchaseRate={p.purchase_rate}
            units={active.units.filter((u) => u.id !== p.base_unit_id)}
          />
        )}
        {tab === 'stock' && (
          <ProductStockPanel
            product={searchResult}
            baseCode={p.base_unit_code ?? ''}
            levels={levels.map((l) => ({
              warehouse_id: l.warehouse_id,
              warehouse_name: l.warehouse_name,
              qty: l.qty,
              value: Number(l.value),
            }))}
            movements={(await getProductMovements(org.id, productId)).map((m) => ({
              ...m,
              id: m.id,
              movement_type: m.movement_type,
              qty: m.qty,
              movement_date: m.movement_date,
              warehouse_code: m.warehouse_code ?? '',
            }))}
            warehouses={active.warehouses}
            avgCost={p.avg_cost ?? 0}
            trackInventory={p.track_inventory}
          />
        )}
        {tab === 'manufacturing' && (
          <ProductManufacturingPanel
            orgSlug={orgSlug}
            productId={productId}
            trackInventory={p.track_inventory}
            baseCode={p.base_unit_code ?? ''}
          />
        )}
        {tab === 'history' && (
          <ProductHistory
            entries={await getProductHistory(org.id, productId)}
            canView={can(role, 'members.manage')}
          />
        )}
      </div>
    </>
  );
}
