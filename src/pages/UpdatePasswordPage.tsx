import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { requireSupabase } from '../lib/supabase/client';
import { getErrorMessage } from '../lib/supabase/repository';

const passwordSchema = z.object({ password: z.string().min(8, 'Минимум 8 символов') });

export function UpdatePasswordPage() {
  const navigate = useNavigate();
  const [errorMessage, setErrorMessage] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
  });

  return (
    <main className="setup-page">
      <form className="setup-card password-reset" onSubmit={handleSubmit(async ({ password }) => {
        setErrorMessage('');
        const { error } = await requireSupabase().auth.updateUser({ password });
        if (error) setErrorMessage(getErrorMessage(error));
        else navigate('/app/calendar', { replace: true });
      })}>
        <p className="eyebrow">Безопасность</p>
        <h1>Новый пароль</h1>
        <label className="field-label">Пароль
          <input {...register('password')} type="password" autoComplete="new-password" autoFocus />
          {errors.password && <span className="field-error">{errors.password.message}</span>}
        </label>
        {errorMessage && <div className="form-message error">{errorMessage}</div>}
        <button className="primary-button" disabled={isSubmitting}>{isSubmitting ? 'Сохраняем…' : 'Сохранить пароль'}</button>
      </form>
    </main>
  );
}
