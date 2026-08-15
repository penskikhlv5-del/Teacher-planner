import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, CalendarDays, Check, Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from '../features/auth/AuthProvider';
import { getErrorMessage } from '../lib/supabase/repository';
import { requireSupabase } from '../lib/supabase/client';

const schema = z.object({
  displayName: z.string().trim().max(80),
  email: z.email('Введите корректный email'),
  password: z.string().min(8, 'Минимум 8 символов'),
});

type AuthValues = z.infer<typeof schema>;

export function AuthPage() {
  const { session } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AuthValues>({ resolver: zodResolver(schema), defaultValues: { displayName: '', email: '', password: '' } });

  if (session) {
    const destination = (location.state as { from?: string } | null)?.from ?? '/app/calendar';
    return <Navigate to={destination} replace />;
  }

  const onSubmit = handleSubmit(async (values) => {
    setMessage('');
    setErrorMessage('');
    try {
      const client = requireSupabase();
      if (mode === 'login') {
        const { error } = await client.auth.signInWithPassword({ email: values.email, password: values.password });
        if (error) throw error;
      } else {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const { data, error } = await client.auth.signUp({
          email: values.email,
          password: values.password,
          options: { data: { display_name: values.displayName.trim(), timezone } },
        });
        if (error) throw error;
        if (!data.session) setMessage('Проверьте почту и подтвердите регистрацию.');
      }
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  });

  async function resetPassword() {
    const emailInput = document.querySelector<HTMLInputElement>('input[name="email"]');
    const email = emailInput?.value.trim();
    if (!email || !z.email().safeParse(email).success) {
      setErrorMessage('Сначала укажите корректный email.');
      return;
    }
    setErrorMessage('');
    const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) setErrorMessage(getErrorMessage(error));
    else setMessage('Ссылка для восстановления отправлена на почту.');
  }

  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-brand"><div className="brand-mark"><span /></div><strong>Teacher Planner</strong></div>
        <div className="auth-copy">
          <p className="eyebrow">Расписание без суеты</p>
          <h1>Все уроки —<br />в одном спокойном ритме.</h1>
          <p>Планируйте серии занятий, отмечайте переносы и держите домашние задания рядом с уроком.</p>
          <ul>
            <li><Check size={17} /> Месяц целиком на одном экране</li>
            <li><Check size={17} /> Точное время для учеников в разных городах</li>
            <li><Check size={17} /> Серии, исключения, оплаты и задания</li>
          </ul>
        </div>
        <div className="auth-mini-calendar" aria-hidden="true">
          <CalendarDays size={20} />
          <div><strong>Сегодня, 3 урока</strong><small>Следующий в 17:00</small></div>
          <span>Готово</span>
        </div>
      </section>
      <section className="auth-form-wrap">
        <form className="auth-form" onSubmit={onSubmit}>
          <p className="eyebrow">Добро пожаловать</p>
          <h2>{mode === 'login' ? 'Войти в календарь' : 'Создать аккаунт'}</h2>
          <p className="muted">Ваше расписание хранится в защищённой облачной базе.</p>
          <div className="auth-tabs" role="tablist" aria-label="Режим авторизации">
            <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Вход</button>
            <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>Регистрация</button>
          </div>
          {mode === 'register' && (
            <label className="field-label">Имя
              <input {...register('displayName')} autoComplete="name" placeholder="Как к вам обращаться" />
              {errors.displayName && <span className="field-error">{errors.displayName.message}</span>}
            </label>
          )}
          <label className="field-label">Email
            <input {...register('email')} type="email" autoComplete="email" placeholder="name@example.com" />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
          </label>
          <label className="field-label">Пароль
            <span className="password-field">
              <input {...register('password')} type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="Не менее 8 символов" />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </span>
            {errors.password && <span className="field-error">{errors.password.message}</span>}
          </label>
          {mode === 'login' && <button type="button" className="link-button align-right" onClick={() => void resetPassword()}>Забыли пароль?</button>}
          {errorMessage && <div className="form-message error" role="alert">{errorMessage}</div>}
          {message && <div className="form-message success" role="status">{message}</div>}
          <button className="primary-button auth-submit" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}
            {!isSubmitting && <ArrowRight size={18} />}
          </button>
        </form>
      </section>
    </main>
  );
}
