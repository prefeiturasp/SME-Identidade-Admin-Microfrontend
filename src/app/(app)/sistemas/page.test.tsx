import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";

import SistemasPage from "@/app/(app)/sistemas/page";

const refetch = vi.hoisted(() => vi.fn());

const clients = vi.hoisted(() => [
    {
        id: "client-account",
        client_id: "account",
        nome: "Account",
        habilitado: true,
        client_publico: false,
        conta_servico: false,
        protocolo: "openid-connect",
        redirect_uris: [],
        web_origins: [],
        atributos: {},
    },
    {
        id: "client-realm-management",
        client_id: "realm-management",
        nome: "Realm Management",
        habilitado: true,
        client_publico: false,
        conta_servico: true,
        protocolo: "openid-connect",
        redirect_uris: [],
        web_origins: [],
        atributos: {},
    },
]);

vi.mock("@/hooks/queries/client-admin/useClientsList", () => ({
    useClientsList: () => ({
        data: clients,
        isFetching: false,
        refetch,
    }),
}));

describe("SistemasPage", () => {
    let queryClient: QueryClient;

    beforeEach(() => {
        vi.clearAllMocks();
        queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        });
    });

    it("renderiza título e clients mockados", () => {
        render(
            <QueryClientProvider client={queryClient}>
                <TooltipProvider>
                    <SistemasPage />
                </TooltipProvider>
            </QueryClientProvider>
        );

        expect(screen.getByText("Administração de sistemas")).toBeInTheDocument();
        expect(screen.getByText("account")).toBeInTheDocument();
        expect(screen.getByText("realm-management")).toBeInTheDocument();
        expect(screen.getAllByText("Ativo")).toHaveLength(clients.length);
    });

    it("inicia a conta de serviço habilitada e permite alterá-la em clientes não públicos", () => {
        render(
            <QueryClientProvider client={queryClient}>
                <TooltipProvider>
                    <SistemasPage />
                </TooltipProvider>
            </QueryClientProvider>
        );

        fireEvent.click(screen.getByRole("button", { name: "Novo client" }));

        const clientePublico = screen.getByRole("switch", { name: "Cliente Público" });
        const contaServico = screen.getByRole("switch", { name: "Conta de Serviço" });

        expect(clientePublico).not.toBeChecked();
        expect(contaServico).toBeChecked();
        expect(contaServico).toBeEnabled();

        fireEvent.click(contaServico);
        expect(contaServico).not.toBeChecked();

        fireEvent.click(contaServico);
        expect(contaServico).toBeChecked();

        fireEvent.click(clientePublico);
        expect(clientePublico).toBeChecked();
        expect(contaServico).not.toBeChecked();
        expect(contaServico).toBeDisabled();

        fireEvent.click(clientePublico);
        expect(clientePublico).not.toBeChecked();
        expect(contaServico).not.toBeChecked();
        expect(contaServico).toBeEnabled();
    });

    it.each([
        { clientId: "account", contaServico: false },
        { clientId: "realm-management", contaServico: true },
    ])("preserva a conta de serviço na edição de $clientId", ({ clientId, contaServico }) => {
        render(
            <QueryClientProvider client={queryClient}>
                <TooltipProvider>
                    <SistemasPage />
                </TooltipProvider>
            </QueryClientProvider>
        );

        const row = screen.getByText(clientId).closest("tr")!;
        fireEvent.click(within(row).getByRole("button", { name: "Editar" }));

        const switchContaServico = screen.getByRole("switch", { name: "Conta de Serviço" });

        expect(switchContaServico).toBeEnabled();
        expect(switchContaServico).toHaveAttribute("aria-checked", String(contaServico));
    });

    it("restaura os valores padrão ao reabrir o formulário de criação", () => {
        render(
            <QueryClientProvider client={queryClient}>
                <TooltipProvider>
                    <SistemasPage />
                </TooltipProvider>
            </QueryClientProvider>
        );

        fireEvent.click(screen.getByRole("button", { name: "Novo client" }));
        fireEvent.click(screen.getByRole("switch", { name: "Cliente Público" }));
        fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
        fireEvent.click(screen.getByRole("button", { name: "Novo client" }));

        expect(screen.getByRole("switch", { name: "Cliente Público" })).not.toBeChecked();
        expect(screen.getByRole("switch", { name: "Conta de Serviço" })).toBeChecked();
        expect(screen.getByRole("switch", { name: "Conta de Serviço" })).toBeEnabled();
    });
    it("atualiza a lista de clientes", () => {
        render(
            <QueryClientProvider client={queryClient}>
                <TooltipProvider>
                    <SistemasPage />
                </TooltipProvider>
            </QueryClientProvider>
        );

        fireEvent.click(screen.getByRole("button", { name: "Atualizar lista" }));

        expect(refetch).toHaveBeenCalledOnce();
    });

    it("permite preencher o nome e o identificador de um novo cliente", () => {
        render(
            <QueryClientProvider client={queryClient}>
                <TooltipProvider>
                    <SistemasPage />
                </TooltipProvider>
            </QueryClientProvider>
        );

        fireEvent.click(screen.getByRole("button", { name: "Novo client" }));
        const nome = screen.getByLabelText("Nome*");
        const clientId = screen.getByLabelText("Client ID*");

        fireEvent.change(nome, { target: { value: "Portal" } });
        fireEvent.change(clientId, { target: { value: "portal" } });

        expect(nome).toHaveValue("Portal");
        expect(clientId).toHaveValue("portal");
    });

    it("permite adicionar, editar e remover atributos sem alterar os demais", () => {
        render(
            <QueryClientProvider client={queryClient}>
                <TooltipProvider>
                    <SistemasPage />
                </TooltipProvider>
            </QueryClientProvider>
        );

        fireEvent.click(screen.getByRole("button", { name: "Novo client" }));
        const adicionar = screen.getByRole("button", { name: "Adicionar Atributo" });
        expect(screen.queryByPlaceholderText("Chave")).not.toBeInTheDocument();

        fireEvent.click(adicionar);
        fireEvent.click(adicionar);

        const chaves = screen.getAllByPlaceholderText("Chave");
        const valores = screen.getAllByPlaceholderText("Valor");
        expect(chaves).toHaveLength(2);
        expect(valores).toHaveLength(2);

        fireEvent.change(chaves[0], { target: { value: "role" } });
        fireEvent.change(valores[0], { target: { value: "admin" } });
        fireEvent.change(chaves[1], { target: { value: "ambiente" } });
        fireEvent.change(valores[1], { target: { value: "teste" } });

        expect(chaves[0]).toHaveValue("role");
        expect(valores[0]).toHaveValue("admin");
        expect(chaves[1]).toHaveValue("ambiente");
        expect(valores[1]).toHaveValue("teste");

        fireEvent.click(within(chaves[0].parentElement!).getByRole("button"));
        expect(screen.getByPlaceholderText("Chave")).toHaveValue("ambiente");
        expect(screen.getByPlaceholderText("Valor")).toHaveValue("teste");

        fireEvent.click(within(screen.getByPlaceholderText("Chave").parentElement!).getByRole("button"));
        expect(screen.queryByPlaceholderText("Chave")).not.toBeInTheDocument();
        expect(screen.queryByPlaceholderText("Valor")).not.toBeInTheDocument();
    });

    it("fecha o formulário pelo botão de fechamento do diálogo", () => {
        render(
            <QueryClientProvider client={queryClient}>
                <TooltipProvider>
                    <SistemasPage />
                </TooltipProvider>
            </QueryClientProvider>
        );

        fireEvent.click(screen.getByRole("button", { name: "Novo client" }));
        fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Fechar" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
});
