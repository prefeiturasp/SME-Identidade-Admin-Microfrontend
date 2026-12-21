// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { assinarSessao } from "@/lib/auth/sessao";
import { renovarSessao } from "@/lib/auth";
import { GET, PATCH, POST } from "./route";

vi.mock("@/lib/auth", () => ({ renovarSessao: vi.fn() }));
const enviar = vi.fn();
const segredo = "credencial-apenas-no-servidor";

/**
 * Monta uma requisição autenticada para o painel.
 *
 * Args:
 *     method: Método do painel.
 *     body: Conteúdo JSON opcional.
 *
 * Returns:
 *     Requisição com sessão assinada e realm selecionado.
 */
function requisicao(method = "GET", body?: string) {
    const cookie = assinarSessao({
        sid: "s1", login: "ana", nome: "Ana", email: "", rf: "",
        exp: Math.floor(Date.now() / 1000) + 60,
    });
    return new NextRequest("https://painel.local/admin/api/admin/usuarios?page=2&limite=10&extra=1", {
        method, body,
        headers: {
            cookie: "admin_sessao=" + cookie,
            "X-Requested-With": "XMLHttpRequest",
            "X-Realm": "COTIC",
            "X-Client-Secret": "ignorar",
        },
    });
}

const usuarios = { params: { rota: ["usuarios"] } };

describe("API interna do painel", () => {
    beforeEach(() => {
        vi.stubEnv("SESSION_SECRET", "x".repeat(32));
        vi.stubEnv("ADMIN_MS_URL", "https://admin.local/identidade-admin/api/v1/");
        vi.stubEnv("ADMIN_CLIENT_ID", "painel");
        vi.stubEnv("ADMIN_CLIENT_SECRET", segredo);
        vi.stubGlobal("fetch", enviar);
        vi.mocked(renovarSessao).mockResolvedValue("valida");
    });
    afterEach(() => {
        vi.resetAllMocks();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it("envia credenciais somente ao destino configurado e preserva paginação e realm", async () => {
        enviar.mockResolvedValue(Response.json([], { headers: { "X-Client-Secret": segredo } }));
        const resposta = await GET(requisicao(), usuarios);
        expect(renovarSessao).toHaveBeenCalledWith("s1");
        const [url, config] = enviar.mock.calls[0];
        expect(url.href).toBe("https://admin.local/identidade-admin/api/v1/usuarios/?page=2&limite=10");
        expect(config).toMatchObject({ cache: "no-store", redirect: "error" });
        expect(config.headers.get("X-Realm")).toBe("COTIC");
        expect(config.headers.get("X-Client-Id")).toBe("painel");
        expect(config.headers.get("X-Client-Secret")).toBe(segredo);
        expect(config.headers.has("cookie")).toBe(false);
        expect(resposta.headers.has("X-Client-Secret")).toBe(false);
        expect(await resposta.json()).toEqual([]);
    });

    it("preserva PATCH sem conteúdo e erros de validação do Django", async () => {
        enviar.mockResolvedValueOnce(new Response(null, { status: 204 }));
        const request = requisicao("PATCH", '{"habilitado":false}');
        expect((await PATCH(request, { params: { rota: ["realms", "Meu Realm"] } })).status).toBe(204);
        expect(enviar.mock.calls[0][0].pathname).toBe("/identidade-admin/api/v1/realms/Meu%20Realm/");
        expect(enviar.mock.calls[0][1].body).toBe('{"habilitado":false}');
        enviar.mockResolvedValueOnce(Response.json({ detail: "Dados inválidos" }, { status: 400 }));
        const resposta = await POST(requisicao("POST", "{}"), usuarios);
        expect(resposta.status).toBe(400);
        expect(await resposta.json()).toEqual({ detail: "Dados inválidos" });
    });

    it("bloqueia cookie inválido, logout e falha no SSO", async () => {
        const req = requisicao();
        req.cookies.clear();
        expect((await GET(req, usuarios)).status).toBe(401);
        expect(renovarSessao).not.toHaveBeenCalled();
        vi.mocked(renovarSessao).mockResolvedValueOnce("encerrada");
        expect((await GET(requisicao(), usuarios)).status).toBe(401);
        vi.mocked(renovarSessao).mockRejectedValueOnce(new Error());
        expect((await GET(requisicao(), usuarios)).status).toBe(503);
        expect(enviar).not.toHaveBeenCalled();
    });

    it("nega origens externas, operações desconhecidas e configuração incompleta", async () => {
        const req = requisicao("POST");
        req.headers.set("sec-fetch-site", "cross-site");
        expect((await POST(req, usuarios)).status).toBe(403);
        for (const rota of [["grupos"], ["usuarios", ".."], ["realms", "a/b"], ["clientes", "%2F"]]) {
            expect((await PATCH(requisicao("PATCH"), { params: { rota } })).status).toBe(404);
        }
        vi.stubEnv("ADMIN_CLIENT_SECRET", "");
        expect((await GET(requisicao(), usuarios)).status).toBe(503);
        expect(enviar).not.toHaveBeenCalled();
    });

    it("oculta detalhes de falhas e credenciais refletidas", async () => {
        enviar.mockRejectedValueOnce(new Error(segredo))
            .mockResolvedValueOnce(Response.json({ detalhe: "Falha interna" }, { status: 500 }))
            .mockResolvedValueOnce(Response.json({ detalhe: segredo }, { status: 400 }));
        for (let i = 0; i < 3; i++) {
            const resposta = await GET(requisicao(), usuarios);
            expect(resposta.status).toBe(502);
            expect(await resposta.json()).toEqual({ detail: "Admin indisponível." });
        }
    });
});
