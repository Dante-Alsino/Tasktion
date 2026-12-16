import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';

export default function AuthView() {
  const { login, register } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();
  const toast = useToast();

  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);

    try {
      if (isRegister) {
        const createdUser = await register({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        toast.success(`Bem-vindo ao Tasktion, ${createdUser.name}!`);
      } else {
        const loggedUser = await login({
          email: email.trim(),
          password,
        });
        toast.success(`Olá novamente, ${loggedUser.name}!`);
      }
    } catch (err) {
      const detail = err?.detail || err?.message || 'Não foi possível autenticar.';
      setErrorMsg(detail);
      toast.error(detail);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-background text-on-surface flex flex-col justify-between px-gutter-mobile py-space-lg relative overflow-hidden">
      <div className="absolute -top-32 left-1/3 w-96 h-96 bg-primary-container/20 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-space-sm">
          <img src="/logo.svg" alt="Tasktion Logo" className="h-9 w-9 object-contain" />
          <span className="font-headline-md text-headline-md text-on-surface tracking-tight">
            Tasktion
          </span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Alternar tema"
          title="Alternar tema"
          className="p-space-sm rounded-full bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]">
            {isDarkMode ? 'light_mode' : 'dark_mode'}
          </span>
        </button>
      </div>

      <main className="w-full max-w-md mx-auto my-space-xl bg-surface-container-low border border-outline-variant/40 rounded-2xl p-space-xl shadow-lg">
        <div className="text-center mb-space-lg">
          <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface mb-space-xs">
            {isRegister ? 'Crie sua conta no Tasktion' : 'Acesse seu workspace'}
          </h1>
          <p className="font-body-md text-body-md text-outline">
            Desmembre metas complexas com IA e evolua com gamificação real.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-space-xs p-space-xs rounded-xl bg-surface-container mb-space-lg">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`py-space-xs rounded-lg font-label-md text-label-md transition-colors ${
              !isRegister
                ? 'bg-primary-container text-on-primary-container shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`py-space-xs rounded-lg font-label-md text-label-md transition-colors ${
              isRegister
                ? 'bg-primary-container text-on-primary-container shadow-sm'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Criar Conta
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-space-md rounded-xl bg-error-container text-on-error-container px-space-md py-space-sm font-body-sm text-body-sm flex items-center gap-space-xs"
          >
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-space-base">
          {isRegister && (
            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="auth-name"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Nome
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                placeholder="Ex.: Ada Lovelace"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>
          )}

          <div className="flex flex-col gap-space-xxs">
            <label
              htmlFor="auth-email"
              className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
            >
              E-mail
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              placeholder="voce@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <div className="flex flex-col gap-space-xxs">
            <label
              htmlFor="auth-password"
              className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
            >
              Senha
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={isRegister ? 8 : 1}
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              placeholder={isRegister ? 'Mínimo de 8 caracteres' : 'Sua senha'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-space-xs w-full flex items-center justify-center gap-space-xs rounded-xl bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary py-space-sm px-space-lg font-label-md text-label-md transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span>
              {submitting
                ? 'Autenticando...'
                : isRegister
                  ? 'Cadastrar e Entrar'
                  : 'Entrar no Workspace'}
            </span>
            <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
          </button>
        </form>
      </main>

      <footer className="text-center font-label-sm text-label-sm text-outline">
        Tasktion 2.0 • Produtividade guiada por IA
      </footer>
    </div>
  );
}
