import type { ComponentType } from "react";
import { SecaoHeloPublica } from "./SecaoHeloPublica";
import { SecaoSla } from "./SecaoSla";

/**
 * As seções da tela de Configurações, na ordem das abas. Uma seção nova é uma
 * linha aqui e um componente que abre com o próprio `h2`. A próxima prevista
 * é a Helô logada.
 *
 * Fica fora do `ConfiguracoesPage.tsx` para aquele arquivo exportar só o
 * componente, como o recarregamento rápido do Vite pede.
 */
export const SECOES_DE_CONFIGURACAO: readonly {
  id: string;
  rotulo: string;
  Componente: ComponentType;
}[] = [
  { id: "sla", rotulo: "SLA", Componente: SecaoSla },
  { id: "helo-publica", rotulo: "Helô pública", Componente: SecaoHeloPublica },
];
