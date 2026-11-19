import { describe, expect, it } from 'vitest';
import { ALGORITMOS, simular } from '../src/core';
import { CASO_BASE } from '../src/core/casos';
import { inferir, type CelulaPintada, type GradePintada } from '../src/core/inferencia';
import type { Entrada } from '../src/core/types';

/** Converte uma simulação em grade pintada (como o usuário desenharia). */
function grade(alg: (typeof ALGORITMOS)[number], e: Entrada): GradePintada {
  const r = simular(alg, e);
  const fim = r.resumo.makespan;
  const ids = e.processos.map((p) => p.id);
  const cel: CelulaPintada[][] = e.processos.map((p) => {
    const l: CelulaPintada[] = Array(fim).fill(null);
    const term = r.tabela.find((x) => x.id === p.id)!.termino;
    for (let t = p.chegada; t < term; t++) l[t] = 'W';
    return l;
  });
  for (const s of r.execucao.segmentos) {
    if (!s.pid) continue;
    for (let t = s.inicio; t < s.fim; t++) cel[ids.indexOf(s.pid)][t] = s.tipo === 'sobrecarga' ? 'S' : 'E';
  }
  return { ids, cel };
}

const comPrioridades: Entrada = {
  ...CASO_BASE,
  processos: CASO_BASE.processos.map((p, i) => ({ ...p, prioridade: [3, 1, 4, 2][i] })),
};

describe('inferência (Gantt → parâmetros)', () => {
  for (const alg of ALGORITMOS) {
    it(`recupera ${alg.nome}`, () => {
      const e = alg.usaPrioridade ? comPrioridades : CASO_BASE;
      const res = inferir(grade(alg, e));
      expect(res.sobrecarga).toBe(alg.preemptivo ? 1 : 0);
      expect(res.processos.map((p) => [p.chegada, p.execucao])).toEqual(e.processos.map((p) => [p.chegada, p.execucao]));
      expect(res.exato).toBe(true);
      const c = res.candidatos.find((x) => x.algoritmo.id === alg.id);
      expect(c, `exatos: ${res.candidatos.map((x) => x.algoritmo.id)}`).toBeDefined();
      if (alg.usaQuantum) expect(c!.quanta).toContain(2);
      // os parâmetros inferidos reproduzem exatamente a grade
      expect(inferir(grade(alg, c!.entrada)).candidatos.some((x) => x.algoritmo.id === alg.id)).toBe(true);
    });
  }

  it('rejeita duas execuções na mesma coluna', () => {
    expect(() => inferir({ ids: ['A', 'B'], cel: [['E'], ['E']] })).toThrow(/single-core/);
  });
});
