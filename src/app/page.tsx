import { Suspense } from 'react';
import { CrmApp } from '@/components/crm/crm-app';

export default function Page() {
  return (
    <Suspense>
      <CrmApp />
    </Suspense>
  );
}
