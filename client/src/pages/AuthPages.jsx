import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FormField } from '../components/FormField';
import { getErrorMessage, getFieldErrors } from '../utils/errors';
import { EMAIL_RX, validateRegistration } from '../utils/validation';

function AuthCard({ title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand brand-lg">
          <span className="brand-mark" aria-hidden="true">◉</span> OpsPulse
        </div>
        <h1>{title}</h1>
        <p className="muted">{subtitle}</p>
        {children}
        <p className="auth-footer">{footer}</p>
      </div>
    </div>
  );
}

function useAuthForm(initial, validate, submit) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (field) => (e) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  async function onSubmit(e) {
    e.preventDefault();
    const clientErrors = validate(values);
    setErrors(clientErrors);
    if (Object.keys(clientErrors).length) return;
    setSubmitting(true);
    setFormError('');
    try {
      await submit(values);
    } catch (err) {
      setErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err));
      setSubmitting(false);
    }
  }
  return { values, errors, formError, submitting, set, onSubmit };
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/';

  const f = useAuthForm(
    { email: '', password: '' },
    (v) => ({
      ...(!EMAIL_RX.test(v.email.trim()) && { email: 'Enter a valid email address' }),
      ...(!v.password && { password: 'Password is required' }),
    }),
    async (v) => {
      await login({ email: v.email.trim(), password: v.password });
      navigate(redirectTo, { replace: true });
    }
  );

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to track incidents across your services."
      footer={<>No account yet? <Link to="/register">Create one</Link></>}
    >
      <form onSubmit={f.onSubmit} noValidate className="form">
        {f.formError && <div className="error-banner" role="alert">{f.formError}</div>}
        <FormField id="login-email" label="Email" error={f.errors.email}>
          {(a) => <input {...a} type="email" autoComplete="email" value={f.values.email} onChange={f.set('email')} autoFocus />}
        </FormField>
        <FormField id="login-password" label="Password" error={f.errors.password}>
          {(a) => <input {...a} type="password" autoComplete="current-password" value={f.values.password} onChange={f.set('password')} />}
        </FormField>
        <button type="submit" className="btn btn-primary btn-block" disabled={f.submitting}>
          {f.submitting ? 'Logging in…' : 'Log in'}
        </button>
      </form>
      <div className="demo-hint">
        Demo account (after <code>npm run seed</code>): <code>demo@opspulse.dev</code> / <code>Demo1234</code>
      </div>
    </AuthCard>
  );
}


export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const f = useAuthForm({ name: '', email: '', password: '', confirm: '' }, validateRegistration, async (v) => {
    await register({ name: v.name.trim(), email: v.email.trim(), password: v.password });
    navigate('/', { replace: true });
  });

  return (
    <AuthCard
      title="Create your account"
      subtitle="Start tracking incidents in under a minute."
      footer={<>Already have an account? <Link to="/login">Log in</Link></>}
    >
      <form onSubmit={f.onSubmit} noValidate className="form">
        {f.formError && <div className="error-banner" role="alert">{f.formError}</div>}
        <FormField id="reg-name" label="Full name" error={f.errors.name}>
          {(a) => <input {...a} autoComplete="name" value={f.values.name} onChange={f.set('name')} autoFocus />}
        </FormField>
        <FormField id="reg-email" label="Email" error={f.errors.email}>
          {(a) => <input {...a} type="email" autoComplete="email" value={f.values.email} onChange={f.set('email')} />}
        </FormField>
        <FormField id="reg-password" label="Password" error={f.errors.password} hint="At least 8 characters, with a letter and a number.">
          {(a) => <input {...a} type="password" autoComplete="new-password" value={f.values.password} onChange={f.set('password')} />}
        </FormField>
        <FormField id="reg-confirm" label="Confirm password" error={f.errors.confirm}>
          {(a) => <input {...a} type="password" autoComplete="new-password" value={f.values.confirm} onChange={f.set('confirm')} />}
        </FormField>
        <button type="submit" className="btn btn-primary btn-block" disabled={f.submitting}>
          {f.submitting ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthCard>
  );
}
