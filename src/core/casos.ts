import type { Entrada } from './types';

/** Caso base do simulador. */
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
