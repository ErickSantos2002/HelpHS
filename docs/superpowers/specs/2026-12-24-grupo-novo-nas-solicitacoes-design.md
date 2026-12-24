# Grupo novo nas Solicitações de vínculo — desenho curto

Data: 24/12/2026. Mexe em Grupos › Solicitações (`SolicitacoesModal.tsx`) e nas
rotas de sugestão de `backend/app/routers/groups.py`.

## Por quê

Quando o cliente informa no cadastro uma empresa que ainda não existe em grupo
nenhum, a equipe precisa sair da solicitação, criar o grupo em Grupos › Novo grupo,
voltar e só então clicar em "Criar empresa e vincular". Sem grupo escolhido, a tela
só mostra o erro "Escolha o grupo em que a empresa nova vai ficar." e não diz o que
fazer. O pedido é resolver na própria solicitação, sem nada ser criado ou vinculado
sozinho.

## Regras

- **Nada é criado nem vinculado automaticamente.** A tela só sugere: o clique final
  da pessoa é o único que grava.
- Clicou em "Criar empresa e vincular" **sem grupo** → em vez do erro, a tela avisa
  que a empresa ainda não tem grupo e pergunta se quer criar um grupo novo.
- O formulário do grupo novo é **igual ao "Novo grupo" de hoje**: só **Nome** e
  **Descrição**. O nome já vem preenchido e é editável (a equipe encurta para o nome
  fantasia ou um apelido). Nada de campos de empresa nesse passo.
- O clique final cria **grupo + empresa + vínculo numa transação só**. Se der
  conflito (alguém vinculou o cliente nesse meio-tempo, ou o nome do grupo já
  existe), nada fica gravado, nem o grupo.
- **Nome da empresa:** é a **razão social da Receita**. Se a consulta falhar ou vier
  vazia, fica o nome que o cliente digitou. Vale sempre que as Solicitações criam
  empresa, em grupo novo ou existente.
- **Nome de grupo repetido:** não deixa criar. Compara sem diferença de maiúsculas e
  minúsculas e sem os espaços das pontas. Vale nas Solicitações, no "Novo grupo"
  (botão +) e ao renomear um grupo no "Editar". Grupos repetidos que já existem
  ficam como estão.
- **Filial:** se já houver empresa com a mesma raiz de CNPJ (8 primeiros dígitos) e
  CNPJ diferente, a tela diz que parece filial e já deixa o grupo dela escolhido no
  seletor. Só o clique da pessoa vincula.

## O que muda na tela

```
Detalhe da solicitação (nenhuma empresa com este CNPJ)

  Padaria Nova Filial
  11.222.333/0002-62 · Recife - PE
  Cliente que informou esta empresa: ...

  ⓘ Nenhuma empresa cadastrada com este CNPJ.
    Escolha o grupo e a empresa será criada com os dados informados pelo cliente.

  A empresa será criada como "PADARIA NOVA COMERCIO DE PAES LTDA".
  Nome: razão social na Receita.        (ou: nome informado pelo cliente.)
  (enquanto consulta: "Consultando o CNPJ na Receita..." e o botão espera)

  [só se houver mesma raiz]
  ⓘ Parece filial de "Padaria Nova Matriz", do grupo Padarias.
    Mesma raiz de CNPJ. O grupo dela já vem escolhido. Nada é vinculado
    até você clicar em "Criar empresa e vincular". Troque o grupo se não for.

  Grupo da empresa nova  [ Padarias ▾ ]
                                     [Voltar] [Criar empresa e vincular]

Clique sem grupo →

  ⓘ Esta empresa ainda não tem grupo.
    Quer criar um grupo novo para ela?
                              [Escolher na lista] [Criar grupo novo]

"Criar grupo novo" →

  Grupo novo
  Nome       [ PADARIA NOVA                  ]
             Sugestão: nome fantasia na Receita.
             (ou: razão social na Receita. / nome informado pelo cliente.)
  Descrição  [                               ]
  A empresa "PADARIA NOVA COMERCIO DE PAES LTDA" será criada neste grupo
  com os dados informados pelo cliente.

  [se o nome bater com um grupo existente; o botão fica travado]
  ⚠ Já existe um grupo chamado "Padarias". Volte e escolha-o na lista.
                              [Voltar] [Criar grupo e vincular]
```

Na lista de solicitações, a linha que hoje diz "Empresa ainda não cadastrada" passa
a dizer "Parece filial de Padaria Nova Matriz (grupo Padarias)" quando houver.

## Nomes vindos da Receita

- **Quem consulta é o front.** Ele chama `GET /auth/cnpj/{cnpj}`, a mesma consulta
  do cadastro: BrasilAPI com cache, limite de 30 por hora por usuário, aberta a
  técnico e admin porque só exige sessão. A consulta é **uma por solicitação
  aberta**, na hora em que criar empresa vira possível: logo ao abrir, se não há
  empresa com o mesmo CNPJ, ou ao escolher "Cadastrar como empresa nova". Sem CNPJ,
  não há consulta.
- **Por que o front e não o back:** com a mesma resposta ele preenche o nome da
  empresa e o do grupo. A pessoa vê na tela, antes de clicar, o nome que vai ser
  gravado. E nenhuma chamada externa, que pode levar até 10 s, entra na transação
  que trava ator, grupo e clientes. O contrato do back não muda, porque o corpo já
  traz `name`.
