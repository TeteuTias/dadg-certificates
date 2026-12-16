# Painel v2: como publicar

O painel v2 está na branch `v2/painel`. **O deploy da VPS publica a `main` sozinho a cada 2 minutos** (`deploy-verificar.timer`). Por isso nada vai ao ar até o merge na `main`, que é o passo 3. Siga os passos na ordem.

Todos os comandos rodam **na VPS do DADG** (`ssh -i ~/.ssh/dadg_vps root@179.197.79.205`). Nada é baixado para o PC.

## 1. Backup antes de tudo

```bash
systemctl start backup.service                 # restic local + R2; espere terminar
cat /srv/backup/ultimo-status                  # precisa dizer "ok" com a hora de AGORA
D=$(date +%F)
cp -a "$(readlink -f /srv/apps/dadg-certificates/current)" /srv/backup/antes-v2-$D
ls /srv/backup/antes-v2-$D | head               # conferir que a cópia existe
```

Se `ultimo-status` não disser "ok" com a hora de agora, **pare aqui**.

## 2. Variáveis novas

1. Acrescente em `/etc/dadg-certificates/app.env` as variáveis listadas em `docs/v2-variaveis.md`, nas seções e-mail, login, CRM e Stalwart.
2. Nenhum valor de segredo vai para o repositório.
3. Sem as variáveis, o painel funciona, mas cada parte nova mostra o próprio código:

| Variável ausente | Código mostrado | Efeito |
|---|---|---|
| SMTP | DADG-MAIL-104 | e-mail desligado |
| `PAINEL_ZITADEL_TOKEN` | DADG-EQP-103 | Equipe e convites sem configurar |
| CRM ou Stalwart | DADG-PRD-105 | Produtos sem configurar |

Antes, prepare o que as variáveis vão usar:
- **Caixa `nao-responda@dadg.com.br`** no Stalwart: crie a caixa e use a senha dela em `DADG_SMTP_SENHA`.
- **Usuário de máquina no Zitadel** para o painel:
  - papéis *Org User Manager* e *Project Grant/Owner* no projeto do painel;
  - o token pessoal dele vai em `PAINEL_ZITADEL_TOKEN`;
  - `ZITADEL_PROJECT_ID` é o id do projeto.
- `CRM_ADMIN_TOKEN` usa o mesmo valor do `ADMIN_TOKEN` do CRM.
- `STALWART_ADMIN_*` vem de `/etc/mail/admin.env`.

Ainda não reinicie nada.

## 3. Publicar

1. Abra o PR `v2/painel` → `main`. Depois do ok, faça o merge.
2. Em até 2 minutos o `deploy-verificar` instala, testa e troca a release.
3. Se o teste dele falhar, ele mesmo volta à versão anterior e grava `ultimo-falho`.
4. Acompanhe:

```bash
journalctl -u deploy-verificar -n 50 --no-pager
readlink -f /srv/apps/dadg-certificates/current
systemctl status dadg-certificates --no-pager
```

5. A troca de release reinicia o app, que relê o `app.env`. Se o app **não** foi reiniciado (por exemplo, quando só as variáveis mudaram), rode `systemctl restart dadg-certificates`.

## 4. Migrações: primeiro simular, depois aplicar

As migrações ficam em `scripts/migracoes-v2/`. Todas são idempotentes. **Sem `--aplicar` elas só mostram o que fariam.** Rode de dentro da release nova (já tem `node_modules`), com o ambiente do app. O painel funciona antes delas: sem a 02 os 4 fundos continuam quebrados como hoje, e sem a 03 a biblioteca de Modelos fica vazia.

```bash
cd /srv/apps/dadg-certificates/current
set -a; . /etc/dadg-certificates/app.env; set +a   # carrega MONGODB_URI e R2_* sem mostrar

node scripts/migracoes-v2/01-indices.mjs                 # SIMULA: índices das coleções painel.*
node scripts/migracoes-v2/02-fundos-sumidos.mjs          # SIMULA: os 4 fundos que sumiram
node scripts/migracoes-v2/03-biblioteca-modelos.mjs      # SIMULA: biblioteca de modelos a partir dos fundos atuais
```

Leia a saída. Se estiver certa, aplique **na ordem 01, 02 e 03**. A 03 depende da 02 já ter corrigido os nomes.

