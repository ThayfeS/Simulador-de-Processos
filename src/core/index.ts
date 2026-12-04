import { ALGORITMOS } from './algoritmos';
import type { Algoritmo, Entrada, LinhaTabela, Resultado } from './types';

export { ALGORITMOS };
export * from './types';

/** Valida, preserva deadline e prioridade em todos os algoritmos e calcula tabela + resumo. */
export function simular(alg: Algoritmo, entrada: Entrada): Resultado {
  validar(entrada, alg);
  const e: Entrada = {
    ...entrada,
    processos: entrada.processos.map((p) => ({
      ...p,
      deadline: p.deadline === undefined || p.deadline === null ? Infinity : p.deadline,
      prioridade: p.prioridade === undefined || p.prioridade === null ? NaN : p.prioridade,
    })),
  };
  const execucao = alg.simular(e);
  const segs = execucao.segmentos;

  const tabela: LinhaTabela[] = e.processos.map((p) => {
    const meus = segs.filter((s) => s.pid === p.id && s.tipo !== 'sobrecarga');
    const inicios = meus.filter((s, i) => i === 0 || meus[i - 1].fim !== s.inicio).map((s) => s.inicio);
    const termino = meus[meus.length - 1].fim;
    const turnaround = termino - p.chegada;
    return { ...p, inicios, termino, turnaround, espera: turnaround - p.execucao, deadlineOk: termino <= p.deadline };
  });

  const n = tabela.length;
  const media = (f: (l: LinhaTabela) => number) => tabela.reduce((a, l) => a + f(l), 0) / n;
  const dur = (tipo: string) => segs.filter((s) => s.tipo === tipo).reduce((a, s) => a + s.fim - s.inicio, 0);
  const makespan = Math.max(...tabela.map((l) => l.termino));
  const tempoOcioso = dur('ocioso');
  const tempoSobrecarga = dur('sobrecarga');

  return {
    algoritmo: alg.nome,
    entrada: e,
    execucao,
    tabela,
    resumo: {
      turnaroundMedio: media((l) => l.turnaround),
      esperaMedia: media((l) => l.espera),
      throughput: n / makespan,
      makespan,
      tempoOcioso,
      tempoSobrecarga,
      percOciosidade: ((tempoOcioso + tempoSobrecarga) / makespan) * 100,
      // cada preempção é uma troca de contexto (sobrecarga só no fim de quantum)
      trocasContexto: execucao.preempcoes,
      preempcoes: execucao.preempcoes,
      deadlinesEstourados: tabela.filter((l) => !l.deadlineOk).length,
    },
  };
}

export function validar(e: Entrada, alg: Algoritmo): void {
  const inteiro = (v: number, nome: string, min: number) => {
    if (!Number.isInteger(v) || v < min) throw new Error(`${nome} deve ser um inteiro ≥ ${min}.`);
  };
  if (!e.processos.length) throw new Error('Nenhum processo informado.');
  inteiro(e.quantum, 'quantum', 1);
  inteiro(e.sobrecarga_contexto, 'sobrecarga_contexto', 0);
  const ids = new Set<string>();
  for (const p of e.processos) {
    if (!p.id) throw new Error('Processo sem id.');
    if (ids.has(p.id)) throw new Error(`id duplicado: ${p.id}`);
    ids.add(p.id);
    inteiro(p.chegada, `${p.id}: chegada`, 0);
    inteiro(p.execucao, `${p.id}: execução`, 1);
    const semPrio = p.prioridade === undefined || p.prioridade === null || Number.isNaN(p.prioridade);
    if (alg.usaPrioridade) inteiro(p.prioridade, `${p.id}: prioridade`, 1);
    else if (!semPrio) inteiro(p.prioridade, `${p.id}: prioridade`, 1);
    const semDeadline = p.deadline === undefined || p.deadline === null || p.deadline === Infinity;
    if (alg.usaDeadline) inteiro(p.deadline, `${p.id}: deadline`, 0);
    else if (!semDeadline) inteiro(p.deadline, `${p.id}: deadline`, 0);
  }
}
