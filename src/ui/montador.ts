import type { CelulaPintada, GradePintada } from '../core/inferencia';

const $ = (id: string) => document.getElementById(id)!;
const classe = (c: CelulaPintada) => 'm-cel ' + (c === 'E' ? 'c-exec' : c === 'S' ? 'c-sobre' : c === 'W' ? 'c-espera' : 'm-vazia');
const vazia = (n: number): CelulaPintada[] => Array(n).fill(null);

/** Editor de Gantt: grade processo × u.t. pintada com E/W/S (clique ou arraste). */
export class Montador {
  private ids = ['A', 'B', 'C'];
  private cel = this.ids.map(() => vazia(20));
  private pincel: CelulaPintada = 'E';
  private pintando = false;
  private readonly el = $('montador');

  constructor() {
    const alvo = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('[data-c]');
    this.el.addEventListener('mousedown', (e) => {
      const c = alvo(e);
      if (c) (e.preventDefault(), (this.pintando = true), this.pintar(c));
    });
    this.el.addEventListener('mouseover', (e) => {
      const c = alvo(e);
      if (c && this.pintando) this.pintar(c);
    });
    window.addEventListener('mouseup', () => (this.pintando = false));
    this.el.addEventListener('input', (e) => {
      const inp = e.target as HTMLInputElement;
      if (inp.dataset.id) this.ids[Number(inp.dataset.id)] = inp.value;
    });
    this.el.addEventListener('click', (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-rm]')?.dataset.rm;
      if (i) (this.ids.splice(+i, 1), this.cel.splice(+i, 1), this.render());
    });

    // barra de ferramentas
    $('pinceis').addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-p]');
      if (!b) return;
      $('pinceis').querySelectorAll('button').forEach((x) => x.classList.toggle('ativo', x === b));
      this.pincel = (b.dataset.p || null) as CelulaPintada;
    });
    $('m-colunas').addEventListener('change', (e) => {
      const n = Math.max(1, Math.min(80, Math.floor(+(e.target as HTMLInputElement).value) || 1));
      this.cel = this.cel.map((l) => Array.from({ length: n }, (_, t) => l[t] ?? null));
      this.render();
    });
    $('m-add').addEventListener('click', () => {
      let k = 0;
      while (this.ids.includes(String.fromCharCode(65 + k))) k++;
      this.ids.push(k < 26 ? String.fromCharCode(65 + k) : `P${this.ids.length + 1}`);
      this.cel.push(vazia(this.colunas));
      this.render();
    });
    $('m-limpar').addEventListener('click', () => {
      this.cel = this.ids.map(() => vazia(this.colunas));
      this.render();
    });
    this.render();
  }

  private get colunas() {
    return this.cel[0]?.length ?? 20;
  }

  carregar(g: GradePintada) {
    this.ids = [...g.ids];
    this.cel = g.cel.map((l) => [...l]);
    this.render();
  }

  /** Grade atual sem as colunas finais vazias. */
  grade(): GradePintada {
    let fim = this.colunas;
    while (fim > 0 && this.cel.every((l) => l[fim - 1] === null)) fim--;
    return { ids: [...this.ids], cel: this.cel.map((l) => l.slice(0, fim)) };
  }

  private pintar(c: HTMLElement) {
    const [i, t] = c.dataset.c!.split(',').map(Number);
    this.cel[i][t] = this.pincel;
    c.className = classe(this.pincel);
    c.textContent = this.pincel ?? '';
  }

  private render() {
    const n = this.colunas;
    ($('m-colunas') as HTMLInputElement).value = String(n);
    // régua nas bordas: t no início do quadrado t; o último número marca o fim
    const regua = Array.from({ length: n }, (_, t) => `<span class="m-t"><b>${t}</b>${t === n - 1 ? `<b class="m-fim">${n}</b>` : ''}</span>`);
    const linhas = this.ids.map(
      (id, i) => `<div class="m-linha"><span class="m-id"><input data-id="${i}" value="${id}" /><button data-rm="${i}" title="remover">✕</button></span>
        ${this.cel[i].map((c, t) => `<span data-c="${i},${t}" class="${classe(c)}">${c ?? ''}</span>`).join('')}</div>`,
    );
    this.el.innerHTML = `<div class="m-grade" style="--cols:${n}"><div class="m-linha m-head"><span class="m-id">Proc.</span>${regua.join('')}</div>${linhas.join('')}</div>`;
  }
}
