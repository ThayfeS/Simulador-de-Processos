# Simulador de Escalonamento de Processos

Simulador de eventos discretos com interface web (Vite + TypeScript puro).

```bash
npm install
npm run dev     # interface em http://localhost:5173
npm test        # testes (Vitest) com o Caso Base e casos extras
npm run build   # build estático em dist/
```

## Estrutura

```
src/
  core/                    # lógica pura, sem DOM (testável)
    types.ts               # Processo, Entrada, Segmento, Resultado...
    escalonador.ts         # motor único: fila, quantum, sobrecarga, ociosidade, estouro
    algoritmos.ts          # os 7 algoritmos como políticas do motor
    index.ts               # simular(): validação + tabela final + resumo
    inferencia.ts          # Gantt desenhado → parâmetros
    casos.ts               # caso base
  ui/gantt.ts              # Gantt em SVG (cores do tema via variáveis CSS)
  ui/montador.ts           # editor de Gantt
  main.ts                  # interface
tests/                     # algoritmos.test.ts, inferencia.test.ts
```

Todos os algoritmos são o mesmo motor (`escalonar`) com uma política diferente: `quantum` (∞ nos não preemptivos), `escolher` (quem sai da fila) e ganchos opcionais `aoChegar`/`aoExecutar` (usados pelo CFS para o vruntime).

Entrada em JSON no formato do enunciado (botões Importar/Exportar); `num_paginas`, `custo_disco` e `seed` são ignorados (memória virtual não implementada).

## Decisões gerais

**Atributos por algoritmo:** `deadline` só é usado/exibido no EDF (nos demais vale ∞: sem estouro, sem linha de deadline). `prioridade` só é usada/exibida em Prioridades e no CFS-Sim (peso do vruntime); nos demais vale 1.

**Caso base:** A(0,5), B(2,4), C(4,8), D(5,6), deadlines 13, 9, 20, 22, quantum 2, sobrecarga 1. Os casos do enunciado ficam em `tests/casos.ts`.

| Tema | Decisão |
|---|---|
| Sobrecarga de contexto | Aplicada **quando o quantum de um processo acaba e ele ainda não terminou**, mesmo se ele for o único pronto. Algoritmos não preemptivos (FCFS, SJF) não têm sobrecarga. Processo que termina exatamente no fim do quantum não gera sobrecarga. |
| Preempções / trocas de contexto | Contadas a cada fim de quantum sem término (= número de sobrecargas). |
| Chegadas × preemptado | Quem chega durante o quantum, no seu instante final ou durante a sobrecarga entra na fila **antes** do processo preemptado. |
| Desempate geral | Menor chegada, depois id (ordem natural: P2 < P10). |
| CPU ociosa | Se ninguém está pronto, o tempo avança até a próxima chegada. |
| % ociosidade | (tempo ocioso + tempo de sobrecarga) / makespan — regra 3 trata sobrecarga como CPU ociosa. |
| Throughput | nº de processos / makespan (instante do último término). |
| Gantt | Grade com 1 quadrado por u.t. (entradas inteiras). Por processo: **E** verde = execução; **W** = espera na fila; **S** vermelho = sobrecarga (na linha do processo retirado); **E** cinza = execução **após** o deadline; linha azul = chegada; linha tracejada amarela = deadline. Animação: 1 u.t. a cada N segundos (padrão 1 s), com pausa e barra de tempo. Tema claro/escuro. |

## Montar Gantt → descobrir parâmetros

`src/core/inferencia.ts`. A partir de um Gantt pintado (E/W/S): chegada = primeira célula preenchida, execução = nº de E, sobrecarga = tamanho dos blocos S. Depois simula todos os algoritmos com quantum de 1 até a maior execução e, para Prioridades/EDF/CFS, todas as permutações de prioridade/deadline (até 6 processos), comparando célula a célula. Lista os que reproduzem exatamente o desenho (ou os mais próximos) com botão para aplicar os parâmetros.

## Algoritmos

| Algoritmo | Critério | Preempção |
|---|---|---|
| FCFS | ordem de chegada | não |
| SJF | menor `execucao` entre os prontos | não |
| Round-Robin | fila FIFO | fim de quantum |
| Prioridades | menor número de `prioridade` (1 = maior); RR entre iguais | só na fronteira do quantum (chegada mais prioritária espera o quantum acabar) |
| EDF | menor `deadline` absoluto; RR entre iguais; estourados continuam competindo | só na fronteira do quantum |
| CFS-Sim | menor `vruntime`; chegada ⇒ `vruntime = tempo_atual`; `vruntime += Δt · 1.25^(prioridade−1)`; Δt = quantum; empate por chegada/id | fim de cada fatia |
| AJN (autoral) | média do **tempo restante** dos prontos; escolhe o mais próximo da média; empate ⇒ o menor restante; depois ordem da fila | fronteira do quantum |

### AJN — Average Job Next

Meio-termo entre FCFS e SJF: o SJF favorece sempre os curtos (risco de starvation dos longos) e o FCFS sofre com o efeito comboio. O AJN recalcula, a cada quantum, a média do tempo restante dos processos prontos e escala aquele cujo restante está mais próximo dessa média. Como o empate favorece o menor, com dois processos prontos ele se comporta como SJF; com vários, evita tanto os extremos curtos quanto os longos. O log de eventos mostra a média e a escolha em cada despacho.
