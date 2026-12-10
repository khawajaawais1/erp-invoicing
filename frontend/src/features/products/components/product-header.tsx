'use client';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Archive, ArchiveRestore, ImageUp, Package } from 'lucide-react';
import { toast } from 'sonner';
import { UPLOAD_LIMITS } from '@erp/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { OwnerDeleteButton } from '@/components/shared/owner-delete-button';
import { useCan, useOrg } from '@/components/shared/org-context';
import { setProductArchived, uploadProductImage } from '../actions';

export function ProductHeader({
  id,
  name,
  sku,
  archived,
  imageUrl,
}: {
  id: string;
  name: string;
  sku: string;
  archived: boolean;
  imageUrl: string | null;
}) {
  const { org } = useOrg();
  const router = useRouter();
  const canEdit = useCan('products.write');
  const [pending, startTransition] = React.useTransition();
  const fileRef = React.useRef<HTMLInputElement>(null);

  const toggleArchive = () => {
    startTransition(async () => {
      const res = await setProductArchived({ organizationId: org.id, id, archived: !archived });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(archived ? 'Product restored' : 'Product archived');
      router.refresh();
    });
  };

  const upload = (file: File | undefined) => {
    if (!file) return;
    if (file.size > UPLOAD_LIMITS.logo.maxBytes) {
      toast.error('Image must be 1 MB or smaller');
      return;
    }
    startTransition(async () => {
      const fd = new FormData();
      fd.set('organizationId', org.id);
      fd.set('productId', id);
      fd.set('file', file);
      const res = await uploadProductImage(fd);
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success('Image updated');
      router.refresh();
    });
  };

  return (
    <div className="mb-6 flex flex-wrap items-center gap-4">
      <button
        type="button"
        disabled={!canEdit || pending}
        onClick={() => fileRef.current?.click()}
        className="group relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted"
        aria-label="Change product image"
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL
          <img src={imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <Package className="size-6 text-muted-foreground" aria-hidden />
        )}
        {canEdit && (
          <span className="absolute inset-0 hidden items-center justify-center bg-black/40 text-white group-hover:flex">
            <ImageUp className="size-5" />
          </span>
        )}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept={UPLOAD_LIMITS.logo.mimeTypes.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          upload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-semibold tracking-tight">
          {name}{' '}
          {archived && (
            <Badge variant="outline" className="ml-2 align-middle">
              Archived
            </Badge>
          )}
        </h1>
        <p className="font-mono text-sm text-muted-foreground">{sku}</p>
      </div>
      {canEdit && (
        <Button variant="outline" onClick={toggleArchive} disabled={pending}>
          {archived ? (
            <>
              <ArchiveRestore /> Restore
            </>
          ) : (
            <>
              <Archive /> Archive
            </>
          )}
        </Button>
      )}
      <OwnerDeleteButton kind="product" id={id} label={name} redirectTo="products" />
    </div>
  );
}
