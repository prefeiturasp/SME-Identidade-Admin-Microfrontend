import { afterEach, describe, expect, it } from "vitest";

import { adminMsApi, definirRealmAtivo } from "./axios-admin";

describe("definirRealmAtivo", () => {
    afterEach(() => {
        definirRealmAtivo(null);
    });

    it("envia o realm de trabalho no header X-Realm", () => {
        definirRealmAtivo("sme-apps");

        expect(adminMsApi.defaults.headers.common["X-Realm"]).toBe("sme-apps");
    });

    it("remove o header quando nenhum realm é informado", () => {
        definirRealmAtivo("sme-apps");
        definirRealmAtivo(null);

        expect(adminMsApi.defaults.headers.common["X-Realm"]).toBeUndefined();
    });
});

it("envia a chamada ao Next sem as credenciais de serviço", async () => {
    await adminMsApi.get("usuarios/", {
        adapter: async config => {
            expect(adminMsApi.getUri(config)).toBe("/admin/api/admin/usuarios");
            expect(config.headers.has("X-Client-Id")).toBe(false);
            expect(config.headers.has("X-Client-Secret")).toBe(false);
            expect(config.headers.get("X-Requested-With")).toBe("XMLHttpRequest");
            return { data: [], status: 200, statusText: "OK", headers: {}, config };
        },
    });
});
