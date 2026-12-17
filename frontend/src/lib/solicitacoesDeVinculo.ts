import { useCallback, useEffect, useState } from "react";
import { getSuggestionCount } from "../services/groupService";

/**
 * Solicitações de vínculo: clientes que informaram a empresa no onboarding e
 * esperam a equipe decidir a qual empresa cadastrada eles pertencem.
 *
 * O número aparece ao lado de "Grupos" no menu. Ele se atualiza sozinho de
 * três jeitos, para a equipe não precisar recarregar a página:
 *
 * - a cada 30 segundos — o mesmo ritmo do sino de notificações;
 * - quando a aba volta a ficar visível (quem deixou o sistema aberto em outra
 *   aba vê o número certo ao voltar, sem esperar o próximo ciclo);
 * - na hora, quando a própria tela vincula alguém (o evento abaixo).
 */
export const EVENTO_SOLICITACOES_MUDARAM = "helphs:solicitacoes-de-vinculo";

/** Pede ao menu que reconte agora — chamar depois de vincular ou criar empresa. */
export function avisaQueSolicitacoesMudaram(): void {
  window.dispatchEvent(new Event(EVENTO_SOLICITACOES_MUDARAM));
}

const INTERVALO_MS = 30_000;

/** Quantos clientes esperam vínculo. `ativo=false` (cliente) não consulta nada. */
export function useSolicitacoesPendentes(ativo: boolean): number {
  const [pendentes, setPendentes] = useState(0);

  const contar = useCallback(() => {
    getSuggestionCount()
      .then((r) => setPendentes(r.pending_clients))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!ativo) {
      setPendentes(0);
      return;
    }
    contar();
    const intervalo = setInterval(contar, INTERVALO_MS);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") contar();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener(EVENTO_SOLICITACOES_MUDARAM, contar);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener(EVENTO_SOLICITACOES_MUDARAM, contar);
    };
  }, [ativo, contar]);

  return pendentes;
}
