import { useEffect, useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';
import api from '../services/api';

const AI_PROVIDERS = [
  {
    id: 'groq',
    label: 'Groq',
    defaultModel: 'openai/gpt-oss-20b',
    suggestions: ['openai/gpt-oss-20b', 'qwen/qwen3-32b'],
    keyPlaceholder: 'gsk_...',
    requiresKey: true,
  },
  {
    id: 'openai',
    label: 'OpenAI (GPT)',
    defaultModel: 'gpt-4o-mini',
    suggestions: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
    keyPlaceholder: 'sk-proj-...',
    requiresKey: true,
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash',
    suggestions: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-pro'],
    keyPlaceholder: 'AIza...',
    requiresKey: true,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    defaultModel: 'openai/gpt-4o-mini',
    suggestions: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-haiku', 'google/gemini-2.5-flash'],
    keyPlaceholder: 'sk-or-v1-...',
    requiresKey: true,
  },
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    defaultModel: 'llama3.2',
    suggestions: ['llama3.2', 'qwen2.5', 'mistral'],
    keyPlaceholder: 'Sem chave necessária para Ollama local',
    requiresKey: false,
  },
];

const PROVIDER_BY_ID = Object.fromEntries(AI_PROVIDERS.map((p) => [p.id, p]));
const KNOWN_DEFAULT_MODELS = new Set(AI_PROVIDERS.map((p) => p.defaultModel));

const TIMEZONE_OPTIONS = [
  { id: 'America/Sao_Paulo', label: 'Brasília / São Paulo (UTC-3)' },
  { id: 'America/Fortaleza', label: 'Fortaleza / Nordeste (UTC-3)' },
  { id: 'America/Manaus', label: 'Manaus / Amazonas (UTC-4)' },
  { id: 'America/Rio_Branco', label: 'Rio Branco / Acre (UTC-5)' },
  { id: 'Europe/Lisbon', label: 'Lisboa (UTC+0/+1)' },
  { id: 'America/New_York', label: 'Nova York (UTC-5/-4)' },
  { id: 'UTC', label: 'UTC (Tempo Universal)' },
];

