'use client';

import axios from "axios";

export const adminMsApi = axios.create({
    baseURL: `${process.env.NEXT_PUBLIC_BASE_PATH ?? "/admin"}/api/admin/`,
    headers: { "X-Requested-With": "XMLHttpRequest" },
});

// O Next serve as rotas internas sem barra final. O servidor a repõe para o Django.
adminMsApi.interceptors.request.use((config) => {
    config.url = config.url?.replace(/\/$/, "");
    return config;
});

/**
 * Seleciona o realm usado nas chamadas administrativas.
 *
 * Args:
 *     nome: Realm ativo ou null para usar o padrão do Admin-MS.
 */
export function definirRealmAtivo(nome: string | null) {
    if (nome) {
        adminMsApi.defaults.headers.common['X-Realm'] = nome;
    } else {
        delete adminMsApi.defaults.headers.common['X-Realm'];
    }
}
