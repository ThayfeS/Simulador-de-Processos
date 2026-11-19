import { desempate, escalonar, fmt, menorPor, type Politica } from './escalonador';
import type { Algoritmo, Entrada } from './types';

type Def = Omit<Algoritmo, 'simular' | 'usaQuantum' | 'usaDeadline' | 'usaPrioridade'> &
  Partial<Pick<Algoritmo, 'usaDeadline' | 'usaPrioridade'>> & { politica: (e: Entrada) => Politica };

/** Preemptivo ⇔ usa quantum; não preemptivo roda com quantum = ∞. */
const def = ({ politica, ...a }: Def): Algoritmo => ({
  usaDeadline: false,
  usaPrioridade: false,
  ...a,
  usaQuantum: a.preemptivo,
  simular: (e) => escalonar(e, politica(e)),
});

/** Peso do CFS: w(prioridade) = 1.25^(prioridade − 1). */
export const peso = (prioridade: number) => 1.25 ** (prioridade - 1);

export const fcfs = def({
  id: 'fcfs',
  nome: 'FIFO / FCFS',
  descricao: 'First Come, First Served — ordem de chegada, não preemptivo.',
  preemptivo: false,
  politica: () => ({ quantum: Infinity, escolher: () => 0 }),
});

export const sjf = def({
  id: 'sjf',
  nome: 'SJF',
  descricao: 'Shortest Job First — menor tempo de execução entre os prontos, não preemptivo.',
  preemptivo: false,
  politica: () => ({ quantum: Infinity, escolher: menorPor((a, b) => a.execucao - b.execucao) }),
});

export const rr = def({
  id: 'rr',
  nome: 'Round-Robin',
  descricao: 'Fila circular com quantum fixo. Sobrecarga ao fim de cada quantum não concluído.',
  preemptivo: true,
  politica: (e) => ({ quantum: e.quantum, escolher: () => 0 }),
});

/** Preempção só na fronteira do quantum; RR entre iguais. */
export const prioridade = def({
  id: 'prioridade',
  nome: 'Prioridades',
  descricao: 'Maior prioridade (1 = maior) a cada quantum; preempção na fronteira do quantum; RR entre iguais.',
  preemptivo: true,
  usaPrioridade: true,
  politica: (e) => ({ quantum: e.quantum, escolher: menorPor((a, b) => a.prioridade - b.prioridade) }),
});

/** Mesmo esquema de Prioridades; processos já estourados continuam competindo. */
export const edf = def({
  id: 'edf',
  nome: 'EDF',
  descricao: 'Earliest Deadline First — menor deadline absoluto a cada quantum; RR entre iguais.',
  preemptivo: true,
  usaDeadline: true,
  politica: (e) => ({ quantum: e.quantum, escolher: menorPor((a, b) => a.deadline - b.deadline) }),
});

/**
 * CFS-Sim: na chegada vruntime = tempo atual; escolhe o menor vruntime (empate: chegada, id);
 * executa Δt = min(restante, quantum); vruntime += Δt · w(prioridade).
 */
export const cfs = def({
  id: 'cfs',
  nome: 'CFS-Sim',
  descricao: 'Completely Fair Scheduler simplificado — menor vruntime; vruntime += Δt·1.25^(prioridade−1); Δt = quantum.',
  preemptivo: true,
  usaPrioridade: true,
  politica: (e) => {
    const vr = new Map<string, number>();
    return {
      quantum: e.quantum,
      aoChegar: (p, ctx) => {
        vr.set(p.id, p.chegada);
        ctx.log(`${p.id} chega (vruntime=${p.chegada}, w=${fmt(peso(p.prioridade))})`);
      },
      escolher: (fila, ctx) => {
        const i = menorPor((a, b) => vr.get(a.id)! - vr.get(b.id)! || desempate(a, b))(fila);
        ctx.log(`vruntimes [${fila.map((p) => `${p.id}=${fmt(vr.get(p.id)!)}`).join(', ')}] ⇒ escolhe ${fila[i].id}`);
        return i;
      },
      aoExecutar: (p, dt) => vr.set(p.id, vr.get(p.id)! + dt * peso(p.prioridade)),
    };
  },
});

/**
 * AJN — Average Job Next (autoral): a cada quantum calcula a média do tempo restante dos prontos
 * e escolhe o mais próximo dela. Empate de distância ⇒ o de menor restante; depois, ordem da fila.
 */
export const ajn = def({
  id: 'ajn',
  nome: 'AJN (autoral)',
  descricao: 'Average Job Next — a cada quantum escolhe o pronto cujo tempo restante está mais próximo da média (empate: o menor).',
  preemptivo: true,
  politica: (e) => ({
    quantum: e.quantum,
    escolher: (fila, { restante, log }) => {
      const r = (p: { id: string }) => restante.get(p.id)!;
      const media = fila.reduce((s, p) => s + r(p), 0) / fila.length;
      const i = menorPor((a, b) => Math.abs(r(a) - media) - Math.abs(r(b) - media) || r(a) - r(b))(fila);
      if (fila.length > 1) log(`média dos restantes [${fila.map((p) => `${p.id}=${r(p)}`).join(', ')}] = ${fmt(media)} ⇒ escolhe ${fila[i].id}`);
      return i;
    },
  }),
});

export const ALGORITMOS: Algoritmo[] = [fcfs, sjf, rr, prioridade, edf, cfs, ajn];
