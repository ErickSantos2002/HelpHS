import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui";
import { SECOES_DE_CONFIGURACAO } from "./secoes";

/**
 * Configurações gerais do HelpHS, só para o administrador. Até 23/12/2026 era
 * a tela "Configuração SLA"; virou Configurações, com seções em abas, e o SLA
 * é a primeira, sem mudar nada dentro dele. A `/sla-config` antiga leva para
 * cá, na seção SLA (`App.tsx`).
 *
 * A seção aberta mora na URL (`?secao=<id>`): o link leva direto a ela e o
 * voltar do navegador volta de aba. Sem `secao`, ou com uma que não existe,
 * abre a primeira.
 */
export default function ConfiguracoesPage() {
  const [busca, setBusca] = useSearchParams();
  const pedida = busca.get("secao");
  const aberta = SECOES_DE_CONFIGURACAO.find((s) => s.id === pedida) ?? SECOES_DE_CONFIGURACAO[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-conteudo-heading">Configurações</h1>
        <p className="text-conteudo-muted text-sm mt-0.5">
          Ajustes gerais do HelpHS. Só o administrador vê esta tela.
        </p>
      </div>

      <Tabs value={aberta.id} onChange={(id) => setBusca({ secao: id })}>
        <TabsList>
          {SECOES_DE_CONFIGURACAO.map(({ id, rotulo }) => (
            <TabsTrigger key={id} value={id}>
              {rotulo}
            </TabsTrigger>
          ))}
        </TabsList>
        {SECOES_DE_CONFIGURACAO.map(({ id, Componente }) => (
          <TabsContent key={id} value={id} className="mt-5">
            <Componente />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
