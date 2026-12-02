import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { OrgRole } from '@erp/shared';
import { Can } from '@/components/shared/can';
import { OrgProvider } from '@/components/shared/org-context';

function renderAs(role: OrgRole) {
  return render(
    <OrgProvider
      value={{
        org: {
          id: 'o',
          name: 'Org',
          slug: 'org',
          logoUrl: null,
          role,
          currencyCode: 'PKR',
          locale: 'en-PK',
          timezone: 'Asia/Karachi',
        },
        user: { id: 'u', email: 'u@x.test', fullName: null, isPlatformAdmin: false },
        orgs: [],
      }}
    >
      <Can capability="stock.adjust" fallback={<span>read only</span>}>
        <button type="button">Adjust stock</button>
      </Can>
    </OrgProvider>,
  );
}

describe('<Can>', () => {
  it('shows actions to permitted roles', () => {
    renderAs('inventory');
    expect(screen.getByRole('button', { name: 'Adjust stock' })).toBeInTheDocument();
  });

  it('hides actions from other roles', () => {
    renderAs('sales');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('read only')).toBeInTheDocument();
  });
});
