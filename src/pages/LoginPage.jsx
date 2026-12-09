import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { login } from '../api/auth';
import { logger } from '../utils/logger';
import './LoginPage.css';
import { APP_CONFIG } from '../config/app';
import EnvironmentBadge from '../components/EnvironmentBadge';
import { SESSION_EXPIRED_MESSAGE } from '../utils/session';

function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!username || !password) {
      setError('กรุณากรอก Username และ Password');
      return;
    }

    setIsLoading(true);

    try {
      await login(username, password);
      logger.info('auth.login_succeeded');
      
      // เปลี่ยนหน้าไปที่ /orders
      navigate('/orders');

    } catch (err) {
      logger.error('auth.login_failed', err);
      setError(err.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* Left side — Illustration */}
      <div className="login-illustration">
        <div className="illustration-overlay" />
        <div className="illustration-content">
          <div className="illustration-icons">
            {/* Package icon */}
            <svg className="float-icon icon-1" viewBox="0 0 64 64" fill="none">
              <rect x="8" y="20" width="48" height="36" rx="4" stroke="white" strokeWidth="2.5" />
              <path d="M8 30h48" stroke="white" strokeWidth="2.5" />
              <path d="M26 20v36M38 20v36" stroke="white" strokeWidth="1.5" opacity="0.5" />
              <path d="M16 8l16-4 16 4v12H16V8z" stroke="white" strokeWidth="2.5" fill="rgba(255,255,255,0.1)" />
            </svg>
            {/* Truck icon */}
            <svg className="float-icon icon-2" viewBox="0 0 64 64" fill="none">
              <rect x="4" y="16" width="36" height="28" rx="3" stroke="white" strokeWidth="2.5" />
              <path d="M40 24h12l8 12v8H40V24z" stroke="white" strokeWidth="2.5" />
              <circle cx="16" cy="48" r="5" stroke="white" strokeWidth="2.5" />
              <circle cx="50" cy="48" r="5" stroke="white" strokeWidth="2.5" />
            </svg>
            {/* Clipboard / Document icon */}
            <svg className="float-icon icon-3" viewBox="0 0 64 64" fill="none">
              <rect x="12" y="8" width="40" height="48" rx="4" stroke="white" strokeWidth="2.5" />
              <path d="M24 4h16v8H24V4z" stroke="white" strokeWidth="2.5" fill="rgba(255,255,255,0.1)" />
              <line x1="22" y1="24" x2="42" y2="24" stroke="white" strokeWidth="2" />
              <line x1="22" y1="32" x2="38" y2="32" stroke="white" strokeWidth="2" />
              <line x1="22" y1="40" x2="34" y2="40" stroke="white" strokeWidth="2" />
            </svg>
          </div>
          <h2 className="illustration-title">{APP_CONFIG.NAME}</h2>
          <p className="illustration-subtitle">
            จัดการออเดอร์ · พิมพ์เอกสาร · จัดส่งพัสดุ
          </p>
        </div>
      </div>

      {/* Right side — Login Form */}
      <div className="login-form-side">
        <div className="login-form-wrapper">
          {/* Logo / Icon */}
          <div className="login-brand">
            <div className="login-brand-icon">
              <svg viewBox="0 0 48 48" fill="none">
                <rect x="6" y="14" width="36" height="28" rx="3" stroke="#3B82F6" strokeWidth="2.5" />
                <path d="M6 22h36" stroke="#3B82F6" strokeWidth="2.5" />
                <path d="M18 14v28" stroke="#3B82F6" strokeWidth="1.5" opacity="0.4" />
                <path d="M30 14v28" stroke="#3B82F6" strokeWidth="1.5" opacity="0.4" />
                <path d="M14 6l10-2 10 2v8H14V6z" stroke="#3B82F6" strokeWidth="2.5" fill="#EFF6FF" />
                <path d="M24 4v10" stroke="#3B82F6" strokeWidth="1.5" />
              </svg>
            </div>
            <h1 className="login-brand-title">{APP_CONFIG.NAME}</h1>
            <EnvironmentBadge />
            <p className="login-brand-subtitle">จัดการออเดอร์ · พิมพ์เอกสาร · จัดส่งพัสดุ</p>
          </div>

          {/* Form */}
          {location.state?.sessionExpired && !error && <p className="login-session-notice" role="status">{SESSION_EXPIRED_MESSAGE}</p>}
          <form className="login-form" onSubmit={handleSubmit}>
            {/* Username */}
            <div className="form-group">
              <label htmlFor="username">Username</label>
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="1.5">
                  <path d="M12 12c2.5 0 4.5-2 4.5-4.5S14.5 3 12 3 7.5 5 7.5 7.5 9.5 12 12 12z" />
                  <path d="M20 21c0-3.3-3.6-6-8-6s-8 2.7-8 6" />
                </svg>
                <input
                  id="username"
                  type="text"
                  placeholder="ชื่อผู้ใช้งาน"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isLoading}
                  autoComplete="username"
                />
              </div>
            </div>

            {/* Password */}
            <div className="form-group">
              <label htmlFor="password">Password</label>
              <div className="input-wrapper">
                <svg className="input-icon" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="1.5">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 018 0v4" />
                </svg>
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="รหัสผ่าน"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="toggle-password"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <svg viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="1.5">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="1.5">
                      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  )}
                </button>
              </div>
            </div>



            {/* Error message */}
            {error && (
              <div className="login-error">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            {/* Submit button */}
            <button
              type="submit"
              className={`login-btn ${isLoading ? 'loading' : ''}`}
              disabled={isLoading}
            >
              {isLoading ? (
                <span className="spinner" />
              ) : (
                'เข้าสู่ระบบ'
              )}
            </button>
          </form>

          {/* Footer */}
          <p className="login-footer">© 2026 {APP_CONFIG.NAME}</p>
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
