# Painel DADG — responsividade e três correções funcionais

Revisão de 16 de dezembro de 2026 na branch `codex/responsividade-painel`, baseada em `origin/main` no commit `7681c70`.

## 1. Inscrições do evento

**Falha.** A aba Inscritos e o resumo do evento consultavam `GET /api/get/events/{id}/participants/`, que foi desativada e responde com HTTP 410. A aba exibia `DADG-INS-101` mesmo depois de tentar novamente. O resumo tratava a falha como uma lista vazia e podia mostrar zero inscritos e todas as vagas livres.

**Correção.** As duas telas agora usam o mesmo hook, `useInscritos`, para consultar `GET /api/v1/events/{id}/participants?view=registrations`. A consulta cancela requisições anteriores, verifica o formato da lista e distingue carregamento, falha e lista vazia.

- A nova opção exige perfil de administrador. Ela inclui inscrições confirmadas, pendentes, em revisão, canceladas e registros antigos sem status. A consulta seleciona apenas os campos necessários à identificação, situação, datas, presença e certificado. CPF, token de QR e dados financeiros ficam fora da resposta.
- A lista de presença mantém a consulta padrão e o filtro anterior. Operadores continuam com acesso à presença e recebem HTTP 403 se pedirem a visão administrativa.
- No resumo, a contagem e as vagas livres desconsideram cancelamentos. Enquanto a lista estiver indisponível, o painel usa o contador do evento quando disponível. Valores desconhecidos aparecem com um traço. Uma falha em Últimas inscrições oferece **Tentar novamente**.
- A aba Inscritos continua exibindo canceladas em seu próprio filtro e agrupa pendências e revisões em **Aguardando pagamento**.

**Arquivos**

- `app/api/v1/events/[id]/participants/route.ts`
- `app/todosEventos/useInscritos.ts`
- `app/todosEventos/[id]/page.tsx`
- `app/todosEventos/modificar/[_id]/Inscritos.tsx`
- `tests/attendance-routes.test.ts`

**Como conferir.** Abrir um evento com diferentes situações de inscrição e comparar o resumo com a aba Inscritos. No teste com 123 vagas, a falha simulada preservou o contador de 99 inscrições e as 24 vagas livres. Após a nova tentativa, a lista de cinco registros com um cancelamento resultou em quatro inscrições ativas e 119 vagas livres. Também foram testadas resposta inválida, busca por ID e lista vazia.

## 2. Carga horária na emissão individual

**Falha.** O evento aceita carga horária em texto. Na emissão individual, o campo numérico podia aparecer vazio para valores como `2,5` e `20 horas`, embora o formulário ainda guardasse o valor. A prévia e a confirmação acrescentavam a unidade indiscriminadamente, gerando `20 horas horas`.

**Correção.** Em `app/createCertificate/create/[_id]/UmCertificado.tsx`, o campo passou a aceitar texto com limite de 60 caracteres. A conferência e o envio usam o mesmo valor sem espaços nas pontas. O campo continua obrigatório. A prévia e a confirmação acrescentam a unidade apenas a valores numéricos e usam o singular para uma hora.

| Entrada | Prévia e confirmação | Valor enviado |
| --- | --- | --- |
| `1` | 1 hora | `1` |
| `8` | 8 horas | `8` |
| `2,5` | 2,5 horas | `2,5` |
| `2.5` | 2.5 horas | `2.5` |
| `20 horas` | 20 horas | `20 horas` |

**Como conferir.** Abrir a emissão individual em um evento com `20 horas`, verificar o valor herdado e alternar entre os exemplos da tabela. A validação no Chrome cobriu a prévia dos cinco formatos, a confirmação e o conteúdo do formulário enviado à API simulada para `20 horas`.

## 3. Abertura direta de processos seletivos do CLAM

**Falha.** Ao abrir o processo por link direto, o estado local chamado `process` ocultava o objeto global usado pelo código gerado pelo Next.js. Como o estado inicial era nulo, a renderização no servidor podia falhar ao ler `env`. O navegador registrava o erro React `#419`.

**Correção.** Em `app/selective-processes/[id]/page.tsx`, o estado e seu atualizador passaram a se chamar `processo` e `setProcesso`. As referências foram atualizadas em toda a página. Regras de inscrição, capacidade, preços, pagamentos e permissões permanecem iguais.

**Como conferir.** Abrir diretamente a visão geral e os links com `?aba=ligas`, `?aba=precos` e `?aba=ferramentas`. As quatro telas abriram em 320 e 1024 px na compilação local otimizada, sem a falha de leitura de `env` ou o erro `#419`.

## 4. Falhas de responsividade corrigidas

