import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookOpen, Plus } from 'lucide-react';
import { can, dec } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/shared/empty-state';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import { PageHeader } from '@/components/shared/page-header';
import { requireOrg } from '@/lib/auth';
import { orgFormat } from '@/lib/format';
import { uuidParam, type SearchParams } from '@/lib/list';
import { createClient } from '@/lib/supabase/server';
import { cn } from '@/lib/utils';
import { ProductionActions, RecipeActiveToggle } from './components/production-actions';
import { ProductionEditor } from './components/production-editor';
import { ProductionTable } from './components/production-table';
import { RecipeEditor } from './components/recipe-editor';
import { ProductionStatusBadge } from './components/status-badge';
import {
  activeRecipeFor,
  activeRecipes,
  getProductionOrder,
  getRecipe,
  productionList,
  recipeList,
  whereUsed,
} from './queries';
import { PICKER_PRODUCT, toPickerProduct } from './shape';

const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const fmtOf = (org: { currency_code: string; locale: string; timezone: string }) =>
  orgFormat({ currencyCode: org.currency_code, locale: org.locale, timezone: org.timezone });
const todayIn = (tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());

async function warehouseOptions(organizationId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('warehouses')
    .select('id, name, is_default')
    .eq('organization_id', organizationId)
    .is('archived_at', null)
    .order('is_default', { ascending: false })
    .order('name');
  if (error) throw new Error(error.message);
  return data;
}

function Tabs({ slug, current }: { slug: string; current: 'orders' | 'recipes' }) {
  const tabs = [
    { key: 'orders', label: 'Production orders', href: `/${slug}/manufacturing` },
    { key: 'recipes', label: 'Recipes', href: `/${slug}/manufacturing/recipes` },
  ] as const;
  return (
    <nav aria-label="Manufacturing" className="mb-4 flex gap-1 border-b">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={t.key === current ? 'page' : undefined}
          className={cn(
            '-mb-px border-b-2 px-3 py-2 text-sm',
            t.key === current
              ? 'border-primary font-medium'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------- production orders

export async function ProductionListPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org, role } = await requireOrg(orgSlug);
  const supabase = await createClient();
  const [{ rows, total, q }, any] = await Promise.all([
    productionList(org.id, sp),
    supabase
      .from('production_orders')
      .select('id', { count: 'exact', head: true })
      .eq('organization_id', org.id),
  ]);
  const canWrite = can(role, 'production.write');
  return (
    <>
      <PageHeader
        title="Manufacturing"
        description="Make products from your stock. Materials go out, the finished product comes in at its real cost."
        actions={
          canWrite ? (
            <Button asChild>
              <Link href={`/${org.slug}/manufacturing/new`}>
                <Plus /> New production
              </Link>
            </Button>
          ) : undefined
        }
      />
      <Tabs slug={org.slug} current="orders" />
      <ProductionTable
        rows={rows}
        total={total}
        page={q.page}
        size={q.size}
        sort={q.sort}
        dir={q.dir}
        hasAny={(any.count ?? 0) > 0}
        canWrite={canWrite}
        showCost={can(role, 'stock.viewCost')}
      />
    </>
  );
}

export async function ProductionNewPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'production.write')) notFound();
  const [recipes, warehouses] = await Promise.all([
    activeRecipes(org.id),
    warehouseOptions(org.id),
  ]);
  const wanted = uuidParam(sp, 'recipe');
  return (
    <>
      <PageHeader title="New production" />
      {recipes.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Set up a recipe first"
          description="A recipe says which materials, and how much of each, make a batch of a product."
          action={
            <Button asChild>
              <Link href={`/${org.slug}/manufacturing/recipes/new`}>
                <Plus /> New recipe
              </Link>
            </Button>
          }
        />
      ) : (
        <ProductionEditor
          recipes={recipes.map((r) => ({
            id: r.id,
            product_name: r.product_name,
            sku: r.sku ?? '',
            version: r.version,
            output_qty: r.output_qty,
            unit_code: r.unit_code ?? '',
          }))}
          warehouses={warehouses}
          showCost={can(role, 'stock.viewCost')}
          initial={{
            recipeId: wanted && recipes.some((r) => r.id === wanted) ? wanted : '',
            warehouseId: '',
            docDate: todayIn(org.timezone),
            outputQty: '',
            outputUnitId: '',
            notes: '',
            lines: [],
            costs: [],
          }}
        />
      )}
    </>
  );
}

