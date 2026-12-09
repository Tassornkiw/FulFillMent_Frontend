import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

describe('EnvironmentBadge', () => {
  it.each([['local', 'LOCAL'], ['uat', 'UAT'], ['production', null]])('shows the deployment environment for %s', async (environment, label) => {
    const original = window.__RUNTIME_CONFIG__;
    window.__RUNTIME_CONFIG__ = { APP_ENV: environment, API_BASE_URL: 'https://api.example.test', APP_NAME: 'Workspace' };
    try {
      vi.resetModules();
      const { default: EnvironmentBadge } = await import('./EnvironmentBadge');
      const { container } = render(<EnvironmentBadge />);
      if (label) expect(screen.getByLabelText(`Environment: ${label}`)).toHaveTextContent(label);
      else expect(container).toBeEmptyDOMElement();
    } finally { window.__RUNTIME_CONFIG__ = original; vi.resetModules(); }
  });
});
