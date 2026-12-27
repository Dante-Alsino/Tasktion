import { useEffect, useMemo, useState } from 'react';
import { useToast } from '../../contexts/ToastContext';
import api from '../../services/api';

const PROVIDER_LABELS = {
  groq: 'Groq',
  openai: 'OpenAI (GPT)',
  gemini: 'Google Gemini',
  openrouter: 'OpenRouter',
  ollama: 'Ollama (Local)',
};

function formatDatePtBr(isoString) {
  if (!isoString) {
    return '—';
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) {
    return '—';
  }
  return d.toLocaleDateString('pt-BR');
}

export default function AdminUsersModal({ currentUserId, onClose, onUsersChanged }) {
  const toast = useToast();

  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [resetTargetId, setResetTargetId] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get('/admin/users')
      .then((data) => {
        if (active) {
          setUsers(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err?.detail || 'Não foi possível carregar as contas cadastradas.');
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [toast]);

  const filteredUsers = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) {
      return users;
    }
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(needle) ||
        (u.email || '').toLowerCase().includes(needle) ||
        (u.ai_provider || '').toLowerCase().includes(needle)
    );
  }, [search, users]);

  const handleOpenReset = (userId) => {
    setDeleteTargetId(null);
    setResetTargetId(userId);
    setNewPassword('');
  };

  const handleConfirmResetPassword = async (e, targetUser) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.warning('A nova senha precisa ter pelo menos 8 caracteres.');
      return;
    }
    setResetting(true);
    try {
      const res = await api.post(`/admin/users/${targetUser.id}/reset-password`, {
        new_password: newPassword,
      });
      toast.success(res?.detail || `Senha de ${targetUser.email} redefinida!`);
      setResetTargetId(null);
      setNewPassword('');
    } catch (err) {
      toast.error(err?.detail || 'Não foi possível redefinir a senha.');
    } finally {
      setResetting(false);
    }
  };

  const handleConfirmDelete = async (targetUser) => {
    setDeleting(true);
    try {
      await api.delete(`/admin/users/${targetUser.id}`);
      setUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      setDeleteTargetId(null);
      toast.success(`Conta "${targetUser.email}" apagada com sucesso.`);
      if (onUsersChanged) {
        onUsersChanged();
      }
    } catch (err) {
      toast.error(err?.detail || 'Não foi possível apagar a conta.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-users-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-gutter-mobile bg-black/65 backdrop-blur-sm"
    >
      <div className="w-full max-w-3xl rounded-2xl bg-surface-container-low border border-outline-variant/40 p-space-lg sm:p-space-xl shadow-2xl max-h-[90vh] overflow-y-auto flex flex-col gap-space-base">
        <div className="flex items-start justify-between gap-space-sm">
          <div>
            <div className="flex items-center gap-space-xs">
              <div className="w-7 h-7 rounded-lg bg-primary-container text-on-primary-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[18px]">group</span>
              </div>
              <h2
                id="admin-users-modal-title"
                className="font-headline-md text-headline-md text-on-surface"
              >
                Contas Cadastradas ({users.length})
              </h2>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-1">
              Visualize nome, e-mail e provedor de IA de cada conta, redefina senhas ou exclua
              contas permanentemente. Chaves de API e senhas nunca são exibidas.
            </p>
          </div>

          <button
            type="button"
            aria-label="Fechar gestão de contas"
            onClick={onClose}
            className="p-1 rounded-lg text-outline hover:text-on-surface hover:bg-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <input
          type="search"
          aria-label="Filtrar contas por nome ou e-mail"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, e-mail ou provedor de IA..."
          className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-sm text-body-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/50"
        />

        {loading ? (
          <div className="py-10 text-center font-body-sm text-body-sm text-outline">
            Carregando contas cadastradas...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-10 text-center font-body-sm text-body-sm text-outline">
            Nenhuma conta encontrada para o filtro informado.
          </div>
        ) : (
          <div className="flex flex-col gap-space-sm">
            {filteredUsers.map((account) => {
              const isSelf = String(account.id) === String(currentUserId);
              const providerLabel = PROVIDER_LABELS[account.ai_provider] || account.ai_provider;
              const isResetOpen = resetTargetId === account.id;
              const isDeleteOpen = deleteTargetId === account.id;

              return (
                <div
                  key={account.id}
                  data-testid={`admin-user-row-${account.email}`}
                  className="rounded-xl bg-surface-container border border-outline-variant/35 p-space-md flex flex-col gap-space-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
                    <div className="min-w-0 flex flex-col gap-0.5">
                      <div className="flex items-center gap-space-xs flex-wrap">
                        <span className="font-headline-sm text-body-md text-on-surface font-semibold">
                          {account.name}
                        </span>
                        {account.is_admin && (
                          <span className="px-1.5 py-0.5 rounded bg-primary-container text-on-primary-container font-code-sm text-[11px]">
                            ADMIN
                          </span>
                        )}
                        {isSelf && (
                          <span className="px-1.5 py-0.5 rounded bg-surface-container-highest text-on-surface-variant font-label-sm text-[11px]">
                            Sua conta
                          </span>
                        )}
                      </div>

                      <span className="font-code-sm text-code-sm text-on-surface-variant break-all">
                        {account.email}
                      </span>

                      <div className="flex items-center gap-space-xs flex-wrap mt-1 font-label-sm text-label-sm text-outline">
                        <span className="inline-flex items-center gap-1 px-space-xs py-0.5 rounded bg-surface-container-lowest text-on-surface-variant">
                          <span className="material-symbols-outlined text-[14px] text-primary">
                            auto_awesome
                          </span>
                          <span>
                            {providerLabel} ({account.ai_model})
                          </span>
                        </span>
                        <span className="px-space-xs py-0.5 rounded bg-surface-container-lowest">
                          {account.has_custom_api_key ? 'Chave própria (BYOK)' : 'Chave do servidor'}
                        </span>
                        <span>
                          • {account.tasks_count} tarefa(s) • Nível {account.level} • Criada em{' '}
                          {formatDatePtBr(account.created_at)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-space-xs shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          isResetOpen ? setResetTargetId(null) : handleOpenReset(account.id)
                        }
                        className="inline-flex items-center gap-1 px-space-sm py-space-xs rounded-lg bg-surface-container-high hover:bg-surface-variant text-on-surface font-label-sm text-label-sm transition-colors"
                      >
                        <span className="material-symbols-outlined text-[16px]">lock_reset</span>
                        <span>Resetar Senha</span>
                      </button>

                      <button
                        type="button"
                        disabled={isSelf}
                        title={
                          isSelf
                            ? 'Você não pode apagar sua própria conta logada'
                            : `Apagar conta ${account.email}`
                        }
                        onClick={() => {
                          setResetTargetId(null);
                          setDeleteTargetId(isDeleteOpen ? null : account.id);
                        }}
                        className="inline-flex items-center gap-1 px-space-sm py-space-xs rounded-lg bg-error-container/70 hover:bg-error-container text-on-error-container font-label-sm text-label-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <span className="material-symbols-outlined text-[16px]">delete</span>
                        <span>Apagar</span>
                      </button>
                    </div>
                  </div>

                  {isResetOpen && (
                    <form
                      onSubmit={(e) => handleConfirmResetPassword(e, account)}
                      className="pt-space-sm border-t border-outline-variant/30 flex flex-col sm:flex-row sm:items-center gap-space-xs"
                    >
                      <input
                        type="password"
                        required
                        minLength={8}
                        autoComplete="new-password"
                        aria-label={`Nova senha para ${account.email}`}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Nova senha (mín. 8 caracteres)..."
                        className="flex-1 rounded-lg bg-surface-container-lowest border border-outline-variant/50 px-space-sm py-1.5 font-body-sm text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
                      />
                      <div className="flex items-center gap-space-xs">
                        <button
                          type="submit"
                          disabled={resetting || newPassword.length < 8}
                          className="px-space-md py-1.5 rounded-lg bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-sm text-label-sm transition-colors disabled:opacity-50"
                        >
                          {resetting ? 'Salvando...' : 'Salvar Nova Senha'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTargetId(null);
                            setNewPassword('');
                          }}
                          className="px-space-sm py-1.5 rounded-lg text-outline hover:text-on-surface font-label-sm text-label-sm"
                        >
                          Cancelar
                        </button>
                      </div>
                    </form>
                  )}

                  {isDeleteOpen && (
                    <div className="pt-space-sm border-t border-error/30 flex flex-col sm:flex-row sm:items-center justify-between gap-space-xs">
                      <span className="font-body-sm text-body-sm text-error">
                        Apagar permanentemente <strong>{account.email}</strong> e todas as suas
                        tarefas?
                      </span>
                      <div className="flex items-center gap-space-xs shrink-0">
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={() => handleConfirmDelete(account)}
                          className="px-space-md py-1.5 rounded-lg bg-error text-on-error font-label-sm text-label-sm hover:opacity-90 transition-opacity disabled:opacity-50"
                        >
                          {deleting ? 'Apagando...' : 'Confirmar Exclusão'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTargetId(null)}
                          className="px-space-sm py-1.5 rounded-lg text-outline hover:text-on-surface font-label-sm text-label-sm"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