export async function ProductionEditPage({ orgSlug, id }: { orgSlug: string; id: string }) {
  if (!isUuid(id)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'production.write')) notFound();
  const d = await getProductionOrder(org.id, id);
  if (!d) notFound();
  if (d.order.status !== 'draft') notFound();
  const [recipes, warehouses] = await Promise.all([
    activeRecipes(org.id),
    warehouseOptions(org.id),
  ]);
  const o = d.order;
  const choices = recipes.map((r) => ({
    id: r.id,
    product_name: r.product_name,
    sku: r.sku ?? '',
    version: r.version,
    output_qty: r.output_qty,
    unit_code: r.unit_code ?? '',
  }));
  // a draft made from an older version keeps it selectable
  if (o.recipe_id && !choices.some((c) => c.id === o.recipe_id)) {
    choices.unshift({
      id: o.recipe_id,
      product_name: o.product_name,
      sku: o.sku ?? '',
      version: o.recipe_version,
      output_qty: 0,
      unit_code: o.unit_code ?? '',
    });
  }
  return (
    <>
      <PageHeader title="Edit production draft" />
      <ProductionEditor
        recipes={choices}
        warehouses={warehouses}
        showCost={can(role, 'stock.viewCost')}
        initial={{
          id,
          recipeId: o.recipe_id,
          warehouseId: o.warehouse_id,
          docDate: o.doc_date,
          outputQty: String(o.output_qty),
          outputUnitId: o.output_unit_id ?? '',
          notes: o.notes ?? '',
          lines: d.lines.map((l) => ({
            product: l.product,
            unitId: l.unit_id,
            qty: String(l.qty),
            touched: l.planned_qty === null || l.planned_qty !== l.qty,
          })),
          costs: d.costs.map((c) => ({ description: c.description, amount: String(c.amount) })),
        }}
      />
    </>
  );
}

