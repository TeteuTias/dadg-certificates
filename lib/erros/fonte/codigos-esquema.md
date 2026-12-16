# Códigos de erro do painel DADG (esquema)

Todo erro que aparece para quem usa o painel mostra um código. O TI procura o código no catálogo (`codigos-de-erro`) e encontra a causa e a correção.

Formato: `DADG-ÁREA-NNN`. Exemplo: `DADG-PAG-014`.

## Áreas
| Área | O que cobre |
|---|---|
| AUT | login, sessão, papel e acesso negado |
| EVT | eventos: criar, editar, status, cronograma, arquivar |
| INS | inscrições: vagas, cancelamento, participantes |
| PRE | presença: leitor de QR, entrada e saída, câmera |
| CRT | certificados: editar, excluir, restaurar, lote, liberar |
| EMI | emissão: um, planilha, frente e verso, arquivo |
| MOD | modelos, fundos, assinaturas, editor visual |
| VIN | vínculos de certificados (claims) |
| PAG | pagamentos: Mercado Pago, webhook, conciliação |
| MAIL | envio de e-mail: certificados, avisos, convites |
| AVI | avisos às coordenadorias |
| OUV | ouvidoria |
| BLG | blog e comentários |
| CLM | CLAM: processos, ligas, preços, relatórios, importação |
| USR | usuários (alunos), perfil, LGPD |
| EQP | equipe e acessos, convites |
| PRD | produtos DADG: CRM WhatsApp, e-mail |
| CFG | configurações |
| LIX | lixeira |
| ARQ | armazenamento de arquivos (R2) |
| BD | banco de dados |
| SIS | geral: servidor fora, tempo esgotado, rota não mapeada |

## Regras
- O número dentro da área é sequencial: 001 a 099 para erros da pessoa (dado inválido, permissão) e 100 a 199 para erros do sistema (servidor, integração, banco).
- Um código nunca é reaproveitado para outra causa.
- Na tela, o código fica junto da mensagem, com o botão "Copiar". Nas maquetes, isso é feito com `codigo` em `estados.erro` e `estados.falhou`, ou com `codigoErro("DADG-XXX-NNN")` em `montar.mjs`.
- No servidor, a resposta de erro leva `{ codigo, mensagem }`, e o log grava o código com o ID da requisição.
