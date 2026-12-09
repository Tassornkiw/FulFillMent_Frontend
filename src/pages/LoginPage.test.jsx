import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { login } from '../api/auth';
import LoginPage from './LoginPage';

vi.mock('../api/auth', () => ({ login: vi.fn() }));

describe('LoginPage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('validates required credentials before calling the API', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }));
    expect(screen.getByText('กรุณากรอก Username และ Password')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it('shows the error returned by the login service', async () => {
    login.mockRejectedValue(new Error('Username หรือ Password ไม่ถูกต้อง'));
    const user = userEvent.setup();
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await user.type(screen.getByLabelText('Username'), 'admin');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }));
    expect(await screen.findByText('Username หรือ Password ไม่ถูกต้อง')).toBeInTheDocument();
  });
});