export async function ProductionDetailPage({ orgSlug, id }: { orgSlug: string; id: string }) {
  if (!isUuid(id)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  const d = await getProductionOrder(org.id, id);
  if (!d) notFound();
  const fmt = fmtOf(org);
  const o = d.order;
  const showCost = can(role, 'stock.viewCost');
  const completed = o.status !== 'draft';
  return (
    <>
      <PageHeader
        title={o.number ?? 'Production draft'}
        description={`${o.product_name} · ${fmt.date(o.doc_date)}`}
        actions={<ProductionStatusBadge status={o.status} />}
      />
      {can(role, 'production.write') && (
        <div className="mb-6">
          <ProductionActions id={id} number={o.number} status={o.status} />
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="grid content-start gap-6">
          <Card>
            <CardContent className="grid gap-4 pt-0 text-sm sm:grid-cols-3">
              <div>
                <div className="text-muted-foreground">Product made</div>
                <Link
                  className="font-medium text-primary hover:underline"
                  href={`/${org.slug}/products/${o.product_id}`}
                >
                  {o.product_name}
                </Link>
                <div className="font-mono text-xs text-muted-foreground">{o.sku}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Quantity</div>
                <div className="font-medium">{fmt.qty(o.output_qty, o.unit_code ?? undefined)}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Warehouse</div>
                <div>{o.warehouse_name}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Recipe</div>
                <Link
                  className="text-primary hover:underline"
                  href={`/${org.slug}/manufacturing/recipes/${o.recipe_id}`}
                >
                  Version {o.recipe_version}
                </Link>
              </div>
              {o.completed_at && (
                <div>
                  <div className="text-muted-foreground">Completed</div>
                  <div>{fmt.dateTime(o.completed_at)}</div>
                </div>
              )}
              {o.notes && (
                <div className="sm:col-span-3">
                  <div className="text-muted-foreground">Notes</div>
                  <p className="whitespace-pre-wrap">{o.notes}</p>
                </div>
              )}
              {o.status === 'reversed' && (
                <div className="sm:col-span-3">
                  <div className="text-muted-foreground">
                    Reversed on {fmt.date(o.reverse_date)}
                  </div>
                  <div>{o.reverse_reason}</div>
                </div>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Materials used</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0 sm:px-6">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Material</th>
                    <th className="px-2 py-2 text-right font-medium">Planned</th>
                    <th className="px-2 py-2 text-right font-medium">Used</th>
                    {showCost && completed && (
                      <>
                        <th className="px-2 py-2 text-right font-medium">Cost / base unit</th>
                        <th className="px-2 py-2 text-right font-medium">Cost</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {d.lines.map((l) => (
                    <tr
                      key={l.id}
                      className={cn(
                        'border-b last:border-0',
                        o.status === 'reversed' && 'text-muted-foreground',
                      )}
                    >
                      <td className="px-2 py-2">
                        <Link
                          className="text-primary hover:underline"
                          href={`/${org.slug}/products/${l.product_id}`}
                        >
                          {l.product.name}
                        </Link>{' '}
                        <span className="font-mono text-xs text-muted-foreground">
                          {l.product.sku}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-right text-muted-foreground tabular-nums">
                        {l.planned_qty === null ? '—' : fmt.qty(l.planned_qty, l.units.code)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {fmt.qty(l.qty, l.units.code)}
                      </td>
                      {showCost && completed && (
                        <>
                          <td className="px-2 py-2 text-right tabular-nums">
                            {fmt.amount(l.unit_cost)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            {fmt.amount(l.cost)}
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
        {showCost && (
          <Card aria-label="Production cost" className="h-fit">
            <CardHeader>
              <CardTitle>{completed ? 'Cost' : 'Extra costs'}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {d.costs.map((c) => (
                <div key={c.id} className="flex justify-between text-muted-foreground">
                  <span>{c.description}</span>
                  <span className="tabular-nums">{fmt.amount(c.amount)}</span>
                </div>
              ))}
              {d.costs.length === 0 && <p className="text-muted-foreground">No extra costs.</p>}
              {completed && (
                <>
                  <div className="flex justify-between border-t pt-2">
                    <span>Materials</span>
                    <span className="tabular-nums">{fmt.amount(o.material_cost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Extra costs</span>
                    <span className="tabular-nums">{fmt.amount(o.extra_cost)}</span>
                  </div>
                  <div className="flex justify-between border-t pt-2 font-semibold">
                    <span>Total cost</span>
                    <span className="tabular-nums">{fmt.money(o.total_cost)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Per {o.unit_code}</span>
                    <span className="tabular-nums">
                      {o.total_cost !== null && o.output_qty
                        ? fmt.amount(dec(o.total_cost).div(o.output_qty))
                        : '—'}
                    </span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------- recipes

export async function RecipeListPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org, role } = await requireOrg(orgSlug);
  const { rows, all, q } = await recipeList(org.id, sp);
  const fmt = fmtOf(org);
  const canWrite = can(role, 'production.write');
  return (
    <>
      <PageHeader
        title="Manufacturing"
        description="Recipes list the materials, and how much of each, that make one batch of a product."
        actions={
          canWrite ? (
            <Button asChild>
              <Link href={`/${org.slug}/manufacturing/recipes/new`}>
                <Plus /> New recipe
              </Link>
            </Button>
          ) : undefined
        }
      />
      <Tabs slug={org.slug} current="recipes" />
      <form className="mb-4 flex flex-wrap items-end gap-3" method="get">
        <Input
          name="q"
          defaultValue={q}
          placeholder="Search product or material…"
          aria-label="Search recipes"
          className="w-64"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="show" value="all" defaultChecked={all} />
          Include old versions
        </label>
        <Button type="submit" variant="outline">
          Apply
        </Button>
      </form>
      {rows.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={q || all ? 'No recipes match' : 'No recipes yet'}
          description="Create a recipe for each product you make from your own stock."
          action={
            canWrite ? (
              <Button asChild>
                <Link href={`/${org.slug}/manufacturing/recipes/new`}>
                  <Plus /> New recipe
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="overflow-x-auto px-0 sm:px-6">
            <table className="w-full text-sm" aria-label="Recipes">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-2 font-medium">Product made</th>
                  <th className="px-2 py-2 font-medium">Version</th>
                  <th className="px-2 py-2 text-right font-medium">One batch</th>
                  <th className="px-2 py-2 font-medium">Materials</th>
                  <th className="px-2 py-2 text-right font-medium">Times made</th>
                  <th className="px-2 py-2 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <Link
                        className="font-medium text-primary hover:underline"
                        href={`/${org.slug}/manufacturing/recipes/${r.id}`}
                      >
                        {r.product_name}
                      </Link>
                      <div className="font-mono text-xs text-muted-foreground">{r.sku}</div>
                    </td>
                    <td className="px-2 py-2">
                      <span className="inline-flex items-center gap-1">
                        v{r.version}
                        {!r.is_active && <Badge variant="secondary">Inactive</Badge>}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {fmt.qty(r.output_qty, r.unit_code ?? undefined)}
                    </td>
                    <td className="max-w-md px-2 py-2 text-muted-foreground">{r.materials}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{r.times_used}</td>
                    <td className="px-2 py-2 text-muted-foreground">{fmt.date(r.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </>
  );
}

export async function RecipeNewPage({ orgSlug, sp }: { orgSlug: string; sp: SearchParams }) {
  const { org, role } = await requireOrg(orgSlug);
  if (!can(role, 'production.write')) notFound();
  const productId = uuidParam(sp, 'product');
  let product = null;
  if (productId) {
    const supabase = await createClient();
    const { data } = await supabase
      .from('products')
      .select(PICKER_PRODUCT)
      .eq('organization_id', org.id)
      .eq('id', productId)
      .eq('track_inventory', true)
      .maybeSingle();
    if (data) product = toPickerProduct(data);
  }
  const base = product?.units.find((u) => u.isBase) ?? product?.units[0];
  return (
    <>
      <PageHeader title="New recipe" />
      <RecipeEditor
        initial={{
          product,
          outputQty: '1',
          outputUnitId: base?.unitId ?? '',
          notes: '',
          lines: [],
        }}
      />
    </>
  );
}

export async function RecipeDetailPage({ orgSlug, id }: { orgSlug: string; id: string }) {
  if (!isUuid(id)) notFound();
  const { org, role } = await requireOrg(orgSlug);
  const r = await getRecipe(org.id, id);
  if (!r) notFound();
  const fmt = fmtOf(org);
  const canWrite = can(role, 'production.write');
  const supabase = await createClient();
  const { data: orders } = await supabase
    .from('production_order_list')
    .select('id, number, status, doc_date, output_qty, unit_code')
    .eq('organization_id', org.id)
    .eq('recipe_id', id)
    .order('doc_date', { ascending: false })
    .limit(10);
  const outUnit = r.product.units.find((u) => u.unitId === r.outputUnitId);
  return (
    <>
      <PageHeader
        title={`Recipe: ${r.product.name}`}
        description={`Version ${String(r.version)} · one batch makes ${fmt.qty(r.outputQty, outUnit?.code)}`}
        actions={
          <span className="flex items-center gap-2">
            {r.isActive ? (
              <Badge variant="success">Active</Badge>
            ) : (
              <Badge variant="secondary">Inactive</Badge>
            )}
            {canWrite && r.isActive && (
              <Button asChild>
                <Link href={`/${org.slug}/manufacturing/new?recipe=${r.id}`}>
                  <Plus /> Produce
                </Link>
              </Button>
            )}
          </span>
        }
      />
      <div className="grid gap-6">
        {canWrite ? (
          <>
            <div className="flex justify-end gap-2">
              <RecipeActiveToggle id={r.id} active={r.isActive} />
              <OwnerDeleteButton
                kind="recipe"
                id={r.id}
                label={`Recipe v${String(r.version)} of ${r.product.name}`}
                redirectTo="manufacturing/recipes"
              />
            </div>
            <RecipeEditor
              key={r.id}
              initial={{
                id: r.id,
                version: r.version,
                timesUsed: r.timesUsed,
                product: r.product,
                outputQty: String(r.outputQty),
                outputUnitId: r.outputUnitId,
                notes: r.notes ?? '',
                lines: r.lines.map((l) => ({
                  product: l.product,
                  unitId: l.unitId,
                  qty: String(l.qty),
                  wastagePct: l.wastagePct ? String(l.wastagePct) : '',
                })),
              }}
            />
          </>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Materials for one batch</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto px-0 sm:px-6">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="px-2 py-2 font-medium">Material</th>
                    <th className="px-2 py-2 text-right font-medium">Qty</th>
                    <th className="px-2 py-2 text-right font-medium">Wastage</th>
                  </tr>
                </thead>
                <tbody>
                  {r.lines.map((l) => (
                    <tr key={l.product.id} className="border-b last:border-0">
                      <td className="px-2 py-2">{l.product.name}</td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        {fmt.qty(l.qty, l.product.units.find((u) => u.unitId === l.unitId)?.code)}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">{l.wastagePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {r.notes && <p className="mt-3 px-2 text-sm whitespace-pre-wrap">{r.notes}</p>}
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Recent production with this version</CardTitle>
          </CardHeader>
          <CardContent className="px-0 sm:px-6">
            {(orders ?? []).length === 0 ? (
              <p className="px-2 text-sm text-muted-foreground sm:px-0">Not produced yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {(orders ?? []).map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 px-2 py-2">
                    <Link
                      className="font-mono text-primary hover:underline"
                      href={`/${org.slug}/manufacturing/${o.id}`}
                    >
                      {o.number ?? 'Draft'}
                    </Link>
                    <span className="text-muted-foreground">{fmt.date(o.doc_date)}</span>
                    <span className="tabular-nums">
                      {fmt.qty(o.output_qty, o.unit_code ?? undefined)}
                    </span>
                    <ProductionStatusBadge status={o.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- product tab

export async function ProductManufacturingPanel({
  orgSlug,
  productId,
  trackInventory,
  baseCode,
}: {
  orgSlug: string;
  productId: string;
  trackInventory: boolean;
  baseCode: string;
}) {
  const { org, role } = await requireOrg(orgSlug);
  const fmt = fmtOf(org);
  const [recipe, used] = await Promise.all([
    activeRecipeFor(org.id, productId),
    whereUsed(productId),
  ]);
  const canWrite = can(role, 'production.write');
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Recipe for this product</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {!trackInventory ? (
            <p className="text-muted-foreground">
              This product does not track stock, so it cannot be manufactured.
            </p>
          ) : recipe ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <Link
                  className="font-medium text-primary hover:underline"
                  href={`/${org.slug}/manufacturing/recipes/${recipe.id}`}
                >
                  Version {recipe.version}: one batch makes{' '}
                  {fmt.qty(recipe.output_qty, recipe.unit_code ?? undefined)}
                </Link>
                <div className="text-muted-foreground">{recipe.materials}</div>
              </div>
              {canWrite && (
                <Button asChild>
                  <Link href={`/${org.slug}/manufacturing/new?recipe=${recipe.id}`}>
                    <Plus /> Produce
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-muted-foreground">
                No recipe. Add one if you make this product from other products in stock.
              </p>
              {canWrite && (
                <Button variant="outline" asChild>
                  <Link href={`/${org.slug}/manufacturing/recipes/new?product=${productId}`}>
                    <Plus /> New recipe
                  </Link>
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Used as a material in</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto px-0 sm:px-6">
          {used.length === 0 ? (
            <p className="px-2 text-sm text-muted-foreground sm:px-0">Not used in any recipe.</p>
          ) : (
            <table className="w-full text-sm" aria-label="Used in">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-2 py-2 font-medium">Product made</th>
                  <th className="px-2 py-2 font-medium">Recipe</th>
                  <th className="px-2 py-2 text-right font-medium">Needed per batch</th>
                  <th className="px-2 py-2 text-right font-medium">Consumed so far</th>
                </tr>
              </thead>
              <tbody>
                {used.map((u) => (
                  <tr key={u.recipe_id} className="border-b last:border-0">
                    <td className="px-2 py-2">
                      <Link
                        className="text-primary hover:underline"
                        href={`/${org.slug}/products/${u.product_id}?tab=manufacturing`}
                      >
                        {u.product_name}
                      </Link>
                    </td>
                    <td className="px-2 py-2">
                      <Link
                        className="hover:underline"
                        href={`/${org.slug}/manufacturing/recipes/${u.recipe_id}`}
                      >
                        v{u.version}
                      </Link>{' '}
                      {!u.is_active && <Badge variant="secondary">Inactive</Badge>}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {fmt.qty(u.qty, u.unit_code)} per {fmt.qty(u.output_qty, u.output_unit_code)}
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">
                      {fmt.qty(u.consumed_base, baseCode)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
