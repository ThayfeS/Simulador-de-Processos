import type { Entrada } from './types';

/** Estado inicial padrão da interface (processos A, B, C, D). */
export const CASO_BASE: Entrada = {
  quantum: 2,
  sobrecarga_contexto: 1,
  processos: [
    { id: 'A', chegada: 0, execucao: 5, prioridade: 1, deadline: 13 },
    { id: 'B', chegada: 2, execucao: 4, prioridade: 1, deadline: 9 },
    { id: 'C', chegada: 4, execucao: 8, prioridade: 1, deadline: 20 },
    { id: 'D', chegada: 5, execucao: 6, prioridade: 1, deadline: 22 },
  ],
};

/** Caso Base do enunciado (sem memória virtual): P1, P2, P3. */
export const CASO_BASE_ENUNCIADO: Entrada = {
  quantum: 2,
  sobrecarga_contexto: 1,
  processos: [
    { id: 'P1', chegada: 0, execucao: 5, prioridade: 2, deadline: 8 },
    { id: 'P2', chegada: 1, execucao: 4, prioridade: 1, deadline: 12 },
    { id: 'P3', chegada: 3, execucao: 2, prioridade: 3, deadline: 20 },
  ],
};
