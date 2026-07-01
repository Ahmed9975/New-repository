import { useState } from 'react';

/**
 * AuthPage — Premium Login / Sign-up screen for Secretary AI
 */
export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' | 'signup'
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  function switchMode() {
    setMode(mode === 'login' ? 'signup' : 'login');
    setError('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setLoading(true);

    try {
      const baseUrl = localStorage.getItem('api_base_url') || 'http://127.0.0.1:8000';
      const endpoint = mode === 'login' ? '/api/v1/auth/login' : '/api/v1/auth/register';

      const body = mode === 'login'
        ? { email, password }
        : { first_name: firstName, last_name: lastName, email, password };

      const res = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const contentType = res.headers.get('content-type') || '';
      let data = {};
      try {
        data = contentType.includes('application/json') ? await res.json() : { error: await res.text() };
      } catch {
        data = { error: 'Unreadable server response.' };
      }

      if (!res.ok || !data.success) {
        setError(data.error || data.detail || 'Request failed. Please try again.');
        return;
      }

      // Save token and user
      localStorage.setItem('auth_token', data.token);
      localStorage.setItem('auth_user', JSON.stringify(data.user));
      onAuthSuccess(data);

    } catch (err) {
      if (err.message?.includes('fetch') || err.message?.includes('network') || err.message?.includes('Failed')) {
        setError('Cannot connect to the server. Please check the backend.');
      } else {
        setError(err.message || 'Something went wrong.');
      }
    } finally {
      setLoading(false);
    }
  }

  const isLogin = mode === 'login';

  return (
    <div className="auth-page">
      <div className="auth-ambient one" />
      <div className="auth-ambient two" />
      <div className="auth-ambient three" />

      <div className="auth-container">
        <div className="auth-brand">
          <div className="auth-logo">✦</div>
          <h1>Secretary AI</h1>
          <p>Your intelligent workspace assistant</p>
        </div>

        <div className="auth-card">
          <div className="auth-tabs">
            <button
              type="button"
              className={isLogin ? 'active' : ''}
              onClick={() => { setMode('login'); setError(''); }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={!isLogin ? 'active' : ''}
              onClick={() => { setMode('signup'); setError(''); }}
            >
              Create account
            </button>
          </div>

          {error && <div className="auth-error">{error}</div>}

          <form onSubmit={handleSubmit}>
            {!isLogin && (
              <div className="auth-row">
                <label className="auth-field">
                  <span>First name</span>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="Ahmed"
                    required
                    autoComplete="given-name"
                  />
                </label>
                <label className="auth-field">
                  <span>Last name</span>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Mohamed"
                    required
                    autoComplete="family-name"
                  />
                </label>
              </div>
            )}

            <label className="auth-field">
              <span>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                autoComplete="email"
              />
            </label>

            <label className="auth-field">
              <span>Password</span>
              <div className="auth-password-wrap">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  className="eye-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? '◡' : '◉'}
                </button>
              </div>
            </label>

            {!isLogin && (
              <label className="auth-field">
                <span>Confirm password</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </label>
            )}

            <button className="auth-submit" type="submit" disabled={loading}>
              {loading ? <span className="auth-spinner" /> : isLogin ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <p className="auth-switch">
            {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
            <button type="button" onClick={switchMode}>
              {isLogin ? 'Create one' : 'Sign in'}
            </button>
          </p>
        </div>

        <p className="auth-footer">Powered by RAG · LangGraph · OpenAI</p>
      </div>
    </div>
  );
}