```bash
node scripts/migracoes-v2/01-indices.mjs --aplicar
node scripts/migracoes-v2/02-fundos-sumidos.mjs --aplicar   # ver o quadro abaixo antes
node scripts/migracoes-v2/03-biblioteca-modelos.mjs --aplicar
```

A migração 02 troca os nomes que apontam para arquivos que não existem. A escolha de cada um precisa do ok do Vitor:

| Nome que falta | Onde aparece | Vira | Observação |
|---|---|---|---|
| `" 1CIEPS.png"` | evento 6af4de89… | `1CIEPS.png` | espaço no começo do nome |
| `coeps2025.png` | 23 certificados | `coeps2025.jpeg` | **conferir a imagem**; outra opção: `--coeps=<arquivo>` |
| `DADGSilvio2026.png` | 10 certificados | `DADG-silvio-imepac-2026.png` | **ambíguo**; alternativas: `--silvio=DADG2026.silvio.png` ou `Silvio.2026.novo.png` |
| `aosijdsd` (verso) | 2 eventos | sem verso | o nome era lixo de teste |

As coleções novas (`painel.*`) e os campos novos são só **acréscimos**. O v1 e o site ignoram tudo isso.

## 5. Conferir depois de publicar (5 minutos)

1. `https://<painel>/entrar` abre a tela nova. Faça login pelo DADG.
2. **Configurações → Integrações → Testar conexão** em Banco, Armazenamento, E-mail (SMTP), Login, CRM e Stalwart. Mande o "e-mail de teste" para você.
3. **Equipe e acessos** lista as pessoas.
4. **Lixeira** abre, mesmo vazia.
5. Abra um evento encerrado em **Presença** e confira a prévia do "Liberar certificados" (não precisa liberar).
6. O cron das 03:00 (`dadg-certificates-purge`) agora também limpa a lixeira vencida e reenvia os e-mails pendentes. No dia seguinte: `journalctl -u dadg-certificates-purge -n 30`.

## 6. Como voltar atrás

Escolha a forma mais rápida para a situação:

- **Voltar a release** (segundos): aponte `current` para a release anterior e reinicie.
  ```bash
  ls -1 /srv/apps/dadg-certificates/releases          # a penúltima é a anterior ao v2
  ln -sfn /srv/apps/dadg-certificates/releases/<anterior> /srv/apps/dadg-certificates/current
  systemctl restart dadg-certificates
  ```
  Atenção: o `deploy-verificar` volta a publicar a `main` na próxima rodada. Por isso, faça também o item abaixo.
- **Reverter na main**: `git revert -m 1 <merge-do-v2>` e push. O deploy publica a versão anterior sozinho.
- **Cópia do passo 1**: `/srv/backup/antes-v2-<data>` é a release exata que estava no ar.
- **Banco**: não precisa voltar nada. As migrações só acrescentam índices, coleções `painel.*` e a biblioteca de modelos, e o v1 ignora tudo isso. A única troca de dados é a da migração 02, que corrige nomes de fundos que já estavam quebrados. A saída do `--aplicar` mostra os valores antigos, caso precise refazer à mão.

## 7. O que o Vitor testa (pelo vídeo)

- Entrar, menu lateral, tema claro/escuro, **Ctrl K** procurando um aluno e um protocolo da ouvidoria.
- Criar evento: fechar a aba no meio e voltar. O **rascunho volta**.
- Emitir certificado: a prévia com conferência **trava o Emitir** quando falta carga horária ou o fundo.
- Presença → **Liberar certificados** de um evento com mais de 100 inscritos: a barra de progresso vai até o fim e os e-mails "Seu certificado está pronto" chegam.
- Excluir um evento sem certificados → **Desfazer** no aviso. Depois, na **Lixeira**, Restaurar.
- Todos os certificados → filtro **Modelo**.
- Modelos → **Ver certificados emitidos**.
- Equipe → **convidar** uma pessoa. O e-mail chega com o link `dadg.com.br/entrar/nova-senha`.
- Produtos → CRM e E-mail: criar, redefinir senha e apagar uma conta de teste.
- Um erro qualquer mostra o código **DADG-ÁREA-NNN** com o botão Copiar. A lista completa fica em **Códigos de erro**.
