export interface Processo {
  id: string;
  chegada: number;
  execucao: number;
  /** 1 = maior prioridade */
  prioridade: number;
  /** instante máximo desejado (absoluto) */
  deadline: number;
}

export interface Entrada {
  quantum: number;
  sobrecarga_contexto: number;
  processos: Processo[];
}

/** Intervalo [inicio, fim) da linha do tempo. `pid`: quem executa ou, na sobrecarga, quem sai. */
export interface Segmento {
  inicio: number;
  fim: number;
  tipo: 'exec' | 'estouro' | 'sobrecarga' | 'ocioso';
  pid?: string;
}

export interface Execucao {
  segmentos: Segmento[];
  preempcoes: number;
  log: string[];
}

export interface LinhaTabela extends Processo {
  inicios: number[];
  termino: number;
  espera: number;
  turnaround: number;
  deadlineOk: boolean;
}

export interface Resumo {
  turnaroundMedio: number;
  esperaMedia: number;
  throughput: number;
  makespan: number;
  tempoOcioso: number;
  tempoSobrecarga: number;
  /** (ocioso + sobrecarga) / makespan — regra 3: sobrecarga conta como CPU ociosa */
  percOciosidade: number;
  trocasContexto: number;
  preempcoes: number;
  deadlinesEstourados: number;
}

export interface Resultado {
  algoritmo: string;
  /** entrada efetiva (prioridade = 1 quando o algoritmo não usa; deadline = ∞ se não informado) */
  entrada: Entrada;
  execucao: Execucao;
  tabela: LinhaTabela[];
  resumo: Resumo;
}

export interface Algoritmo {
  id: string;
  nome: string;
  descricao: string;
  preemptivo: boolean;
  usaQuantum: boolean;
  usaDeadline: boolean;
  usaPrioridade: boolean;
  simular(entrada: Entrada): Execucao;
}
