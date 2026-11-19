import { ALGORITMOS, simular } from './index';
import type { Algoritmo, Entrada, Processo } from './types';

/** E = execução, W = espera, S = sobrecarga, null = vazio. */
export type CelulaPintada = 'E' | 'W' | 'S' | null;
export interface GradePintada {
  ids: string[];
  cel: CelulaPintada[][];
}

export interface Candidato {
  algoritmo: Algoritmo;
  entrada: Entrada;
  /** quanta que reproduzem a grade (vazio para não preemptivos) */
  quanta: number[];
  /** células divergentes (0 = exato) */
  diferencas: number;
  /** outras atribuições de prioridade/deadline igualmente boas */
  outrasAtribuicoes: number;
}

export interface ResultadoInferencia {
  processos: Processo[];
  sobrecarga: number;
  /** exatos, ou os mais próximos quando nenhum é exato */
  candidatos: Candidato[];
  exato: boolean;
  avisos: string[];
}

const MAX_PERMUTACAO = 6;

/**
 * Gantt pintado → parâmetros. Deduz chegada (1ª célula preenchida), execução (nº de E) e
 * sobrecarga (tamanho dos blocos S); depois testa cada algoritmo com quantum de 1 até a maior
 * execução e, quando relevante, todas as ordens de prioridade/deadline, comparando célula a célula.
 */
export function inferir(g: GradePintada): ResultadoInferencia {
  const n = g.ids.length;
  if (!n) throw new Error('Adicione pelo menos um processo.');
  const avisos: string[] = [];
  const usaCPU = (c: CelulaPintada) => c === 'E' || c === 'S';
  const largura = Math.max(...g.cel.map((l) => l.length));

  const processos: Processo[] = g.ids.map((id, i) => {
    const execucao = g.cel[i].filter((c) => c === 'E').length;
    if (!id.trim()) throw new Error(`Linha ${i + 1} sem id.`);
    if (!execucao) throw new Error(`${id}: pinte ao menos uma célula E.`);
    return { id: id.trim(), chegada: g.cel[i].findIndex((c) => c !== null), execucao, prioridade: 1, deadline: 0 };
  });
  if (new Set(processos.map((p) => p.id)).size !== n) throw new Error('ids repetidos.');

  for (let t = 0; t < largura; t++) {
    const ocupando = g.ids.filter((_, i) => usaCPU(g.cel[i][t]));
    if (ocupando.length > 1) throw new Error(`t=${t}: ${ocupando.join(' e ')} usam a CPU ao mesmo tempo (CPU single-core).`);
  }

  const blocosS = new Set(g.cel.flatMap((l) => l.map((c) => (c === 'S' ? 'S' : ' ')).join('').match(/S+/g) ?? []).map((s) => s.length));
  if (blocosS.size > 1) avisos.push(`Blocos de sobrecarga com tamanhos diferentes (${[...blocosS].join(', ')}); usando o maior.`);
  const sobrecarga = Math.max(0, ...blocosS);
  const fimPintado = Math.max(...g.cel.map((l) => l.findLastIndex(usaCPU))) + 1;
  const maxQ = Math.max(...processos.map((p) => p.execucao));

  const atribuicoes = (alg: Algoritmo): number[][] => {
    const iguais = Array(n).fill(1);
    if (!alg.usaPrioridade && !alg.usaDeadline) return [iguais];
    if (n > MAX_PERMUTACAO) {
      avisos.push(`${alg.nome}: mais de ${MAX_PERMUTACAO} processos — testado só com valores iguais.`);
      return [iguais];
    }
    return [iguais, ...permutacoes(Array.from({ length: n }, (_, i) => i + 1))];
  };

  const melhores = ALGORITMOS.map((alg): Candidato => {
    const porAtrib = atribuicoes(alg).map((v) => {
      const procs = processos.map((p, i) => ({
        ...p,
        prioridade: v[i],
        // só a ORDEM importa no EDF; valores após o fim evitam estouro artificial
        deadline: fimPintado + v[i],
      }));
      let melhor: Candidato | undefined;
      for (const q of alg.usaQuantum ? Array.from({ length: maxQ }, (_, i) => i + 1) : [1]) {
        const entrada = { quantum: q, sobrecarga_contexto: sobrecarga, processos: procs };
        const d = diferencas(alg, entrada, g);
        if (!melhor || d < melhor.diferencas) melhor = { algoritmo: alg, entrada, quanta: [], diferencas: d, outrasAtribuicoes: 0 };
        if (d === melhor.diferencas && alg.usaQuantum) melhor.quanta.push(q);
      }
      return melhor!;
    });
    const min = Math.min(...porAtrib.map((c) => c.diferencas));
    const empatados = porAtrib.filter((c) => c.diferencas === min);
    return { ...empatados[0], outrasAtribuicoes: empatados.length - 1 };
  });

  const min = Math.min(...melhores.map((c) => c.diferencas));
  return { processos, sobrecarga, candidatos: melhores.filter((c) => c.diferencas === min), exato: min === 0, avisos };
}

/** Nº de células em que a simulação difere do desenho (compara só E / S / resto). */
function diferencas(alg: Algoritmo, entrada: Entrada, g: GradePintada): number {
  const r = simular(alg, entrada);
  const fim = Math.max(...g.cel.map((l) => l.length), r.resumo.makespan);
  const sim = g.ids.map(() => Array<string>(fim).fill('-'));
  const idx = new Map(entrada.processos.map((p, i) => [p.id, i]));
  for (const s of r.execucao.segmentos) {
    if (!s.pid) continue;
    for (let t = s.inicio; t < s.fim; t++) sim[idx.get(s.pid)!][t] = s.tipo === 'sobrecarga' ? 'S' : 'E';
  }
  return sim.reduce((d, l, i) => d + l.filter((c, t) => c !== (g.cel[i][t] === 'E' || g.cel[i][t] === 'S' ? g.cel[i][t] : '-')).length, 0);
}

function permutacoes(v: number[]): number[][] {
  if (v.length <= 1) return [v];
  return v.flatMap((x, i) => permutacoes([...v.slice(0, i), ...v.slice(i + 1)]).map((r) => [x, ...r]));
}

/** "2", "2, 4" ou "≥ 3" (quando vai até a maior execução). */
export function formatarQuanta(q: number[], maxQ: number): string {
  if (!q.length) return '—';
  const contiguo = q.every((v, i) => i === 0 || v === q[i - 1] + 1);
  return contiguo && q.length > 1 && q[q.length - 1] === maxQ ? `≥ ${q[0]}` : q.join(', ');
}
