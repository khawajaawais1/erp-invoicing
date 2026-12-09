-- =============================================================================
-- 0025 · Print formats: receipt width and sticker size in document settings
--   (A4 invoice, thermal receipt 80/58 mm, price stickers). Values MUST match
--   RECEIPT_WIDTHS / LABEL_SIZES in packages/shared/src/print.ts.
-- =============================================================================

create or replace function public.save_document_settings(p_org_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := '{}'::jsonb;
  k text;
begin
  if not public.has_org_role(p_org_id, '{}') then
    raise exception 'Only owners and admins can change document settings' using errcode = '42501';
  end if;
  foreach k in array array['saleTerms', 'quotationTerms', 'saleNotes', 'footer', 'bankDetails'] loop
    if char_length(coalesce(p ->> k, '')) > 2000 then
      raise exception '% is too long (2,000 characters max)', k using errcode = '22023';
    end if;
    v := v || jsonb_build_object(k, nullif(trim(coalesce(p ->> k, '')), ''));
  end loop;
  if coalesce(p ->> 'receiptWidth', '80') not in ('80', '58') then
    raise exception 'Receipt width must be 80 or 58 mm' using errcode = '22023';
  end if;
  if coalesce(p ->> 'labelSize', '50x25') not in ('50x25', '38x25', '60x40') then
    raise exception 'Unknown sticker size' using errcode = '22023';
  end if;
  v := v || jsonb_build_object('receiptWidth', coalesce(p ->> 'receiptWidth', '80'),
                               'labelSize', coalesce(p ->> 'labelSize', '50x25'));
  update public.organizations set settings = settings || jsonb_build_object('documents', v) where id = p_org_id;
  return v;
end;
$$;