export default function SettingsView({ onSettingsSaved }) {
  const { setTheme } = useTheme();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const [aiProvider, setAiProvider] = useState('groq');
  const [aiModel, setAiModel] = useState('openai/gpt-oss-20b');
  const [aiStyle, setAiStyle] = useState('balanced');
  const [maskedKey, setMaskedKey] = useState(null);
  const [hasCustomKey, setHasCustomKey] = useState(false);
  const [newApiKey, setNewApiKey] = useState('');
  const [clearKeyRequested, setClearKeyRequested] = useState(false);

  const [dailyXpGoal, setDailyXpGoal] = useState(100);
  const [dailyTasksGoal, setDailyTasksGoal] = useState(3);
  const [pomodoroMinutes, setPomodoroMinutes] = useState(25);
  const [selectedTheme, setSelectedTheme] = useState('dark');
  const [timezone, setTimezone] = useState('America/Sao_Paulo');

  useEffect(() => {
    let active = true;
    api
      .get('/user/settings')
      .then((data) => {
        if (!active || !data) {
          return;
        }
        setAiProvider(data.ai_provider || 'groq');
        setAiModel(data.ai_model || 'openai/gpt-oss-20b');
        setAiStyle(data.ai_style || 'balanced');
        setMaskedKey(data.custom_api_key || null);
        setHasCustomKey(Boolean(data.has_custom_api_key));
        setDailyXpGoal(data.daily_xp_goal ?? 100);
        setDailyTasksGoal(data.daily_tasks_goal ?? 3);
        setPomodoroMinutes(data.pomodoro_minutes ?? 25);
        setSelectedTheme(data.theme || 'dark');
        setTimezone(data.timezone || 'America/Sao_Paulo');
      })
      .catch((err) => {
        if (active) {
          toast.error(err?.detail || 'Não foi possível carregar suas configurações.');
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

  const currentProviderSpec = PROVIDER_BY_ID[aiProvider] || AI_PROVIDERS[0];

  const handleProviderChange = (nextProvider) => {
    setAiProvider(nextProvider);
    setTestResult(null);
    const nextSpec = PROVIDER_BY_ID[nextProvider];
    if (nextSpec && (!aiModel.trim() || KNOWN_DEFAULT_MODELS.has(aiModel.trim()))) {
      setAiModel(nextSpec.defaultModel);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const payload = {
        ai_provider: aiProvider,
        ai_model: aiModel.trim() || currentProviderSpec.defaultModel,
      };
      if (newApiKey.trim()) {
        payload.custom_api_key = newApiKey.trim();
      }
      const res = await api.post('/ai/test-connection', payload);
      setTestResult({
        ok: true,
        message: `${res.detail} (${res.latency_ms} ms)`,
      });
      toast.success('Conexão com o provedor de IA validada!');
    } catch (err) {
      const message = err?.detail || 'Falha ao conectar com o provedor de IA selecionado.';
      setTestResult({
        ok: false,
        message,
      });
      toast.error(message);
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ai_provider: aiProvider,
        ai_model: aiModel.trim() || currentProviderSpec.defaultModel,
        ai_style: aiStyle,
        daily_xp_goal: Number(dailyXpGoal),
        daily_tasks_goal: Number(dailyTasksGoal),
        pomodoro_minutes: Number(pomodoroMinutes),
        theme: selectedTheme,
        timezone,
      };

      if (clearKeyRequested) {
        payload.custom_api_key = '';
      } else if (newApiKey.trim()) {
        payload.custom_api_key = newApiKey.trim();
      }

      const saved = await api.patch('/user/settings', payload);
      setMaskedKey(saved.custom_api_key || null);
      setHasCustomKey(Boolean(saved.has_custom_api_key));
      setNewApiKey('');
      setClearKeyRequested(false);
      setTheme(saved.theme);

      if (onSettingsSaved) {
        onSettingsSaved(saved);
      }
      toast.success('Configurações salvas com sucesso!');
    } catch (err) {
      toast.error(err?.detail || 'Não foi possível salvar as configurações.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-outline font-body-md">
        Carregando configurações do workspace...
      </div>
    );
  }

  return (
    <section className="max-w-3xl mx-auto flex flex-col gap-space-lg">
      <div>
        <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">
          Configurações do Workspace
        </h1>
        <p className="font-body-md text-body-md text-outline">
          Personalize seu provedor de IA (Groq, OpenAI/GPT, Google Gemini, OpenRouter ou Ollama),
          estilo de planejamento e metas diárias.
        </p>
      </div>

      <form onSubmit={handleSave} className="flex flex-col gap-space-lg">
        {/* Seção 1: Motor de IA */}
        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg flex flex-col gap-space-base">
          <div className="flex items-center gap-space-sm">
            <span className="material-symbols-outlined text-primary text-[22px]">auto_awesome</span>
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Motor de Inteligência Artificial (BYOK)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-base">
            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="settings-ai-provider"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Provedor de IA
              </label>
              <select
                id="settings-ai-provider"
                value={aiProvider}
                onChange={(e) => handleProviderChange(e.target.value)}
                className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                {AI_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="settings-ai-style"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Estilo de Desmembramento
              </label>
              <select
                id="settings-ai-style"
                value={aiStyle}
                onChange={(e) => setAiStyle(e.target.value)}
                className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="micro">Micro-passos (2–10m • Foco TDAH)</option>
                <option value="balanced">Equilibrado (3–5 passos)</option>
                <option value="technical">Técnico / Macro etapas</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-space-xs">
            <label
              htmlFor="settings-ai-model"
              className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
            >
              Modelo
            </label>
            <input
              id="settings-ai-model"
              type="text"
              required
              value={aiModel}
              onChange={(e) => setAiModel(e.target.value)}
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-code-sm text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
            <div className="flex items-center gap-space-xs flex-wrap">
              <span className="font-label-sm text-label-sm text-outline">Sugestões:</span>
              {currentProviderSpec.suggestions.map((modelId) => (
                <button
                  key={modelId}
                  type="button"
                  onClick={() => setAiModel(modelId)}
                  className={`px-space-xs py-0.5 rounded-lg font-code-sm text-code-sm transition-colors ${
                    aiModel === modelId
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  {modelId}
                </button>
              ))}
            </div>
          </div>

          {/* Chave de API Própria */}
          <div className="flex flex-col gap-space-xs">
            <div className="flex items-center justify-between gap-space-xs flex-wrap">
              <label
                htmlFor="settings-api-key"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Chave de API Própria (Opcional)
              </label>
              {hasCustomKey && maskedKey && !clearKeyRequested && (
                <div className="flex items-center gap-space-xs">
                  <span className="font-code-sm text-code-sm px-space-xs py-0.5 rounded bg-surface-container text-primary">
                    Salva: {maskedKey}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setClearKeyRequested(true);
                      setNewApiKey('');
                    }}
                    className="font-label-sm text-label-sm text-error hover:underline"
                  >
                    Remover chave
                  </button>
                </div>
              )}
              {clearKeyRequested && (
                <span className="font-label-sm text-label-sm text-error">
                  Chave será removida ao salvar
                </span>
              )}
            </div>

            <input
              id="settings-api-key"
              type="password"
              autoComplete="off"
              disabled={!currentProviderSpec.requiresKey}
              value={newApiKey}
              onChange={(e) => {
                setNewApiKey(e.target.value);
                setClearKeyRequested(false);
              }}
              placeholder={currentProviderSpec.keyPlaceholder}
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/50 disabled:opacity-50"
            />
          </div>

          {/* Botão Testar Conexão ao Vivo */}
          <div className="flex flex-col gap-space-sm pt-space-xs">
            <div className="flex items-center justify-between gap-space-sm flex-wrap">
              <span className="font-body-sm text-body-sm text-outline">
                Valide suas credenciais e modelo antes de desmembrar tarefas.
              </span>
              <button
                type="button"
                disabled={testing}
                onClick={handleTestConnection}
                className="flex items-center gap-space-xs px-space-md py-space-xs rounded-xl bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface font-label-md text-label-md transition-colors disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[18px]">wifi_tethering</span>
                <span>{testing ? 'Testando...' : 'Testar Conexão com IA'}</span>
              </button>
            </div>

            {testResult && (
              <div
                role={testResult.ok ? 'status' : 'alert'}
                data-testid="ai-connection-result"
                className={`rounded-xl px-space-md py-space-sm font-body-sm text-body-sm flex items-center gap-space-xs ${
                  testResult.ok
                    ? 'bg-primary-container/25 text-on-surface border border-primary/40'
                    : 'bg-error-container text-on-error-container border border-error/40'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {testResult.ok ? 'check_circle' : 'error'}
                </span>
                <span>{testResult.message}</span>
              </div>
            )}
          </div>
        </div>

        {/* Seção 2: Metas Diárias, Pomodoro & Aparência */}
        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg flex flex-col gap-space-base">
          <div className="flex items-center gap-space-sm">
            <span className="material-symbols-outlined text-secondary text-[22px]">tune</span>
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Metas Diárias, Pomodoro e Tema
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-base">
            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="settings-xp-goal"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Meta XP / Dia
              </label>
              <input
                id="settings-xp-goal"
                type="number"
                min="10"
                max="100000"
                required
                value={dailyXpGoal}
                onChange={(e) => setDailyXpGoal(e.target.value)}
                className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>

            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="settings-tasks-goal"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Meta Tarefas / Dia
              </label>
              <input
                id="settings-tasks-goal"
                type="number"
                min="1"
                max="1000"
                required
                value={dailyTasksGoal}
                onChange={(e) => setDailyTasksGoal(e.target.value)}
                className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>

            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="settings-pomodoro"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Pomodoro (min)
              </label>
              <input
                id="settings-pomodoro"
                type="number"
                min="1"
                max="180"
                required
                value={pomodoroMinutes}
                onChange={(e) => setPomodoroMinutes(e.target.value)}
                className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
              />
            </div>

            <div className="flex flex-col gap-space-xxs">
              <label
                htmlFor="settings-theme"
                className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
              >
                Tema Padrão
              </label>
              <select
                id="settings-theme"
                value={selectedTheme}
                onChange={(e) => {
                  setSelectedTheme(e.target.value);
                  setTheme(e.target.value);
                }}
                className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
              >
                <option value="dark">Escuro (Dark)</option>
                <option value="light">Claro (Light)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-space-xxs pt-space-xs">
            <label
              htmlFor="settings-timezone"
              className="font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant"
            >
              Fuso Horário (Ofensiva e Virada do Dia)
            </label>
            <select
              id="settings-timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="rounded-xl bg-surface-container-lowest border border-outline-variant/50 px-space-md py-space-sm font-body-md text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.id} value={tz.id}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-space-xs px-space-xl py-space-sm rounded-xl bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary font-label-md text-label-md transition-all shadow-md disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[18px]">save</span>
            <span>{saving ? 'Salvando...' : 'Salvar Configurações'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
