import { useContext } from 'react';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SistemasContext, SistemasProvider } from './SistemasContext';
import type { TClientAdmin } from '@/lib/client/types';

const mutations = vi.hoisted(() => ({ post: vi.fn(), patch: vi.fn(), remove: vi.fn(), rotate: vi.fn(), refetch: vi.fn() }));
const clients: TClientAdmin[] = Array.from({ length: 12 }, (_, index) => ({
  id: `id-${index}`, client_id: `client-${index}`, nome: `Client ${index}`, habilitado: true,
  client_publico: false, conta_servico: index % 2 === 1, protocolo: 'openid-connect', redirect_uris: [], web_origins: [], atributos: {},
}));

let dataClientsList: TClientAdmin[] | undefined = clients;

vi.mock('@/hooks/queries/client-admin/useClientsList', () => ({ useClientsList: () => ({ data: dataClientsList, isFetching: false, refetch: mutations.refetch }) }));
vi.mock('@/hooks/queries/client-admin/useClientCreate', () => ({ useClientCreate: () => ({ mutationPost: { mutate: mutations.post } }) }));
vi.mock('@/hooks/queries/client-admin/useClientPatch', () => ({ useClientPatch: () => ({ mutationPatch: { mutate: mutations.patch } }) }));
vi.mock('@/hooks/queries/client-admin/useClientDelete', () => ({ useClientDelete: () => ({ mutationDelete: { mutate: mutations.remove } }) }));
vi.mock('@/hooks/queries/client-admin/useClientRotacionar', () => ({ useClientRotacionar: () => ({ mutationRotate: { mutate: mutations.rotate }, isLoadingClientRotate: false }) }));

function Harness() {
  return <SistemasContext.Consumer>{(ctx) => <>
    <output data-testid="state">{String(ctx.openModalDataForm)}|{String(ctx.openConfirmDelete)}|{ctx.dataClientsListPaginated?.length}</output>
    <output data-testid="form">{JSON.stringify(ctx.clientDataForm)}</output>
    <output data-testid="attributes">{JSON.stringify(ctx.clientDataFormAttributes)}</output>
    <button onClick={() => ctx.handleOpenModalDataForm()}>novo</button>
    <button onClick={() => ctx.handleOpenModalDataForm({ ...clients[0], atributos: { role: 'admin' } })}>editar</button>
    <button onClick={() => ctx.handleOpenModalDataForm({ ...clients[0], atributos: undefined } as unknown as TClientAdmin)}>editar sem atributos</button>
    <button onClick={() => ctx.handleOpenModalDataForm({ ...clients[0], atributos: Object.assign(Object.create({ herdado: 'ignorado' }), { role: 'admin' }) })}>editar atributos herdados</button>
    <button onClick={() => ctx.setClientDataForm({
      ...clients[0],
      redirect_uris: ['', '*'],
      web_origins: ['', '*'],
    })}>dados com URLs</button>
    <button onClick={ctx.handleCloseModalDataForm}>fechar</button>
    <button onClick={() => ctx.setClientDataForm({ nome: ' Nome ', client_id: ' app ', client_publico: true, conta_servico: true } as TClientAdmin)}>dados para criar</button>
    <button onClick={() => ctx.setClientDataForm({ ...ctx.clientDataForm, client_publico: false, conta_servico: true })}>habilitar conta</button>
    <button onClick={() => ctx.setClientDataForm({ ...ctx.clientDataForm, conta_servico: false })}>desabilitar conta</button>
    <button onClick={() => ctx.setClientDataForm({ ...ctx.clientDataForm, client_publico: true })}>tornar público</button>
    <button onClick={() => ctx.handleOpenModalDataForm(clients[1])}>editar com conta</button>
    <button onClick={() => ctx.setClientDataFormAttributes([[' role ', ' admin '], [' ', 'ignorado']])}>atributos</button>
    <button onClick={() => ctx.handleOpenConfirmDelete(clients[0])}>excluir</button>
    <button onClick={ctx.handleCloseConfirmDelete}>cancelar exclusão</button>
    <button onClick={ctx.handleDeleteClient}>confirmar exclusão</button>
    <button onClick={() => ctx.handleRotateClientSecret('id-1', 'client-1')}>rotacionar</button>
    <button onClick={() => ctx.handleRotateClientSecret('', 'client-1')}>rotacionar sem ID</button>
    <button onClick={ctx.handleRefreshDataClientsList}>atualizar</button>
    <button onClick={() => ctx.setPage(2)}>página 2</button>
    <form onSubmit={ctx.handleSubmitClientForm}><button type="submit">enviar</button></form>
  </>}</SistemasContext.Consumer>;
}

