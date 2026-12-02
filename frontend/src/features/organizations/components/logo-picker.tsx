'use client';
import * as React from 'react';
import { ImageUp, X } from 'lucide-react';
import { UPLOAD_LIMITS } from '@erp/shared';
import { Button } from '@/components/ui/button';

/** Choose a logo file with client-side preview and size/type checks (server re-validates). */
export function LogoPicker({
  value,
  onChange,
  currentUrl,
  disabled,
}: {
  value: File | null;
  onChange: (file: File | null, error?: string) => void;
  currentUrl?: string | null;
  disabled?: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [preview, setPreview] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!value) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [value]);

  const pick = (file: File | undefined) => {
    if (!file) return;
    if (!(UPLOAD_LIMITS.logo.mimeTypes as readonly string[]).includes(file.type)) {
      onChange(null, 'Use a PNG, JPEG or WebP image');
      return;
    }
    if (file.size > UPLOAD_LIMITS.logo.maxBytes) {
      onChange(null, 'Logo must be 1 MB or smaller');
      return;
    }
    onChange(file);
  };

  const shown = preview ?? currentUrl ?? null;
  return (
    <div className="flex items-center gap-4">
      <div className="flex size-20 items-center justify-center overflow-hidden rounded-lg border bg-muted">
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element -- blob/signed URLs; next/image adds nothing here
          <img src={shown} alt="Logo preview" className="size-full object-contain" />
        ) : (
          <ImageUp className="size-6 text-muted-foreground" aria-hidden />
        )}
      </div>
      <div className="flex flex-col gap-2">
        <input
          ref={inputRef}
          type="file"
          accept={UPLOAD_LIMITS.logo.mimeTypes.join(',')}
          className="sr-only"
          aria-label="Choose logo"
          disabled={disabled}
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            {shown ? 'Change logo' : 'Upload logo'}
          </Button>
          {value && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(null);
              }}
              aria-label="Remove selected logo"
            >
              <X />
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">PNG, JPEG or WebP, up to 1 MB.</p>
      </div>
    </div>
  );
}
