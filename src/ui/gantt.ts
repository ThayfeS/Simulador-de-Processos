import { cmpId } from '../core/escalonador';
import type { Resultado } from '../core/types';

/** E = execução, X = execução após o deadline, S = sobrecarga, W = espera, null = fora do sistema. */
export type Celula = 'E' | 'X' | 'S' | 'W' | null;

/** Matriz processo × u.t. a partir da simulação. */
export function matriz(res: Resultado) {
  const { processos } = res.entrada;
  const ids = processos.map((p) => p.id).sort(cmpId);
  const fim = Math.max(res.resumo.makespan, ...processos.map((p) => p.deadline).filter(Number.isFinite));
  const celulas = new Map<string, Celula[]>(
    res.tabela.map((l) => [l.id, Array.from({ length: fim }, (_, t) => (t >= l.chegada && t < l.termino ? 'W' : null))]),
  );
  for (const s of res.execucao.segmentos) {
    const c: Celula = s.tipo === 'exec' ? 'E' : s.tipo === 'estouro' ? 'X' : 'S';
    if (s.pid) for (let t = s.inicio; t < s.fim; t++) celulas.get(s.pid)![t] = c;
  }
  return { ids, fim, celulas };
}

/**
 * Gantt em grade SVG (1 quadrado = 1 u.t.). As cores vêm das variáveis CSS do tema,
 * gravadas explicitamente no SVG para o arquivo baixado manter o visual.
 * `ate` limita o desenho até o instante dado (animação).
 */
export function renderGantt(el: HTMLElement, res: Resultado, ate = Infinity): void {
  const css = getComputedStyle(document.documentElement);
  const cor = (v: string) => css.getPropertyValue(`--${v}`).trim();
  const estilo: Record<Exclude<Celula, null>, [string, string, string]> = {
    E: [cor('c-exec'), '#fff', 'execução'],
    X: [cor('c-estouro'), '#fff', 'execução após deadline'],
    S: [cor('c-sobre'), '#fff', 'sobrecarga'],
    W: [cor('c-espera'), cor('c-espera-t'), 'espera'],
  };

  const { ids, fim, celulas } = matriz(res);
  const [LABEL, HEAD] = [64, 26];
  const C = Math.max(22, Math.min(34, Math.floor((Math.max(el.clientWidth, 400) - LABEL - 16) / Math.max(fim, 1))));
  const ROW = C + 6;
  const W = LABEL + C * fim + 16;
  const H = HEAD + ids.length * ROW + 4;
  const x = (t: number) => LABEL + t * C;
  const txt = (X: number, Y: number, s: string | number, a = '') => `<text x="${X}" y="${Y}" ${a}>${s}</text>`;

  const o = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="ui-monospace, monospace" font-size="${Math.round(C * 0.42)}">`,
    `<rect width="${W}" height="${H}" fill="${cor('painel')}"/><rect width="${W}" height="${HEAD}" fill="${cor('cab-tab')}"/>`,
    txt(10, HEAD / 2 + 4, 'Proc.', `fill="${cor('texto')}" font-family="system-ui" font-size="12" font-weight="700"`),
  ];
  // régua: o número t fica na borda esquerda do quadrado t
  for (let t = 0; t <= fim; t++) {
    const atual = t === ate;
    o.push(`<line x1="${x(t)}" y1="${HEAD - 6}" x2="${x(t)}" y2="${HEAD}" stroke="${cor('input-borda')}"/>`);
    o.push(txt(x(t), HEAD / 2 + 2, t, `text-anchor="middle" font-size="11" fill="${cor(atual ? 'primario' : 'fraco')}" font-weight="${atual ? 700 : 500}"`));
  }

  ids.forEach((id, i) => {
    const y0 = HEAD + i * ROW;
    const yc = y0 + 3;
    if (i) o.push(`<line x1="0" y1="${y0}" x2="${W}" y2="${y0}" stroke="${cor('input-borda')}"/>`);
    o.push(txt(10, y0 + ROW / 2 + 4, id, `fill="${cor('texto')}" font-family="system-ui" font-size="13" font-weight="700"`));
    celulas.get(id)!.forEach((c, t) => {
      const [bg, fg, nome] = c && t < ate ? estilo[c] : [cor('input'), '', ''];
      o.push(`<rect x="${x(t) + 1}" y="${yc}" width="${C - 2}" height="${C}" rx="2" fill="${bg}" stroke="${cor('input-borda')}"/>`);
      if (nome) o.push(txt(x(t) + C / 2, yc + C * 0.65, `${c === 'X' ? 'E' : c}<title>${id} — ${nome} [${t}, ${t + 1})</title>`, `text-anchor="middle" fill="${fg}" font-weight="700"`));
    });
    const p = res.entrada.processos.find((q) => q.id === id)!;
    const linha = (t: number, v: string, extra = '') =>
      `<line x1="${x(t)}" y1="${y0 + 2}" x2="${x(t)}" y2="${y0 + ROW - 2}" stroke="${cor(v)}" stroke-width="3" ${extra}/>`;
    o.push(linha(p.chegada, 'c-chegada'));
    if (Number.isFinite(p.deadline)) o.push(linha(p.deadline, 'c-deadline', 'stroke-dasharray="4 3"'));
  });

  if (Number.isFinite(ate)) o.push(`<line x1="${x(ate)}" y1="${HEAD}" x2="${x(ate)}" y2="${H}" stroke="${cor('primario')}" stroke-width="2"/>`);
  el.innerHTML = o.join('') + '</svg>';
}

export function legendaHtml(usaDeadline: boolean): string {
  const chip = (cls: string, l: string, t: string) => `<span class="leg"><i class="cel ${cls}">${l}</i>${t}</span>`;
  const traco = (cls: string, t: string) => `<span class="leg"><i class="traco ${cls}"></i>${t}</span>`;
  return [
    chip('c-exec', 'E', 'Execução'),
    chip('c-espera', 'W', 'Espera (fila de prontos)'),
    chip('c-sobre', 'S', 'Sobrecarga de contexto'),
    usaDeadline && chip('c-estouro', 'E', 'Execução após deadline'),
    traco('l-chegada', 'Chegada'),
    usaDeadline && traco('l-deadline', 'Deadline'),
  ]
    .filter(Boolean)
    .join('');
}
