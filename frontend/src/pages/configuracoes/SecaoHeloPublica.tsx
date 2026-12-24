import { useEffect, useState } from "react";
import { Alert, Card, Spinner, Switch } from "../../components/ui";
import { getApiError } from "../../lib/apiError";
import {
  defineHeloPublica,
  leHeloPublica,
  type InterruptorDaHeloPublica,
} from "../../services/configuracoesService";

/** "dd/mm/aaaa hh:mm", no horário de São Paulo, o mesmo do resto do sistema. */
function quando(iso: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const v = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((p) => p.type === tipo)?.value;
  return `${v("day")}/${v("month")}/${v("year")} ${v("hour")}:${v("minute")}`;
}

function ultimaMudanca(estado: InterruptorDaHeloPublica): string {
  if (!estado.atualizado_em) return "Ainda não foi ligada.";
  const por = estado.atualizado_por ? `, por ${estado.atualizado_por}` : "";
  return `Última mudança: ${quando(estado.atualizado_em)}${por}`;
}

/**
 * A seção "Helô pública" da tela de Configurações: o interruptor da bolinha
 * da landing (desenho de 23/12/2026, 5.9). Desligada por padrão.
 *
 * Tocar grava na hora, sem botão de salvar. Enquanto salva, o interruptor não
 * aceita outro toque; se der erro, volta ao que era e diz o motivo.
 */
export function SecaoHeloPublica() {
  const [estado, setEstado] = useState<InterruptorDaHeloPublica | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    leHeloPublica()
      .then(setEstado)
      .catch((e: unknown) =>
        setErro(getApiError(e, "Não foi possível carregar o estado da Helô pública."))
      )
      .finally(() => setCarregando(false));
  }, []);

  async function muda(ligada: boolean) {
    if (!estado || salvando) return;
    const antes = estado;
    setErro(null);
    setSalvando(true);
    setEstado({ ...antes, ligada });
    try {
      setEstado(await defineHeloPublica(ligada));
    } catch (e) {
      setEstado(antes);
      setErro(getApiError(e, "Não foi possível salvar. Tente de novo."));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-conteudo-heading">Helô pública</h2>

      {erro && <Alert variant="danger">{erro}</Alert>}

      {carregando ? (
        <div className="flex h-32 items-center justify-center">
          <Spinner size="lg" />
        </div>
      ) : (
        estado && (
          <Card className="space-y-3">
            <Switch
              checked={estado.ligada}
              disabled={salvando}
              onChange={(ligada) => void muda(ligada)}
              label="Mostrar a Helô na página inicial"
            />
            <p className="text-sm text-conteudo-muted">
              Com a Helô ligada, a bolinha dela aparece no canto da página inicial para quem ainda
              não entrou no sistema. A Helô dentro dos chamados não muda.
            </p>
            <p className="text-xs text-conteudo-muted">{ultimaMudanca(estado)}</p>
          </Card>
        )
      )}
    </div>
  );
}
