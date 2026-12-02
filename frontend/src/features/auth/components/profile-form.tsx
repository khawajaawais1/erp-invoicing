'use client';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { FormField, fieldAria } from '@/components/shared/form-field';
import { SubmitButton } from '@/components/shared/submit-button';
import { updateProfile } from '../actions';

const schema = z.object({ fullName: z.string().trim().min(2, 'Enter your name').max(120) });

export function ProfileForm({ fullName }: { fullName: string }) {
  const router = useRouter();
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { fullName },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const onSubmit = form.handleSubmit(async (v) => {
    const res = await updateProfile(v);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Profile updated');
    form.reset(v);
    router.refresh();
  });
  return (
    <form onSubmit={onSubmit} noValidate className="grid max-w-md gap-4">
      <FormField id="fullName" label="Full name" error={errors.fullName?.message}>
        <Input
          autoComplete="name"
          {...fieldAria('fullName', errors.fullName?.message)}
          {...form.register('fullName')}
        />
      </FormField>
      <div>
        <SubmitButton pending={isSubmitting} disabled={!isDirty}>
          Save
        </SubmitButton>
      </div>
    </form>
  );
}
