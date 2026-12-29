import { host, mount } from 'nsh';

import { withSettings } from '../../src/feature/settings/store';
import { ProvidersPage } from '../../src/windows/settings/pages/providers/ProvidersPage';

function ProviderQueue() {
  const release = new Promise<void>((resolve) =>
    host.on('release', () => resolve()),
  );
  host.on('hold', () => {
    void withSettings('profiles', () => release);
  });
  return <ProvidersPage />;
}

mount(ProviderQueue);
