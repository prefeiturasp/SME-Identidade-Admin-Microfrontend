# SME-Identidade-Admin-Microfrontend

## Acesso do painel à API Admin

O operador precisa da realm role definida em `ADMIN_ROLE_ACESSO` (padrão
`identidade-admin`). O servidor verifica essa permissão no login e assina
o cookie do painel. Cada chamada a `{basePath}/api/admin/...` exige esse
cookie e uma sessão ativa no SSO. Para revogar o acesso imediatamente após
remover a role, encerre também as sessões do operador.

O navegador usa a mesma origem do painel. A rota interna aceita apenas as
operações de usuários, clientes e realms usadas pela interface. O Next.js
adiciona as credenciais de serviço na comunicação com o Admin-MS. O contrato
HTTP do Admin-MS permanece inalterado.

### Implantação

- Configure `ADMIN_MS_URL` no servidor Next.js com a URL completa da API,
  incluindo `/identidade-admin/api/v1/`. Use o endereço definitivo, sem
  redirecionamento. Configure `NEXT_BASE_PATH` com o mesmo valor no build
  e na execução (padrão `/admin`).
- Injete `ADMIN_CLIENT_ID` e `ADMIN_CLIENT_SECRET` apenas no servidor em
  tempo de execução. Use um client consumidor próprio. O painel não exige
  as credenciais administrativas internas do backend.
- Remova as três variáveis públicas antigas com prefixo `NEXT_PUBLIC_ADMIN_`.
  Substitua a credencial anteriormente entregue ao navegador e revogue a
  anterior. Conclua a troca de todas as réplicas e descarte os arquivos
  públicos antigos. A rota `runtime-env.js` foi removida.
- Valide o login, a seleção do realm, a paginação e a edição de usuários.
  Confirme que as requisições do navegador não contêm os headers de
  autenticação do client e que o logout impede novas operações.
