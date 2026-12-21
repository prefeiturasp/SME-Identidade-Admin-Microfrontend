import { NextRequest, NextResponse } from "next/server";

import { renovarSessao } from "@/lib/auth";
import { lerSessao, NOME_COOKIE_SESSAO } from "@/lib/auth/sessao";

export const dynamic = "force-dynamic";

type Contexto = { params: { rota: string[] } };

const operacoes = new Set([
    "GET clientes", "POST clientes", "PATCH clientes/:id",
    "POST clientes/:id/secret/rotacionar",
    "GET usuarios", "POST usuarios", "PATCH usuarios/:id", "POST usuarios/:id/email",
    "GET realms", "POST realms", "PATCH realms/:id", "GET realms/finalidades",
]);

/**
 * Restringe o destino às operações usadas pelas telas do painel.
 *
 * Args:
 *     metodo: Método HTTP solicitado.
 *     rota: Segmentos já decodificados pelo Next.
 *
 * Returns:
 *     Indica se o método e o caminho podem ser encaminhados.
 */
function permitida(metodo: string, rota: string[]): boolean {
    if (rota.some(parte => !parte.trim() || parte === "." || parte === ".." ||
        /[/\\%?#]/.test(parte))) return false;

    const caminho = [...rota];
    if (caminho.length > 1 && metodo !== "GET") caminho[1] = ":id";
    return operacoes.has(metodo + " " + caminho.join("/"));
}

/**
 * Monta a URL do Admin-MS com paginação apenas para a lista de usuários.
 *
 * Args:
 *     base: URL da API configurada no servidor.
 *     rota: Segmentos da operação permitida.
 *     request: Requisição do painel.
 *
 * Returns:
 *     URL de destino com os parâmetros permitidos.
 *
 * Raises:
 *     TypeError: Se a URL base for inválida.
 */
function montarUrlAdmin(base: string, rota: string[], request: NextRequest): URL {
    const url = new URL(base);
    url.pathname = url.pathname.replace(/\/?$/, "/") + rota.map(encodeURIComponent).join("/") + "/";
    if (request.method === "GET" && rota[0] === "usuarios") {
        for (const chave of ["page", "limite"]) {
            const valor = request.nextUrl.searchParams.get(chave);
            if (valor) url.searchParams.set(chave, valor);
        }
    }
    return url;
}

/**
 * Envia a operação ao Admin-MS usando apenas as credenciais do servidor.
 *
 * Args:
 *     request: Requisição autorizada do painel.
 *     url: Destino da operação no Admin-MS.
 *     clientId: Identificador do consumidor da API.
 *     clientSecret: Credencial privada do consumidor.
 *
 * Returns:
 *     Resposta da API sem os cabeçalhos internos.
 *
 * Raises:
 *     Error: Se a comunicação falhar ou a resposta contiver a credencial.
 */
async function enviarAoAdmin(request: NextRequest, url: URL, clientId: string, clientSecret: string) {
    const headers = new Headers({
        "X-Client-Id": clientId,
        "X-Client-Secret": clientSecret,
        Accept: "application/json",
    });
    const realm = request.headers.get("X-Realm");
    if (realm) headers.set("X-Realm", realm);
    const body = request.method === "GET" ? undefined : await request.text() || undefined;
    if (body) headers.set("Content-Type", "application/json");

    const resposta = await fetch(url, {
        method: request.method, headers, body, cache: "no-store", redirect: "error",
        signal: AbortSignal.timeout(30000),
    });
    if (resposta.status >= 500) {
        throw new Error("O Admin-MS retornou um erro de servidor.");
    }
    const conteudo = await resposta.text();
    if (conteudo.includes(clientSecret)) {
        throw new Error("A resposta do Admin-MS contém a credencial do consumidor.");
    }
    return new NextResponse(conteudo || null, {
        status: resposta.status,
        headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" },
    });
}

/**
 * Encaminha operações de uma sessão administrativa ativa ao Admin-MS.
 *
 * Args:
 *     request: Requisição do painel com cookie assinado após a validação da role.
 *     contexto: Segmentos da rota interna do painel.
 *
 * Returns:
 *     Resposta JSON da API ou erro sem detalhes de conexão e credenciais.
 */
async function encaminhar(request: NextRequest, contexto: Contexto) {
    const { rota } = contexto.params;
    if (!permitida(request.method, rota)) {
        return NextResponse.json({ detail: "Operação indisponível." }, { status: 404 });
    }

    const sessao = lerSessao(request.cookies.get(NOME_COOKIE_SESSAO)?.value);
    if (!sessao) return NextResponse.json({ detail: "Sem sessão." }, { status: 401 });

    const origem = request.headers.get("sec-fetch-site");
    if ((origem && origem !== "same-origin") ||
        request.headers.get("x-requested-with") !== "XMLHttpRequest") {
        return NextResponse.json({ detail: "Origem não permitida." }, { status: 403 });
    }

    const { ADMIN_MS_URL, ADMIN_CLIENT_ID, ADMIN_CLIENT_SECRET } = process.env;
    if (!ADMIN_MS_URL || !ADMIN_CLIENT_ID || !ADMIN_CLIENT_SECRET) {
        return NextResponse.json({ detail: "Admin não configurado." }, { status: 503 });
    }

    try {
        if (await renovarSessao(sessao.sid) !== "valida") {
            return NextResponse.json({ detail: "Sessão encerrada." }, { status: 401 });
        }
    } catch {
        return NextResponse.json({ detail: "SSO indisponível." }, { status: 503 });
    }

    try {
        const url = montarUrlAdmin(ADMIN_MS_URL, rota, request);
        return await enviarAoAdmin(request, url, ADMIN_CLIENT_ID, ADMIN_CLIENT_SECRET);
    } catch {
        return NextResponse.json({ detail: "Admin indisponível." }, { status: 502 });
    }
}

export { encaminhar as GET, encaminhar as POST, encaminhar as PATCH };
