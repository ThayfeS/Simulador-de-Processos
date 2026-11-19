import { describe, expect, it } from 'vitest';
import { simular } from '../src/core';
import { ajn, cfs, edf, fcfs, peso, prioridade, rr, sjf } from '../src/core/algoritmos';
import { CASO_BASE } from '../src/core/casos';
import type { Algoritmo, Entrada, Processo } from '../src/core/types';

/** Caso Base do enunciado (q=2, sc=1). */
const ENUNCIADO: Entrada = {
  quantum: 2,
  sobrecarga_contexto: 1,
  processos: [
    { id: 'P1', chegada: 0, execucao: 5, deadline: 8, prioridade: 2 },
    { id: 'P2', chegada: 1, execucao: 4, deadline: 12, prioridade: 1 },
    { id: 'P3', chegada: 3, execucao: 2, deadline: 20, prioridade: 3 },
  ],
};

/** Monta uma entrada curta: [id, chegada, execucao, prioridade?] */
const ent = (q: number, sc: number, ps: [string, number, number, number?][]): Entrada => ({
  quantum: q,
  sobrecarga_contexto: sc,
  processos: ps.map(([id, chegada, execucao, prioridade = 1]): Processo => ({ id, chegada, execucao, prioridade, deadline: 99 })),
});

/** Linha do tempo compacta: "P1:0-2", "SC:2-3", "-:3-6" (ocioso), "P1*:8-9" (estouro). */
const seq = (alg: Algoritmo, e: Entrada) =>
  simular(alg, e).execucao.segmentos.map(
    (s) => `${s.tipo === 'sobrecarga' ? 'SC' : s.tipo === 'ocioso' ? '-' : s.pid}${s.tipo === 'estouro' ? '*' : ''}:${s.inicio}-${s.fim}`,
  );

describe('FCFS', () => {
  it('caso base da interface', () => {
    const t = simular(fcfs, CASO_BASE).tabela.map((l) => [l.inicios[0], l.termino, l.turnaround, l.espera]);
    expect(t).toEqual([[0, 5, 5, 0], [5, 9, 7, 3], [9, 17, 13, 5], [17, 23, 18, 12]]);
  });
  it('ociosidade entre chegadas', () => {
    const r = simular(fcfs, ent(2, 1, [['P1', 0, 3], ['P2', 6, 2], ['P3', 12, 4]]));
    expect(seq(fcfs, r.entrada)).toEqual(['P1:0-3', '-:3-6', 'P2:6-8', '-:8-12', 'P3:12-16']);
    expect(r.resumo.tempoOcioso).toBe(7);
  });
});

describe('SJF', () => {
  it('enunciado', () => expect(seq(sjf, ENUNCIADO)).toEqual(['P1:0-5', 'P3:5-7', 'P2:7-11']));
  it('menor só entre os que já chegaram', () =>
    expect(seq(sjf, ent(2, 1, [['A', 0, 6], ['B', 1, 3], ['C', 2, 1], ['D', 20, 2]]))).toEqual(['A:0-6', 'C:6-7', 'B:7-10', '-:10-20', 'D:20-22']));
});

describe('Round-Robin', () => {
  it('enunciado: quem chega na sobrecarga entra antes do preemptado', () => {
    const r = simular(rr, ENUNCIADO);
    expect(seq(rr, ENUNCIADO)).toEqual(['P1:0-2', 'SC:2-3', 'P2:3-5', 'SC:5-6', 'P3:6-8', 'P1:8-10', 'SC:10-11', 'P2:11-13', 'P1:13-14']);
    expect(r.tabela[0].inicios).toEqual([0, 8, 13]);
    expect(r.resumo.preempcoes).toBe(3);
  });
  it('sobrecarga mesmo sozinho', () =>
    expect(seq(rr, ent(2, 1, [['A', 0, 5]]))).toEqual(['A:0-2', 'SC:2-3', 'A:3-5', 'SC:5-6', 'A:6-7']));
  it('chegada no fim do quantum entra antes', () =>
    expect(seq(rr, ent(2, 0, [['A', 0, 4], ['B', 2, 2], ['C', 10, 1]]))).toEqual(['A:0-2', 'B:2-4', 'A:4-6', '-:6-10', 'C:10-11']));
});

describe('Prioridades', () => {
  it('enunciado: P2 assume só no fim do quantum', () =>
    expect(seq(prioridade, ENUNCIADO)).toEqual(['P1:0-2', 'SC:2-3', 'P2:3-5', 'SC:5-6', 'P2:6-8', 'P1:8-10', 'SC:10-11', 'P1:11-12', 'P3:12-14']));
  it('RR entre iguais', () =>
    expect(seq(prioridade, ent(1, 0, [['A', 0, 2, 1], ['B', 0, 2, 1], ['C', 0, 1, 2]]))).toEqual(['A:0-1', 'B:1-2', 'A:2-3', 'B:3-4', 'C:4-5']));
});

describe('EDF', () => {
  it('enunciado: cumpre todos os deadlines', () => {
    expect(seq(edf, ENUNCIADO)).toEqual(['P1:0-2', 'SC:2-3', 'P1:3-5', 'SC:5-6', 'P1:6-7', 'P2:7-9', 'SC:9-10', 'P2:10-12', 'P3:12-14']);
    expect(simular(edf, ENUNCIADO).resumo.deadlinesEstourados).toBe(0);
  });
  it('execução após o deadline vira estouro', () => {
    const e = { ...ENUNCIADO, processos: [{ ...ENUNCIADO.processos[0], deadline: 3 }] };
    expect(seq(edf, e)).toEqual(['P1:0-2', 'SC:2-3', 'P1*:3-5', 'SC:5-6', 'P1*:6-7']);
  });
});

describe('CFS-Sim', () => {
  it('peso', () => expect([peso(1), peso(2), peso(3)]).toEqual([1, 1.25, 1.5625]));
  it('enunciado', () =>
    expect(seq(cfs, ENUNCIADO)).toEqual(['P1:0-2', 'SC:2-3', 'P2:3-5', 'SC:5-6', 'P1:6-8', 'SC:8-9', 'P2:9-11', 'P3:11-13', 'P1:13-14']));
  it('prioridade pior recebe menos CPU', () => {
    const segs = simular(cfs, ent(1, 0, [['A', 0, 10, 1], ['B', 0, 10, 5]])).execucao.segmentos;
    const cpu = (id: string) => segs.filter((s) => s.pid === id && s.fim <= 10).reduce((a, s) => a + s.fim - s.inicio, 0);
    expect(cpu('A')).toBeGreaterThan(cpu('B'));
  });
});

describe('AJN', () => {
  it('enunciado', () =>
    expect(seq(ajn, ENUNCIADO)).toEqual(['P1:0-2', 'SC:2-3', 'P1:3-5', 'SC:5-6', 'P3:6-8', 'P1:8-9', 'P2:9-11', 'SC:11-12', 'P2:12-14']));
  it('escolhe o mais próximo da média', () =>
    expect(seq(ajn, ent(100, 0, [['L', 0, 9], ['C', 0, 1], ['M', 0, 4]]))).toEqual(['M:0-4', 'C:4-5', 'L:5-14']));
});
