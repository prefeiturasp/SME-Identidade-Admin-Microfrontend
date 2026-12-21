import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, disableClient, getClients, rotateClientSecret, updateClient } from "@/lib/client";
import { useClientCreate } from "./useClientCreate";
import { useClientDelete } from "./useClientDelete";
import { useClientPatch } from "./useClientPatch";
import { useClientRotacionar } from "./useClientRotacionar";
import { QUERY_KEY_LIST_CLIENTS, useClientsList } from "./useClientsList";
import { toast } from "@/lib/toast";
import type { TClientAdmin, TClientCreateRequest } from "@/lib/client/types";

vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock("@/lib/client", () => ({ createClient: vi.fn(), disableClient: vi.fn(), getClients: vi.fn(), rotateClientSecret: vi.fn(), updateClient: vi.fn() }));

const clientMock: TClientAdmin = {
  id: "c1",
  client_id: "portal",
  nome: "Portal",
  habilitado: true,
  client_publico: false,
  conta_servico: true,
  protocolo: "openid-connect",
  redirect_uris: [],
  web_origins: [],
  atributos: {},
};

const clientCreateMock: TClientCreateRequest = {
  client_id: "portal",
  nome: "Portal",
  client_publico: false,
  conta_servico: true,
  redirect_uris: [],
  web_origins: [],
  atributos: {},
};

