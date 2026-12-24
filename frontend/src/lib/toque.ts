/**
 * Onde o toque é o jeito principal de apontar (celular, tablet) não existe
 * Shift: Enter pula linha e só o botão envia. Decidido em 22/12/2026.
 *
 * Vale para o chat do chamado e para a Helô pública da landing.
 */
export function toqueEhOPrincipal(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}
