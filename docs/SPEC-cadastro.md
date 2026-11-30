# Especificação: Reestruturação da Tela de Cadastro

**Escopo:** `src/app/[locale]/cadastro/` (rota `/cadastro`, 7 arquivos, ~2.770 linhas).
**Data:** 12/11/2026. **Base analisada:** `b461022`.
**Restrição principal:** nenhuma regressão funcional. A seção 2 é o checklist de regressão.
**Reuso:** `formatCursos` (`atribuicoes/model/text`), `EspelhoChip` e `useNivelLabel`/`tipoNivel` (`components/Turma`), `disciplinasConflitam`, padrão de inspetor e diálogo do histórico, snackbar de desfazer do histórico e Vitest com jsdom.

---

## 0. Resumo

A tela tem duas abas (Docentes e Turmas). Cada aba mostra uma grade de cards e um card "+". Editar ou criar **substitui a lista** por um formulário longo. Os problemas de fundo são estes:

1. **Integridade dos dados.** Este é o problema mais grave. Excluir ou renomear docentes e turmas deixa **referências órfãs**:
   - atribuições com o nome de um docente que já foi excluído;
   - formulários e atribuições apontando para o id antigo de uma turma;
   - `Docente.formularios` (o Map) dessincronizado do array global `formularios`;
   - travas penduradas.

   Editar os horários de uma turma deixa **conflitos de horário obsoletos** nas outras turmas. Esse dado alimenta diretamente a restrição de choque de horário do algoritmo.
2. **O fluxo de edição atrapalha.**
   - O formulário esconde a lista.
   - Trocar de aba ou fechar descarta alterações sem perguntar.
   - "Limpar" durante uma edição transforma a edição em criação.
   - A validação acontece por toasts, e não ao lado do campo.
   - Para mudar a prioridade de um formulário é preciso remover e adicionar de novo.
3. **Faltam ferramentas para volume.** Não há busca, filtro, ordenação, seleção em lote nem visão em tabela. Com 36 docentes e 64 turmas (dataset 2025.2), achar um item já exige rolar a página.
4. **Acessibilidade e tema.**
   - Os textos de ajuda ficam em tooltips sobre os inputs, sem associação ao campo.
   - O título usa `color="black"` (quebra o modo escuro).
   - Gradientes e animações de "levantar" (`translateY(-8px)`) não respeitam `prefers-reduced-motion`.
   - "Turma" e os dias da semana estão fixos em português.
   - A tela não respeita as permissões da sala colaborativa.

A proposta tem cinco partes:

- uma **camada de operações puras com cascata** (criar, editar, renomear, excluir), que mantém tudo consistente;
- um **workspace master-detail**: lista com busca, filtros e seleção em lote, e o editor num painel lateral que não esconde a lista;
- **editores reestruturados**:
  - preferências do docente numa tabela editável com mini calendário semanal;
  - horários da turma num seletor semanal visual;
  - validação inline com `zod`, que já é dependência do projeto;
- **prévia de impacto** antes de excluir ou renomear, com **desfazer**;
- um painel de **saúde dos dados** que aponta inconsistências e leva direto ao item.

A entrega é em 6 fases.

---

## 1. Inventário atual

| Arquivo | Linhas | Papel |
|---|---|---|
| `page.tsx` | 510 | Abas (`ToggleButton`), contadores, grade de cards, troca lista↔formulário, diálogo de exclusão e **lógica de exclusão** (cascata parcial) |
| `_components/DocenteCard.tsx` | 240 | Nome, ativo, saldo (cor por limiar), nº de formulários, agrupar, editar/excluir |
| `_components/TurmaCard.tsx` | 246 | Nome, código, número, espelho, cursos, nível, carga, até 2 horários + "mais N", ativo/noturna/inglês, editar/excluir |
| `_components/AddCard.tsx` | 120 | Card "+" tracejado (é um `Card component="button"`) |
| `_components/DocenteForm.tsx` | 653 | Dados pessoais + "alocação" (formulários com prioridade) + **lógica de salvar e renomear** |
| `_components/TurmaForm.tsx` | 810 | Informações + horários + prévia de conflitos + **lógica de salvar, renomear id e recalcular conflitos** |
| `_components/IdentifierChangeDialog.tsx` | 187 | Nome/ID alterado: Cancelar / Criar Novo / Excluir Antigo |

Outras telas também alteram `docentes` e `disciplinas`: `inputfile/page.tsx` (importação) e `select/page.tsx` (ativo/inativo). As operações propostas em 4.1 devem ser reutilizáveis por elas (fora do escopo desta spec).

---

## 2. Contrato de comportamento (o que precisa ser preservado)

### Navegação e lista
- **K-B1.** Duas visões, **Docentes** (padrão) e **Turmas**, com contadores no singular e no plural, e tooltips de ajuda. Trocar de visão fecha o formulário.
- **K-B2.** Docentes aparecem como cards com: nome, status ativo/inativo, saldo em horas com cor (> 2 verde, < −1 vermelho, caso contrário primária), nº de turmas com formulário e preferência de agrupamento.
- **K-B3.** Turmas aparecem como cards com: nome, código, número, chip de espelho, cursos, nível por extenso, carga semanal, até 2 horários + "mais N", e os chips ativo, noturna e inglês.
- **K-B4.** Há um card "Adicionar" ao final da lista. Lista vazia mostra uma mensagem explicativa.
- **K-B5.** Cada card tem ações Editar e Excluir. Editar mostra o toast "Editando X".

