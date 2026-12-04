import './style.css';
import { ALGORITMOS, simular, type Resultado, type Resumo } from './core';
import { CASO_BASE_ENUNCIADO } from './core/casos';
import { fmt } from './core/escalonador';
import { formatarQuanta, inferir, type Candidato } from './core/inferencia';
import { gerarGanttSvg, legendaHtml, matriz, renderGantt } from './ui/gantt';
import { Montador } from './ui/montador';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const n2 = (v: number) => v.toFixed(2);
const clone = <T>(o: T): T => structuredClone(o);

const VELOCIDADES = [0.25, 0.5, 1, 2, 4, 8]; // 1× = 1 u.t. por segundo
let entrada = clone(CASO_BASE_ENUNCIADO);
let ultimo: Resultado | null = null;
let tAtual = Infinity; // Infinity = gráfico completo
let timer: number | undefined;
let iVel = 2;
let candidatos: Candidato[] = [];
const montador = new Montador();

// ---------------- eventos ----------------
const on = (id: string, ev: string, f: (e: Event) => void) => $(id).addEventListener(ev, f);
const alvo = (e: Event, sel: string) => (e.target as HTMLElement).closest<HTMLElement>(sel);

on('tema', 'click', () => {
  const novo = tema() === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.dataset.tema = novo;
  try {
    localStorage.setItem('tema', novo);
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
  iconeTema();
  if (ultimo) mostrar(ultimo);
});

// entrada (atualização automática; o editor fica travado durante a reprodução)
let debounce: number | undefined;
for (const id of ['quantum', 'sobrecarga', 'procs']) on(id, 'input', () => (clearTimeout(debounce), (debounce = setTimeout(rodar, 200))));
on('alg', 'change', () => (lerEntrada(), carregarEntrada(), rodar()));
on('restaurar', 'click', () => ((entrada = clone(CASO_BASE_ENUNCIADO)), carregarEntrada(), rodar()));
on('add', 'click', () => {
  lerEntrada();
  entrada.processos.push({ id: `P${entrada.processos.length + 1}`, chegada: 0, execucao: 1, prioridade: 1, deadline: 10 });
  carregarEntrada();
  rodar();
});
on('procs', 'click', (e) => {
  const i = alvo(e, '[data-rm]')?.dataset.rm;
  if (i) (lerEntrada(), entrada.processos.splice(+i, 1), carregarEntrada(), rodar());
});
on('comparar', 'click', () => comparar(true));
on('exportar', 'click', () => {
  lerEntrada();
  const payload = {
    ...entrada,
    processos: entrada.processos.map((p) => {
      const item: Record<string, string | number> = { id: p.id, chegada: p.chegada, execucao: p.execucao };
      if (Number.isFinite(p.prioridade)) item.prioridade = p.prioridade;
      if (Number.isFinite(p.deadline)) item.deadline = p.deadline;
      return item;
    }),
  };
  baixar('entrada.json', JSON.stringify(payload, null, 2), 'application/json');
});
on('importar', 'click', () => $('arquivo').click());
on('arquivo', 'change', async (e) => {
  const inp = e.target as HTMLInputElement;
  try {
    const j = JSON.parse(await inp.files![0].text());
    entrada = {
      quantum: +(j.quantum ?? 2),
      sobrecarga_contexto: +(j.sobrecarga_contexto ?? 0),
      processos: (j.processos ?? []).map((p: Record<string, unknown>) => ({
        id: String(p.id),
        chegada: +(p.chegada as number),
        execucao: +(p.execucao as number),
        prioridade: p.prioridade === undefined || p.prioridade === null || p.prioridade === '' ? NaN : +(p.prioridade as number),
        deadline: p.deadline === undefined || p.deadline === null || p.deadline === '' ? Infinity : +(p.deadline as number),
      })),
    };
    carregarEntrada();
    rodar();
  } catch (err) {
    erro(`JSON inválido: ${(err as Error).message}`);
  }
  inp.value = '';
});

// player
on('play', 'click', () => (timer ? pausar() : reproduzir()));
on('stop', 'click', () => (pausar(), (tAtual = Infinity), ultimo && mostrar(ultimo)));
on('mais-lento', 'click', () => velocidade(-1));
on('mais-rapido', 'click', () => velocidade(1));
on('barra', 'click', (e) => {
  const t = alvo(e, '[data-t]')?.dataset.t;
  if (!t || !ultimo) return;
  const tocando = !!timer;
  pausar();
  tAtual = +t + 1;
  if (tocando) reproduzir();
  else mostrar(ultimo);
});
on('baixar-svg', 'click', () => {
  if (!ultimo) return;
  const ate = tAtual >= ultimo.resumo.makespan ? Infinity : tAtual;
  baixar(`gantt-${alg().id}.svg`, gerarGanttSvg($('gantt'), ultimo, ate, true), 'image/svg+xml');
});
window.addEventListener('resize', () => ultimo && mostrar(ultimo));

// montador
on('m-limpar', 'click', () => ($('inferencia').innerHTML = ''));
on('m-copiar', 'click', () => {
  if (!ultimo) return;
  const { ids, celulas } = matriz(ultimo);
  const fim = ultimo.resumo.makespan;
  montador.carregar({ ids, cel: ids.map((id) => celulas.get(id)!.slice(0, fim).map((c) => (c === 'X' ? 'E' : c))) });
});
on('m-inferir', 'click', descobrir);
on('inferencia', 'click', (e) => {
  const i = alvo(e, '[data-aplicar]')?.dataset.aplicar;
  if (!i) return;
  const c = candidatos[+i];
  entrada = clone(c.entrada);
  $<HTMLSelectElement>('alg').value = c.algoritmo.id;
  carregarEntrada();
  rodar();
  scrollTo({ top: 0, behavior: 'smooth' });
});

// ---------------- inicialização ----------------
$('alg').innerHTML = ALGORITMOS.map((a) => `<option value="${a.id}">${a.nome}</option>`).join('');
iconeTema();
carregarEntrada();
rodar();

// ---------------- simulação e exibição ----------------
function alg() {
  return ALGORITMOS.find((a) => a.id === $<HTMLSelectElement>('alg').value) ?? ALGORITMOS[0];
}

function rodar() {
  pausar();
  tAtual = Infinity;
  erro('');
  try {
    lerEntrada();
    ultimo = simular(alg(), entrada);
    mostrar(ultimo);
    if (!$('comparacao').hidden) comparar(false);
  } catch (e) {
    erro((e as Error).message);
  }
}

function mostrar(r: Resultado) {
  const fim = r.resumo.makespan;
  const ate = tAtual >= fim ? Infinity : tAtual;
  const atual = Math.min(ate, fim);
  $('titulo-res').textContent = `Gráfico de Gantt — ${r.algoritmo}`;
  renderGantt($('gantt'), r, ate);
  $('tabela').innerHTML = tabelaHtml(r, ate);
  $('resumo').innerHTML = resumoHtml(r);
  $('log').textContent = r.execucao.log.filter((l) => +l.slice(2, l.indexOf(':')) < ate).join('\n');
  $('barra').innerHTML = Array.from(
    { length: fim },
    (_, t) => `<span data-t="${t}" title="t = ${t}" class="${t < atual ? 'cheio' : ''} ${t === ate - 1 ? 'atual' : ''}"></span>`,
  ).join('');
  $('relogio').textContent = `t = ${atual} / ${fim}`;
}

function reproduzir() {
  const r = ultimo;
  if (!r) return;
  if (tAtual >= r.resumo.makespan) tAtual = 0;
  $('play').innerHTML = '<i class="ic ic-pause"></i><span>Pausar</span>';
  editorTravado(true);
  mostrar(r);
  timer = setInterval(() => {
    if (++tAtual >= r.resumo.makespan) (pausar(), (tAtual = Infinity));
    mostrar(r);
  }, 1000 / VELOCIDADES[iVel]);
}

function pausar() {
  clearInterval(timer);
  timer = undefined;
  $('play').innerHTML = '<i class="ic ic-play"></i><span>Reproduzir</span>';
  editorTravado(false);
}

function editorTravado(sim: boolean) {
  $<HTMLFieldSetElement>('editor').disabled = sim;
  $('dica-bloqueio').hidden = !sim;
}

function velocidade(delta: number) {
  iVel = Math.max(0, Math.min(VELOCIDADES.length - 1, iVel + delta));
  $('vel-label').textContent = `${VELOCIDADES[iVel]}×`;
  if (timer) (pausar(), reproduzir()); // mantém a posição
}

function comparar(rolar: boolean) {
  try {
    lerEntrada();
    const rs = ALGORITMOS.map((a) => simular(a, entrada));
    const cols: [keyof Resumo, string, (v: number) => string, boolean?][] = [
      ['turnaroundMedio', 'Turnaround médio', n2],
      ['esperaMedia', 'Espera média', n2],
      ['throughput', 'Throughput', (v) => v.toFixed(3), true],
      ['percOciosidade', '% ociosidade', (v) => `${n2(v)}%`],
      ['trocasContexto', 'Trocas de contexto', String],
      ['preempcoes', 'Preempções', String],
      ['deadlinesEstourados', 'Deadlines estourados', String],
      ['makespan', 'Makespan', fmt],
    ];
    const melhor = cols.map(([k, , , maior]) => (maior ? Math.max : Math.min)(...rs.map((r) => r.resumo[k])));
    const linhas = rs.map(
      (r) => `<tr><td><b>${r.algoritmo}</b></td>${cols.map(([k, , f], i) => `<td class="${r.resumo[k] === melhor[i] ? 'melhor' : ''}">${f(r.resumo[k])}</td>`).join('')}</tr>`,
    );
    const el = $('comparacao');
    el.hidden = false;
    el.innerHTML = `<h2>Comparação entre algoritmos <small>(verde = melhor valor)</small></h2>
      <div class="rolagem">${tabela(['Algoritmo', ...cols.map((c) => c[1])], linhas)}</div>`;
    if (rolar) el.scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    erro((e as Error).message);
  }
}

function descobrir() {
  const el = $('inferencia');
  try {
    const r = inferir(montador.grade());
    candidatos = r.candidatos;
    const maxQ = Math.max(...r.processos.map((p) => p.execucao));
    const linhas = r.candidatos.map((c, i) => {
      const { usaPrioridade, usaDeadline, usaQuantum, preemptivo, nome } = c.algoritmo;
      const ps = c.entrada.processos;
      const extra = [
        usaPrioridade && `prioridades: ${ps.map((p) => `${p.id}=${p.prioridade}`).join(', ')}`,
        usaDeadline &&
          (new Set(ps.map((p) => p.deadline)).size === 1
            ? 'deadlines: todos iguais'
            : `ordem de deadline: ${[...ps].sort((a, b) => a.deadline - b.deadline).map((p) => p.id).join(' < ')}`),
        c.outrasAtribuicoes && `+${c.outrasAtribuicoes} outra(s) atribuição(ões) possível(is)`,
      ].filter(Boolean);
      return `<tr><td><b>${nome}</b></td><td>${usaQuantum ? formatarQuanta(c.quanta, maxQ) : '—'}</td><td>${preemptivo ? r.sobrecarga : '—'}</td>
        <td class="esq">${extra.join('<br>') || '—'}</td>${r.exato ? '' : `<td>${c.diferencas}</td>`}<td><button data-aplicar="${i}">Aplicar</button></td></tr>`;
    });
    el.innerHTML = `${r.avisos.map((a) => `<p class="dica">⚠ ${a}</p>`).join('')}
      <div class="inf-grid">
        <div><h2>Processos deduzidos</h2>
          ${tabela(['id', 'chegada', 'execução'], r.processos.map((p) => `<tr><td><b>${p.id}</b></td><td>${p.chegada}</td><td>${p.execucao}</td></tr>`))}
          <p class="desc">Sobrecarga deduzida: <b>${r.sobrecarga}</b> u.t.</p></div>
        <div><h2>${r.exato ? `Algoritmos que geram este Gantt (${linhas.length})` : 'Nenhum algoritmo gera exatamente este Gantt — mais próximos'}</h2>
          <div class="rolagem">${tabela(['Algoritmo', 'Quantum', 'Sobrecarga', 'Parâmetros', ...(r.exato ? [] : ['Células diferentes']), ''], linhas)}</div></div>
      </div>`;
  } catch (e) {
    el.innerHTML = `<p class="erro">${(e as Error).message}</p>`;
  }
}

// ---------------- editor de entrada ----------------
function carregarEntrada() {
  const a = alg();
  $('alg-desc').textContent = a.descricao + (a.usaQuantum ? ' Usa quantum.' : '');
  $('legenda').innerHTML = legendaHtml();
  $<HTMLInputElement>('quantum').value = String(entrada.quantum);
  $<HTMLInputElement>('sobrecarga').value = String(entrada.sobrecarga_contexto);
  const campo = (k: string, v: number | string, cls = '') =>
    `<td class="${cls}"><input data-k="${k}" ${k === 'id' ? '' : `type="number" min="${k === 'execucao' || k === 'prioridade' ? 1 : 0}" step="1"`} value="${v}" /></td>`;
  $('procs').innerHTML = entrada.processos
    .map(
      (p, i) =>
        `<tr>${campo('id', p.id)}${campo('chegada', p.chegada)}${campo('execucao', p.execucao)}${campo('deadline', Number.isFinite(p.deadline) ? p.deadline : '', 'col-deadline')}${campo('prioridade', Number.isFinite(p.prioridade) ? p.prioridade : '', 'col-prio')}<td><button data-rm="${i}" title="remover">✕</button></td></tr>`,
    )
    .join('');
}

function lerEntrada() {
  const val = (tr: Element, k: string) => tr.querySelector<HTMLInputElement>(`[data-k="${k}"]`)!.value;
  entrada = {
    quantum: +$<HTMLInputElement>('quantum').value,
    sobrecarga_contexto: +$<HTMLInputElement>('sobrecarga').value,
    processos: [...$('procs').querySelectorAll('tr')].map((tr) => {
      const dlRaw = val(tr, 'deadline').trim();
      const prioRaw = val(tr, 'prioridade').trim();
      return {
        id: val(tr, 'id').trim(),
        chegada: +val(tr, 'chegada'),
        execucao: +val(tr, 'execucao'),
        prioridade: prioRaw === '' ? NaN : +prioRaw,
        deadline: dlRaw === '' ? Infinity : +dlRaw,
      };
    }),
  };
}

// ---------------- tabelas ----------------
function tabela(cab: string[], linhas: string[]) {
  return `<table class="res"><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${linhas.join('')}</tbody></table>`;
}

function tabelaHtml(r: Resultado, ate: number) {
  const cab = ['id', 'chegada', 'execução', 'deadline', 'prioridade', 'início(s)', 'término', 'espera', 'turnaround', 'deadline ok?'];
  const linhas = r.tabela.map((l) => {
    const fim = l.termino <= ate;
    const v = (x: number | string) => `<td>${fim ? x : '…'}</td>`;
    const temDl = Number.isFinite(l.deadline);
    const temPrio = Number.isFinite(l.prioridade);
    const ok = !temDl ? '—' : l.deadlineOk ? '<span class="ok">✔ sim</span>' : '<span class="bad">✘ estourou</span>';
    return `<tr><td><b>${l.id}</b></td><td>${l.chegada}</td><td>${l.execucao}</td><td>${temDl ? l.deadline : '—'}</td><td>${temPrio ? l.prioridade : '—'}</td>
      <td>${l.inicios.filter((t) => t < ate).join(', ') || '—'}</td>${v(l.termino)}${v(l.espera)}${v(l.turnaround)}${v(ok)}</tr>`;
  });
  return tabela(cab, linhas);
}

function resumoHtml({ resumo: s, tabela: t }: Resultado) {
  const card = (titulo: string, v: string, sub = '') => `<div class="card"><span>${titulo}</span><b>${v}</b><small>${sub}</small></div>`;
  return [
    card('Turnaround médio', n2(s.turnaroundMedio)),
    card('Espera média', n2(s.esperaMedia)),
    card('Throughput', s.throughput.toFixed(3), `${t.length} proc. / ${s.makespan} u.t.`),
    card('% CPU ociosa', `${n2(s.percOciosidade)}%`, `ociosa ${s.tempoOcioso} + sobrecarga ${s.tempoSobrecarga} u.t.`),
    card('Trocas de contexto', String(s.trocasContexto)),
    card('Preempções', String(s.preempcoes)),
    card('Deadlines estourados', `${s.deadlinesEstourados} / ${t.length}`),
  ].join('');
}

// ---------------- utilitários ----------------
function tema(): 'claro' | 'escuro' {
  return document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro';
}
function iconeTema() {
  $('tema').innerHTML = `<i class="ic ${tema() === 'escuro' ? 'ic-sun' : 'ic-moon'}"></i>`;
}
function erro(msg: string) {
  $('erro').textContent = msg;
}
function baixar(nome: string, conteudo: string, tipo: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  a.download = nome;
  a.click();
  URL.revokeObjectURL(a.href);
}
