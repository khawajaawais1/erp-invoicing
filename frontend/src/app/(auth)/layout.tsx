import Link from 'next/link';
import { ReceiptText } from 'lucide-react';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-muted/40 p-4">
      <Link href="/" className="mb-6 flex items-center gap-2 font-semibold">
        <ReceiptText className="size-6 text-primary" aria-hidden />
        Digital Invoicing
      </Link>
      <main className="w-full max-w-sm">{children}</main>
    </div>
  );
}
