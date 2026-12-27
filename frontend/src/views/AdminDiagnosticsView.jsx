import { useCallback, useEffect, useState } from 'react';
import AdminUsersModal from '../components/admin/AdminUsersModal';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import api from '../services/api';

const SCOPE_OPTIONS = [
  { value: 'unit', label: 'Unitários (Rápido • Memória)' },
  { value: 'integration', label: 'Integração (PostgreSQL tasktion_test)' },
  { value: 'e2e', label: 'Jornada E2E Completa' },
  { value: 'all', label: 'Suíte Completa (Todos os Testes)' },
];

function StatusBadge({ status }) {
  if (status === 'passed') {
    return (
      <span className="inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full bg-primary-container/30 text-primary font-label-sm text-label-sm">
        <span className="material-symbols-outlined text-[15px]">check_circle</span>
        <span>Íntegro</span>
      </span>
    );
  }
  if (status === 'failed' || status === 'error') {
    return (
      <span className="inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full bg-error-container text-on-error-container font-label-sm text-label-sm">
        <span className="material-symbols-outlined text-[15px]">error</span>
        <span>Falhou</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-space-sm py-0.5 rounded-full bg-surface-container-highest text-outline font-label-sm text-label-sm">
      <span className="material-symbols-outlined text-[15px]">remove_circle</span>
      <span>Opcional / Pulado</span>
    </span>
  );
}

export default function AdminDiagnosticsView() {
  const { user } = useAuth();
  const toast = useToast();

  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [isUsersModalOpen, setIsUsersModalOpen] = useState(false);

  const [includeAiPing, setIncludeAiPing] = useState(false);
  const [runningSelfCheck, setRunningSelfCheck] = useState(false);
  const [selfCheckResult, setSelfCheckResult] = useState(null);

  const [selectedScope, setSelectedScope] = useState('unit');
  const [runningPytest, setRunningPytest] = useState(false);
  const [pytestResult, setPytestResult] = useState(null);
  const [onlyFailures, setOnlyFailures] = useState(false);
  const [showTerminalLog, setShowTerminalLog] = useState(false);

  const refreshOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const data = await api.get('/admin/diagnostics/overview');
      setOverview(data);
    } catch (err) {
      toast.error(err?.detail || 'Não foi possível carregar o panorama de diagnóstico.');
    } finally {
      setLoadingOverview(false);
    }
  }, [toast]);

  useEffect(() => {
    let active = true;
    api
      .get('/admin/diagnostics/overview')
      .then((data) => {
        if (active) {
          setOverview(data);
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err?.detail || 'Não foi possível carregar o panorama de diagnóstico.');
        }
      })
      .finally(() => {
        if (active) {
          setLoadingOverview(false);
        }
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const handleRunSelfCheck = async () => {
    setRunningSelfCheck(true);
    try {
      const res = await api.post('/admin/diagnostics/self-check', {
        include_ai_ping: includeAiPing,
      });
      setSelfCheckResult(res);
      if (res.status === 'passed') {
        toast.success(`Autodiagnóstico aprovado (${res.passed_checks}/${res.total_checks} verificações)!`);
      } else {
        toast.error(`Autodiagnóstico encontrou ${res.failed_checks} falha(s).`);
      }
      refreshOverview();
    } catch (err) {
      toast.error(err?.detail || 'Falha ao executar o autodiagnóstico.');
    } finally {
      setRunningSelfCheck(false);
    }
  };

  const handleRunPytest = async () => {
    setRunningPytest(true);
    try {
      const res = await api.post('/admin/diagnostics/run-tests', {
        scope: selectedScope,
      });
      setPytestResult(res);
      if (res.status === 'passed') {
        toast.success(`Suíte '${selectedScope}' aprovada: ${res.passed}/${res.total} testes passaram!`);
      } else if (res.status === 'unavailable') {
        toast.warning('Runner Pytest indisponível neste ambiente enxuto.');
      } else {
        toast.error(
          `Suíte '${selectedScope}' reportou ${res.failed} falha(s) e ${res.errors} erro(s).`
        );
        setShowTerminalLog(true);
      }
    } catch (err) {
      toast.error(err?.detail || 'Erro ao disparar a suíte Pytest.');
    } finally {
      setRunningPytest(false);
    }
  };

  const displayedTests = (pytestResult?.tests || []).filter((item) =>
    onlyFailures ? item.status === 'failed' || item.status === 'error' : true
  );

  return (
    <section className="max-w-5xl mx-auto flex flex-col gap-space-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
        <div>
          <div className="flex items-center gap-space-xs">
            <span className="px-space-xs py-0.5 rounded bg-primary-container text-on-primary-container font-code-sm text-code-sm">
              ADMIN
            </span>
            <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">
              Painel de Diagnóstico & Testes
            </h1>
          </div>
          <p className="font-body-md text-body-md text-outline mt-1">
            Inspecione a integridade do banco, migrações, segurança, gamificação e execute as suítes
            automatizadas sem afetar suas tarefas reais.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshOverview}
          disabled={loadingOverview}
          className="self-start sm:self-auto flex items-center gap-space-xs px-space-md py-space-xs rounded-xl bg-surface-container-high hover:bg-surface-variant text-on-surface font-label-md text-label-md transition-colors disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[18px]">refresh</span>
          <span>Atualizar Saúde</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-base">
        <div
          data-testid="diag-card-db"
          className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base"
        >
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
            Banco PostgreSQL
          </span>
          <p
            className={`font-headline-sm text-headline-sm mt-1 ${
              overview?.database_status === 'connected' ? 'text-primary' : 'text-error'
            }`}
          >
            {loadingOverview
              ? 'Verificando...'
              : overview?.database_status === 'connected'
                ? 'Conectado'
                : 'Indisponível'}
          </p>
          <p className="font-code-sm text-code-sm text-on-surface-variant mt-0.5">
            Latência: {overview ? `${overview.database_latency_ms} ms` : '—'}
          </p>
        </div>

        <div
          data-testid="diag-card-alembic"
          className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base"
        >
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
            Migrações Alembic
          </span>
          <p className="font-headline-sm text-headline-sm text-on-surface mt-1">
            Rev {overview?.alembic_current_rev || '—'} / Head {overview?.alembic_head_rev || '—'}
          </p>
          <p
            className={`font-code-sm text-code-sm mt-0.5 ${
              overview?.alembic_is_up_to_date ? 'text-primary' : 'text-secondary'
            }`}
          >
            {overview?.alembic_is_up_to_date ? 'Schema 100% em dia' : 'Verificar revisão'}
          </p>
        </div>

        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
            Ambiente & IA Padrão
          </span>
          <p className="font-headline-sm text-headline-sm text-on-surface mt-1 capitalize">
            {overview?.environment || '—'} • Py {overview?.python_version || '—'}
          </p>
          <p className="font-code-sm text-code-sm text-on-surface-variant mt-0.5 truncate">
            {overview ? `${overview.default_ai_provider} (${overview.default_ai_model})` : '—'}
          </p>
        </div>

        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base flex flex-col justify-between gap-space-xs">
          <div>
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
              Volume no Banco Real
            </span>
            <p className="font-headline-sm text-headline-sm text-on-surface mt-1">
              {overview ? `${overview.counts.tasks} tarefas` : '—'}
            </p>
            <p className="font-code-sm text-code-sm text-on-surface-variant mt-0.5">
              {overview
                ? `${overview.counts.subtasks} passos • ${overview.counts.users} conta(s)`
                : '—'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsUsersModalOpen(true)}
            className="self-start inline-flex items-center gap-1 px-space-sm py-1 rounded-lg bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface font-label-sm text-label-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">group</span>
            <span>Gerenciar Contas</span>
          </button>
        </div>
      </div>

      <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg flex flex-col gap-space-base">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-base">
          <div>
            <div className="flex items-center gap-space-xs">
              <span className="material-symbols-outlined text-primary text-[22px]">
                verified_user
              </span>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                1. Autodiagnóstico Integrado (Tempo Real)
              </h2>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Valida SQL, tabelas, Alembic, simetria de XP/Foco, Argon2id/JWT e contratos de IA em
              menos de 2 segundos (disponível em produção e mobile).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-space-sm shrink-0">
            <label className="inline-flex items-center gap-space-xs font-body-sm text-body-sm text-on-surface-variant cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAiPing}
                onChange={(e) => setIncludeAiPing(e.target.checked)}
                className="rounded accent-primary w-4 h-4"
              />
              <span>Testar conexão ao vivo com a IA</span>
            </label>

            <button
              type="button"
              onClick={handleRunSelfCheck}
              disabled={runningSelfCheck}
              className="flex items-center justify-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-all shadow-sm disabled:opacity-50"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  runningSelfCheck ? 'animate-spin' : ''
                }`}
              >
                {runningSelfCheck ? 'autorenew' : 'fact_check'}
              </span>
              <span>
                {runningSelfCheck ? 'Verificando...' : 'Rodar Autodiagnóstico Rápido'}
              </span>
            </button>
          </div>
        </div>

        {selfCheckResult && (
          <div
            data-testid="self-check-results"
            className="flex flex-col gap-space-sm pt-space-sm border-t border-outline-variant/30"
          >
            <div className="flex items-center justify-between flex-wrap gap-space-xs">
              <div className="flex items-center gap-space-sm">
                <StatusBadge status={selfCheckResult.status} />
                <span className="font-body-sm text-body-sm text-on-surface">
                  <strong>{selfCheckResult.passed_checks}</strong> aprovadas •{' '}
                  <strong>{selfCheckResult.failed_checks}</strong> falhas •{' '}
                  <strong>{selfCheckResult.skipped_checks}</strong> opcionais
                </span>
              </div>
              <span className="font-code-sm text-code-sm text-outline">
                Concluído em {selfCheckResult.duration_ms} ms
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
              {selfCheckResult.checks.map((item) => (
                <div
                  key={item.name}
                  className={`rounded-xl p-space-md border flex flex-col gap-1 ${
                    item.status === 'failed'
                      ? 'bg-error-container/30 border-error/50'
                      : 'bg-surface-container border-outline-variant/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-space-xs">
                    <span className="font-label-md text-body-sm text-on-surface font-medium">
                      {item.name}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                  <p className="font-body-sm text-body-sm text-outline">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg flex flex-col gap-space-base">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-base">
          <div>
            <div className="flex items-center gap-space-xs">
              <span className="material-symbols-outlined text-secondary text-[22px]">science</span>
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                2. Suíte Automatizada Completa (Pytest)
              </h2>
            </div>
            <p className="font-body-sm text-body-sm text-outline mt-0.5">
              Roda os testes unitários, de integração e E2E em banco separado (
              <code>tasktion_test</code>), preservando 100% dos seus dados reais.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-space-sm shrink-0">
            <select
              aria-label="Escopo da suíte Pytest"
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              disabled={runningPytest || overview?.pytest_available === false}
              className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-sm text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
            >
              {SCOPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleRunPytest}
              disabled={runningPytest || overview?.pytest_available === false}
              className="flex items-center justify-center gap-space-xs px-space-lg py-space-sm rounded-xl bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface font-label-md text-label-md transition-all shadow-sm disabled:opacity-50"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  runningPytest ? 'animate-spin' : ''
                }`}
              >
                {runningPytest ? 'autorenew' : 'play_arrow'}
              </span>
              <span>{runningPytest ? 'Executando Pytest...' : 'Executar Suíte Pytest'}</span>
            </button>
          </div>
        </div>

        {overview?.pytest_available === false && (
          <div className="rounded-xl bg-surface-container p-space-md border border-outline-variant/30 font-body-sm text-body-sm text-outline">
            Este servidor está rodando uma imagem enxuta de produção (sem pacotes de
            desenvolvimento <code>pytest</code>). Use o <strong>Autodiagnóstico Integrado</strong>{' '}
            acima para validar a saúde em produção.
          </div>
        )}

        {pytestResult && (
          <div
            data-testid="pytest-results"
            className="flex flex-col gap-space-base pt-space-sm border-t border-outline-variant/30"
          >
            <div className="flex items-center justify-between flex-wrap gap-space-sm">
              <div className="flex items-center gap-space-sm flex-wrap">
                <StatusBadge status={pytestResult.status} />
                <span className="font-body-sm text-body-sm text-on-surface">
                  Escopo <strong>{pytestResult.scope}</strong>: <strong>{pytestResult.passed}</strong>{' '}
                  passaram • <strong>{pytestResult.failed}</strong> falharam •{' '}
                  <strong>{pytestResult.errors}</strong> erros (total: {pytestResult.total})
                </span>
              </div>

              <div className="flex items-center gap-space-sm">
                <span className="font-code-sm text-code-sm text-outline">
                  {pytestResult.duration_seconds}s
                </span>
                {(pytestResult.failed > 0 || pytestResult.errors > 0) && (
                  <label className="inline-flex items-center gap-1 font-label-sm text-label-sm text-error cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyFailures}
                      onChange={(e) => setOnlyFailures(e.target.checked)}
                      className="accent-error"
                    />
                    <span>Apenas falhas</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => setShowTerminalLog((prev) => !prev)}
                  className="px-space-sm py-1 rounded-lg bg-surface-container hover:bg-surface-container-highest font-label-sm text-label-sm text-on-surface-variant"
                >
                  {showTerminalLog ? 'Ocultar Log' : 'Ver Log do Terminal'}
                </button>
              </div>
            </div>

            {displayedTests.length > 0 && (
              <div className="max-h-72 overflow-y-auto rounded-xl border border-outline-variant/30 divide-y divide-outline-variant/20 bg-surface-container-lowest">
                {displayedTests.map((tc) => (
                  <div
                    key={tc.nodeid}
                    className="px-space-md py-space-xs flex flex-col gap-0.5 hover:bg-surface-container/60"
                  >
                    <div className="flex items-center justify-between gap-space-sm">
                      <span className="font-code-sm text-code-sm text-on-surface break-all">
                        {tc.nodeid}
                      </span>
                      <div className="flex items-center gap-space-xs shrink-0">
                        <span className="font-code-sm text-code-sm text-outline">
                          {tc.duration_ms} ms
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-code-sm text-[11px] uppercase ${
                            tc.status === 'passed'
                              ? 'bg-primary-container/30 text-primary'
                              : tc.status === 'skipped'
                                ? 'bg-surface-container-high text-outline'
                                : 'bg-error-container text-on-error-container'
                          }`}
                        >
                          {tc.status}
                        </span>
                      </div>
                    </div>
                    {tc.message && (
                      <p className="font-code-sm text-code-sm text-error break-words mt-0.5">
                        {tc.message}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {showTerminalLog && pytestResult.output_tail && (
              <pre className="p-space-md rounded-xl bg-surface-container-lowest border border-outline-variant/40 font-code-sm text-code-sm text-on-surface-variant overflow-x-auto max-h-80 whitespace-pre-wrap">
                {pytestResult.output_tail}
              </pre>
            )}
          </div>
        )}
      </div>
      {isUsersModalOpen && (
        <AdminUsersModal
          currentUserId={user?.id}
          onClose={() => setIsUsersModalOpen(false)}
          onUsersChanged={refreshOverview}
        />
      )}
    </section>
  );
}