| Tela ou componente | Problema observado | Ajuste aplicado |
| --- | --- | --- |
| Menu lateral recolhido | Últimos itens inacessíveis em telas baixas. Ao reduzir a janela, os rótulos do menu móvel podiam sumir. | Rolagem na navegação, altura dinâmica e estilos do modo recolhido restritos a partir de 900 px. Identificação dos links pelo título quando recolhidos. |
| Menu da conta e Ajuda | O deslocamento do menu recolhido afetava a posição e os rótulos em telas menores. | Regras limitadas à lateral de desktop e altura máxima com rolagem para a conta. |
| Formulários, avisos, usuários, emissão e relatórios | Entre 900 e 1199 px, a lateral deixava pouco espaço para seções, campos e ações lado a lado. | Seções e painéis passam a uma coluna quando necessário. O conteúdo disponível também define a reorganização em 720 e 470 px. |
| Vínculos e Ouvidoria | Lista e detalhe disputavam espaço. Endereços longos e o botão de resposta ultrapassavam a área disponível. | Lista com 36% na faixa intermediária e quebra de texto no detalhe e nos botões. |
| Indicadores da página inicial, Equipe, Usuários, Lixeira, Modelos e CLAM | Rótulos e observações cortados. | Quebra de linha nos textos dos indicadores. |
| Gráficos da página inicial | Legendas fora do espaço e valores nas extremidades cortados. | Reorganização dos gráficos, legenda abaixo da rosca em telas estreitas e alinhamento dos valores nas bordas. |
| Tabelas de eventos, certificados, equipe, CLAM, histórico, blog, pagamentos, lixeira e códigos de erro | As colunas finais e ações podiam ficar fora de alcance. | Rolagem horizontal dentro da tabela, rodapé visível durante o deslocamento, abas com quebra e filtros com rolagem. |
| Cartões de tabela no celular | IDs, e-mails, datas e informações secundárias se sobrepunham ou ficavam cortados. | Uso da largura disponível, quebra de conteúdo longo e alinhamento dos detalhes em telas estreitas. |
| Modelos e biblioteca de fundos | Nomes, erros de arquivo ausente e etiquetas de armazenamento ultrapassavam os cartões em 320 px. | Quebra dos nomes, mensagens e etiquetas. Grade em uma coluna nas telas mais estreitas. |
| Evento escolhido para emissão | O título ficava espremido entre as ações em 900 px. | Detalhes e ações passam a ocupar linhas separadas quando necessário. |
| Publicação por planilha | A barra de ações ultrapassava a área disponível até em 1280 px. | Botões e texto podem ocupar mais de uma linha. |
| Configurações e Integrações | Os detalhes da integração ficavam apertados com a lateral aberta. | Dados e ações reorganizados até 1199 px. |
| Diálogos e barra de salvar em modo paisagem | Em pouca altura, ações fixas reduziam a área útil e dificultavam alcançar o conteúdo. | Até 480 px de altura, o diálogo rola por inteiro e a barra de salvar acompanha o conteúdo. |

**Arquivos de interface** — `app/v2/sistema.css`, `app/v2/shell.css`, `app/v2/telas.css` e `components/v2/AppShell.tsx`.

## 5. Cobertura e limites da validação

- O painel publicado foi usado como referência visual no Chrome. Os testes com dados fictícios e as correções foram executados localmente. Nenhum dado de produção foi alterado.
- A revisão de layout mediu **57 combinações de páginas e abas em 16 larguras**, totalizando **912 verificações**. Larguras em pixels — 320, 360, 390, 600, 768, 844, 899, 900, 1024, 1152, 1199, 1200, 1280, 1366, 1440 e 1920.
- Também foram verificados o modo paisagem em 640 × 320 e 844 × 390, a transição do menu recolhido para o celular, os menus de três pontos, seis diálogos, Vínculos, Ouvidoria e uma planilha fictícia até a etapa de publicação.
- Os testes de interface usaram respostas simuladas. As 912 medições avaliam layout. A emissão real, o envio de e-mails, as cobranças e a gravação em banco de produção ficaram fora do teste.
- `npm test` passou em 172 de 172 testes. Os três novos casos cobrem a consulta administrativa, a separação entre operador e administrador e o evento inexistente. `npm run typecheck` passou. `npm run lint` terminou sem erros, com um aviso anterior de uso de `<img>` em `app/Silvio/page.tsx`, linha 119.

- `npm run build` concluiu a compilação com o banco desativado e gerou as 73 páginas estáticas. `git diff --check` passou.

## 6. Achados adicionais pendentes

1. **Validação na emissão individual.** A tela permite avançar com CPF ou e-mail vazio. Quando se usa o modelo do evento, também permite avançar com os textos superior ou inferior vazios. A rota `app/api/put/createNewCertificate/route.ts` exige esses dados e retorna HTTP 500 quando faltam. A divergência foi identificada na simulação da tela e na leitura da rota. A regra permanece inalterada e precisa de decisão sobre os campos obrigatórios.
2. **Aviso React `#418`.** A cópia local otimizada apresentou avisos intermitentes de diferença entre o HTML inicial e o renderizado pelo navegador. Não houve reprodução no modo de desenvolvimento nem nos registros consultados do painel publicado. A origem segue sem confirmação. Esse aviso é distinto do erro `#419` corrigido no CLAM.