describe('SistemasProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dataClientsList = clients;
    vi.spyOn(window, 'alert').mockImplementation(() => {});
  });
  const renderProvider = () => render(<SistemasProvider><Harness /></SistemasProvider>);

  it('abre e limpa o formulário de criação e carrega atributos na edição', () => {
    renderProvider();
    fireEvent.click(screen.getByText('novo'));
    expect(screen.getByTestId('state')).toHaveTextContent('true|false|10');
    expect(JSON.parse(screen.getByTestId('form').textContent || '{}')).toEqual({
      client_publico: false, conta_servico: true,
    });
    fireEvent.click(screen.getByText('fechar'));
    expect(screen.getByTestId('form')).toHaveTextContent('{}');
    fireEvent.click(screen.getByText('editar'));
    expect(JSON.parse(screen.getByTestId('form').textContent || '{}')).toMatchObject({
      client_publico: false, conta_servico: false,
    });
    expect(screen.getByTestId('attributes')).toHaveTextContent('[[' + '"role","admin"' + ']]');
  });

  it('normaliza e cria os dados do client, removendo valores vazios e curingas', () => {
    renderProvider();
    fireEvent.click(screen.getByText('dados para criar'));
    fireEvent.click(screen.getByText('atributos'));
    fireEvent.click(screen.getByText('enviar'));
    expect(mutations.post).toHaveBeenCalledWith({
      nome: 'Nome', client_id: 'app', client_publico: true, conta_servico: false, redirect_uris: undefined,
      web_origins: undefined, atributos: { role: 'admin' },
    });
  });

  it('edita clients e envia os atributos convertidos para objeto', () => {
    renderProvider();
    fireEvent.click(screen.getByText('editar'));
    fireEvent.click(screen.getByText('enviar'));
    expect(mutations.patch).toHaveBeenCalledWith(expect.objectContaining({ id: 'id-0', conta_servico: false, atributos: { role: 'admin' } }));
  });

  it.each([true, false])('cria cliente não público com conta de serviço igual a %s', (contaServico) => {
    renderProvider();
    fireEvent.click(screen.getByText('novo'));
    fireEvent.click(screen.getByText('dados para criar'));
    fireEvent.click(screen.getByText('habilitar conta'));
    if (!contaServico) {
      fireEvent.click(screen.getByText('desabilitar conta'));
    }
    fireEvent.click(screen.getByText('enviar'));
    expect(mutations.post).toHaveBeenCalledWith(expect.objectContaining({
      client_publico: false, conta_servico: contaServico,
    }));
  });

  it('preserva conta de serviço habilitada na edição', () => {
    renderProvider();
    fireEvent.click(screen.getByText('editar com conta'));
    fireEvent.click(screen.getByText('enviar'));
    expect(mutations.patch).toHaveBeenCalledWith(expect.objectContaining({
      id: 'id-1', client_publico: false, conta_servico: true,
    }));
  });

  it('envia conta de serviço desabilitada ao tornar um cliente público', () => {
    renderProvider();
    fireEvent.click(screen.getByText('editar com conta'));
    fireEvent.click(screen.getByText('tornar público'));
    fireEvent.click(screen.getByText('enviar'));
    expect(mutations.patch).toHaveBeenCalledWith(expect.objectContaining({
      id: 'id-1', client_publico: true, conta_servico: false,
    }));
  });

  it('confirma exclusão, alerta sem ID e executa rotação e atualização', () => {
    renderProvider();
    fireEvent.click(screen.getByText('excluir'));
    expect(screen.getByTestId('state')).toHaveTextContent('false|true|10');
    fireEvent.click(screen.getByText('confirmar exclusão'));
    expect(mutations.remove).toHaveBeenCalledWith({ id: 'id-0' });
    fireEvent.click(screen.getByText('cancelar exclusão'));
    fireEvent.click(screen.getByText('confirmar exclusão'));
    expect(window.alert).toHaveBeenCalledWith('Necessário informar o ID do usuário para excluir a identidade.');
    fireEvent.click(screen.getByText('rotacionar'));
    expect(mutations.rotate).toHaveBeenCalledWith({ id: 'id-1', clientId: 'client-1' });
    fireEvent.click(screen.getByText('rotacionar sem ID'));
    expect(window.alert).toHaveBeenCalledWith('Necessário informar o id do client para rotacionar o secret.');
    fireEvent.click(screen.getByText('atualizar'));
    expect(mutations.refetch).toHaveBeenCalledOnce();
  });

  it('mantém a lista paginada vazia enquanto a consulta não retorna dados', () => {
    dataClientsList = undefined;
    renderProvider();
    expect(screen.getByTestId('state')).toHaveTextContent('false|false|0');
    fireEvent.click(screen.getByText('página 2'));
    expect(screen.getByTestId('state')).toHaveTextContent('false|false|0');
  });

  it('carrega a edição sem atributos quando o campo não é informado', () => {
    renderProvider();
    fireEvent.click(screen.getByText('editar sem atributos'));
    expect(screen.getByTestId('attributes')).toHaveTextContent('[]');
  });

  it('carrega apenas os atributos próprios do cliente', () => {
    renderProvider();
    fireEvent.click(screen.getByText('editar atributos herdados'));
    expect(JSON.parse(screen.getByTestId('attributes').textContent || '[]')).toEqual([['role', 'admin']]);
  });

  it('normaliza URLs e origens removendo espaços e curingas', () => {
    renderProvider();
    fireEvent.click(screen.getByText('dados com URLs'));
    fireEvent.click(screen.getByText('enviar'));
    expect(mutations.patch).toHaveBeenCalledWith(expect.objectContaining({
      id: 'id-0',
      redirect_uris: [''],
      web_origins: [''],
    }));
  });

  it('pagina a lista em grupos de dez clients', () => {
    renderProvider();
    fireEvent.click(screen.getByText('página 2'));
    expect(screen.getByTestId('state')).toHaveTextContent('false|false|2');
  });
});


