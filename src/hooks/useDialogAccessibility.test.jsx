import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { useDialogAccessibility } from './useDialogAccessibility';

function Dialog() {
  const ref = useDialogAccessibility({ isOpen: true, onClose: vi.fn() });
  return <><button>Outside</button><section ref={ref} role="dialog" tabIndex={-1}>
    <button>First</button><button style={{ display: 'none' }}>Hidden</button><button>Last</button>
  </section></>;
}

it('traps focus from the dialog container, skips hidden controls and redirects outside focus', async () => {
  const user = userEvent.setup();
  render(<Dialog />);
  const dialog = screen.getByRole('dialog');
  await waitFor(() => expect(dialog).toHaveFocus());
  await user.tab({ shift: true });
  expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
  screen.getByRole('button', { name: 'Outside' }).focus();
  expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
});
