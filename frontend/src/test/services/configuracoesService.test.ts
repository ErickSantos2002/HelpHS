import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../../services/api";
import {
  defineHeloPublica,
  leHeloPublica,
  type InterruptorDaHeloPublica,
} from "../../services/configuracoesService";

afterEach(() => {
  vi.restoreAllMocks();
});

const estado: InterruptorDaHeloPublica = {
  ligada: true,
  atualizado_em: "2026-12-24T12:00:00Z",
  atualizado_por: "Admin",
};

describe("configuracoesService", () => {
  it("lê o interruptor da Helô pública com a sessão", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: estado });

    await expect(leHeloPublica()).resolves.toEqual(estado);
    expect(get).toHaveBeenCalledWith("/configuracoes/helo-publica");
  });

  it("define o interruptor mandando só o booleano", async () => {
    const put = vi.spyOn(api, "put").mockResolvedValue({ data: estado });

    await expect(defineHeloPublica(false)).resolves.toEqual(estado);
    expect(put).toHaveBeenCalledWith("/configuracoes/helo-publica", {
      ligada: false,
    });
  });
});
