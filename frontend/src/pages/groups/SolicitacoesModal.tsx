import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { getApiError } from "../../lib/apiError";
import { formatCnpj, onlyDigits } from "../../lib/documents";
import { avisaQueSolicitacoesMudaram } from "../../lib/solicitacoesDeVinculo";
import {
  Alert,
  Button,
  Icon,
  Input,
  Modal,
  RadioCards,
  Selector,
  Spinner,
  Textarea,
} from "../../components/ui";
import {
  createCompanyFromSuggestion,
  createGroupFromSuggestion,
  getCompanySuggestions,
  linkSuggestedClients,
  type CompanySuggestion,
  type EmpresaJaCadastrada,
  type GroupResponse,
} from "../../services/groupService";
import { lookupCnpj } from "../../services/equipmentService";

/**
 * Solicitações de vínculo — clientes que informaram a empresa no onboarding e
 * esperam a equipe (admin OU técnico) dizer a qual empresa pertencem.
 *
 * O CNPJ que o cliente digita é autodeclarado: nada aqui liga ninguém sozinho.
 * A tela só encurta o caminho — se já existe empresa com aquele CNPJ, ela
 * aparece pronta para "Vincular"; se não existe, a equipe escolhe o grupo e
 * cria. Em qualquer caso a pessoa confere a lista de clientes antes.
 */

const NOVA = "__nova__";

function chave(s: CompanySuggestion): string {
  return [s.company_name, s.cnpj, s.city, s.state, s.address].join("|");
}

/**
 * As que já têm empresa cadastrada vêm primeiro: resolvem-se num clique, e é
 * nelas que a notificação de um cadastro novo costuma cair. Na homologação,
 * com 36 pendências herdadas, a do aviso ficava em 27º na ordem alfabética.
 */
function ordena(lista: CompanySuggestion[]): CompanySuggestion[] {
  return [...lista].sort(
    (a, b) =>
      Number(b.existing_companies.length > 0) - Number(a.existing_companies.length > 0) ||
      a.company_name.localeCompare(b.company_name, "pt-BR", { sensitivity: "base" }),
  );
}

/**
 * Possível filial (mesma raiz de CNPJ), só quando não há empresa com o mesmo
 * CNPJ. O grupo só vem escolhido se todas as da mesma raiz estão num grupo só;
 * em grupos diferentes, escolher um seria palpite, e a equipe decide.
 */
function filialDa(s: CompanySuggestion): {
  umGrupo?: EmpresaJaCadastrada;
  gruposDiferentes: EmpresaJaCadastrada[];
} {
  const raiz = s.existing_companies.length > 0 ? [] : s.same_root_companies;
  const grupos = new Set(raiz.map((e) => e.group_id));
  if (grupos.size === 1) return { umGrupo: raiz[0], gruposDiferentes: [] };
  return { gruposDiferentes: grupos.size > 1 ? raiz : [] };
}

