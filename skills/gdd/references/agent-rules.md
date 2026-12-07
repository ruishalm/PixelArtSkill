# CLAUDE.md / AGENTS.md de um projeto de jogo

O GDD diz *o que* construir; o arquivo de instruções do repositório (`CLAUDE.md` ou `AGENTS.md`) diz a um agente *como trabalhar* sem estragar decisões de design. Ele aponta para o GDD como fonte de verdade e não repete o GDD.

## Seções

1. **Uma linha do que é o jogo** + restrição legal se houver.
2. **Documentos:** GDD e regras-base, com "em caso de conflito, pergunte".
3. **Fase atual:** o marco em andamento e o que *não* fazer ainda (ex.: "a escolha narrativa não foi feita: não codifique conteúdo de nenhuma das opções; use personagens genéricos").
4. **Projeto existente:** o que reaproveitar; "não reorganize pastas nem renomeie código sem perguntar".
5. **Arquitetura — regras invioláveis** (numeradas, cada uma verificável):
   - camada de regras isolada da engine, testável sozinha (sem UI/render/DOM);
   - fluxo unidirecional: regras emitem eventos/estado, apresentação consome;
   - efeitos/habilidades/itens como dados compostos de primitivas (classe própria só com justificativa);
   - a lógica lê o modelo de dados, nunca a arte (sprites, meshes, colisores);
   - nada de conteúdo proprietário ou hardcoded no núcleo;
   - RNG injetável com seed; ferramentas de debug podem forçar estados/resultados;
   - save/load desde o início: todo sistema com estado expõe snapshot serializável e versionado;
   - input único para todos os modos.
6. **Regras em que o código se apoia:** o mínimo de regras de jogo que o agente precisa para não errar, com o status de cada uma. Regra experimental → "implemente atrás de interface trocável por configuração; não assuma".
7. **Contratos de dados:** campos obrigatórios de item, entidade, cenário de teste e save; convenções de nome.
8. **Estrutura de pastas proposta.**
9. **Como trabalhar:** regra nova entra com teste (e o comando exato para rodar); arquivos gerados que não se edita à mão; o que o agente não consegue ver (editor visual, runtime) e o que pedir no lugar (log, print, vídeo); o que não versionar.
10. **Idioma:** de código (identificadores, commits), de termos de regra e de documentação/conversa.
11. **Colaboração:** ideias e perguntas do autor, inclusive retóricas, não são ordens nem decisões. O agente discorda com o porquê em vez de concordar para agradar, e quando concorda diz por quê.
12. **Estilo de código:** sem overengineering (nada de abstração "para depois" sem uso hoje), conteúdo novo criado como dado e não como código ("se criar conteúdo exige código, o design está errado").
13. **Fontes externas:** onde ficam lore e regras que não estão no repo, e quais variantes do mundo usar ou evitar.
14. **Decisões em aberto são do autor:** listar onde estão (GDD, "Questões em aberto") e a regra: quando uma delas bloquear, implementar atrás de configuração e perguntar.
