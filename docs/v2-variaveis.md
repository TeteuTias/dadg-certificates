# Painel v2: variáveis de ambiente novas

Ficam em `/etc/dadg-certificates/app.env` na VPS do DADG, junto das que já existem. **Nenhum valor de segredo vai para o repositório nem para log.** Os valores abaixo são exemplos de formato.

Variável ausente não derruba o painel. A área que depende dela mostra "não configurado" com o código indicado, e o resto funciona.

## E-mail do painel (certificado liberado, convites, teste)

Mesmo servidor de e-mail da ouvidoria do site (Stalwart na própria VPS, SMTPS 465).

| Variável | Obrigatória | Exemplo / padrão | Para quê |
|---|---|---|---|
| `DADG_SMTP_SENHA` | sim | (senha da caixa) | Sem ela, o envio fica desligado (DADG-MAIL-104) |
| `DADG_SMTP_USUARIO` | não | `nao-responda@dadg.com.br` | Login no SMTP |
| `DADG_SMTP_HOST` | não | `127.0.0.1` | Servidor SMTP |
| `DADG_SMTP_PORTA` | não | `465` | Porta; 465 usa TLS direto |
| `DADG_SMTP_NOME_TLS` | não | `mail.dadg.com.br` | Nome do certificado TLS (o host é 127.0.0.1) |
| `DADG_SMTP_REMETENTE` | não | igual ao usuário | Endereço "De" |
| `DADG_SMTP_NOME` | não | `DADG` | Nome do remetente |

A caixa `nao-responda@dadg.com.br` precisa existir no Stalwart. Se ela não existir, crie-a antes pela tela **Produtos DADG > E-mail** ou pelo webmail.

## Login do DADG (convites e Equipe e acessos)

| Variável | Obrigatória | Exemplo | Para quê |
|---|---|---|---|
| `ZITADEL_API_URL` | sim | `https://www.login.dadg.com.br` | API do Zitadel; sem ela usa `OIDC_ISSUER` |
| `PAINEL_ZITADEL_TOKEN` | sim | (token do usuário de máquina) | Ver as observações abaixo; sem ele dá DADG-EQP-103 |
| `ZITADEL_PROJECT_ID` | sim | `3xxxxxxxxxxxxxxx` | Projeto do painel, cujos papéis dão acesso |
| `ENTRAR_BASE_URL` | não | `https://www.dadg.com.br` | Base do link de senha: `/entrar/nova-senha` |

Sobre o `PAINEL_ZITADEL_TOKEN`:

- É o token de um usuário de máquina próprio do painel, **não** o `ZITADEL_LOGIN_TOKEN` do site.
- Esse usuário precisa de dois papéis: "Org User Manager" e "Project Owner" (ou "Project Grant Owner") do projeto do painel.
- Ele é criado no console do Zitadel por quem tem acesso de administrador.

Os papéis continuam lidos de `DADG_ADMIN_ROLE_NAME` e `DADG_OPERATOR_ROLE_NAME`, que já existem.

## Produtos DADG

### CRM WhatsApp

| Variável | Obrigatória | Exemplo | Para quê |
|---|---|---|---|
| `CRM_API_URL` | sim | `http://127.0.0.1:3300/estacao6-api` | API do CRM pela rede local |
| `CRM_ADMIN_TOKEN` | sim | (mesmo valor do `ADMIN_TOKEN` do CRM) | Listar pessoas e assinar a sessão de administrador |
| `CRM_SITE_URL` | não | `https://crm.dadg.com.br` | Link "Abrir o CRM" |

### E-mail (Stalwart)

| Variável | Obrigatória | Exemplo | Para quê |
|---|---|---|---|
| `STALWART_API_URL` | sim | `http://127.0.0.1:3030` | API de administração (JMAP) |
| `STALWART_ADMIN_USUARIO` | sim | (de `/etc/mail/admin.env`) | Administrador do servidor de e-mail |
| `STALWART_ADMIN_SENHA` | sim | (de `/etc/mail/admin.env`) | idem |
| `WEBMAIL_URL` | não | `https://webmail.dadg.com.br` | Link "Abrir o webmail" |
| `EMAIL_DOMINIO` | não | `dadg.com.br` | Domínio das caixas |
| `EMAIL_CONTAS_SISTEMA` | não | `admin,postmaster,nao-responda,ouvidoria,abuse,dmarc` | Caixas que o painel não deixa apagar (DADG-PRD-005) |

Sem essas variáveis, a tela do produto mostra "não configurado" (DADG-PRD-105) e mantém o link direto para a plataforma.

## Já existentes e usadas pelo v2

`MONGODB_URI`, `MONGODB_DB`, `R2_*`, `CRON_SECRET`, `APP_BASE_URL`, `STUDENT_SITE_URL`, `OIDC_*`, `SESSION_SECRET`, `DADG_ADMIN_ROLE_NAME`, `DADG_OPERATOR_ROLE_NAME`.

## Rede

O painel roda na própria VPS, na porta 3101. Ele chama o CRM (3300), o Stalwart (3030) e o SMTP (465) em `127.0.0.1`.

Se um dia o painel for para um contêiner, troque `127.0.0.1` pelo nome do serviço ou pelo IP da rede do Docker.