### Exclusão
- **K-B6.** A exclusão pede confirmação num diálogo com o nome do item e um aviso de que é irreversível.
- **K-B7.** Excluir um **docente** remove o docente e os formulários dele.
- **K-B8.** Excluir uma **turma** remove a turma, tira o id dela do conjunto `conflitos` das outras turmas e remove os formulários e atribuições da turma.
- **K-B9.** Toast de sucesso após excluir.

### Formulário de docente
- **K-B10.** Campos: nome (obrigatório), saldo (número opcional), comentário, agrupar (Indiferente / Agrupar / Espalhar, gravado como valor em português), ativo (padrão: sim).
- **K-B11.** Formulários: escolher uma turma (as que já estão na lista ficam ocultas) e uma prioridade inteira > 0, e adicionar. Validações: turma selecionada, prioridade inteira positiva, sem duplicata, turma existente. A lista fica ordenada por prioridade e mostra as prioridades já usadas no tooltip. Cada item pode ser removido.
- **K-B12.** Ao salvar: nome único (sem diferenciar maiúsculas), `Docente.formularios` (Map) e o array global `formularios` são atualizados juntos, e `trava` é preservada. Toasts de criado ou atualizado.
- **K-B13.** **Mudança de nome** em edição abre `IdentifierChangeDialog` com três opções:
  - **Cancelar**;
  - **Criar Novo**: mantém o antigo e cria outro com o nome novo;
  - **Excluir Antigo**: substitui o registro, migrando os formulários.
- **K-B14.** "Limpar" zera os campos. Salvar fica desabilitado sem nome.

### Formulário de turma
- **K-B15.** Campos:
  - obrigatórios: código, número (≥ 1) e nome;
  - opcionais: cursos, nível, carga, grupo e ementa;
  - interruptores: noturna, inglês, ativo;
  - o **ID** só aparece na edição e pode ser editado.
- **K-B16.** Horários: dia (Seg. a Sáb.), início e fim. Validações: início < fim e sem duplicata exata. Exigido ao menos 1 horário. Chips removíveis.
- **K-B17.** Prévia ao vivo dos conflitos de horário com outras turmas.
- **K-B18.** Ao salvar:
  - turma nova recebe o id `${codigo}-${turma}-${Date.now()}`;
  - o par código+número precisa ser único;
  - `horario` (texto) é gerado a partir de `horarios`;
  - conflitos são recalculados nos dois sentidos;
  - `trava`, `espelho`, `uuid` e `prioridade` (sem campo na tela; padrão 1) são preservados;
  - uma turma nova ganha uma atribuição vazia;
  - toasts de criada, atualizada ou substituída, e aviso de conflitos com os nomes.
- **K-B19.** **Mudança de ID** abre o mesmo diálogo de K-B13. "Excluir Antigo" remove a turma antiga, limpa a referência dela nos conflitos e troca a atribuição antiga por uma vazia com o id novo.
- **K-B20.** Todos os textos via `next-intl` em `Pages.Cadastro.*`.

---

## 3. Diagnóstico

Severidade: 🔴 bug ou risco real · 🟠 alto impacto em UX ou correção · 🟡 dívida técnica

### Integridade dos dados
| # | Sev. | Problema | Onde |
|---|---|---|---|
| K1 | 🔴 | **Excluir docente** não o remove das `atribuicoes` (o nome continua atribuído a turmas) nem das `travas` (linha e células). A grade e o algoritmo passam a ver um docente que não existe. | `page.tsx` `confirmDelete` |
| K2 | 🔴 | **Excluir turma** não remove o id de `Docente.formularios` (o Map de cada docente) nem das `travas`. Os cards seguem contando a turma excluída em "turmas com formulário", e o próximo salvamento desse docente **recria** o formulário órfão no array global. | `page.tsx` `confirmDelete`, `DocenteForm` |
| K3 | 🔴 | **Editar os horários de uma turma** deixa conflitos obsoletos: as outras turmas continuam com o id dela em `conflitos` mesmo depois que o choque deixa de existir. O recálculo só **adiciona**. Esse dado alimenta a restrição de choque de horário e a detecção de conflitos da grade e do histórico. | `TurmaForm.salvarTurma` (ramo de edição) |
| K4 | 🔴 | **Renomear um docente** (Excluir Antigo) migra os formulários, mas **não** migra `atribuicoes` nem `travas`. As atribuições ficam no nome antigo, que não existe mais. | `DocenteForm.salvarDocente` |
| K5 | 🔴 | **Mudar o ID de uma turma** (Excluir Antigo) **não migra** os formulários: o array global e os Maps de cada docente seguem apontando para o id antigo, e as preferências dos docentes por aquela turma somem. As atribuições são **descartadas** (a turma vira vazia), assim como as travas. Nada disso aparece no diálogo. | `TurmaForm.salvarTurma` |
| K6 | 🟠 | **"Criar Novo" com ID de turma alterado** mantém a antiga e cria a nova com o **mesmo código+número**. A verificação de unicidade ignora `originalId`, então gera uma duplicata que a regra de K-B18 deveria impedir. A nova turma também não ganha atribuição vazia. | `TurmaForm.salvarTurma` |
| K7 | 🟠 | **"Limpar" durante uma edição** zera o `originalNome`/`originalId`. O salvamento seguinte cai no ramo de **criação**: o original fica intacto e surge um novo registro (ou aparece o erro "nome já existe"). | `DocenteForm`, `TurmaForm` |
| K8 | 🟠 | **Sala colaborativa:** a tela não verifica `canEdit` (importação e planilha verificam). Um convidado sem permissão edita localmente, o `CollaborationSync` não envia nada e ele passa a ver dados divergentes **sem aviso**. Além disso, o auto-broadcast cobre só `docentes`, `disciplinas` e `formularios`: as mudanças em `atribuicoes`, feitas pela exclusão de turma e pela troca de ID, **não são propagadas**. | `page.tsx`, `CollaborationSync.tsx` |
| K9 | 🟡 | Os ids de turma são inconsistentes. A criação usa `${codigo}-${turma}-${Date.now()}`, o fallback de `salvarTurma` usa `${codigo},${turma}` e a importação usa outro formato. Depois que o número da turma muda numa edição, o id deixa de refletir código e número. | `TurmaForm` |
| K10 | 🟡 | Não há validação de horários **sobrepostos dentro da mesma turma** (Seg 08–10 e Seg 09–11 são aceitos), nem de saldo, carga ou número fora de faixa (negativo, decimal no número da turma). | `TurmaForm`, `DocenteForm` |

