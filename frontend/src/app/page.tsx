import { redirect } from 'next/navigation';
import { resolveHomePath } from '@/lib/auth';

/** "/" → last active org dashboard, or onboarding when the user has none. */
export default async function HomePage() {
  redirect(await resolveHomePath());
}
