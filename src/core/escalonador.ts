import type { Entrada, Execucao, Processo, Segmento } from './types';

export const fmt = (n: number): string => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Comparação natural de ids ("P2" < "P10"). */
export const cmpId = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Desempate geral: menor chegada, depois id. */
export const desempate = (a: Processo, b: Processo) => a.chegada - b.chegada || cmpId(a.id, b.id);

/** Índice do menor elemento segundo `cmp`; em empate vence o mais à frente da fila. */
export const menorPor =
  (cmp: (a: Processo, b: Processo) => number) =>
  (fila: Processo[]): number =>
    fila.reduce((m, p, i) => (cmp(p, fila[m]) < 0 ? i : m), 0);

export interface Contexto {
  restante: Map<string, number>;
  log: (msg: string) => void;
}

export interface Politica {
  /** Infinity ⇒ não preemptivo (roda até terminar) */
  quantum: number;
  /** índice, na fila de prontos, do próximo a executar */
  escolher(fila: Processo[], ctx: Contexto): number;
  aoChegar?(p: Processo, ctx: Contexto): void;
  aoExecutar?(p: Processo, dt: number): void;
}

/**
 * Motor único de escalonamento (eventos discretos, CPU single-core).
 *  - Fila de prontos recebe processos na ordem de chegada (empate: id).
 *  - O escolhido roda por min(quantum, restante).
 *  - Fim de quantum sem terminar ⇒ sobrecarga de contexto (mesmo se ele estiver sozinho)
 *    e volta ao fim da fila, depois de quem chegou durante o quantum e a sobrecarga.
 *  - Ninguém pronto ⇒ CPU ociosa até a próxima chegada.
 *  - Execução após o deadline vira segmento 'estouro' (cinza no Gantt).
 */
export function escalonar(entrada: Entrada, pol: Politica): Execucao {
  const sc = entrada.sobrecarga_contexto;
  const chegadas = [...entrada.processos].sort(desempate);
  const fila: Processo[] = [];
  const segmentos: Segmento[] = [];
  const log: string[] = [];
  let t = 0;
  let preempcoes = 0;
  const ctx: Contexto = {
    restante: new Map(entrada.processos.map((p) => [p.id, p.execucao])),
    log: (m) => log.push(`t=${fmt(t)}: ${m}`),
  };

  const seg = (fim: number, tipo: Segmento['tipo'], pid?: string) => {
    const ult = segmentos[segmentos.length - 1];
    if (ult && ult.tipo === tipo && ult.pid === pid && ult.fim === t && tipo !== 'sobrecarga') ult.fim = fim;
    else segmentos.push({ inicio: t, fim, tipo, pid });
    t = fim;
  };
  const admitir = () => {
    while (chegadas.length && chegadas[0].chegada <= t) {
      const p = chegadas.shift()!;
      fila.push(p);
      pol.aoChegar?.(p, ctx);
    }
  };

  while (chegadas.length || fila.length) {
    admitir();
    if (!fila.length) {
      ctx.log(`CPU ociosa até t=${chegadas[0].chegada}`);
      seg(chegadas[0].chegada, 'ocioso');
      continue;
    }
    const [p] = fila.splice(pol.escolher(fila, ctx), 1);
    const r = ctx.restante.get(p.id)!;
    const dt = Math.min(pol.quantum, r);
    const fim = t + dt;
    ctx.log(`${p.id} executa até t=${fmt(fim)}`);
    if (t < p.deadline) seg(Math.min(fim, p.deadline), 'exec', p.id);
    if (fim > p.deadline) seg(fim, 'estouro', p.id);
    ctx.restante.set(p.id, r - dt);
    pol.aoExecutar?.(p, dt);

    admitir();
    if (r - dt > 0) {
      if (sc > 0) {
        ctx.log(`troca de contexto (sai ${p.id}) até t=${fmt(t + sc)}`);
        seg(t + sc, 'sobrecarga', p.id);
      }
      preempcoes++;
      admitir();
      fila.push(p);
    }
  }
  return { segmentos, preempcoes, log };
}