### UX / usabilidade
| # | Problema |
|---|---|
| KU1 | O formulário **substitui a lista**, então o usuário perde o contexto e não consegue consultar outros itens enquanto edita. Trocar de aba ou clicar em ✕ **descarta as alterações sem perguntar**. |
| KU2 | A validação aparece por **toasts** ("Nome obrigatório", "Prioridade inválida…"), e não ao lado do campo. Os botões desabilitados não explicam o motivo. |
| KU3 | Os formulários do docente não podem ser editados: mudar a prioridade exige remover e adicionar de novo, e só dá para adicionar uma turma por vez. A lista de turmas inclui as inativas e não mostra horários, então o docente não percebe que escolheu duas turmas no mesmo horário. |
| KU4 | Cadastrar os horários de uma turma exige 4 interações por horário (dia, início, fim e Adicionar). Não há visão semanal. |
| KU5 | Os campos `nivel` e `grupo` são texto livre, sem sugestões, embora o app reconheça os códigos de nível (`tipoNivel`: g, p, pg, g+p) e os grupos existentes. O campo `cursos` mostra o HTML importado cru (`Cursos:<br>&emsp;…`) no card e no input. |
| KU6 | Não há busca, filtro, ordenação, visão em tabela, seleção em lote (ativar/desativar/excluir vários) nem "duplicar turma". |
| KU7 | A prévia de conflitos fica sempre num `Paper` amarelo, mesmo quando o texto é "sem conflitos", e é recalculada a cada tecla digitada. |
| KU8 | Há ruído de toasts: "Editando X", "Formulário adicionado", "Horário removido", "Formulário limpo". |
| KU9 | O diálogo de identificador alterado não diz **o que será afetado** (formulários, atribuições, travas) e não oferece a opção mais comum: **renomear mantendo as referências**. |
| KU10 | Os cards são altos (o card "+" tem `minHeight: 220`), têm densidade baixa, animação de "levantar" e cor de saldo sem legenda. `{turma.carga && …}` imprime **"0"** quando a carga é 0. |

### Acessibilidade e tema
| # | Problema |
|---|---|
| KA1 | Os textos de ajuda ficam em `Tooltip` envolvendo `TextField`. Só aparecem no hover, não são lidos pelo leitor de tela e cobrem o campo vizinho. Precisam virar `helperText` ligado via `aria-describedby`. |
| KA2 | Os botões de ícone (editar/excluir) não têm `aria-label` com o nome do item ("Editar Ana Silva"). O `AddCard` é um `Card` como `button` com o conteúdo inteiro como rótulo. |
| KA3 | O seletor de visão usa dois `ToggleButton` soltos (`aria-label="docente"`) em vez de `Tabs`/`role="tablist"`. |
| KA4 | O título usa `color="black"`. Os fundos `primary.light`, com texto `primary.main`, e `error.light`, com texto `error.main`, têm contraste baixo e quebram o modo escuro e o alto contraste. Os gradientes estão fixos em `rgba(25,103,210,…)`. |
| KA5 | As animações (`translateY(-8px)`, rotação de 90°) ignoram `prefers-reduced-motion`. |
| KA6 | Há texto fixo em português: "Turma" em `getOptionLabel` e em `nome_turma`; os dias "Seg."…"Sáb." usados como rótulos (o valor gravado pode continuar em português). |
| KA7 | Depois de salvar ou excluir, o foco não é gerenciado: ele não volta para o item na lista nem vai para o primeiro erro. |

### Código
- A lógica de negócio (cascatas, conflitos, renomeação) está **dentro dos componentes**, duplicada entre `page.tsx`, `DocenteForm` e `TurmaForm`, e não tem testes.
- Há dois "estados de verdade" para formulários (`Docente.formularios` Map e o array global `formularios`), sincronizados à mão em pontos diferentes.
- `formulariosTemp.sort(...)` ordena **o estado no lugar** durante o render, e a remoção usa o índice do array ordenado. Funciona por acaso.
- Os estilos de card, header de seção e botões estão copiados em 5 arquivos.

