// Ajustes: aparência, descansos, sons, notificações, dados.

import { html, toast, confirmDialog } from './dom.js';
import { requestNotifications, notificationsSupported, unlockAudio, sounds } from './feedback.js';
import { LIMITS } from '../core/parser.js';

export const nav = true;

function toggle(name, label, hint, checked, disabled = false) {
  return html`
    <label class="switch-row">
      <span class="switch-text"><span>${label}</span>${hint ? html`<span class="hint">${hint}</span>` : ''}</span>
      <input type="checkbox" role="switch" class="switch" data-change="toggle" name="${name}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
    </label>`;
}

function numberRow(name, label, value, max) {
  return html`
    <label class="num-row">
      <span>${label}</span>
      <span class="num-input"><input type="number" inputmode="numeric" min="0" max="${max}" name="${name}" value="${value}" data-change="number"><span aria-hidden="true">s</span></span>
    </label>`;
}

export function render(app) {
  const s = app.settings;
  const notifState = notificationsSupported() ? Notification.permission : 'unsupported';
  return html`
    <main class="screen settings">
      <h1 class="page-title">Ajustes</h1>

      <section class="panel" aria-labelledby="look-h">
        <h2 id="look-h" class="panel-title">Aparência</h2>
        <div class="segmented" role="radiogroup" aria-labelledby="look-h">
          ${[['dark', 'Escuro'], ['light', 'Claro'], ['system', 'Do sistema']].map(([k, l]) => html`<button role="radio" aria-checked="${String(s.theme === k)}" class="${s.theme === k ? 'on' : ''}" data-action="theme" data-value="${k}">${l}</button>`)}
        </div>
      </section>

      <section class="panel" aria-labelledby="rest-h">
        <h2 id="rest-h" class="panel-title">Descanso padrão</h2>
        <p class="hint">Usado quando o treino não diz quanto descansar. Cada bloco e exercício pode ter o seu na tela de revisão.</p>
        ${numberRow('restExercise', 'Entre exercícios', s.restExercise, LIMITS.restMax)}
        ${numberRow('restRound', 'Entre voltas e blocos', s.restRound, LIMITS.restMax)}
        ${numberRow('sideSwitch', 'Pausa para trocar de lado', s.sideSwitch, 60)}
      </section>

      <section class="panel" aria-labelledby="sound-h">
        <h2 id="sound-h" class="panel-title">Durante o treino</h2>
        ${toggle('sound', 'Sinal sonoro', 'Toque discreto ao fim de cada exercício e descanso.', s.sound)}
        ${toggle('countdownBeeps', 'Contagem 3, 2, 1', 'Sons nos 3 últimos segundos de cada exercício cronometrado (descansos ficam em silêncio).', s.countdownBeeps, !s.sound)}
        ${toggle('demos', 'Demonstração dos exercícios', 'Animação da execução correta, quando o exercício é reconhecido.', s.demos)}
        ${toggle('vibration', 'Vibrar', 'Em celulares que permitem vibração.', s.vibration)}
        ${toggle('keepAwake', 'Manter a tela ligada', 'Recomendado: evita que o Android pause o app com a tela apagada.', s.keepAwake)}
        <button class="btn btn-secondary btn-small" data-action="test-sound">Testar som</button>
      </section>

      <section class="panel" aria-labelledby="notif-h">
        <h2 id="notif-h" class="panel-title">Notificações</h2>
        ${notifState === 'unsupported' ? html`<p class="hint">Este navegador não oferece notificações para apps instalados.</p>` : html`
          ${toggle('notifications', 'Avisar quando uma etapa terminar', notifState === 'denied' ? 'Bloqueadas nas permissões do navegador. Libere nas configurações do site para usar.' : 'Mostra um aviso se o app estiver em segundo plano.', s.notifications && notifState === 'granted', notifState === 'denied')}
        `}
        <p class="hint">Com a tela bloqueada ou o app em segundo plano, o Android pode pausar o navegador, e os avisos podem atrasar ou não chegar. O cronômetro usa o horário real: ao voltar para o app, o tempo é recalculado na hora e o treino continua do ponto certo.</p>
      </section>

      <section class="panel" aria-labelledby="data-h">
        <h2 id="data-h" class="panel-title">Seus dados</h2>
        <p class="hint">Treinos e histórico ficam só neste aparelho. Nada é enviado para servidores. Faça um backup se for trocar de celular.</p>
        <div class="btn-row">
          <button class="btn btn-secondary" data-action="export">Exportar backup</button>
          <label class="btn btn-secondary file-btn">Importar backup<input type="file" accept="application/json,.json" data-change="import" class="visually-hidden"></label>
        </div>
        <button class="btn btn-danger-ghost" data-action="clear">Apagar todos os dados</button>
      </section>

      <p class="about">Volta funciona offline depois da primeira visita. Para instalar no Android, abra o menu do Chrome e toque em "Instalar app" ou "Adicionar à tela inicial".</p>
    </main>`;
}

export const actions = {
  theme(app, el) {
    app.saveSettings({ theme: el.dataset.value });
    app.render();
  },
  async toggle(app, el) {
    const name = el.name;
    let value = el.checked;
    if (name === 'notifications' && value) {
      const res = await requestNotifications();
      if (res !== 'granted') {
        value = false;
        toast(res === 'denied' ? 'Permissão negada. Você pode liberar nas configurações do site.' : 'Não foi possível ativar as notificações.', { duration: 4000 });
      }
    }
    app.saveSettings({ [name]: value });
    app.render();
  },
  number(app, el) {
    const max = Number(el.max);
    const n = Math.round(Number(el.value));
    if (!Number.isFinite(n) || n < 0 || n > max) {
      toast(`Use um valor entre 0 e ${max} segundos.`, { tone: 'error' });
      el.value = app.settings[el.name];
      return;
    }
    app.saveSettings({ [el.name]: n });
    toast('Ajuste salvo.');
  },
  'test-sound'(app) {
    unlockAudio();
    sounds.done();
  },
  export(app) {
    const data = JSON.stringify(app.storage.exportAll(), null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `volta-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  },
  async import(app, el) {
    const file = el.files?.[0];
    if (!file) return;
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error('Arquivo grande demais.');
      const data = JSON.parse(await file.text());
      const r = app.storage.importAll(data);
      app.workouts = app.storage.getWorkouts();
      app.refreshHistory();
      toast(`Importados ${r.workouts} treinos e ${r.history} registros.`);
    } catch (err) {
      toast(err.message?.startsWith('Arquivo') ? err.message : 'Não foi possível ler o arquivo de backup.', { tone: 'error', duration: 4000 });
    }
    el.value = '';
  },
  async clear(app) {
    const ok = await confirmDialog({ title: 'Apagar todos os dados?', body: 'Treinos salvos, histórico e ajustes serão removidos deste aparelho. Não dá para desfazer.', confirm: 'Apagar tudo', danger: true });
    if (!ok) return;
    app.discardSession();
    app.storage.clearAll();
    app.settings = app.storage.getSettings();
    app.workouts = [];
    app.history = [];
    app.draft = null;
    app.saveSettings({});
    app.render();
    toast('Dados apagados.');
  },
};
