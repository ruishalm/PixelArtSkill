# Template de GDD

Copie o bloco abaixo para `docs/GDD.md` (ou `docs/gdd/<jogo>.md`). Os comentários `<!-- -->` dizem o que cada seção precisa decidir; apague-os quando a seção estiver preenchida. Seções que não se aplicam saem do documento, não ficam vazias.

```markdown
# GDD — <título> (título provisório)

<data> · <autor>

## Visão e pilares

<!-- 1 parágrafo: gênero, perspectiva, o que o jogador faz, o que é diferente.
     1 parágrafo: escopo (tamanho do mundo, duração, protagonistas). -->

**Pilares**

- **<Nome>:** <frase testável: o que vale e, implícito, o que viola>
- ...

**Restrições:** <IP, plataforma, time, orçamento. Ex.: projeto de fã não comercial → núcleo agnóstico, conteúdo em dados>

## Referências

Cada referência entra por um recorte específico. O que não está na coluna "O que pegar" fica fora de escopo por padrão.

| Referência | O que pegar | Fase |
| --- | --- | --- |
| <jogo/livro/sistema> | <recorte concreto> | Núcleo / Pós-núcleo / Arte / Tardia |

## Plataforma

<!-- Engine, linguagem, alvos (web, desktop, mobile, gamepad?).
     O que a engine escolhida já entrega vs o que falta (o que falta vira módulo na Decomposição). -->

## Mecânica central

<!-- O loop principal em passos numerados. Status de cada regra: decidido / proposta / experimento.
     Números: tabela de taxas, probabilidades ou fluxos + "consequência numérica" no ritmo do jogo.
     Se dois modelos disputam: descreva os dois e diga que ficam atrás de interface trocável. -->

| Condição / Entrada | Taxa ou Chance | Efeito no ritmo |
| --- | --- | --- |

**Consequência numérica:** <o que esses números fazem com o ritmo; quando isso é bom e quando é punitivo>

**Fluxo proposto**

1. ...

## Base de regras / conteúdo existente

<!-- Só se o jogo adapta algo (jogo de mesa, regras próprias, protótipo anterior). -->

**Inventário**

| Conteúdo | Volume | Entra no jogo como |
| --- | --- | --- |

**Tradução para o digital**

| Elemento do original | Ocorrências | Tradução proposta |
| --- | --- | --- |

**Lacunas**

- ...

## <Sistemas de jogo: clima, economia, combate, exploração…>

<!-- Uma seção por sistema grande. Abra com o que a seção decide.
     "Decisões a fechar antes do protótipo": lista com sugestão de padrão para cada uma. -->

## Narrativa

<!-- Premissa. Se houver opções em disputa: uma subseção por opção, tabela de critérios
     lado a lado, "Como decidir" (o que pesa, prazo real da decisão, teste barato). -->

| Critério | Opção 1 | Opção 2 |
| --- | --- | --- |

### Como decidir

- **Prazo real:** <quando a escolha passa a bloquear algo>
- **Teste barato:** <ex.: uma página com a primeira hora de jogo de cada opção>

## Estrutura de mundo

<!-- Hierarquia de dados (Região → Local…), o que é autoral e o que é procedural,
     camadas de viagem/navegação com "versão inicial" e "versão tardia". -->

## Sistemas de progressão e persistência

| Sistema | Forma mínima proposta | Fase |
| --- | --- | --- |

**Contrato de save:** <versão do formato, o que persiste entre sessões, o que reseta em nova partida/playtest>

## Direção de arte

<!-- Câmera, estilo, o que é placeholder no slice. O CONTRATO que precisa existir desde o
     início (campos dos dados visuais, pontos de encaixe, convenções de nome). -->

## Decomposição e viabilidade

<!-- Onde está o gargalo (conteúdo × sistemas) e quais 2–3 módulos concentram o risco técnico. -->

Custo relativo (P, M, G, GG), não estimativa de prazo. A ordem da tabela é a ordem sugerida de implementação.

| # | Módulo | Custo | Depende de | Observação |
| --- | --- | --- | --- | --- |
| 1 | | P | — | |

**Separação recomendada:** <regras isoladas da apresentação/engine, testáveis sozinhas>

**Slice mínimo:** <quais módulos>

## Escopo, riscos e questões em aberto

**Vertical slice proposto:** <uma frase: mapa, entidades, o que precisa funcionar e qual pergunta responde>

### Cenas de teste

1. **<Cena> (primeira):** <conteúdo da cena> · Ferramentas de debug: <forçar estado/resultado, avançar tempo, reiniciar, log>
2. ...

| Risco | Por que pesa | Mitigação |
| --- | --- | --- |

**Questões em aberto**

- [ ] ...
```