/** "A", "A e B", "A, B e C". */
function listaPtBr(itens: string[]): string {
  if (itens.length < 2) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

function casa(s: CompanySuggestion, termo: string): boolean {
  const t = termo.trim().toLowerCase();
  if (!t) return true;
  if (s.company_name.toLowerCase().includes(t)) return true;
  if (s.clients.some((c) => c.name.toLowerCase().includes(t) || c.email.toLowerCase().includes(t))) {
    return true;
  }
  const digitos = onlyDigits(t);
  return digitos.length > 0 && onlyDigits(s.cnpj ?? "").includes(digitos);
}

/**
 * O que a Receita diz do CNPJ declarado. A razão social vira o nome da empresa
 * criada e o nome fantasia sugere o do grupo novo (decidido em 24/12/2026).
 * Falhar não é erro de tela: fica o nome que o cliente informou.
 */
type Receita = {
  estado: "sem-cnpj" | "consultando" | "pronta" | "falhou";
  razaoSocial: string;
  fantasia: string;
};

/**
 * Consulta a Receita uma vez por solicitação aberta, na primeira vez em que
 * criar empresa vira possível (`ligado`). Enquanto não responde, o estado é
 * "consultando" e o botão de criar espera: o nome enviado não depende da
 * pressa de quem clica.
 */
function useReceita(cnpj: string | null, ligado: boolean): Receita {
  const digitos = onlyDigits(cnpj ?? "");
  const temCnpj = digitos.length === 14;
  const [receita, setReceita] = useState<Receita>({
    estado: temCnpj ? "consultando" : "sem-cnpj",
    razaoSocial: "",
    fantasia: "",
  });
  const consultou = useRef(false);

  // Sem limpeza que descarte a resposta: com a ref barrando a 2ª consulta, a
  // resposta descartada deixava o botão esperando para sempre (no modo estrito
  // do React, que roda o efeito duas vezes, e ao trocar de empresa existente
  // para nova no meio da consulta). Cada solicitação aberta tem o seu próprio
  // componente (`key`), então a resposta atrasada não cai em outra.
  useEffect(() => {
    if (!ligado || !temCnpj || consultou.current) return;
    consultou.current = true;
    lookupCnpj(digitos)
      .then((info) =>
        setReceita({
          estado: "pronta",
          razaoSocial: (info.company_name ?? "").trim(),
          fantasia: (info.trade_name ?? "").trim(),
        }),
      )
      .catch(() => setReceita({ estado: "falhou", razaoSocial: "", fantasia: "" }));
  }, [ligado, temCnpj, digitos]);

  return receita;
}

function nomeDaEmpresa(
  receita: Receita,
  s: CompanySuggestion,
): { nome: string; origem: "receita" | "cliente" } {
  return receita.razaoSocial
    ? { nome: receita.razaoSocial, origem: "receita" }
    : { nome: s.company_name, origem: "cliente" };
}

/**
 * O nome sugerido para o grupo novo: o fantasia é o mais curto, a razão social
 * vem em seguida e o nome do cliente fica de reserva. A equipe edita à vontade.
 */
function nomeSugeridoDoGrupo(receita: Receita, s: CompanySuggestion): { nome: string; ajuda: string } {
  if (receita.fantasia) return { nome: receita.fantasia, ajuda: "Sugestão: nome fantasia na Receita." };
  if (receita.razaoSocial) {
    return { nome: receita.razaoSocial, ajuda: "Sugestão: razão social na Receita." };
  }
  return { nome: s.company_name, ajuda: "Sugestão: nome informado pelo cliente." };
}

const chaveDoNome = (nome: string) => nome.trim().toLocaleLowerCase("pt-BR");

/**
 * "Grupo novo" dentro da solicitação: só nome e descrição, como no "+" da
 * página. Nada é gravado antes do clique em "Criar grupo e vincular", e o nome
 * que já existe trava o botão (o servidor recusa do mesmo jeito).
 */
function FormularioDoGrupoNovo({
  solicitacao,
  grupos,
  sugestao,
  nomeDaEmpresaNova,
  onVoltar,
  onConcluido,
  onRecusado,
}: {
  solicitacao: CompanySuggestion;
  grupos: GroupResponse[];
  sugestao: { nome: string; ajuda: string };
  nomeDaEmpresaNova: string;
  onVoltar: () => void;
  onConcluido: () => void;
  onRecusado?: () => void;
}) {
  const [nome, setNome] = useState(sugestao.nome);
  const [descricao, setDescricao] = useState("");
  const [erroNome, setErroNome] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  // O estado só muda no próximo render; a ref barra o segundo clique na hora.
  const enviando = useRef(false);
  const idTitulo = useId();
  const idAviso = useId();

  const repetido = chaveDoNome(nome)
    ? grupos.find((g) => chaveDoNome(g.name) === chaveDoNome(nome))
    : undefined;

  const criar = async () => {
    if (enviando.current || repetido) return;
    const limpo = nome.trim();
    if (!limpo) {
      setErroNome("Dê um nome ao grupo.");
      return;
    }
    if (limpo.length > 255) {
      setErroNome("O nome do grupo pode ter até 255 caracteres.");
      return;
    }
    setErroNome(null);
    setErro(null);
    enviando.current = true;
    setSalvando(true);
    try {
      const desc = descricao.trim();
      const r = await createGroupFromSuggestion(
        desc ? { name: limpo, description: desc } : { name: limpo },
        solicitacao,
        solicitacao.clients.map((c) => c.id),
        nomeDaEmpresaNova,
      );
      toast.success(
        `Grupo "${r.group.name}" criado, com a empresa "${r.company.name}" e ${r.linked_clients.length} cliente(s) vinculado(s).`,
      );
      avisaQueSolicitacoesMudaram();
      onConcluido();
    } catch (err) {
      setErro(getApiError(err, "Não foi possível criar o grupo."));
      // 409: alguém criou o grupo (ou vinculou o cliente) depois que a lista
      // carregou. A página recarrega os grupos para o "escolha-o na lista"
      // achar o que o aviso diz.
      if ((err as { response?: { status?: number } })?.response?.status === 409) {
        onRecusado?.();
      }
    } finally {
      enviando.current = false;
      setSalvando(false);
    }
  };

  // Formulário de verdade: o Enter no nome cria, e o leitor de tela anuncia
  // "Grupo novo" ao entrar. O foco começa no nome (`autoFocus`).
  return (
    <form
      aria-labelledby={idTitulo}
      onSubmit={(e) => {
        e.preventDefault();
        void criar();
      }}
      className="space-y-3 rounded-lg border border-borda p-4"
    >
      <h3 id={idTitulo} className="text-sm font-medium text-conteudo-heading">
        Grupo novo
      </h3>
      <Input
        autoFocus
        label="Nome do grupo"
        value={nome}
        onChange={(e) => {
          setNome(e.target.value);
          setErroNome(null);
        }}
        error={erroNome ?? undefined}
        hint={sugestao.ajuda}
      />
      <Textarea
        label="Descrição"
        value={descricao}
        onChange={(e) => setDescricao(e.target.value)}
        rows={2}
      />
      <p className="text-sm text-conteudo">
        {`A empresa "${nomeDaEmpresaNova}" será criada neste grupo.`}
      </p>
      {repetido && (
        <div id={idAviso}>
          <Alert variant="warning" title="Nome em uso.">
            {`Já existe um grupo chamado "${repetido.name}". Volte e escolha-o na lista.`}
          </Alert>
        </div>
      )}
      {erro && (
        <Alert variant="danger" title="Não foi possível criar o grupo.">{erro}</Alert>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onVoltar} disabled={salvando}>
          Voltar
        </Button>
        <Button
          type="submit"
          size="sm"
          loading={salvando}
          disabled={!!repetido}
          aria-describedby={repetido ? idAviso : undefined}
        >
          Criar grupo e vincular
        </Button>
      </div>
    </form>
  );
}

function DetalheDaSolicitacao({
  solicitacao,
  grupos,
  onVoltar,
  onConcluido,
  onRecarregarGrupos,
}: {
  solicitacao: CompanySuggestion;
  grupos: GroupResponse[];
  onVoltar: () => void;
  onConcluido: () => void;
  onRecarregarGrupos?: () => void;
}) {
  const existentes = solicitacao.existing_companies;
  // O grupo da possível filial já vem escolhido, mas nada é gravado antes do
  // clique. Em grupos diferentes, nenhum vem escolhido (ver `filialDa`).
  const { umGrupo: filial, gruposDiferentes } = filialDa(solicitacao);
  const [destino, setDestino] = useState<string>(existentes[0]?.id ?? NOVA);
  const [grupo, setGrupo] = useState<string | null>(filial?.group_id ?? null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Sem grupo escolhido, o clique pergunta se é para criar um grupo novo, em
  // vez de dar erro: é a empresa que ainda não tem grupo nenhum.
  const [etapa, setEtapa] = useState<"escolha" | "pergunta" | "grupo-novo">("escolha");
  // Trocar de etapa tira da tela o botão que tinha o foco. Ao voltar para a
  // escolha, o foco vai para o seletor de grupo, e não se perde no <body>.
  const seletor = useRef<HTMLDivElement>(null);
  const voltando = useRef(false);
  const voltaParaEscolha = () => {
    voltando.current = true;
    setEtapa("escolha");
  };
  useEffect(() => {
    if (etapa !== "escolha" || !voltando.current) return;
    voltando.current = false;
    seletor.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [etapa]);

  const ids = solicitacao.clients.map((c) => c.id);
  const criandoNova = destino === NOVA;
  const receita = useReceita(solicitacao.cnpj, criandoNova);
  const empresaNova = nomeDaEmpresa(receita, solicitacao);
  const esperandoReceita = criandoNova && receita.estado === "consultando";

  const confirmar = async () => {
    setErro(null);
    if (criandoNova && !grupo) {
      setEtapa("pergunta");
      return;
    }
    setSalvando(true);
    try {
      if (criandoNova) {
        const r = await createCompanyFromSuggestion(grupo!, solicitacao, ids, empresaNova.nome);
        toast.success(
          r.company_created
            ? `Empresa "${r.company.name}" criada e ${r.linked_clients.length} cliente(s) vinculado(s).`
            : `${r.linked_clients.length} cliente(s) vinculado(s) a "${r.company.name}", que já existia neste grupo.`,
        );
      } else {
        const empresa = existentes.find((e) => e.id === destino)!;
        const r = await linkSuggestedClients(empresa.group_id, empresa.id, ids);
        toast.success(`${r.linked_clients.length} cliente(s) vinculado(s) a "${r.company.name}".`);
      }
      avisaQueSolicitacoesMudaram();
      onConcluido();
    } catch (err) {
      setErro(getApiError(err, "Não foi possível concluir o vínculo."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm font-medium text-conteudo-heading">{solicitacao.company_name}</p>
        <div className="flex flex-wrap gap-x-3 text-xs text-conteudo-muted mt-0.5">
          {solicitacao.cnpj && <span>{formatCnpj(solicitacao.cnpj)}</span>}
          {solicitacao.city && (
            <span>{solicitacao.city}{solicitacao.state ? ` - ${solicitacao.state}` : ""}</span>
          )}
        </div>
      </div>

      <div>
        <p className="text-xs text-conteudo-muted mb-1.5">
          {solicitacao.clients.length === 1
            ? "Cliente que informou esta empresa:"
            : `${solicitacao.clients.length} clientes informaram esta empresa:`}
        </p>
        <ul className="max-h-40 overflow-y-auto divide-y divide-borda rounded border border-borda">
          {solicitacao.clients.map((c) => (
            <li key={c.id} className="px-3 py-2">
              <p className="text-sm text-conteudo truncate">{c.name}</p>
              <p className="text-xs text-conteudo-muted truncate">{c.email}</p>
            </li>
          ))}
        </ul>
      </div>

      {etapa !== "escolha" ? null : existentes.length > 0 ? (
        <RadioCards
          name="destino-da-solicitacao"
          label="Vincular a"
          layout="linha"
          value={destino}
          onChange={setDestino}
          options={[
            ...existentes.map((e) => ({
              value: e.id,
              label: `${e.name} (grupo ${e.group_name})`,
            })),
            { value: NOVA, label: "Cadastrar como empresa nova" },
          ]}
        />
      ) : (
        <Alert
          variant="info"
          title={
            solicitacao.cnpj
              ? "Nenhuma empresa cadastrada com este CNPJ."
              : "O cliente não informou o CNPJ."
          }
        >
          Escolha o grupo e a empresa será criada com os dados informados pelo cliente.
        </Alert>
      )}

      {gruposDiferentes.length > 0 && etapa === "escolha" && (
        <Alert variant="info" title="Parece filial de empresas de grupos diferentes.">
          {`Mesma raiz de CNPJ de ${listaPtBr(
            gruposDiferentes.map((e) => `${e.name} (grupo ${e.group_name})`),
          )}. Escolha o grupo certo na lista.`}
        </Alert>
      )}

      {filial && etapa === "escolha" && (
        <Alert
          variant="info"
          title={`Parece filial de "${filial.name}", do grupo ${filial.group_name}.`}
        >
          Mesma raiz de CNPJ. O grupo dela já vem escolhido. Nada é vinculado até você
          clicar em "Criar empresa e vincular". Troque o grupo se não for.
        </Alert>
      )}

      {criandoNova && etapa !== "grupo-novo" && (
        <div className="text-sm">
          {esperandoReceita ? (
            <p className="text-conteudo-muted">Consultando o CNPJ na Receita...</p>
          ) : (
            <>
              <p className="text-conteudo">{`A empresa será criada como "${empresaNova.nome}".`}</p>
              <p className="text-xs text-conteudo-muted">
                {empresaNova.origem === "receita"
                  ? "Nome: razão social na Receita."
                  : "Nome: informado pelo cliente."}
              </p>
            </>
          )}
        </div>
      )}

      {criandoNova && etapa === "escolha" && (
        <div ref={seletor}>
          <Selector
            variant="form"
            label="Grupo da empresa nova"
            value={grupo}
            onChange={(v) => setGrupo(v)}
            options={grupos.map((g) => ({ value: g.id, label: g.name }))}
            // Com busca, o gatilho só mostra o nome que recebe aqui; sem isto ele
            // dizia "Selecionado" e a equipe não via qual grupo estava escolhido.
            selectedLabel={grupos.find((g) => g.id === grupo)?.name ?? null}
            placeholder="Escolha o grupo"
            searchable
          />
        </div>
      )}

      {etapa === "pergunta" && (
        // Com empresa já cadastrada (em algum grupo), "ainda não tem grupo"
        // seria falso: a pessoa só não escolheu o grupo da empresa nova.
        <Alert
          variant="info"
          title={
            existentes.length > 0
              ? "Falta escolher o grupo da empresa nova."
              : "Esta empresa ainda não tem grupo."
          }
        >
          <p>
            {existentes.length > 0
              ? "Escolha um grupo na lista ou crie um grupo novo."
              : "Quer criar um grupo novo para ela?"}
          </p>
          <div className="flex justify-end gap-2 mt-2">
            <Button size="sm" variant="ghost" onClick={voltaParaEscolha}>
              Escolher na lista
            </Button>
            <Button size="sm" autoFocus onClick={() => setEtapa("grupo-novo")}>
              Criar grupo novo
            </Button>
          </div>
        </Alert>
      )}

      {etapa === "grupo-novo" && (
        <FormularioDoGrupoNovo
          solicitacao={solicitacao}
          grupos={grupos}
          sugestao={nomeSugeridoDoGrupo(receita, solicitacao)}
          nomeDaEmpresaNova={empresaNova.nome}
          onVoltar={voltaParaEscolha}
          onConcluido={onConcluido}
          onRecusado={onRecarregarGrupos}
        />
      )}

      {erro && (
        <Alert variant="danger" title="Não foi possível vincular.">{erro}</Alert>
      )}

      {etapa === "escolha" && (
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={onVoltar} disabled={salvando}>
            Voltar
          </Button>
          <Button size="sm" loading={salvando} disabled={esperandoReceita} onClick={confirmar}>
            {criandoNova ? "Criar empresa e vincular" : "Vincular"}
          </Button>
        </div>
      )}
    </div>
  );
}

export function SolicitacoesModal({
  grupos,
  onClose,
  onMudou,
  onRecarregarGrupos,
}: {
  grupos: GroupResponse[];
  onClose: () => void;
  /** Depois de cada vínculo — a página recarrega a contagem dos grupos. */
  onMudou: () => void;
  /** Quando o servidor recusa por a lista de grupos estar velha (409). */
  onRecarregarGrupos?: () => void;
}) {
  const [solicitacoes, setSolicitacoes] = useState<CompanySuggestion[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aberta, setAberta] = useState<CompanySuggestion | null>(null);
  const [busca, setBusca] = useState("");

  const carregar = useCallback(() => {
    setErro(null);
    getCompanySuggestions()
      .then(setSolicitacoes)
      .catch((err) => {
        setSolicitacoes([]);
        setErro(getApiError(err, "Não foi possível carregar as solicitações."));
      });
  }, []);

  useEffect(() => { carregar(); }, [carregar]);

  const visiveis = solicitacoes ? ordena(solicitacoes).filter((s) => casa(s, busca)) : [];

  return (
    <Modal open onClose={onClose} title="Solicitações de vínculo" size="2xl">
      {aberta ? (
        <DetalheDaSolicitacao
          key={chave(aberta)}
          solicitacao={aberta}
          grupos={grupos}
          onRecarregarGrupos={onRecarregarGrupos}
          onVoltar={() => setAberta(null)}
          onConcluido={() => {
            setAberta(null);
            setSolicitacoes(null);
            carregar();
            onMudou();
          }}
        />
      ) : solicitacoes === null ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : erro ? (
        <Alert variant="danger" title="Erro">{erro}</Alert>
      ) : solicitacoes.length === 0 ? (
        <div className="text-center py-8 text-sm text-conteudo-muted">
          Nenhuma solicitação pendente. Quando um cliente informar a empresa no
          cadastro, ela aparece aqui.
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-conteudo-muted">
            Clientes que informaram a empresa no cadastro e ainda não foram
            vinculados. Confira e vincule — o cliente só passa a ver os dados da
            empresa depois disso.
          </p>
          <Input
            aria-label="Buscar solicitação por empresa, CNPJ ou cliente"
            placeholder="Buscar por empresa, CNPJ ou cliente..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {visiveis.length === 0 ? (
            <div className="text-center py-6 text-sm text-conteudo-muted">
              Nenhuma solicitação encontrada.
            </div>
          ) : (
          <ul className="divide-y divide-borda rounded-lg border border-borda overflow-hidden">
            {visiveis.map((s) => {
              const existente = s.existing_companies[0];
              const { umGrupo: filial, gruposDiferentes } = filialDa(s);
              return (
                <li
                  key={chave(s)}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-conteudo-heading truncate">{s.company_name}</p>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-conteudo-muted mt-0.5">
                      {s.cnpj && <span>{formatCnpj(s.cnpj)}</span>}
                      <span className="flex items-center gap-1">
                        <Icon name="users" size={14} />
                        {s.client_count} cliente{s.client_count !== 1 ? "s" : ""}
                      </span>
                    </div>
                    <p className="text-xs mt-1 text-conteudo-muted">
                      {existente
                        ? `Empresa já cadastrada: ${existente.name} (grupo ${existente.group_name})`
                        : filial
                          ? `Parece filial de ${filial.name} (grupo ${filial.group_name})`
                          : gruposDiferentes.length > 0
                            ? "Parece filial de empresas de grupos diferentes"
                            : "Empresa ainda não cadastrada"}
                    </p>
                  </div>
                  <Button size="sm" className="shrink-0" onClick={() => setAberta(s)}>
                    {existente ? "Vincular" : "Cadastrar e vincular"}
                  </Button>
                </li>
              );
            })}
          </ul>
          )}
        </div>
      )}
    </Modal>
  );
}