---

## 4. Arquitetura proposta

```
cadastro/
├── page.tsx                         Suspense + CadastroWorkspace
├── model/                           ← puro, testado com Vitest
│   ├── schema.ts                    zod: DocenteDraft, TurmaDraft, HorarioDraft (mensagens i18n por chave)
│   ├── docenteOps.ts                create / update / rename / duplicate / remove → CadastroPatch
│   ├── turmaOps.ts                  create / update / changeId / duplicate / remove → CadastroPatch
│   ├── conflicts.ts                 recomputeConflicts(turmaId, disciplinas) — remove + reinsere
│   ├── impact.ts                    impactOf(op): contagens de formulários/atribuições/travas/conflitos afetados
│   ├── dataQuality.ts               diagnósticos (seção 5.7)
│   ├── ids.ts                       newTurmaId(codigo, numero, existentes) — formato único
│   └── __tests__/…
├── state/
│   ├── useCadastroParams.ts         ?tipo=&q=&filtros=&sort=&view=&edit=<id>|new
│   ├── useCadastroCommands.ts       aplica patch, broadcast, undo, permissão
│   └── useDirtyGuard.ts             confirmação ao sair com alterações
└── components/
    ├── CadastroWorkspace.tsx        layout master-detail
    ├── CadastroHeader.tsx           Tabs com contadores + ações primárias + saúde dos dados
    ├── ListToolbar.tsx              busca, filtros, ordenação, cards/tabela, seleção
    ├── DocenteList/ (cards + DataGrid)   TurmaList/ (cards + DataGrid)
    ├── BulkActionBar.tsx
    ├── editor/
    │   ├── EditorPanel.tsx          painel lateral / drawer, rodapé fixo, estado sujo
    │   ├── DocenteEditor.tsx        seções: Dados · Preferências
    │   ├── PreferencesTable.tsx     formulários editáveis + adicionar vários
    │   ├── WeekPreview.tsx          mini calendário (preferências do docente / horários da turma)
    │   ├── TurmaEditor.tsx          seções: Identificação · Características · Horários · Conflitos
    │   └── SchedulePicker.tsx       seletor semanal de horários
    ├── dialogs/ImpactDialog.tsx     substitui IdentifierChangeDialog + diálogo de exclusão
    └── DataHealthPanel.tsx
```

### 4.1 Operações com cascata (resolve K1 a K7, K9)

Toda alteração vira uma função pura que recebe o estado e devolve um **patch completo**:

```ts
interface CadastroState {
  docentes: Docente[]; disciplinas: Disciplina[];
  formularios: Formulario[]; atribuicoes: Atribuicao[]; travas: Celula[];
}
type CadastroPatch = Partial<CadastroState>;   // só as coleções alteradas

renameDocente(state, oldNome, newNome): CadastroPatch
// atualiza: docentes[].nome · formularios[].nome_docente · atribuicoes[].docentes[] · travas[].nome_docente
```

| Operação | Cascata garantida |
|---|---|
| `removeDocente` | docente; formulários dele; remoção do nome em todas as `atribuicoes`; `travas` com `nome_docente` (Row, RowCell, Cell) |
| `removeTurma` | turma; id removido de `conflitos` das outras; formulários (array global **e** Map de cada docente); atribuições; `travas` com `id_disciplina` (Column, ColumnCell, Cell) |
| `renameDocente` (novo, padrão) | nome atualizado em docentes, formulários, atribuições e travas |
| `changeTurmaId` (novo, padrão) | id atualizado em disciplinas, `conflitos` das outras, formulários (array + Maps), atribuições e travas |
| `duplicate*` (= "Criar Novo" de K-B13/K-B19) | copia o registro com o novo nome/id e copia os formulários. **Não** copia atribuições nem travas. Para turmas, exige código+número únicos (corrige K6) e cria a atribuição vazia |
| `replace*` (= "Excluir Antigo") | equivale a `rename`/`changeId` **com migração completa** (corrige K4 e K5). O comportamento antigo de descartar atribuições só continua disponível se a decisão 10.2 pedir |
| `updateTurma` | `recomputeConflicts`: **remove** o id de todas as turmas e reinsere só onde `disciplinasConflitam` (corrige K3). Valida sobreposição interna dos horários (K10) |
| `createTurma` | `newTurmaId` com um formato único (decisão 10.3), checagem de código+número, atribuição vazia |

- **`Docente.formularios` passa a ser derivado.** As operações escrevem no array global e reconstroem o Map dos docentes afetados no mesmo patch, eliminando a sincronização manual. *A estrutura persistida não muda.*
- **`useCadastroCommands.apply(patch, meta)`** faz quatro coisas:
  1. aplica todas as coleções do patch de uma vez;
  2. quando está numa sala, envia o broadcast `FULL_DATA` incluindo `atribuicoes` e `travas` se o patch as alterou (corrige K8);
  3. empilha o desfazer (snapshot das coleções tocadas);
  4. anuncia o resultado numa região `aria-live`.
- **Permissão:** com `isInRoom && !canEdit`, a tela fica **somente leitura**, com um banner explicando o motivo e os botões de edição desabilitados com tooltip (corrige K8).

