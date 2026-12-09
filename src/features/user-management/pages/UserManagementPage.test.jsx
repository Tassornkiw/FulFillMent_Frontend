import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Layout from '../../../components/Layout';
import AdminRoute from '../../../components/AdminRoute';
import UsersPage from './UsersPage';
import RolesPage from './RolesPage';
import { SESSION_UPDATED_EVENT } from '../../../utils/session';
import { sessionTiming } from '../../../test/apiFixtures';

const fixture = () => ({
  roles: [{ id: '1', name: 'Admin', description: 'Administrator', system: true }, { id: '2', name: 'User', description: 'User', system: true }],
  users: [{ id: '2', username: 'admin', firstName: 'Admin', lastName: 'Account', email: '', roleId: '1', status: 'Active' }],
});
let data;
let currentRole;
let failLoad;
let failSave;
let invalidLoad;
let invalidSave;
let sessionExpired;
let server;
beforeEach(() => {
  cleanup(); localStorage.clear();
  data = fixture(); currentRole = 'Admin'; failLoad = false; failSave = false; sessionExpired = false;
  invalidLoad = false; invalidSave = false;
  server = vi.fn(async (url, options = {}) => {
    const path = new URL(url, 'http://localhost').pathname;
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    if (path === '/User/me') return sessionExpired ? json({ message: 'Expired' }, 401) : json({ user_id: 2, username: 'admin', first_name: 'Admin', last_name: 'Account', role_id: currentRole === 'Admin' ? 1 : 2, role: currentRole, session: sessionTiming() });
    if (path === '/User/activity') return json({ session: sessionTiming() });
    if (path === '/User/logout') return new Response(null, { status: 204 });
    if (path === '/api/user-management' && failLoad) return json({ message: 'Database unavailable' }, 503);
    if (path === '/api/user-management' && invalidLoad) return json({ users: {}, roles: [] });
    if (path === '/api/user-management/users' && options.method === 'POST') {
      if (failSave) return json({ message: 'Username ถูกใช้แล้ว' }, 409);
      if (invalidSave) return json({});
      const body = JSON.parse(options.body);
      data = { ...data, users: [...data.users, { ...body, id: '3', password: undefined }] };
    }
    if (path === '/api/user-management/users/3' && options.method === 'PUT') {
      const body = JSON.parse(options.body);
      data = { ...data, users: data.users.map(item => item.id === '3' ? { ...item, ...body } : item) };
    }
    if (path === '/api/user-management/users/3' && options.method === 'DELETE') data = { ...data, users: data.users.filter(item => item.id !== '3') };
    return json(data);
  });
  vi.stubGlobal('fetch', server);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function workspace(path, signedIn = true, savedRole = 'Admin') {
  if (signedIn) {
    localStorage.setItem('token', 'server-issued-token');
    localStorage.setItem('currentUser', JSON.stringify({ user_id: 2, username: 'admin', role: savedRole }));
  }
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route element={<Layout />}><Route path="/orders" element={<p>Orders workspace</p>} /><Route element={<AdminRoute />}><Route path="/users" element={<UsersPage />} /><Route path="/roles" element={<RolesPage />} /></Route></Route><Route path="/login" element={<p>Login screen</p>} /></Routes></MemoryRouter>);
}
async function fillNewUser(user) {
  await user.click(await screen.findByRole('button', { name: /Create user/ }));
  await user.type(screen.getByLabelText('Username'), 'new.user');
  await user.type(screen.getByLabelText('First name'), 'New');
  await user.type(screen.getByLabelText('Last name'), 'User');
  await user.type(screen.getByLabelText('Email'), 'new@example.com');
  await user.type(screen.getByLabelText('Password'), 'Password123!');
}
describe('User management backend integration', () => {
  it.each(['/users', '/roles'])('shows a validation error on %s and recovers after an explicit retry', async path => {
    invalidLoad = true;
    workspace(path);
    expect(await screen.findByRole('alert')).toHaveTextContent('รูปแบบข้อมูล');
    expect(screen.queryByText(path === '/users' ? 'No users found' : 'No roles found')).not.toBeInTheDocument();
    invalidLoad = false;
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    expect(await screen.findByRole('heading', { name: path === '/users' ? 'All users' : 'All roles' })).toBeInTheDocument();
  });

  it('keeps a filled editor after a malformed save result without replaying the mutation', async () => {
    invalidSave = true;
    workspace('/users');
    const user = userEvent.setup();
    await fillNewUser(user);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create user' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('รูปแบบข้อมูล');
    expect(screen.getByLabelText('Username')).toHaveValue('new.user');
    expect(screen.getByLabelText('First name')).toHaveValue('New');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(server.mock.calls.filter(([url, options]) => new URL(url).pathname === '/api/user-management/users' && options.method === 'POST')).toHaveLength(1);
  });
  it.each(['/users', '/roles'])('clears the old load error on %s when a renewed token loads successfully', async path => {
    failLoad = true;
    workspace(path);
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
    failLoad = false;
    await act(async () => {
      localStorage.setItem('token', 'renewed-token');
      window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: { user_id: 2, username: 'admin', role: 'Admin', token: 'renewed-token' } }));
    });
    await screen.findByRole('heading', { name: path === '/users' ? 'All users' : 'All roles' });
    expect(screen.queryByText('Database unavailable')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'ลองใหม่' })).not.toBeInTheDocument();
    const loads = server.mock.calls.filter(([url]) => new URL(url).pathname === '/api/user-management');
    expect(loads).toHaveLength(2);
    expect(loads[1][1].headers.get('Authorization')).toBe('Bearer renewed-token');
  });

  it('sorts all filtered users before pagination and resets to page one', async () => {
    data.users = Array.from({ length: 10 }, (_, index) => ({ id: String(index + 10), username: `user${index}`, firstName: `User ${10 - index}`, lastName: '', email: '', roleId: '2', status: 'Active' }));
    const user = userEvent.setup();
    workspace('/users');
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'User', exact: true }));
    expect(screen.getByRole('columnheader', { name: 'User' })).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    const names = () => screen.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell')[0].textContent);
    expect(names()[0]).toContain('User 1@');
    expect(names()[7]).toContain('User 8@');
    await user.click(screen.getByRole('button', { name: 'User', exact: true }));
    expect(names()[0]).toContain('User 10@');
    await user.type(screen.getByRole('textbox', { name: 'Search users' }), 'user9');
    expect(names()).toHaveLength(1);
    expect(names()[0]).toContain('User 1@');
  });
  it('sorts role membership counts numerically in both directions', async () => {
    data.roles.push({ id: '3', name: 'Other', description: '', system: false });
    data.users = Array.from({ length: 12 }, (_, index) => ({ id: String(index + 10), username: `user${index}`, firstName: 'User', lastName: '', email: '', roleId: index < 10 ? '1' : '2', status: 'Active' }));
    const user = userEvent.setup();
    workspace('/roles');
    await user.click(await screen.findByRole('button', { name: 'Users', exact: true }));
    const memberships = () => screen.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell')[2].textContent);
    expect(memberships()).toEqual(['0 users', '2 users', '10 users']);
    await user.click(screen.getByRole('button', { name: 'Users', exact: true }));
    expect(memberships()).toEqual(['10 users', '2 users', '0 users']);
    expect(screen.getByRole('columnheader', { name: 'Users' })).toHaveAttribute('aria-sort', 'descending');
  });
  it('shows required fields and saves a user without Email', async () => {
    const user = userEvent.setup();
    workspace('/users');
    await fillNewUser(user);
    for (const label of ['Username', 'First name', 'Password', 'Role', 'Status']) expect(screen.getByLabelText(label)).toBeRequired();
    for (const label of ['Email', 'Last name']) expect(screen.getByLabelText(label)).not.toBeRequired();
    expect(screen.getByText(/จำเป็นต้องกรอก/)).toBeInTheDocument();
    expect(screen.getAllByText('ไม่บังคับ')).toHaveLength(2);
    await user.clear(screen.getByLabelText('Email'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create user' }));
    expect(await screen.findByRole('button', { name: 'Edit New User' })).toBeInTheDocument();
    const create = server.mock.calls.find(([url, options]) => url.endsWith('/users') && options.method === 'POST');
    expect(JSON.parse(create[1].body).email).toBe('');
    await user.click(screen.getByRole('button', { name: 'Edit New User' }));
    expect(screen.getByLabelText(/New password/)).not.toBeRequired();
    expect(screen.getAllByText('ไม่บังคับ')).toHaveLength(3);
  });
  it('uses server role to hide management even when saved role claims Admin', async () => {
    currentRole = 'User';
    workspace('/roles');
    expect(await screen.findByText('Orders workspace')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'User Management' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Roles' })).not.toBeInTheDocument();
  });
  it('redirects missing sessions from users to login', async () => {
    workspace('/users', false);
    expect(await screen.findByText('Login screen')).toBeInTheDocument();
  });
  it('clears expired sessions and redirects to login', async () => {
    sessionExpired = true;
    workspace('/users');
    expect(await screen.findByText('Login screen')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });
  it('loads server data, ignores old preview data, and persists CRUD through API', async () => {
    localStorage.setItem('fulfillment.management.preview.v1', JSON.stringify({ users: [{ name: 'Old mock user' }] }));
    const user = userEvent.setup();
    workspace('/users');
    await fillNewUser(user);
    expect(screen.queryByText('Old mock user')).not.toBeInTheDocument();
    expect(localStorage.getItem('fulfillment.management.preview.v1')).toBeNull();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create user' }));
    expect(await screen.findByText('new@example.com')).toBeInTheDocument();
    const create = server.mock.calls.find(([url, options]) => url.endsWith('/users') && options.method === 'POST');
    expect(create[1].headers.get('Authorization')).toBe('Bearer server-issued-token');
    expect(JSON.parse(create[1].body)).toMatchObject({ username: 'new.user', firstName: 'New', lastName: 'User', password: 'Password123!', roleId: '2' });
    expect(JSON.parse(create[1].body)).not.toHaveProperty('name');
    expect(screen.getByLabelText('Signed in as Admin Account')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Edit New User' }));
    expect(screen.getByLabelText('First name')).toHaveValue('New');
    expect(screen.getByLabelText('Last name')).toHaveValue('User');
    await user.clear(screen.getByLabelText('First name'));
    await user.type(screen.getByLabelText('First name'), 'Edited');
    await user.click(screen.getByRole('button', { name: 'Save user' }));
    expect(await screen.findByRole('button', { name: 'Edit Edited User' })).toBeInTheDocument();
    const update = server.mock.calls.find(([url, options]) => url.endsWith('/users/3') && options.method === 'PUT');
    expect(JSON.parse(update[1].body)).not.toHaveProperty('password');
    await user.click(screen.getByRole('link', { name: 'Roles' }));
    expect(await screen.findAllByText('1 users')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Delete User' })).toBeDisabled();
    await user.click(screen.getByRole('link', { name: 'Users' }));
    await user.click(await screen.findByRole('button', { name: 'Delete Edited User' }));
    await user.click(screen.getByRole('button', { name: 'Delete', exact: true }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Edit Edited User' })).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Delete Admin Account' })).toBeDisabled();
  });
  it('keeps the form and displays backend validation errors without adding a user', async () => {
    failSave = true;
    const user = userEvent.setup();
    workspace('/users');
    await fillNewUser(user);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create user' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Username ถูกใช้แล้ว');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(data.users).toHaveLength(1);
  });
  it('shows a retry state on API failure and never falls back to mock data', async () => {
    failLoad = true;
    const user = userEvent.setup();
    workspace('/users');
    expect(await screen.findByRole('alert')).toHaveTextContent('Database unavailable');
    expect(screen.queryByText('No users found')).not.toBeInTheDocument();
    failLoad = false;
    await user.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    expect(await screen.findByRole('button', { name: /Create user/ })).toBeInTheDocument();
  });
});




