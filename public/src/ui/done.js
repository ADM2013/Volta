// Tela de fim de treino.

import { html, icon } from './dom.js';
import { formatApprox } from '../core/text.js';

export const nav = false;

export function render(app) {
  const r = app.lastResult;
  return html`
    <main class="screen done">
      <div class="done-mark" aria-hidden="true">${icon('check', 64)}</div>
      <h1 class="done-title">${r.completedAll ? 'Treino concluído' : 'Treino encerrado'}</h1>
      <p class="lede">${r.title}</p>
      <dl class="done-stats">
        <div><dt>Tempo ativo</dt><dd>${formatApprox(r.activeMs / 1000)}</dd></div>
        <div><dt>Exercícios feitos</dt><dd>${r.workDone} de ${r.workSteps}</dd></div>
      </dl>
      ${r.exercises.length ? html`
        <section class="done-list" aria-labelledby="done-ex">
          <h2 id="done-ex" class="section-title">O que você fez</h2>
          <ul>
            ${r.exercises.map((e) => html`<li><span>${e.name}</span><span class="muted">${e.times > 1 ? `${e.times} vezes` : '1 vez'}</span></li>`)}
          </ul>
        </section>` : ''}
      <p class="muted done-note">${r.saved ? 'Registrado no seu histórico.' : 'Nenhum exercício foi concluído, então nada foi registrado.'}</p>
      <div class="done-actions">
        <button class="btn btn-primary btn-block btn-large" data-action="home">Voltar ao início</button>
        ${r.saved ? html`<a class="btn btn-ghost btn-block" href="#/history">Ver histórico</a>` : ''}
      </div>
    </main>`;
}

export const actions = {
  home(app) {
    app.go('home');
  },
};