### 4.2 Validação (resolve KU2, K10)

`zod` (v4, já é dependência) com esquemas `DocenteDraft` e `TurmaDraft`. Os erros saem como **chaves i18n**.

| Campo | Regra |
|---|---|
| Nome do docente | Obrigatório, trim, único (sem diferenciar maiúsculas). Fora isso, é **aviso** (não bloqueia) se diferir de outro só por acento ou espaço |
| Saldo | Número finito, opcional, até 1 casa decimal |
| Prioridade | Inteiro ≥ 1 (como hoje). Prioridade repetida é **aviso** (decisão 10.4) |
| Código, número, nome da turma | Obrigatórios. Número é inteiro ≥ 1. Código+número único |
| Carga | Número ≥ 0, opcional |
| Horário | Início < fim. Sem duplicata exata (como hoje). **Sem sobreposição** com outro horário da mesma turma |
| Turma | Pelo menos 1 horário (como hoje) |

Os erros aparecem **inline** (`helperText` + `aria-invalid`). Ao tentar salvar, aparece um **resumo de erros** no topo do editor com links para os campos, e o foco vai para o primeiro erro (KA7). O botão Salvar fica habilitado e, ao clicar, mostra os erros, em vez de ficar desabilitado sem explicar.

---

## 5. Proposta de UI/UX