function wrapper(client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("client mutation hooks", () => {
  beforeEach(() => { vi.clearAllMocks(); });
  afterEach(() => vi.restoreAllMocks());

  it.each([true, false])("cria cliente com conta de serviço igual a %s e fecha formulário", async (contaServico) => {
    const payload = { ...clientCreateMock, conta_servico: contaServico };
    vi.mocked(createClient).mockResolvedValue({ ...clientMock, conta_servico: contaServico });
    const close = vi.fn();
    const { result } = renderHook(() => useClientCreate({ handleCloseModalDataForm: close }), { wrapper: wrapper() });
    result.current.mutationPost.mutate(payload);
    await waitFor(() => expect(result.current.mutationPost.isSuccess).toBe(true));
    expect(createClient).toHaveBeenCalledWith(payload);
    expect(close).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith("Novo Cliente", "Cliente criado com sucesso!");
  });

  it("desativa cliente e apresenta sucesso", async () => {
    vi.mocked(disableClient).mockResolvedValue(null);
    const close = vi.fn();
    const { result } = renderHook(() => useClientDelete({ handleCloseConfirmDelete: close }), { wrapper: wrapper() });
    result.current.mutationDelete.mutate({ id: "c1" });
    await waitFor(() => expect(result.current.mutationDelete.isSuccess).toBe(true));
    expect(toast.success).toHaveBeenCalledWith("Desabilitar Cliente", "Cliente desabilitado com sucesso!");
    expect(close).toHaveBeenCalledOnce();
  });

  it.each([true, false])("atualiza cliente com conta de serviço igual a %s e fecha formulário", async (contaServico) => {
    vi.mocked(updateClient).mockResolvedValue(null);
    const close = vi.fn();
    const { result } = renderHook(() => useClientPatch({ handleCloseModalDataForm: close }), { wrapper: wrapper() });
    result.current.mutationPatch.mutate({ id: "c1", nome: "Portal", conta_servico: contaServico });
    await waitFor(() => expect(result.current.mutationPatch.isSuccess).toBe(true));
    expect(updateClient).toHaveBeenCalledWith("c1", expect.objectContaining({
      nome: "Portal", conta_servico: contaServico,
    }));
    expect(toast.success).toHaveBeenCalledWith("Atualizar Cliente", "Cliente atualizado com sucesso!");
    expect(close).toHaveBeenCalledOnce();
  });

  it("não define conta de serviço em atualização parcial sem o campo", async () => {
    vi.mocked(updateClient).mockResolvedValue(null);
    const { result } = renderHook(() => useClientPatch({ handleCloseModalDataForm: vi.fn() }), { wrapper: wrapper() });
    result.current.mutationPatch.mutate({ id: "c1", nome: "Portal" });
    await waitFor(() => expect(result.current.mutationPatch.isSuccess).toBe(true));
    expect(updateClient).toHaveBeenCalledOnce();
    const [, payload] = vi.mocked(updateClient).mock.calls[0];
    expect(payload.conta_servico).toBeUndefined();
    expect(JSON.parse(JSON.stringify(payload))).toEqual({ nome: "Portal" });
  });

  it("rotaciona segredo e atualiza o diálogo", async () => {
    vi.mocked(rotateClientSecret).mockResolvedValue({ id: "c1", secret: "segredo" });
    const open = vi.fn(); const detail = vi.fn();
    const { result } = renderHook(() => useClientRotacionar({ setOpenRotateDialog: open, setDetailRotatedSecret: detail }), { wrapper: wrapper() });
    result.current.mutationRotate.mutate({ id: "c1", clientId: "portal" });
    await waitFor(() => expect(result.current.mutationRotate.isSuccess).toBe(true));
    expect(open).toHaveBeenCalledWith(true);
    expect(detail).toHaveBeenCalledWith({ clientId: "portal", secret: "segredo" });
    expect(toast.success).toHaveBeenCalledWith("Rotacionar Secret", "Secret do cliente rotacionado com sucesso!");
    expect(result.current.isLoadingClientRotate).toBe(false);
  });

  it("notifica falhas ao atualizar, desativar e rotacionar cliente", async () => {
    vi.mocked(updateClient).mockRejectedValue(new Error("falha"));
    const patch = renderHook(() => useClientPatch({ handleCloseModalDataForm: vi.fn() }), { wrapper: wrapper() });
    patch.result.current.mutationPatch.mutate({ id: "c1", nome: "Portal" });
    await waitFor(() => expect(patch.result.current.mutationPatch.isError).toBe(true));

    vi.mocked(disableClient).mockRejectedValue(new Error("falha"));
    const deletion = renderHook(() => useClientDelete({ handleCloseConfirmDelete: vi.fn() }), { wrapper: wrapper() });
    deletion.result.current.mutationDelete.mutate({ id: "c1" });
    await waitFor(() => expect(deletion.result.current.mutationDelete.isError).toBe(true));

    vi.mocked(rotateClientSecret).mockRejectedValue(new Error("falha"));
    const rotation = renderHook(() => useClientRotacionar({ setOpenRotateDialog: vi.fn(), setDetailRotatedSecret: vi.fn() }), { wrapper: wrapper() });
    rotation.result.current.mutationRotate.mutate({ id: "c1", clientId: "portal" });
    await waitFor(() => expect(rotation.result.current.mutationRotate.isError).toBe(true));

    expect(toast.error).toHaveBeenNthCalledWith(1, "Atualizar Cliente", "Erro ao atualizar cliente. Por favor, tente novamente.");
    expect(toast.error).toHaveBeenNthCalledWith(2, "Desabilitar Cliente", "Erro ao desabilitar cliente. Por favor, tente novamente.");
    expect(toast.error).toHaveBeenNthCalledWith(3, "Rotacionar Secret", "Erro ao rotacionar o secret. Por favor, tente novamente.");
  });

  it("trata falha nas mutações", async () => {
    vi.mocked(createClient).mockRejectedValue(new Error("falha"));
    const { result } = renderHook(() => useClientCreate({ handleCloseModalDataForm: vi.fn() }), { wrapper: wrapper() });
    result.current.mutationPost.mutate(clientCreateMock);
    await waitFor(() => expect(result.current.mutationPost.isError).toBe(true));
    expect(toast.error).toHaveBeenCalledWith("Novo Cliente", "Erro ao criar cliente. Por favor, tente novamente.");
  });
});

describe("useClientsList", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("busca clientes e retorna os dados da lista", async () => {
    const clients: TClientAdmin[] = [clientMock, {
      ...clientMock, id: "c2", client_id: "portal-publico",
      client_publico: true, conta_servico: false,
    }];
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.mocked(getClients).mockResolvedValue(clients);

    const { result } = renderHook(() => useClientsList(), { wrapper: wrapper(queryClient) });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(getClients).toHaveBeenCalledOnce();
    expect(result.current.data).toEqual(clients);
    expect(queryClient.getQueryCache().find({ queryKey: [QUERY_KEY_LIST_CLIENTS] })).toBeDefined();
  });

  it("expõe o erro quando a busca de clientes falha", async () => {
    const error = new Error("falha ao buscar clientes");
    vi.mocked(getClients).mockRejectedValue(error);

    const { result } = renderHook(() => useClientsList(), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(getClients).toHaveBeenCalledOnce();
    expect(result.current.error).toBe(error);
  });
});
