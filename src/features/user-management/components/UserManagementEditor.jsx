import { useState } from 'react';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';

export default function Editor({ type, item, data, onClose, onSave, busy, serverError }) {
  const role = type === 'roles';
  const [form, setForm] = useState(item ? { ...item, password: '' } : (role ? { name: '', description: '' } : { username: '', firstName: '', lastName: '', email: '', roleId: data.roles.find(value => value.name.toLowerCase() === 'user')?.id || data.roles[0]?.id || '', status: 'Active', password: '' }));
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const ref = useDialogAccessibility({ isOpen: true, onClose });
  const limits = { username: 100, name: 50, firstName: 100, lastName: 100, email: 255, description: 300, password: 128 };
  const isRequired = key => !['description', 'lastName', 'email'].includes(key) && (key !== 'password' || !item);
  const fieldLabel = (label, required) => <span className="um-field-label">{label}<span aria-hidden="true" className={required ? 'um-required' : 'um-optional'}>{required ? '*' : 'ไม่บังคับ'}</span></span>;
  const field = (key, label, inputType = 'text') => <label>{fieldLabel(label, isRequired(key))}<span className={key === 'password' ? 'um-password-field' : 'um-input-field'}><input
    data-dialog-initial-focus={key === (role ? 'name' : 'username') || undefined}
    aria-label={label} required={isRequired(key)}
    disabled={busy || (role && item?.system && key === 'name')}
    type={key === 'password' && showPassword ? 'text' : inputType} minLength={key === 'password' ? 8 : undefined} maxLength={limits[key]}
    autoComplete={key === 'password' ? 'new-password' : undefined}
    value={form[key] || ''} onChange={event => setForm({ ...form, [key]: event.target.value })} />{key === 'password' && <button type="button" className="um-password-toggle" disabled={busy} aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{showPassword ? <><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c7 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6A17 17 0 0 0 2 12s3 7 10 7a11 11 0 0 0 5.4-1.4" /></> : <><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>}</svg></button>}</span></label>;
  function submit(event) {
    event.preventDefault();
    const cleaned = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, typeof value === 'string' && key !== 'password' ? value.trim() : value]));
    const uniqueField = role ? 'name' : 'username';
    if (!cleaned[uniqueField] || (!role && !cleaned.firstName)) { setError('กรุณากรอกข้อมูลให้ครบถ้วน'); return; }
    if (data[type].some(value => value.id !== item?.id && value[uniqueField].toLowerCase() === cleaned[uniqueField].toLowerCase())) { setError(role ? 'ชื่อ Role นี้มีอยู่แล้ว' : 'Username นี้มีอยู่แล้ว'); return; }
    if (!role && !data.roles.some(value => value.id === cleaned.roleId)) { setError('กรุณาเลือก Role'); return; }
    if (busy) return;
    setError('');
    onSave({ ...cleaned, ...(item ? { id: item.id } : {}) });
  }
  return <div className="um-overlay"><section className="um-dialog" role="dialog" aria-modal="true" aria-labelledby="um-editor-title" tabIndex={-1} ref={ref}>
    <header><div><span className="um-eyebrow">USER MANAGEMENT</span><h2 id="um-editor-title">{item ? 'Edit' : 'Create'} {role ? 'role' : 'user'}</h2></div><button type="button" aria-label="Close" onClick={onClose}>×</button></header>
    <form onSubmit={submit}><div className="um-fields"><p className="um-form-hint"><span className="um-required">*</span> จำเป็นต้องกรอก · ช่องที่ระบุ “ไม่บังคับ” เว้นว่างได้</p>
      {role ? <>{field('name', 'Role name')}{field('description', 'Description')}</> : <>{field('username', 'Username')}<div className="um-name-fields">{field('firstName', 'First name')}{field('lastName', 'Last name')}</div>{field('email', 'Email', 'email')}{field('password', item ? 'New password (เว้นว่างเพื่อใช้รหัสเดิม)' : 'Password', 'password')}<label>{fieldLabel('Role', true)}<select aria-label="Role" required disabled={busy} value={form.roleId} onChange={event => setForm({ ...form, roleId: event.target.value })}>{data.roles.map(value => <option key={value.id} value={value.id}>{value.name}</option>)}</select></label><label>{fieldLabel('Status', true)}<select aria-label="Status" required disabled={busy} value={form.status} onChange={event => setForm({ ...form, status: event.target.value })}><option>Active</option><option>Inactive</option></select></label></>}
    </div>{(error || serverError) && <p className="um-error" role="alert">{error || serverError}</p>}<footer><button type="button" disabled={busy} onClick={onClose}>Cancel</button><button disabled={busy} className="um-primary">{busy ? (item ? 'Saving…' : 'Creating…') : (item ? 'Save' : 'Create')} {role ? 'role' : 'user'}</button></footer></form>
  </section></div>;
}
