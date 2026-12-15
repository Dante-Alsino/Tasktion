import { useEffect, useState } from 'react';
import { useToast } from '../contexts/ToastContext';
import api from '../services/api';

function formatShortDay(isoDate) {
  if (!isoDate) {
    return '';
  }
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) {
    return isoDate;
  }
  return `${parts[2]}/${parts[1]}`;
}

function getHeatmapCellClass(xp) {
  if (xp <= 0) {
    return 'bg-surface-container border-outline-variant/20';
  }
  if (xp < 30) {
    return 'bg-primary/25 border-primary/30';
  }
  if (xp < 80) {
    return 'bg-primary/50 border-primary/50';
  }
  if (xp < 150) {
    return 'bg-primary/75 border-primary/70';
  }
  return 'bg-primary border-primary';
}

export default function AnalyticsView() {
  const toast = useToast();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/user/analytics')
      .then((data) => {
        if (active) {
          setAnalytics(data);
        }
      })
      .catch((err) => {
        if (active) {
          toast.error(err?.detail || 'Não foi possível carregar seu histórico de progresso.');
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

  if (loading) {
    return (
      <div className="py-16 text-center text-outline font-body-md">
        Carregando métricas e conquistas...
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="py-16 text-center text-outline font-body-md">
        Não foi possível exibir seus dados analíticos agora.
      </div>
    );
  }

  const stats = analytics.user_stats;
  const last7 = analytics.last_7_days || [];
  const last30 = analytics.last_30_days || [];
  const badges = analytics.badges || [];
  const unlockedCount = badges.filter((b) => b.unlocked).length;
  const max7Xp = Math.max(analytics.daily_xp_goal || 100, ...last7.map((d) => d.xp_earned), 10);

  return (
    <section className="flex flex-col gap-space-lg">
      <div>
        <h1 className="font-headline-lg-mobile text-headline-lg-mobile text-on-surface">
          Progresso & XP
        </h1>
        <p className="font-body-md text-body-md text-outline">
          Acompanhe sua evolução diária, ofensivas, sessões de foco e conquistas desbloqueadas.
        </p>
      </div>

      {/* Cards KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-space-base">
        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
            Nível & XP Total
          </span>
          <p className="font-headline-md text-headline-md text-primary mt-1">
            Nível {stats.level}
          </p>
          <p className="font-code-sm text-code-sm text-on-surface-variant mt-0.5">
            {stats.total_xp} XP acumulados
          </p>
        </div>

        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
            Ofensiva Atual
          </span>
          <p className="font-headline-md text-headline-md text-secondary mt-1">
            {stats.streak} dias
          </p>
          <p className="font-code-sm text-code-sm text-on-surface-variant mt-0.5">
            Recorde: {stats.record_streak} dias
          </p>
        </div>

        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
            Sessões de Foco
          </span>
          <p className="font-headline-md text-headline-md text-on-surface mt-1">
            {analytics.total_focus_sessions}
          </p>
          <p className="font-code-sm text-code-sm text-on-surface-variant mt-0.5">
            {stats.focus_sessions_today} hoje
          </p>
        </div>

        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-base">
          <span className="font-label-sm text-label-sm uppercase tracking-wider text-outline">
            Entregas Totais
          </span>
          <p className="font-headline-md text-headline-md text-on-surface mt-1">
            {analytics.total_subtasks_completed} passos
          </p>
          <p className="font-code-sm text-code-sm text-on-surface-variant mt-0.5">
            {analytics.total_tasks_completed} tarefas concluídas
          </p>
        </div>
      </div>

      {/* Progresso das Metas Diárias */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-space-base">
        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg">
          <div className="flex items-center justify-between mb-space-xs">
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Meta Diária de XP
            </span>
            <span className="font-code-sm text-code-sm text-primary">
              {stats.today_xp} / {analytics.daily_xp_goal} XP (
              {analytics.daily_xp_progress_percent}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden">
            <div
              className="h-full bg-primary rounded-full transition-all duration-500"
              style={{ width: `${analytics.daily_xp_progress_percent}%` }}
            />
          </div>
        </div>

        <div className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg">
          <div className="flex items-center justify-between mb-space-xs">
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Meta Diária de Tarefas
            </span>
            <span className="font-code-sm text-code-sm text-secondary">
              {stats.today_tasks} / {analytics.daily_tasks_goal} tarefas (
              {analytics.daily_tasks_progress_percent}%)
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden">
            <div
              className="h-full bg-secondary rounded-full transition-all duration-500"
              style={{ width: `${analytics.daily_tasks_progress_percent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Gráfico de 7 dias + Heatmap de 30 dias */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-space-lg">
        {/* Gráfico de Barras — Últimos 7 Dias */}
        <div
          data-testid="chart-7-days"
          className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-space-lg">
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              XP nos Últimos 7 Dias
            </h2>
            <span className="font-label-sm text-label-sm text-outline">
              Meta: {analytics.daily_xp_goal} XP/dia
            </span>
          </div>

          <div className="grid grid-cols-7 gap-space-sm items-end h-44 pt-space-md">
            {last7.map((day) => {
              const heightPct =
                day.xp_earned > 0 ? Math.max(8, Math.round((day.xp_earned / max7Xp) * 100)) : 4;
              return (
                <div
                  key={day.activity_date}
                  className="flex flex-col items-center justify-end h-full gap-1"
                >
                  <span className="font-code-sm text-code-sm text-on-surface-variant">
                    {day.xp_earned > 0 ? `${day.xp_earned}` : '0'}
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      title={`${day.activity_date}: ${day.xp_earned} XP`}
                      className={`w-full max-w-[36px] rounded-t-lg transition-all duration-500 ${
                        day.xp_earned >= analytics.daily_xp_goal
                          ? 'bg-primary'
                          : day.xp_earned > 0
                            ? 'bg-primary/60'
                            : 'bg-surface-container-highest'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className="font-label-sm text-label-sm text-outline">
                    {formatShortDay(day.activity_date)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Heatmap de Consistência — Últimos 30 Dias */}
        <div
          data-testid="heatmap-30-days"
          className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg flex flex-col justify-between"
        >
          <div className="flex items-center justify-between mb-space-md">
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Heatmap de Atividade (30 dias)
            </h2>
            <div className="flex items-center gap-1 font-label-sm text-label-sm text-outline">
              <span>Menos</span>
              <span className="w-3 h-3 rounded bg-surface-container border border-outline-variant/30" />
              <span className="w-3 h-3 rounded bg-primary/30" />
              <span className="w-3 h-3 rounded bg-primary/65" />
              <span className="w-3 h-3 rounded bg-primary" />
              <span>Mais</span>
            </div>
          </div>

          <div className="grid grid-cols-6 sm:grid-cols-10 gap-2 my-auto">
            {last30.map((day) => (
              <div
                key={day.activity_date}
                data-testid="heatmap-cell"
                title={`${day.activity_date}: ${day.xp_earned} XP • ${day.subtasks_completed} passo(s) • ${day.focus_sessions} foco(s)`}
                aria-label={`${day.activity_date}: ${day.xp_earned} XP`}
                className={`aspect-square rounded-lg border flex items-center justify-center font-code-sm text-[10px] transition-transform hover:scale-105 ${getHeatmapCellClass(
                  day.xp_earned
                )}`}
              >
                <span className={day.xp_earned >= 80 ? 'text-on-primary' : 'text-outline'}>
                  {String(day.activity_date).slice(-2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Galeria Completa de Conquistas (Badges) */}
      <div
        data-testid="badges-gallery"
        className="bg-surface-container-low border border-outline-variant/30 rounded-2xl p-space-lg"
      >
        <div className="flex items-center justify-between mb-space-md">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">
            Galeria de Conquistas
          </h2>
          <span className="px-space-sm py-space-xxs rounded-full bg-primary-container/25 text-primary font-code-sm text-code-sm">
            {unlockedCount} / {badges.length} desbloqueadas
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-space-base">
          {badges.map((badge) => (
            <div
              key={badge.code}
              data-testid={`badge-${badge.code}`}
              data-unlocked={badge.unlocked ? 'true' : 'false'}
              className={`rounded-2xl p-space-base border flex flex-col gap-space-xs transition-all ${
                badge.unlocked
                  ? 'bg-surface-container border-primary/40 shadow-sm'
                  : 'bg-surface-container-lowest/60 border-outline-variant/30 opacity-60'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    badge.unlocked
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-surface-container-high text-outline'
                  }`}
                >
                  <span className="material-symbols-outlined text-[22px]">
                    {badge.unlocked ? badge.icon : 'lock'}
                  </span>
                </div>
                <span
                  className={`font-label-sm text-label-sm px-space-xs py-0.5 rounded ${
                    badge.unlocked
                      ? 'bg-primary-container/25 text-primary'
                      : 'bg-surface-container-highest text-outline'
                  }`}
                >
                  {badge.unlocked ? 'Desbloqueada' : 'Bloqueada'}
                </span>
              </div>
              <h3 className="font-headline-sm text-body-md text-on-surface mt-1">
                {badge.title}
              </h3>
              <p className="font-body-sm text-body-sm text-outline">{badge.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