- **Empresa:** `company_name` da Receita sem espaços nas pontas; se vazio ou se a
  consulta falhou, o nome informado pelo cliente.
- **Grupo (sugestão editável):** nome fantasia (`trade_name`), depois a razão
  social, depois o nome informado pelo cliente. A linha de ajuda diz de onde veio.
- Enquanto a consulta não termina, "Criar empresa e vincular" fica travado com
  "Consultando o CNPJ na Receita...". Assim o nome enviado nunca depende de quem
  clicou mais rápido. Consulta que falha (404, 429, 503, rede) não mostra erro:
  destrava e usa o nome do cliente.

## Contrato do backend

Abordagens consideradas:

- **A (escolhida): endpoint novo `POST /api/v1/groups/from-suggestion`**, que cria
  o grupo, a empresa e os vínculos numa transação. É a única que cumpre "nada fica
  gravado se der conflito".
- B: o front chama `POST /groups` e depois o `from-suggestion` de hoje. São duas
  transações: um 409 na segunda deixa um grupo vazio para trás.
- C: campo novo no `from-suggestion` de hoje. Não cabe, porque o grupo está no
  caminho (`/groups/{group_id}/...`) e ainda não existe.

Contrato de A:

- Corpo `GroupFromSuggestionCreate`: os mesmos campos do `CreateCompanyFromSuggestion`
  (`name`, que é o nome da empresa decidido pelo front, `cnpj`, `phone`, `address`,
  `city`, `state`, `notes`, `client_ids`), mais `group_name` (sem espaços nas pontas,
  1 a 255 caracteres) e `group_description` (opcional).
- Resposta `201` `GroupFromSuggestionResponse`: `group` (`GroupResponse`), `company`,
  `company_created` (sempre `true`) e `linked_clients`.
- Permissão: admin e técnico (`_AdminDep`), a mesma do `from-suggestion`.
- Erros:
  - `409` se já existe grupo com o mesmo nome, ignorando maiúsculas e minúsculas e
    os espaços das pontas. O detalhe é `Já existe um grupo chamado "<nome>". Volte e
    escolha-o na lista.`;
  - os mesmos `409` do `from-suggestion` (cliente sumiu, já tem empresa ou não está
    ativo);
  - nome em branco dá `422`.

  Tudo é conferido **antes** de criar o grupo.
- Limite conhecido: dois cliques simultâneos com o mesmo nome, vindos de pessoas
  diferentes, ainda podem passar. O nome de grupo não tem índice único (os
  repetidos antigos impedem criar um sem limpar os dados antes).
- Auditoria: criação do grupo (`entity_type="group"`), criação da empresa e uma
  linha de vínculo por cliente, como hoje.
- A parte comum (conferir clientes, criar empresa, vincular, propagar aos aparelhos)
  sai do `create_company_from_suggestion` para funções compartilhadas pelos dois
  endpoints.

Novo grupo (+) e Editar: `POST /groups` e `PUT /groups/{id}` usam a mesma
comparação e devolvem `409` com `Já existe um grupo chamado "<nome existente>".`
O renomear não se compara consigo mesmo (trocar só maiúsculas do próprio nome
passa). O front não muda: o formulário já mostra o `detail` do erro num aviso e
fica aberto.

Filial: `CompanySuggestion` ganha `same_root_companies: list[EmpresaJaCadastrada]`.
Nela entram empresas cuja raiz bate com a do CNPJ declarado (comparando só os
dígitos dos dois lados), que têm CNPJ diferente e que não estão em
`existing_companies`. É uma consulta só para todas as sugestões. Os dígitos saem
de `replace` encadeado de `.`, `/`, `-` e espaço, que roda igual no SQLite dos
testes e no PostgreSQL.

## Fora de escopo

- Editar os dados da empresa antes de criar. Continua como hoje: corrige depois, na
  edição da empresa.
- Casar por nome parecido quando não há CNPJ.
- Limpar os grupos com nome repetido que já existem.
- O "Adicionar empresa" dentro de um grupo, que também lista sugestões, continua
  com o nome informado pelo cliente. O parâmetro novo do service é opcional, e
  estender para lá é uma linha.
- O CNPJ das empresas antigas, que nunca foi normalizado na produção, fica como está.

## Decidido em 24/12/2026

1. **Nome da empresa:** razão social da Receita, com o nome digitado pelo cliente
   como reserva. Vale para grupo novo e grupo existente nas Solicitações. Quem
   consulta é o front, pelos motivos em "Nomes vindos da Receita".
2. **Nome de grupo repetido:** impede. O back devolve `409`, e o front mostra a
   mensagem e trava o botão. Vale nas Solicitações, no "Novo grupo" (+) e no
   renomear do "Editar" (o + pedido pelo operador; o renomear entra pela mesma
   regra, senão bastaria criar com outro nome e renomear).
3. **Filial:** o grupo da empresa de mesma raiz já vem escolhido, com a mensagem
   "Parece filial de X, do grupo Y". Nada é vinculado sozinho, só o clique da
   pessoa vincula.
4. **CNPJ antigo sem normalização na produção:** não se mexe. A busca por dígitos
   serve para os próximos casos e também enxerga os antigos com máscara.
5. **Changelog:** v1.30.0, separada da Helô pública (v1.29.0). As duas sobem
   juntas para a produção, depois da homologação.