### 5.1 Workspace

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ Cadastro                                    [⚕ Saúde dos dados · 4]   [⬆ Importar] [+ Novo ▾] │
│ [ Docentes 36 | Turmas 64 ]                                                                   │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ 🔍 Buscar nome, código, curso…   [Ativos ▾] [Nível ▾] [Grupo ▾] [+ Filtro]   Ordenar ▾  ▦ │ ☰ │
├───────────────────────────────────────────────────┬──────────────────────────────────────────┤
│ ☐ ┌───────────────┐ ┌───────────────┐ ┌──────────┐ │ Editar turma · SME0284 T1        ● ✕     │
│   │ SME0284 · T1  │ │ MAT101 · T2   │ │ …        │ │ ─────────────────────────────────────── │
│   │ Cálculo Num.  │ │ Cálculo I     │ │          │ │ Identificação                            │
│   │ Grad · 4h     │ │ Grad+Pós ⧉    │ │          │ │ Código [SME0284]  Número [1]             │
│   │ Seg 08 Qua 08 │ │ Ter 10 +2     │ │          │ │ Nome  [Cálculo Numérico            ]    │
│   │ ● Ativa  🌙   │ │ ● Ativa  EN   │ │          │ │ …                                        │
│   │ 7 interess. ⚠ │ │ 3 interess.   │ │          │ │ Horários   [mini semana clicável]        │
│   └───────────────┘ └───────────────┘ └──────────┘ │ Conflitos  2 turmas ▸                    │
│                                                   │ ─────────────────────────────────────── │
│                                                   │ [Excluir]           [Cancelar] [Salvar]  │
└───────────────────────────────────────────────────┴──────────────────────────────────────────┘
```

- **Cabeçalho:**
  - `Tabs` com contadores (KA3, K-B1);
  - "+ Novo" é um split button: Novo docente / Nova turma / Duplicar selecionada;
  - "Importar" leva a `/inputfile`;
  - o chip "Saúde dos dados" mostra a contagem de problemas (5.7).
- **Lista à esquerda, editor à direita:**
  - o editor fica num painel lateral de 480–560 px que **não esconde a lista** (KU1);
  - abaixo de 1200 px, o editor vira um drawer;
  - abaixo de 600 px, ocupa a tela inteira;
  - a lista se adapta ao espaço que sobra (container queries).
- **URL:** `?tipo=turma&q=…&f=…&sort=…&view=cards|table&edit=<id>|new`. Recarregar a página reabre o mesmo item, e o botão Voltar fecha o editor.
- **Estado sujo:**
  - o título do editor ganha "●" e o rodapé mostra "Alterações não salvas";
  - trocar de aba, abrir outro item, fechar ou sair da rota **pede confirmação** (Salvar / Descartar / Voltar), o que corrige KU1;
  - `Ctrl/⌘+S` salva e `Esc` fecha (com a mesma proteção).
- **"Limpar"** vira **"Desfazer alterações"** (volta o editor ao estado carregado). Isso resolve K7 sem perder K-B14: no modo "novo", ele zera o editor como hoje.

### 5.2 Lista: cards e tabela (KU6, KU10)

- **Busca** (debounce de 150 ms):
  - docentes: nome e comentário;
  - turmas: nome, código, id, cursos (texto limpo via `formatCursos`) e grupo.
- **Filtros** em chips:
  - docentes: ativo, agrupar, "sem formulários", "saldo < 0" e "saldo > 0";
  - turmas: ativa, nível (via `tipoNivel`), grupo, noturna, inglês, com espelho, sem horário, "sem interessados" e "com conflito".
- **Ordenação:**
  - docentes: nome, saldo e nº de formulários;
  - turmas: código, nome, nível, carga e nº de interessados.
- **Visão em cards** (padrão), mais compacta:
  - altura de cerca de 140 px e grade `minmax(260px, 1fr)`;
  - todas as informações de K-B2 e K-B3 continuam no card;
  - acrescenta **nº de interessados** (turma) e ⚠ quando há problema de saúde;
  - o saldo ganha um ícone ▲▼ além da cor;
  - o card inteiro é clicável (abre o editor), e as ações ficam num menu ⋯ (Editar, Duplicar, Ativar/Desativar, Excluir), com `aria-label` contendo o nome (KA2);
  - sem `translateY`: o hover só muda a borda e a sombra, e tudo respeita `prefers-reduced-motion` (KA5).
- **Visão em tabela** (MUI X DataGrid): colunas equivalentes aos cards, ordenação, seleção por checkbox e densidade. É útil para conferir 60+ turmas.
- **O "Adicionar" sai da grade.** Vai para o botão "+ Novo" e para o estado vazio. O estado vazio (K-B4) ganha ilustração, texto e duas ações: "Cadastrar docente/turma" e "Importar arquivo".
- **Seleção em lote:** a `BulkActionBar` aparece com ≥ 1 selecionado e oferece Ativar, Desativar, Excluir (com impacto agregado, 5.6) e, para turmas, "Definir grupo".

### 5.3 Editor de docente

**Seção "Dados"** (K-B10):

- nome, saldo, comentário (multilinha) e ativo, todos com `helperText` no lugar das tooltips (KA1);
- **Agrupar** vira um `ToggleButtonGroup` de 3 opções com descrição curta. O valor gravado continua em português (Indiferente / Agrupar / Espalhar).

**Seção "Preferências"** (substitui "Alocação de turmas", K-B11):

```
┌ Preferências (7)                              [+ Adicionar turmas]  ┐
│ Prior.  Turma                         Horários          Status       │
│ [ 5 ⇅]  SME0284 · Cálculo Num. T1     Seg 08 · Qua 08   ✓ atribuída  │  ✕
│ [ 5 ⇅]  MAT101 · Cálculo I T2         Ter 10 · Qui 10                │  ✕
│ [ 4 ⇅]  MAT205 · Álgebra T1           Seg 08 · Qua 08   ⚠ choca c/ SME0284 │ ✕
│ …                                                                    │
├ Semana ───────────────────────────────────────────────────────────────┤
│      Seg   Ter   Qua   Qui   Sex   Sáb                               │
│ 08  ▇▇▇!  ·    ▇▇▇!  ·    ·    ·        ← WeekPreview: blocos por    │
│ 10  ·    ▇▇   ·    ▇▇   ·    ·          turma, choques em destaque   │
└──────────────────────────────────────────────────────────────────────┘
```

- **Tabela editável:**
  - prioridade **editável no lugar** (stepper numérico; `↑`/`↓` no teclado);
  - ordenação por prioridade **sem mutar o estado**;
  - remoção por id, não por índice.
- **"+ Adicionar turmas"** abre um popover com um `Autocomplete` **multisseleção**:
  - busca por código, nome ou horário;
  - opções agrupadas por nível;
  - cada opção mostra horários e o chip de espelho;
  - turmas inativas aparecem marcadas;
  - um campo "prioridade para as selecionadas" e um botão Adicionar;
  - as validações de K-B11 são mantidas.
- **Status por linha:**
  - "✓ atribuída" se o docente está atribuído à turma na solução atual (somente leitura);
  - ⚠ se a turma choca com outra turma das preferências;
  - "inativa" se a turma estiver inativa.
- **WeekPreview:** um mini calendário com os blocos das turmas preferidas, para ver de relance a distribuição e os choques. Clicar num bloco destaca a linha correspondente. *É uma visualização nova, apenas informativa, não altera dados.*

### 5.4 Editor de turma

**Seção "Identificação"** (K-B15):

- código, número e nome;
- **ID** num bloco "Avançado" recolhido, com explicação. Mudar o ID dispara o fluxo de impacto (5.6);
- **espelho** e **uuid** aparecem como **informação somente leitura** (hoje ficam invisíveis, mas são preservados).

**Seção "Características":**

- **Nível:** `Autocomplete` com as opções conhecidas (Graduação = `g`, Pós = `p`, Grad+Pós = `pg`), mostradas pelo rótulo de `useNivelLabel`, e entrada livre para outros valores (preserva os dados atuais).
- **Grupo:** `Autocomplete` com os grupos existentes e entrada livre.
- **Cursos:** chips. Ao editar um valor importado em HTML, o campo mostra o texto limpo de `formatCursos`, e o valor original **só é substituído se o usuário alterar o campo** (decisão 10.5).
- Carga e ementa.
- Noturna, inglês e ativo como chips toggle com ícone.

**Seção "Horários"** (K-B16, KU4): o `SchedulePicker` oferece dois modos sincronizados.

1. **Semana visual:** uma grade de 6 dias × faixas de 30 min entre 07:00 e 23:00. **Arrastar** cria um horário, arrastar as bordas redimensiona e `Delete` remove. Por teclado: setas movem o cursor de célula, `Shift+setas` estendem a seleção e `Enter` cria o horário. Os horários das turmas **em conflito** aparecem esmaecidos ao fundo.
2. **Lista:** linhas com dia (select), início e fim (time inputs), e "+ adicionar horário", que pré-preenche o dia seguinte com o mesmo horário (agiliza o padrão Seg/Qua). Equivale ao fluxo atual.

A validação é inline (início < fim, sem duplicata, sem sobreposição interna), e o campo `horario` (texto) continua sendo gerado.

**Seção "Conflitos"** (K-B17, KU7):

- Mostra a lista das turmas em choque, com dia e horário do choque, e cada item abre a turma correspondente.
- Sem conflitos, aparece uma linha neutra ("Nenhum choque de horário"), **sem fundo amarelo**.
- O cálculo é memoizado sobre `horarios` (não recalcula a cada tecla do nome).

**Rodapé:** Excluir (só na edição), Duplicar (só na edição; cria uma cópia com número + 1), Cancelar e Salvar.

### 5.5 Feedback (KU8)
- Os toasts ficam **só** para operações concluídas: criado, atualizado, excluído com **Desfazer** e salvo com conflitos. Adicionar ou remover um item dentro do editor não gera toast, porque a mudança já está visível.
- Todas as mensagens são anunciadas também por `aria-live`.
- Depois de salvar, o item salvo fica destacado na lista por 2 s, e o foco volta para ele (KA7).

### 5.6 Impacto, renomeação e exclusão (KU9, K-B6, K-B13, K-B19)

O `ImpactDialog` substitui `IdentifierChangeDialog` e o diálogo de exclusão.

```
┌ Alterar o nome do docente ───────────────────────────────────────────┐
│  "Ana Silva"  →  "Ana Paula Silva"                                    │
│  Este docente é referenciado em:                                      │
│   • 7 formulários   • 3 atribuições na solução atual   • 1 trava       │
│                                                                      │
│  ◉ Renomear e manter as referências (recomendado)                     │
│  ○ Criar novo docente com este nome (o atual continua existindo)      │
│  ○ Substituir o registro antigo                                        │
│                                         [Cancelar]  [Confirmar]       │
└──────────────────────────────────────────────────────────────────────┘
```

- **"Renomear e manter"** é a opção nova e a padrão.
- As opções **Criar novo** e **Substituir** preservam K-B13 e K-B19. "Substituir" agora migra tudo (K4, K5); a decisão 10.2 confirma isso.
- **Exclusão:**
  - o diálogo mostra o impacto ("Remove 7 formulários, 3 atribuições, 1 trava e 2 referências de conflito");
  - a ação vem com **Desfazer** por 6 s no snackbar, usando o mesmo componente do histórico;
  - o diálogo de confirmação continua existindo (K-B6), mas o texto "irreversível" vira "pode ser desfeito nos próximos segundos";
  - em lote, o impacto é agregado.

### 5.7 Saúde dos dados (inovação útil)

Um painel lateral (`DataHealthPanel`), aberto pelo chip do cabeçalho, com diagnósticos calculados por `dataQuality.ts`. Cada item mostra a contagem e "Ver" (aplica o filtro correspondente na lista):

| Diagnóstico | Por quê |
|---|---|
| Docentes ativos sem nenhum formulário | O algoritmo só os atribui via restrição de "sem formulário" |
| Turmas ativas sem interessados | Provável turma sem docente |
| Turmas sem horário ou sem carga | Carga padrão 1 é assumida em vários cálculos |
| Referências órfãs (formulários, atribuições ou travas apontando para item inexistente) | Detecta dados herdados dos bugs K1–K5. Tem a ação **"Corrigir"** (limpeza em lote com prévia e desfazer) |
| Conflitos inconsistentes (`conflitos` diferente do recálculo) | Detecta K3 em dados existentes. Ação "Recalcular conflitos" |
| Código+número duplicado | Detecta K6 |
| Nomes de docentes quase iguais (diferença só de acento, caixa ou espaço) | Duplicatas acidentais |
| Turmas cujos cursos ainda estão em HTML | Informativo |

Os diagnósticos só leem os dados. As correções sempre pedem confirmação, mostram prévia e permitem desfazer.

### 5.8 Atalhos
`/` busca · `N` novo (do tipo da aba) · `1`/`2` trocam a aba · `Enter` abre o item focado · `Ctrl/⌘+S` salva · `Esc` fecha (com proteção) · `Delete` exclui o item focado (com diálogo). Os atalhos ficam listados no menu "?" do cabeçalho.

---

## 6. Acessibilidade, tema e i18n

- **Formulários:**
  - `helperText` no lugar das tooltips (KA1);
  - `required` e `aria-required`;
  - `aria-invalid` + `aria-describedby` para os erros;
  - resumo de erros com links (KA7).
- **Lista:**
  - cards como `article` com título em heading;
  - ações com rótulo contendo o nome do item;
  - DataGrid com navegação nativa.
- **Calendários** (WeekPreview, SchedulePicker):
  - `role="grid"`, com cada bloco tendo `aria-label` ("Segunda, 08:00 às 10:00, SME0284");
  - operação completa por teclado;
  - a lista sincronizada é a alternativa textual equivalente.
- **Tema:**
  - remover `color="black"`, os gradientes `rgba` e os pares `*.light`/`*.main`;
  - usar tokens do tema (`action.selected`, `background.default`, e cores `success`/`error` só com ícone + texto);
  - validar no modo escuro e no alto contraste.
- **Movimento:** transições ≤ 150 ms, desligadas com `prefers-reduced-motion`.
- **i18n:**
  - chaves novas em `Pages.Cadastro.*` (busca, filtros, editor, impacto, saúde dos dados, atalhos e validação);
  - os rótulos de dias passam a ser traduzidos, mas o valor gravado continua `"Seg."`…`"Sáb."`;
  - "Turma" sai do texto fixo em `getOptionLabel`.

---

## 7. Metas de desempenho

| Métrica | Meta |
|---|---|
| Digitar na busca com 64 turmas / 36 docentes | sem queda de quadros (lista memoizada, debounce) |
| Digitar num campo do editor | não re-renderiza a lista (estado do editor isolado) |
| Prévia de conflitos | recalcula só quando `horarios` muda, em O(T) |
| 500 turmas (teste sintético) | lista fluida (DataGrid virtualiza; cards virtualizados acima de 200 itens) |
| Salvar com cascata | um único `setState` por coleção, um único broadcast |

---

## 8. Plano de implementação

### Fase 0: rede de segurança
- Testes Vitest das operações **atuais**, extraídas tal como estão, para registrar o comportamento de K-B7, K-B8, K-B12, K-B13, K-B18 e K-B19.
- Testes que **reproduzem** K1–K7. Eles falham de propósito e passam a funcionar na Fase 1.
- Fixtures: `atribuicoes/model/__tests__/fixtures.ts`.

### Fase 1: operações com cascata, com o visual atual
- Criar `model/*` + `useCadastroCommands`.
- `page.tsx`, `DocenteForm` e `TurmaForm` passam a chamar as operações. Isso corrige K1–K7 e K10, adiciona a permissão e o broadcast de K8 e acrescenta "Renomear e manter" ao diálogo atual.
- Esta fase deve ir para produção **antes** do redesenho: os bugs de integridade afetam o resultado do algoritmo.

### Fase 2: workspace
`CadastroHeader` (Tabs), `ListToolbar`, busca, filtros, ordenação, URL e `EditorPanel` lateral com proteção de estado sujo. Os formulários atuais entram no painel, com `helperText` no lugar das tooltips.

### Fase 3: editores
`schema.ts` (zod) com validação inline, `PreferencesTable` com edição no lugar e adição múltipla, `WeekPreview`, `TurmaEditor` com Autocompletes de nível e grupo, cursos limpos, espelho/uuid somente leitura e a seção Conflitos.

### Fase 4: SchedulePicker
Semana visual com arrastar e teclado, sincronizada com a lista.

### Fase 5: lote, impacto, desfazer e saúde dos dados
`BulkActionBar`, `ImpactDialog`, snackbar de desfazer, `DataHealthPanel` com as correções, visão em tabela e atalhos. Remover `IdentifierChangeDialog`, `AddCard` e os estilos duplicados.

---

## 9. Critérios de aceite

1. **Regressão:** K-B1 a K-B20 verificados em pt-BR e en, nos modos claro, escuro e alto contraste. As mudanças intencionais estão documentadas:
   - "Adicionar" deixa de ser um card na grade;
   - "Limpar" vira "Desfazer alterações" na edição;
   - "Substituir" passa a migrar referências;
   - a exclusão pode ser desfeita;
   - há menos toasts.
2. **Integridade:** depois de qualquer sequência de criar, editar, renomear e excluir, o diagnóstico "Referências órfãs" e o "Conflitos inconsistentes" ficam em **zero**. Isso é verificado por teste de propriedade com sequências aleatórias de operações.
3. **Interoperabilidade:**
   - a grade, o histórico e a comparação continuam funcionando com os dados editados;
   - a exportação e reimportação JSON produz o mesmo estado;
   - o formato persistido no IndexedDB não muda.
4. **Colaboração:**
   - um convidado sem `canEdit` vê o banner e não consegue editar;
   - um convidado com permissão que exclui uma turma propaga o resultado, inclusive as `atribuicoes`.
5. **Fluxos completos só com teclado:**
   - cadastrar uma turma com 2 horários pelo SchedulePicker;
   - cadastrar um docente com 5 preferências e editar a prioridade de uma;
   - renomear um docente;
   - excluir e desfazer.
6. **Estado sujo:** nenhuma ação de navegação descarta alterações sem confirmação.
7. **Desempenho:** metas da seção 7.

---

## 10. Decisões em aberto

1. **Renomear como padrão:** confirmar que "Renomear e manter as referências" deve ser a opção pré-selecionada ao mudar o nome ou o ID.
2. **"Excluir Antigo / Substituir":** hoje ele **descarta** as atribuições da turma e não migra formulários (K5), nem atribuições e travas do docente (K4). Isso é intencional (começar do zero) ou bug? A proposta trata como bug e migra tudo.
3. **Formato do ID de novas turmas:** manter `${codigo}-${turma}-${timestamp}` ou alinhar com o formato da importação (`${codigo},${turma}`, como sugere o fallback em `salvarTurma`)? Isso afeta a reimportação e a deduplicação.
4. **Prioridades repetidas no mesmo docente:** hoje são permitidas. Continuam permitidas (com aviso) ou devem ser bloqueadas?
5. **Cursos em HTML:** ao editar uma turma importada, gravar o texto limpo ou preservar o HTML original quando o campo não for alterado (proposta)?
6. **Saúde dos dados:** o chip aparece só nesta tela ou também na navegação global (por exemplo, um aviso antes de executar o algoritmo)?
7. **Operações compartilhadas:** `inputfile` e `select` também alteram docentes e turmas. Migrá-los para `docenteOps`/`turmaOps` numa fase futura?