describe('SistemasContext', () => {
  it('disponibiliza o estado padrão e operações sem provider', () => {
    const { result } = renderHook(() => useContext(SistemasContext));
    const ctx = result.current;

    expect(ctx.clientDataForm).toEqual({});
    expect(ctx.clientDataFormAttributes).toEqual([]);
    expect(ctx.page).toBe(1);
    expect(ctx.pageSize).toBe(10);
    expect(ctx.openModalDataForm).toBe(false);
    expect(ctx.openConfirmDelete).toBe(false);
    expect(ctx.openRotateDialog).toBe(false);
    expect(ctx.detailRotatedSecret).toBeNull();

    const event = { preventDefault: vi.fn() } as unknown as Parameters<typeof ctx.handleSubmitClientForm>[0];

    expect(() => {
      ctx.setClientDataForm(clients[0]);
      ctx.setClientDataFormAttributes([['role', 'admin']]);
      ctx.setPage(2);
      ctx.setDetailRotatedSecret({ clientId: 'client-0', secret: 'teste' });
      ctx.setOpenRotateDialog(true);
      ctx.setOpenModalDataForm(true);
      ctx.handleSubmitClientForm(event);
      ctx.handleDeleteClient();
      ctx.handleOpenModalDataForm(clients[0]);
      ctx.handleCloseModalDataForm();
      ctx.handleOpenConfirmDelete(clients[0]);
      ctx.handleCloseConfirmDelete();
      ctx.handleRefreshDataClientsList();
      ctx.handleRotateClientSecret('id-0', 'client-0');
    }).not.toThrow();

    expect(result.current).toBe(ctx);
    expect(ctx.clientDataForm).toEqual({});
    expect(ctx.clientDataFormAttributes).toEqual([]);
    expect(ctx.page).toBe(1);
    expect(ctx.openModalDataForm).toBe(false);
    expect(ctx.openConfirmDelete).toBe(false);
    expect(ctx.openRotateDialog).toBe(false);
    expect(ctx.detailRotatedSecret).toBeNull();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
