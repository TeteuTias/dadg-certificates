// GERADO por scripts/gerar-catalogo-erros.mjs a partir de lib/erros/fonte/*.json. Não edite à mão.
// Formato DADG-ÁREA-NNN: 001-099 erro da pessoa (dado inválido, permissão); 100-199 erro do sistema.
export type CodigoDadg = {
  codigo: string;
  area: string;
  titulo: string;
  causa: string;
  acao: string;
  onde: string;
  v1: string | null;
};

export const AREAS_ERRO: Record<string, string> = {
  "AUT": "Acesso",
  "EVT": "Eventos",
  "INS": "Inscrições",
  "PRE": "Presença",
  "CRT": "Certificados",
  "EMI": "Emissão",
  "MOD": "Modelos",
  "VIN": "Vínculos",
  "PAG": "Pagamentos",
  "MAIL": "E-mail",
  "AVI": "Avisos",
  "OUV": "Ouvidoria",
  "BLG": "Blog",
  "CLM": "CLAM",
  "USR": "Usuários",
  "EQP": "Equipe",
  "PRD": "Produtos DADG",
  "CFG": "Configurações",
  "LIX": "Lixeira",
  "ARQ": "Arquivos",
  "BD": "Banco de dados",
  "SIS": "Geral"
};

export const CATALOGO: readonly CodigoDadg[] = [
  {
    "codigo": "DADG-ARQ-101",
    "area": "ARQ",
    "titulo": "Armazenamento de arquivos sem resposta",
    "causa": "O serviço que guarda PDFs, imagens e anexos não respondeu.",
    "acao": "Teste a conexão em Integrações; se falhar, veja a situação do serviço.",
    "onde": "Configurações > Integrações",
    "v1": null
  },
  {
    "codigo": "DADG-ARQ-102",
    "area": "ARQ",
    "titulo": "Envio do arquivo interrompido",
    "causa": "A conexão caiu no meio do envio do arquivo do certificado; nada foi salvo no armazenamento. Se o armazenamento inteiro não responde, o código é DADG-ARQ-101.",
    "acao": "",
    "onde": "certificado-novo--arquivo-falhou",
    "v1": "app/createCertificate/create/[_id]/page.tsx:1257"
  },
  {
    "codigo": "DADG-AUT-001",
    "area": "AUT",
    "titulo": "Sessão expirada",
    "causa": "O login venceu ou o cookie foi apagado.",
    "acao": "Entre de novo; o rascunho fica guardado neste aparelho.",
    "onde": "Entrar",
    "v1": "Não autorizado"
  },
  {
    "codigo": "DADG-AUT-002",
    "area": "AUT",
    "titulo": "Papel sem acesso a esta área",
    "causa": "O papel da pessoa no login do DADG não inclui esta área.",
    "acao": "Peça o papel a um administrador em Equipe e acessos.",
    "onde": "Acesso negado",
    "v1": "ADMIN_ACCESS_DENIED"
  },
  {
    "codigo": "DADG-AUT-003",
    "area": "AUT",
    "titulo": "Só administrador",
    "causa": "A ação é exclusiva do papel Administrador.",
    "acao": "Peça a um administrador para fazer a ação.",
    "onde": "Lixeira, Equipe, Configurações",
    "v1": null
  },
  {
    "codigo": "DADG-AUT-101",
    "area": "AUT",
    "titulo": "Login do DADG sem resposta",
    "causa": "O serviço de login não respondeu.",
    "acao": "Teste a conexão em Integrações; quem já está dentro continua.",
    "onde": "Configurações > Integrações",
    "v1": null
  },
  {
    "codigo": "DADG-AVI-001",
    "area": "AVI",
    "titulo": "Nenhuma coordenadoria selecionada",
    "causa": "Tentou enviar o aviso sem marcar destinatário.",
    "acao": "Marque ao menos uma coordenadoria em Para quem.",
    "onde": "Avisos",
    "v1": "Botão travado, sem explicação"
  },
  {
    "codigo": "DADG-AVI-002",
    "area": "AVI",
    "titulo": "Assunto do aviso vazio",
    "causa": "O campo Assunto ficou em branco.",
    "acao": "Escreva o assunto.",
    "onde": "Avisos",
    "v1": "Assunto obrigatório."
  },
  {
    "codigo": "DADG-AVI-003",
    "area": "AVI",
    "titulo": "Mensagem do aviso vazia",
    "causa": "O corpo do aviso ficou em branco.",
    "acao": "Escreva a mensagem.",
    "onde": "Avisos",
    "v1": "Mensagem obrigatória."
  },
  {
    "codigo": "DADG-AVI-101",
    "area": "AVI",
    "titulo": "Falha no envio do aviso",
    "causa": "O servidor de e-mail não aceitou o lote.",
    "acao": "Tente de novo. Se repetir, veja Integrações > E-mail.",
    "onde": "Avisos (toast)",
    "v1": "Falha ao enviar."
  },
  {
    "codigo": "DADG-AVI-102",
    "area": "AVI",
    "titulo": "Coordenadoria recusou o aviso",
    "causa": "A caixa de destino recusou (cheia ou inexistente).",
    "acao": "Confira o e-mail da coordenadoria em Configurações > Coordenadorias.",
    "onde": "Avisos > Envios",
    "v1": null
  },
  {
    "codigo": "DADG-AVI-103",
    "area": "AVI",
    "titulo": "Envios não carregaram",
    "causa": "O servidor não respondeu ao listar os envios.",
    "acao": "Recarregue. Se repetir, veja a situação do servidor em Manutenção.",
    "onde": "Avisos > Envios",
    "v1": null
  },
  {
    "codigo": "DADG-AVI-104",
    "area": "AVI",
    "titulo": "Envio agendado não cancelado",
    "causa": "O envio já tinha começado ou o servidor não respondeu.",
    "acao": "Atualize a lista e veja se o envio já saiu.",
    "onde": "Avisos > Envios",
    "v1": null
  },
  {
    "codigo": "DADG-BD-101",
    "area": "BD",
    "titulo": "Banco de dados sem resposta",
    "causa": "O banco não respondeu a tempo.",
    "acao": "Tente em alguns minutos; se repetir, veja a situação do servidor.",
    "onde": "Qualquer tela (servidor)",
    "v1": null
  },
  {
    "codigo": "DADG-BLG-001",
    "area": "BLG",
    "titulo": "Sem acesso ao blog",
    "causa": "O papel da pessoa não inclui Blog.",
    "acao": "Peça o papel em Equipe e acessos.",
    "onde": "Blog",
    "v1": "Acesso negado"
  },
  {
    "codigo": "DADG-BLG-002",
    "area": "BLG",
    "titulo": "Endereço da publicação repetido",
    "causa": "Outra publicação já usa esse endereço (slug).",
    "acao": "Troque o endereço.",
    "onde": "Blog > Editor",
    "v1": "Erro genérico ao salvar"
  },
  {
    "codigo": "DADG-BLG-003",
    "area": "BLG",
    "titulo": "Publicação sem título",
    "causa": "Tentou salvar sem título.",
    "acao": "Escreva o título.",
    "onde": "Blog > Editor",
    "v1": "Título obrigatório"
  },
  {
    "codigo": "DADG-BLG-004",
    "area": "BLG",
    "titulo": "Publicação não encontrada",
    "causa": "Link errado ou publicação apagada.",
    "acao": "Volte ao Blog e procure pelo título.",
    "onde": "Blog > Editor",
    "v1": null
  },
  {
    "codigo": "DADG-BLG-101",
    "area": "BLG",
    "titulo": "Publicações não carregaram",
    "causa": "O servidor não respondeu ao listar.",
    "acao": "Recarregue.",
    "onde": "Blog",
    "v1": null
  },
  {
    "codigo": "DADG-BLG-102",
    "area": "BLG",
    "titulo": "Publicação não excluída",
    "causa": "O servidor não respondeu ao excluir.",
    "acao": "Tente de novo.",
    "onde": "Blog (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-BLG-103",
    "area": "BLG",
    "titulo": "Publicação não carregou",
    "causa": "O servidor não respondeu ao abrir a publicação.",
    "acao": "Recarregue.",
    "onde": "Blog > Editor",
    "v1": null
  },
  {
    "codigo": "DADG-BLG-104",
    "area": "BLG",
    "titulo": "Publicação não salva",
    "causa": "A conexão caiu ao salvar.",
    "acao": "Tente de novo; o texto continua na tela.",
    "onde": "Blog > Editor (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-BLG-105",
    "area": "BLG",
    "titulo": "Comentário não moderado",
    "causa": "O servidor não respondeu ao ocultar ou aprovar.",
    "acao": "Tente de novo.",
    "onde": "Blog > Comentários (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-BLG-106",
    "area": "BLG",
    "titulo": "Comentários não carregaram",
    "causa": "O servidor não respondeu ao listar.",
    "acao": "Recarregue.",
    "onde": "Blog > Comentários",
    "v1": null
  },
  {
    "codigo": "DADG-CFG-001",
    "area": "CFG",
    "titulo": "CNPJ inválido",
    "causa": "Os dígitos do CNPJ não conferem.",
    "acao": "Digite os 14 números do CNPJ.",
    "onde": "Configurações > Organização",
    "v1": null
  },
  {
    "codigo": "DADG-CFG-002",
    "area": "CFG",
    "titulo": "Cor sem contraste",
    "causa": "O texto branco não fica legível sobre a cor escolhida.",
    "acao": "Escolha uma cor mais escura.",
    "onde": "Configurações > Organização",
    "v1": null
  },
  {
    "codigo": "DADG-CFG-003",
    "area": "CFG",
    "titulo": "Vigência invertida",
    "causa": "O fim do cargo ou da gestão é antes do início.",
    "acao": "Corrija as datas.",
    "onde": "Configurações > Gestão do ano",
    "v1": null
  },
  {
    "codigo": "DADG-CFG-004",
    "area": "CFG",
    "titulo": "Períodos sobrepostos",
    "causa": "Dois períodos letivos ocupam as mesmas datas.",
    "acao": "Ajuste o fim de um ou o início do outro.",
    "onde": "Configurações > Períodos letivos",
    "v1": null
  },
  {
    "codigo": "DADG-CFG-005",
    "area": "CFG",
    "titulo": "Logo recusada",
    "causa": "Arquivo acima de 2 MB ou fora de PNG e SVG.",
    "acao": "Envie PNG ou SVG com até 2 MB.",
    "onde": "Configurações > Organização",
    "v1": null
  },
  {
    "codigo": "DADG-CFG-006",
    "area": "CFG",
    "titulo": "Campo de configuração inválido",
    "causa": "Um valor está fora do formato (e-mail, data ou número).",
    "acao": "Confira o campo marcado.",
    "onde": "Configurações",
    "v1": null
  },
  {
    "codigo": "DADG-CFG-101",
    "area": "CFG",
    "titulo": "Configuração indisponível",
    "causa": "Não deu para ler a configuração no servidor.",
    "acao": "Recarregue. O site continua como estava.",
    "onde": "Configurações",
    "v1": "Erro ao carregar configuração"
  },
  {
    "codigo": "DADG-CFG-102",
    "area": "CFG",
    "titulo": "Configuração não salva",
    "causa": "O servidor não respondeu ao salvar.",
    "acao": "Tente de novo.",
    "onde": "Configurações (toast)",
    "v1": "Falha ao salvar"
  },
  {
    "codigo": "DADG-CFG-103",
    "area": "CFG",
    "titulo": "Backup falhou",
    "causa": "A cópia de segurança da noite não terminou.",
    "acao": "Rode Fazer backup agora; se falhar de novo, veja o log do servidor com o código.",
    "onde": "Configurações > Manutenção",
    "v1": null
  },
  {
    "codigo": "DADG-CFG-104",
    "area": "CFG",
    "titulo": "Teste de conexão falhou",
    "causa": "O serviço testado não respondeu ou recusou a credencial.",
    "acao": "Confira a variável do serviço e veja o log com o código.",
    "onde": "Configurações > Integrações",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-001",
    "area": "CLM",
    "titulo": "Campos obrigatórios do processo",
    "causa": "Título, abertura ou encerramento em branco.",
    "acao": "Preencha os campos marcados.",
    "onde": "CLAM > Novo processo",
    "v1": "Preencha os campos obrigatórios."
  },
  {
    "codigo": "DADG-CLM-002",
    "area": "CLM",
    "titulo": "Encerramento antes da abertura",
    "causa": "As datas de inscrição estão invertidas.",
    "acao": "Corrija as datas.",
    "onde": "CLAM > Novo processo",
    "v1": "O encerramento precisa ser depois da abertura."
  },
  {
    "codigo": "DADG-CLM-003",
    "area": "CLM",
    "titulo": "Datas do processo vazias",
    "causa": "Abertura ou encerramento apagados.",
    "acao": "Informe as duas datas.",
    "onde": "CLAM > Processo",
    "v1": "Informe a abertura e o encerramento."
  },
  {
    "codigo": "DADG-CLM-004",
    "area": "CLM",
    "titulo": "Dados do processo inválidos",
    "causa": "Título, período ou limites fora do permitido.",
    "acao": "Confira os campos marcados.",
    "onde": "CLAM > Processo",
    "v1": "Confira o título, o período e os limites do processo."
  },
  {
    "codigo": "DADG-CLM-005",
    "area": "CLM",
    "titulo": "Capacidade abaixo das vagas ocupadas",
    "causa": "A capacidade ficou menor que as inscrições pagas ou reservadas.",
    "acao": "Use uma capacidade igual ou maior que as vagas ocupadas.",
    "onde": "CLAM > Processo",
    "v1": "CAPACITY_BELOW_ALLOCATED"
  },
  {
    "codigo": "DADG-CLM-006",
    "area": "CLM",
    "titulo": "Liga ou período da prova não informados",
    "causa": "Faltou escolher a liga (ou nome e sigla) ou as datas da prova.",
    "acao": "Preencha a liga e o período da prova.",
    "onde": "CLAM > Ligas e provas",
    "v1": "Selecione a liga ou informe nome e sigla, além do período da prova."
  },
  {
    "codigo": "DADG-CLM-007",
    "area": "CLM",
    "titulo": "Fim da prova antes do início",
    "causa": "O horário de fim é igual ou anterior ao de início.",
    "acao": "Corrija o horário da prova.",
    "onde": "CLAM > Ligas e provas",
    "v1": "INVALID_EXAM"
  },
  {
    "codigo": "DADG-CLM-008",
    "area": "CLM",
    "titulo": "Liga fora do catálogo oficial",
    "causa": "A liga escolhida saiu do catálogo da CLAM.",
    "acao": "Escolha outra liga ou use Liga avulsa.",
    "onde": "CLAM > Ligas e provas",
    "v1": "A liga selecionada não existe mais no catálogo oficial."
  },
  {
    "codigo": "DADG-CLM-009",
    "area": "CLM",
    "titulo": "Liga sem dados válidos",
    "causa": "Nome ou sigla da liga avulsa inválidos.",
    "acao": "Confira nome e sigla.",
    "onde": "CLAM > Ligas e provas",
    "v1": "INVALID_ACADEMIC_LEAGUE"
  },
  {
    "codigo": "DADG-CLM-010",
    "area": "CLM",
    "titulo": "Liga ou sigla repetida",
    "causa": "A liga ou a sigla já está no processo.",
    "acao": "Edite a existente em vez de adicionar outra.",
    "onde": "CLAM > Ligas e provas",
    "v1": "Esta liga ou sigla já foi adicionada ao processo."
  },
  {
    "codigo": "DADG-CLM-011",
    "area": "CLM",
    "titulo": "Sigla inválida",
    "causa": "A sigla tem mais de 30 caracteres ou símbolos não aceitos.",
    "acao": "Use letras, números, hífen ou sublinhado.",
    "onde": "CLAM > Ligas e provas",
    "v1": "INVALID_EXAM_ACRONYM"
  },
  {
    "codigo": "DADG-CLM-012",
    "area": "CLM",
    "titulo": "Faixa de preço inválida",
    "causa": "Quantidade fora de 1 a 4 ou valor zero.",
    "acao": "Corrija a faixa.",
    "onde": "CLAM > Preços",
    "v1": "Erro ao salvar faixas"
  },
  {
    "codigo": "DADG-CLM-013",
    "area": "CLM",
    "titulo": "Sem faixa de 1 liga",
    "causa": "Nenhuma faixa salva; as inscrições ficam bloqueadas.",
    "acao": "Salve ao menos a faixa de 1 liga.",
    "onde": "CLAM > Preços",
    "v1": "Nenhuma faixa cadastrada"
  },
  {
    "codigo": "DADG-CLM-014",
    "area": "CLM",
    "titulo": "Questões abaixo das notas",
    "causa": "O total de questões é menor que notas já lançadas.",
    "acao": "Aumente as questões ou corrija as notas.",
    "onde": "CLAM > Relatórios",
    "v1": "QUESTION_COUNT_BELOW_SCORES"
  },
  {
    "codigo": "DADG-CLM-015",
    "area": "CLM",
    "titulo": "Sigla da prova repetida ou inválida",
    "causa": "Duas provas com a mesma sigla, ou sigla vazia.",
    "acao": "Deixe cada sigla única.",
    "onde": "CLAM > Relatórios",
    "v1": "DUPLICATE_OR_INVALID_ACRONYM"
  },
  {
    "codigo": "DADG-CLM-016",
    "area": "CLM",
    "titulo": "Data de prova inválida",
    "causa": "Dia da prova fora do período do processo.",
    "acao": "Corrija a data.",
    "onde": "CLAM > Relatórios",
    "v1": "INVALID_REPORT_DATES"
  },
  {
    "codigo": "DADG-CLM-017",
    "area": "CLM",
    "titulo": "Vagas inválidas",
    "causa": "Vagas vazias, zero ou com casas decimais.",
    "acao": "Use número inteiro maior que zero.",
    "onde": "CLAM > Relatórios",
    "v1": "INVALID_REPORT_SETTINGS"
  },
  {
    "codigo": "DADG-CLM-018",
    "area": "CLM",
    "titulo": "Matrícula repetida bloqueia notas",
    "causa": "A mesma matrícula aparece em duas inscrições.",
    "acao": "Corrija o cadastro do aluno em Usuários.",
    "onde": "CLAM > Relatórios",
    "v1": "Matrículas duplicadas: a importação será bloqueada."
  },
  {
    "codigo": "DADG-CLM-019",
    "area": "CLM",
    "titulo": "Prévia vencida",
    "causa": "Os dados mudaram depois da prévia.",
    "acao": "Envie o arquivo de novo.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "IMPORT_PREVIEW_STALE"
  },
  {
    "codigo": "DADG-CLM-020",
    "area": "CLM",
    "titulo": "Planilha com fórmulas",
    "causa": "Há células com fórmula no arquivo.",
    "acao": "Cole somente os valores e envie de novo.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "IMPORT_FORMULA_NOT_ALLOWED"
  },
  {
    "codigo": "DADG-CLM-021",
    "area": "CLM",
    "titulo": "Matrícula não está como texto",
    "causa": "A coluna de matrícula está como número e perde zeros.",
    "acao": "Formate a coluna como Texto.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "IMPORT_IDENTIFIER_MUST_BE_TEXT"
  },
  {
    "codigo": "DADG-CLM-022",
    "area": "CLM",
    "titulo": "Arquivo de outro processo",
    "causa": "A planilha foi gerada para outro processo seletivo.",
    "acao": "Baixe o modelo deste processo.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "IMPORT_WRONG_PROCESS"
  },
  {
    "codigo": "DADG-CLM-023",
    "area": "CLM",
    "titulo": "Colunas inválidas",
    "causa": "Cabeçalho diferente do modelo.",
    "acao": "Use o modelo desta página.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "INVALID_IMPORT_HEADERS"
  },
  {
    "codigo": "DADG-CLM-024",
    "area": "CLM",
    "titulo": "Planilha vazia",
    "causa": "O arquivo não tem linhas de dados.",
    "acao": "Preencha o modelo e envie de novo.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "EMPTY_IMPORT"
  },
  {
    "codigo": "DADG-CLM-025",
    "area": "CLM",
    "titulo": "Arquivo não é .xlsx válido",
    "causa": "Formato errado ou arquivo corrompido.",
    "acao": "Salve como Excel .xlsx.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "INVALID_XLSX"
  },
  {
    "codigo": "DADG-CLM-026",
    "area": "CLM",
    "titulo": "Arquivo grande demais",
    "causa": "Mais de 10 MB ou de 50 mil linhas.",
    "acao": "Divida o arquivo.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "Limite: arquivo de 10 MB e 50 mil linhas."
  },
  {
    "codigo": "DADG-CLM-027",
    "area": "CLM",
    "titulo": "Linhas com erro na prévia",
    "causa": "Alguma linha tem nota ou matrícula inválida.",
    "acao": "Corrija as linhas listadas e envie de novo.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": "Corrija os erros indicados antes de confirmar."
  },
  {
    "codigo": "DADG-CLM-028",
    "area": "CLM",
    "titulo": "Processo não encontrado",
    "causa": "Link errado ou processo excluído.",
    "acao": "Volte à CLAM; o que foi excluído há menos de 7 dias está na Lixeira.",
    "onde": "CLAM > Processo",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-101",
    "area": "CLM",
    "titulo": "Processo não criado",
    "causa": "O servidor não respondeu ao criar.",
    "acao": "Tente de novo.",
    "onde": "CLAM (toast)",
    "v1": "Falha ao criar processo"
  },
  {
    "codigo": "DADG-CLM-102",
    "area": "CLM",
    "titulo": "Processos não carregaram",
    "causa": "O servidor não respondeu ao listar.",
    "acao": "Recarregue.",
    "onde": "CLAM",
    "v1": "Falha ao carregar processos"
  },
  {
    "codigo": "DADG-CLM-103",
    "area": "CLM",
    "titulo": "Processo não carregou",
    "causa": "O servidor não respondeu ao abrir.",
    "acao": "Recarregue.",
    "onde": "CLAM > Processo",
    "v1": "Falha ao carregar processo"
  },
  {
    "codigo": "DADG-CLM-104",
    "area": "CLM",
    "titulo": "Processo não salvo",
    "causa": "O servidor não respondeu ao salvar.",
    "acao": "Tente de novo.",
    "onde": "CLAM > Processo (toast)",
    "v1": "Falha ao salvar"
  },
  {
    "codigo": "DADG-CLM-105",
    "area": "CLM",
    "titulo": "Ligas não carregaram",
    "causa": "O servidor não respondeu ao listar as ligas.",
    "acao": "Recarregue.",
    "onde": "CLAM > Ligas e provas",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-106",
    "area": "CLM",
    "titulo": "Catálogo de ligas indisponível",
    "causa": "O catálogo oficial não respondeu.",
    "acao": "Use Liga avulsa ou tente mais tarde.",
    "onde": "CLAM > Ligas e provas",
    "v1": "Não foi possível carregar o catálogo de ligas."
  },
  {
    "codigo": "DADG-CLM-107",
    "area": "CLM",
    "titulo": "Liga não removida",
    "causa": "O servidor não respondeu ao remover.",
    "acao": "Tente de novo.",
    "onde": "CLAM > Ligas e provas (toast)",
    "v1": "Falha ao apagar liga."
  },
  {
    "codigo": "DADG-CLM-108",
    "area": "CLM",
    "titulo": "Liga não salva",
    "causa": "O servidor não respondeu ao salvar a liga.",
    "acao": "Tente de novo.",
    "onde": "CLAM > Ligas e provas (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-109",
    "area": "CLM",
    "titulo": "Faixas não carregaram",
    "causa": "O servidor não respondeu ao listar os preços.",
    "acao": "Recarregue.",
    "onde": "CLAM > Preços",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-110",
    "area": "CLM",
    "titulo": "Preços não salvos",
    "causa": "O servidor não respondeu ao salvar a tabela.",
    "acao": "Tente de novo; a tabela anterior continua valendo.",
    "onde": "CLAM > Preços (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-111",
    "area": "CLM",
    "titulo": "Consulta de pagamento falhou",
    "causa": "A operadora não respondeu a tempo.",
    "acao": "Tente de novo em alguns minutos.",
    "onde": "CLAM > Ferramentas",
    "v1": "Falha ao consultar pagamento"
  },
  {
    "codigo": "DADG-CLM-112",
    "area": "CLM",
    "titulo": "Área de relatórios não preparada",
    "causa": "A estrutura de relatórios não foi aplicada no banco.",
    "acao": "O responsável pelo sistema aplica a preparação.",
    "onde": "CLAM > Relatórios",
    "v1": "A preparação da área de relatórios ainda precisa ser aplicada."
  },
  {
    "codigo": "DADG-CLM-113",
    "area": "CLM",
    "titulo": "Relatórios não carregaram",
    "causa": "O servidor não respondeu.",
    "acao": "Recarregue.",
    "onde": "CLAM > Relatórios",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-114",
    "area": "CLM",
    "titulo": "Dias, vagas e questões não salvos",
    "causa": "O servidor não respondeu ao salvar.",
    "acao": "Tente de novo.",
    "onde": "CLAM > Relatórios (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-115",
    "area": "CLM",
    "titulo": "Processo não excluído",
    "causa": "O servidor não respondeu ao excluir.",
    "acao": "Tente de novo.",
    "onde": "CLAM (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-CLM-116",
    "area": "CLM",
    "titulo": "Importação falhou no servidor",
    "causa": "O arquivo foi aceito, mas o servidor parou ao gravar.",
    "acao": "Envie de novo; nada foi gravado pela metade.",
    "onde": "CLAM > Relatórios > Importar",
    "v1": null
  },
  {
    "codigo": "DADG-CRT-001",
    "area": "CRT",
    "titulo": "Certificado não restaurado: inscrito já tem outro",
    "causa": "Restaurar um certificado de quem já tem outro certificado ativo no mesmo evento.",
    "acao": "",
    "onde": "evento-certificados--restaurar-parcial",
    "v1": "app/todosEventos/modificar/[_id]/EventCertificatesModal.tsx:195"
  },
  {
    "codigo": "DADG-CRT-002",
    "area": "CRT",
    "titulo": "Evento ainda não terminou",
    "causa": "A liberação só abre depois do fim da programação.",
    "acao": "Espere o fim do evento.",
    "onde": "Presença > Liberar certificados",
    "v1": "Aguarde o término da programação para emitir certificados."
  },
  {
    "codigo": "DADG-CRT-003",
    "area": "CRT",
    "titulo": "Evento sem carga horária ou modelo",
    "causa": "Sem carga horária ou fundo, o certificado sairia incompleto.",
    "acao": "Defina a carga horária e o modelo em Editar evento.",
    "onde": "Presença > Liberar certificados",
    "v1": "Defina a carga horária do certificado e o template em Editar evento antes de liberar."
  },
  {
    "codigo": "DADG-CRT-004",
    "area": "CRT",
    "titulo": "Liberação já em andamento",
    "causa": "Já existe uma fila de liberação rodando neste evento.",
    "acao": "Acompanhe a barra de progresso; não precisa clicar de novo.",
    "onde": "Presença > Liberar certificados",
    "v1": null
  },
  {
    "codigo": "DADG-CRT-005",
    "area": "CRT",
    "titulo": "Evento não encontrado",
    "causa": "Link errado ou evento apagado.",
    "acao": "Volte a Eventos; o que foi apagado há menos de 7 dias está na Lixeira.",
    "onde": "Presença, Certificados",
    "v1": "Evento não encontrado"
  },
  {
    "codigo": "DADG-CRT-101",
    "area": "CRT",
    "titulo": "Falha ao calcular quem pode receber",
    "causa": "Erro do servidor ao contar presenças e certificados existentes antes de liberar.",
    "acao": "",
    "onde": "presenca-lista--liberar-erro",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:283"
  },
  {
    "codigo": "DADG-CRT-102",
    "area": "CRT",
    "titulo": "Lote de liberação interrompido",
    "causa": "Erro do servidor ao criar um certificado do lote de liberação pela presença.",
    "acao": "",
    "onde": "presenca-lista--liberar-falhou",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:286"
  },
  {
    "codigo": "DADG-CRT-103",
    "area": "CRT",
    "titulo": "Certificados do evento não carregaram",
    "causa": "A consulta dos certificados do evento falhou no servidor.",
    "acao": "",
    "onde": "evento-certificados--erro",
    "v1": "app/todosEventos/modificar/[_id]/EventCertificatesModal.tsx:99"
  },
  {
    "codigo": "DADG-CRT-104",
    "area": "CRT",
    "titulo": "Ação em lote parou no meio",
    "causa": "Erro do servidor durante a ação em lote (trocar cor, texto, excluir ou restaurar); parte dos certificados já foi alterada.",
    "acao": "",
    "onde": "evento-certificados--falhou",
    "v1": "app/todosEventos/modificar/[_id]/EventCertificatesModal.tsx:188"
  },
  {
    "codigo": "DADG-CRT-105",
    "area": "CRT",
    "titulo": "Falha de conexão na ação em lote",
    "causa": "Sem resposta do servidor ao aplicar a ação em lote (rede ou tempo esgotado).",
    "acao": "",
    "onde": "evento-certificados--sem-conexao",
    "v1": "app/todosEventos/modificar/[_id]/EventCertificatesModal.tsx:198"
  },
  {
    "codigo": "DADG-CRT-106",
    "area": "CRT",
    "titulo": "Lista de certificados não carregou",
    "causa": "A consulta da lista de certificados (com filtros) falhou no servidor.",
    "acao": "",
    "onde": "certificados--erro",
    "v1": null
  },
  {
    "codigo": "DADG-CRT-107",
    "area": "CRT",
    "titulo": "Ação feita, lista não recarregou",
    "causa": "Excluir ou restaurar deu certo, mas a nova consulta da lista falhou.",
    "acao": "",
    "onde": "certificados--erro-acao",
    "v1": "app/todosCertificados/[search]/page.tsx:193"
  },
  {
    "codigo": "DADG-CRT-108",
    "area": "CRT",
    "titulo": "Excluir ou restaurar falhou",
    "causa": "O servidor recusou ou não respondeu ao excluir ou restaurar um certificado.",
    "acao": "",
    "onde": "certificados--erro-restaurar",
    "v1": "app/todosCertificados/[search]/page.tsx:193"
  },
  {
    "codigo": "DADG-CRT-109",
    "area": "CRT",
    "titulo": "Certificado não carregou",
    "causa": "A leitura do certificado falhou no servidor.",
    "acao": "",
    "onde": "certificado--erro",
    "v1": "app/todosCertificados/modificar/[_id]/page.tsx:143"
  },
  {
    "codigo": "DADG-CRT-110",
    "area": "CRT",
    "titulo": "Certificado não salvo",
    "causa": "O servidor recusou ou não respondeu ao salvar os campos do certificado.",
    "acao": "",
    "onde": "certificado--falhou",
    "v1": "app/todosCertificados/modificar/[_id]/page.tsx:255"
  },
  {
    "codigo": "DADG-CRT-111",
    "area": "CRT",
    "titulo": "Certificado sem evento",
    "causa": "Excluir, restaurar ou salvar cores em um certificado cujo evento foi apagado ou não existe.",
    "acao": "",
    "onde": "certificado--erro-acao",
    "v1": "app/todosCertificados/modificar/[_id]/page.tsx:292"
  },
  {
    "codigo": "DADG-CRT-112",
    "area": "CRT",
    "titulo": "Fila de liberação parou",
    "causa": "O servidor reiniciou ou caiu no meio da fila; o que já foi criado ficou.",
    "acao": "Clique em Continuar: a fila retoma de onde parou, sem duplicar.",
    "onde": "Presença > Liberar certificados",
    "v1": null
  },
  {
    "codigo": "DADG-EMI-001",
    "area": "EMI",
    "titulo": "Certificado duplicado",
    "causa": "Já existe certificado deste CPF neste evento (o servidor recusa criar outro).",
    "acao": "",
    "onde": "certificado-novo--falhou",
    "v1": null
  },
  {
    "codigo": "DADG-EMI-002",
    "area": "EMI",
    "titulo": "Planilha inválida",
    "causa": "O arquivo não é .xlsx nem .csv, está vazio, corrompido ou sem a linha de cabeçalhos.",
    "acao": "",
    "onde": "certificados-planilha--planilha-invalida, certificados-frente-verso--planilha-invalida",
    "v1": "app/createCertificate/create/[_id]/page.tsx:804, app/createCertificate/create/[_id]/page.tsx:1398"
  },
  {
    "codigo": "DADG-EMI-003",
    "area": "EMI",
    "titulo": "ID de arquivo inválido",
    "causa": "O campo Arquivo do certificado recebeu um texto que não é um ID gerado pelo envio (upload).",
    "acao": "",
    "onde": "certificados-planilha--passo-3-avisos",
    "v1": "app/createCertificate/create/[_id]/page.tsx:792"
  },
  {
    "codigo": "DADG-EMI-004",
    "area": "EMI",
    "titulo": "Planilha grande demais",
    "causa": "Planilha com mais de 5 MB na emissão frente e verso.",
    "acao": "",
    "onde": "certificados-frente-verso--planilha-grande",
    "v1": "app/createCertificate/create/[_id]/page.tsx:1398"
  },
  {
    "codigo": "DADG-EMI-005",
    "area": "EMI",
    "titulo": "Conferência encontrou erro",
    "causa": "Texto que passa da área, variável vazia, fundo ausente ou assinatura que não combina.",
    "acao": "Corrija os itens marcados em vermelho na conferência.",
    "onde": "Emitir certificado, Planilha, Frente e verso",
    "v1": null
  },
  {
    "codigo": "DADG-EMI-101",
    "area": "EMI",
    "titulo": "Evento da emissão não carregou",
    "causa": "O evento escolhido não existe ou a leitura falhou ao abrir Emitir certificados.",
    "acao": "",
    "onde": "certificado-novo--erro",
    "v1": "app/createCertificate/create/[_id]/page.tsx:272"
  },
  {
    "codigo": "DADG-EMI-102",
    "area": "EMI",
    "titulo": "Falha ao criar certificados da planilha",
    "causa": "Erro do servidor ao gravar o lote da planilha; nada é criado (o lote é desfeito).",
    "acao": "",
    "onde": "certificados-planilha--falhou",
    "v1": "app/createCertificate/create/[_id]/page.tsx:951"
  },
  {
    "codigo": "DADG-EMI-103",
    "area": "EMI",
    "titulo": "Lote frente e verso interrompido",
    "causa": "Erro do servidor ao gerar um certificado do lote frente e verso; os já criados continuam.",
    "acao": "",
    "onde": "certificados-frente-verso--falhou",
    "v1": "app/createCertificate/create/[_id]/page.tsx:1553"
  },
  {
    "codigo": "DADG-EMI-104",
    "area": "EMI",
    "titulo": "Falha ao criar o certificado",
    "causa": "Erro interno ou tempo esgotado ao gravar um certificado avulso.",
    "acao": "",
    "onde": "certificado-novo--erro-servidor",
    "v1": "app/createCertificate/create/[_id]/page.tsx:201"
  },
  {
    "codigo": "DADG-EMI-105",
    "area": "EMI",
    "titulo": "Rascunho não salvo no servidor",
    "causa": "A conexão falhou ao salvar o rascunho; ele ficou guardado neste aparelho.",
    "acao": "Nada a fazer: o painel envia quando a conexão voltar.",
    "onde": "Criar evento, Emitir certificado, Planilha, Frente e verso",
    "v1": null
  },
  {
    "codigo": "DADG-EQP-001",
    "area": "EQP",
    "titulo": "Último administrador",
    "causa": "Tentou tirar o papel do único administrador restante.",
    "acao": "Dê o papel Administrador a outra pessoa antes.",
    "onde": "Equipe e acessos",
    "v1": null
  },
  {
    "codigo": "DADG-EQP-002",
    "area": "EQP",
    "titulo": "Pessoa já tem acesso",
    "causa": "O e-mail do convite já está na equipe.",
    "acao": "Troque o papel na lista em vez de convidar.",
    "onde": "Equipe e acessos > Convidar",
    "v1": null
  },
  {
    "codigo": "DADG-EQP-003",
    "area": "EQP",
    "titulo": "E-mail inválido no convite",
    "causa": "O e-mail digitado não tem formato válido.",
    "acao": "Confira o e-mail.",
    "onde": "Equipe e acessos > Convidar",
    "v1": null
  },
  {
    "codigo": "DADG-EQP-101",
    "area": "EQP",
    "titulo": "Equipe não carregou",
    "causa": "O login do DADG não respondeu.",
    "acao": "Recarregue; ninguém perde acesso.",
    "onde": "Equipe e acessos",
    "v1": null
  },
  {
    "codigo": "DADG-EQP-102",
    "area": "EQP",
    "titulo": "Papel não mudou",
    "causa": "O login do DADG não aceitou a troca de papel.",
    "acao": "Tente de novo.",
    "onde": "Equipe e acessos (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-EQP-103",
    "area": "EQP",
    "titulo": "Login do DADG não configurado no painel",
    "causa": "Faltam ZITADEL_API_URL, PAINEL_ZITADEL_TOKEN ou ZITADEL_PROJECT_ID no servidor.",
    "acao": "O TI configura as variáveis (docs/v2-variaveis.md).",
    "onde": "Equipe e acessos, Usuários",
    "v1": null
  },
  {
    "codigo": "DADG-EVT-001",
    "area": "EVT",
    "titulo": "Evento duplicado",
    "causa": "Já existe evento com o mesmo nome e as mesmas datas (validação do servidor ao criar).",
    "acao": "",
    "onde": "evento-novo--falhou",
    "v1": "app/criarEvento/page.tsx:159"
  },
  {
    "codigo": "DADG-EVT-002",
    "area": "EVT",
    "titulo": "Status e cronograma recusados",
    "causa": "Período de inscrição termina depois do início da primeira etapa (validação do servidor ao salvar status/cronograma).",
    "acao": "",
    "onde": "evento-configuracoes--falhou",
    "v1": "app/todosEventos/modificar/[_id]/page.tsx:430"
  },
  {
    "codigo": "DADG-EVT-004",
    "area": "EVT",
    "titulo": "Evento com certificados emitidos",
    "causa": "Mandar o evento para a lixeira levaria junto certificados que os alunos já usam.",
    "acao": "Arquive o evento (os certificados continuam valendo) ou retire os certificados antes de apagar.",
    "onde": "Eventos > Apagar",
    "v1": null
  },
  {
    "codigo": "DADG-EVT-101",
    "area": "EVT",
    "titulo": "Lista de eventos não carregou",
    "causa": "A consulta de eventos falhou ou passou do tempo no servidor.",
    "acao": "",
    "onde": "eventos--erro",
    "v1": null
  },
  {
    "codigo": "DADG-EVT-102",
    "area": "EVT",
    "titulo": "Evento não carregou",
    "causa": "A leitura do evento (resumo ou configurações) falhou no servidor.",
    "acao": "",
    "onde": "evento--erro, evento-configuracoes--erro",
    "v1": "app/todosEventos/modificar/[_id]/page.tsx:220"
  },
  {
    "codigo": "DADG-EVT-103",
    "area": "EVT",
    "titulo": "Falha do servidor ao salvar campos do evento",
    "causa": "Erro interno ou tempo esgotado ao gravar os campos do evento.",
    "acao": "",
    "onde": "evento-configuracoes--erro-servidor",
    "v1": "app/todosEventos/modificar/[_id]/page.tsx:373"
  },
  {
    "codigo": "DADG-INS-001",
    "area": "INS",
    "titulo": "CPF já inscrito",
    "causa": "Adicionar sem QR Code com um CPF que já tem inscrição no evento.",
    "acao": "",
    "onde": "presenca-lista--novo-sem-qr-erro",
    "v1": null
  },
  {
    "codigo": "DADG-INS-101",
    "area": "INS",
    "titulo": "Inscritos não carregaram",
    "causa": "A consulta das inscrições do evento falhou no servidor.",
    "acao": "",
    "onde": "evento-inscritos--erro",
    "v1": null
  },
  {
    "codigo": "DADG-INS-102",
    "area": "INS",
    "titulo": "Falha ao adicionar participante",
    "causa": "Erro do servidor ou da conexão ao criar a inscrição com presença pelo Adicionar sem QR Code.",
    "acao": "",
    "onde": "presenca-lista--novo-sem-qr-falhou",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:459"
  },
  {
    "codigo": "DADG-LIX-001",
    "area": "LIX",
    "titulo": "Frase de confirmação não confere",
    "causa": "Para apagar de vez ou esvaziar, a frase digitada precisa ser exatamente a pedida.",
    "acao": "Digite a frase exatamente como aparece.",
    "onde": "Lixeira",
    "v1": null
  },
  {
    "codigo": "DADG-LIX-002",
    "area": "LIX",
    "titulo": "Item não está mais na lixeira",
    "causa": "Alguém já restaurou ou apagou de vez, ou o prazo de 7 dias passou.",
    "acao": "Atualize a lista.",
    "onde": "Lixeira",
    "v1": null
  },
  {
    "codigo": "DADG-LIX-003",
    "area": "LIX",
    "titulo": "Já existe um item igual fora da lixeira",
    "causa": "Restaurar criaria duplicata (mesmo ID ou endereço já em uso).",
    "acao": "Apague ou renomeie o item atual antes de restaurar.",
    "onde": "Lixeira",
    "v1": null
  },
  {
    "codigo": "DADG-LIX-004",
    "area": "LIX",
    "titulo": "Tipo de item desconhecido",
    "causa": "O item da lixeira é de um tipo que esta versão do painel não sabe restaurar.",
    "acao": "Informe o código ao TI.",
    "onde": "Lixeira",
    "v1": null
  },
  {
    "codigo": "DADG-LIX-101",
    "area": "LIX",
    "titulo": "Lixeira não carregou",
    "causa": "O servidor não respondeu ao listar a lixeira.",
    "acao": "Recarregue. Nada foi apagado.",
    "onde": "Lixeira",
    "v1": null
  },
  {
    "codigo": "DADG-LIX-102",
    "area": "LIX",
    "titulo": "Restaurar falhou",
    "causa": "O banco não aceitou a restauração (transação desfeita).",
    "acao": "Tente de novo; o item continua na lixeira.",
    "onde": "Lixeira (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-LIX-103",
    "area": "LIX",
    "titulo": "Apagar de vez falhou",
    "causa": "O banco não aceitou apagar (transação desfeita).",
    "acao": "Tente de novo; o item continua na lixeira.",
    "onde": "Lixeira (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-LIX-104",
    "area": "LIX",
    "titulo": "Mover para a lixeira falhou",
    "causa": "O banco não aceitou guardar a cópia; nada foi apagado.",
    "acao": "Tente excluir de novo.",
    "onde": "Qualquer exclusão (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-MAIL-101",
    "area": "MAIL",
    "titulo": "Servidor de e-mail recusou o login",
    "causa": "Usuário ou senha do SMTP errados, ou senha trocada sem atualizar aqui.",
    "acao": "Atualize a credencial do SMTP e teste a conexão.",
    "onde": "Configurações > Integrações e E-mail",
    "v1": null
  },
  {
    "codigo": "DADG-MAIL-102",
    "area": "MAIL",
    "titulo": "Remetente não autorizado",
    "causa": "O domínio do remetente não tem SPF ou DKIM válidos.",
    "acao": "Corrija o DNS do domínio e envie o teste de novo.",
    "onde": "Configurações > E-mail",
    "v1": null
  },
  {
    "codigo": "DADG-MAIL-103",
    "area": "MAIL",
    "titulo": "E-mail do certificado não saiu depois de 3 tentativas",
    "causa": "O servidor de e-mail do DADG recusou ou não respondeu três vezes seguidas.",
    "acao": "Veja Configurações > E-mail e use Reenviar na fila de liberação.",
    "onde": "Presença > Liberar certificados",
    "v1": null
  },
  {
    "codigo": "DADG-MAIL-104",
    "area": "MAIL",
    "titulo": "Envio de e-mail não configurado",
    "causa": "Falta a variável DADG_SMTP_SENHA (ou o usuário) no servidor.",
    "acao": "O TI configura o SMTP do DADG (docs/v2-variaveis.md) e testa a conexão.",
    "onde": "Configurações > E-mail",
    "v1": null
  },
  {
    "codigo": "DADG-MAIL-105",
    "area": "MAIL",
    "titulo": "Endereço do aluno recusado",
    "causa": "O servidor de destino disse que a caixa não existe ou está cheia.",
    "acao": "Corrija o e-mail do aluno no perfil e reenvie.",
    "onde": "Presença > Liberar certificados",
    "v1": null
  },
  {
    "codigo": "DADG-MAIL-106",
    "area": "MAIL",
    "titulo": "Teste de e-mail falhou",
    "causa": "O SMTP do DADG não aceitou a conexão ou a mensagem de teste.",
    "acao": "Confira usuário, senha e porta; veja o log com o código.",
    "onde": "Configurações > Integrações",
    "v1": null
  },
  {
    "codigo": "DADG-MOD-001",
    "area": "MOD",
    "titulo": "Modelo em uso",
    "causa": "O modelo é usado por eventos; apagar quebraria os certificados.",
    "acao": "Troque o modelo nos eventos antes de apagar.",
    "onde": "Modelos",
    "v1": null
  },
  {
    "codigo": "DADG-MOD-002",
    "area": "MOD",
    "titulo": "Arquivo do modelo inválido",
    "causa": "Formato fora de PNG, JPG ou PDF, ou acima do limite.",
    "acao": "Envie PNG, JPG ou PDF.",
    "onde": "Modelos",
    "v1": null
  },
  {
    "codigo": "DADG-MOD-003",
    "area": "MOD",
    "titulo": "Assinatura incompleta",
    "causa": "Falta nome, cargo ou imagem da assinatura.",
    "acao": "Preencha os campos marcados.",
    "onde": "Modelos > Assinaturas",
    "v1": null
  },
  {
    "codigo": "DADG-MOD-101",
    "area": "MOD",
    "titulo": "Estilos do editor visual não salvos",
    "causa": "Falha do servidor ao gravar os estilos (JSON) do evento.",
    "acao": "",
    "onde": "editor-visual--falhou",
    "v1": "app/todosEventos/modificar/[_id]/page.tsx:1117"
  },
  {
    "codigo": "DADG-MOD-102",
    "area": "MOD",
    "titulo": "Modelos não carregaram",
    "causa": "O servidor não respondeu ao listar a biblioteca.",
    "acao": "Recarregue.",
    "onde": "Modelos",
    "v1": null
  },
  {
    "codigo": "DADG-MOD-103",
    "area": "MOD",
    "titulo": "Fundo do modelo não encontrado no armazenamento",
    "causa": "O arquivo citado pelo evento não existe mais no armazenamento.",
    "acao": "Rode a migração de fundos (scripts/migracoes-v2) ou troque o modelo do evento.",
    "onde": "Modelos, Emitir certificado",
    "v1": null
  },
  {
    "codigo": "DADG-OUV-001",
    "area": "OUV",
    "titulo": "Andamento inválido",
    "causa": "O andamento enviado não é Recebida, Em análise, Respondida ou Encerrada.",
    "acao": "Recarregue a página e escolha de novo.",
    "onde": "Ouvidoria (detalhe)",
    "v1": "Andamento inválido."
  },
  {
    "codigo": "DADG-OUV-002",
    "area": "OUV",
    "titulo": "Respondida sem resposta pública",
    "causa": "Marcou Respondida com a resposta pública vazia.",
    "acao": "Escreva a resposta pública ou escolha outro andamento.",
    "onde": "Ouvidoria (detalhe)",
    "v1": "Para marcar como respondida, escreva a resposta pública."
  },
  {
    "codigo": "DADG-OUV-003",
    "area": "OUV",
    "titulo": "Resposta longa demais",
    "causa": "A resposta pública passou de 4.000 caracteres.",
    "acao": "Encurte a resposta.",
    "onde": "Ouvidoria (detalhe)",
    "v1": "Resposta passou de 4000 caracteres."
  },
  {
    "codigo": "DADG-OUV-004",
    "area": "OUV",
    "titulo": "Anotação longa demais",
    "causa": "A anotação interna passou de 2.000 caracteres.",
    "acao": "Encurte a anotação.",
    "onde": "Ouvidoria (detalhe)",
    "v1": "Anotação passou de 2000 caracteres."
  },
  {
    "codigo": "DADG-OUV-005",
    "area": "OUV",
    "titulo": "Manifestação não encontrada",
    "causa": "Protocolo errado ou manifestação apagada.",
    "acao": "Confira o protocolo na lista.",
    "onde": "Ouvidoria",
    "v1": "Manifestação não encontrada."
  },
  {
    "codigo": "DADG-OUV-006",
    "area": "OUV",
    "titulo": "Sem permissão na ouvidoria",
    "causa": "O papel da pessoa não inclui Ouvidoria.",
    "acao": "Peça o papel em Equipe e acessos.",
    "onde": "Ouvidoria",
    "v1": "Não autorizado"
  },
  {
    "codigo": "DADG-OUV-101",
    "area": "OUV",
    "titulo": "Fila da ouvidoria não carregou",
    "causa": "O servidor não respondeu ao listar as manifestações.",
    "acao": "Recarregue. Se repetir, veja Manutenção.",
    "onde": "Ouvidoria",
    "v1": "Falha de conexão."
  },
  {
    "codigo": "DADG-OUV-102",
    "area": "OUV",
    "titulo": "Resposta não salva",
    "causa": "A conexão caiu ao salvar a resposta ou o andamento.",
    "acao": "Tente de novo; o texto continua na tela.",
    "onde": "Ouvidoria (toast)",
    "v1": "Falha de conexão."
  },
  {
    "codigo": "DADG-OUV-103",
    "area": "OUV",
    "titulo": "Anexo indisponível",
    "causa": "O arquivo do anexo não está no armazenamento.",
    "acao": "Peça o arquivo de novo a quem enviou; veja Integrações > Armazenamento.",
    "onde": "Ouvidoria (detalhe)",
    "v1": null
  },
  {
    "codigo": "DADG-PAG-030",
    "area": "PAG",
    "titulo": "Pagamento aprovado depois do prazo",
    "causa": "O Mercado Pago aprovou o pagamento depois que o pedido tinha expirado; a inscrição precisa de decisão manual.",
    "acao": "",
    "onde": "pagamentos",
    "v1": "app/event-payments/page.tsx:60"
  },
  {
    "codigo": "DADG-PAG-031",
    "area": "PAG",
    "titulo": "Valor pago diferente do evento",
    "causa": "O valor aprovado no Mercado Pago não bate com o valor da inscrição.",
    "acao": "",
    "onde": "pagamentos",
    "v1": "app/event-payments/page.tsx:60"
  },
  {
    "codigo": "DADG-PAG-101",
    "area": "PAG",
    "titulo": "Webhook do Mercado Pago com assinatura inválida",
    "causa": "O segredo do webhook no painel não é o mesmo cadastrado no Mercado Pago.",
    "acao": "Copie o segredo de novo no Mercado Pago e cole em Integrações; depois teste a conexão.",
    "onde": "Configurações > Integrações",
    "v1": null
  },
  {
    "codigo": "DADG-PAG-102",
    "area": "PAG",
    "titulo": "Pagamento não encontrado na conciliação",
    "causa": "O ID da sessão não existe na operadora.",
    "acao": "Confira o ID no comprovante do candidato.",
    "onde": "CLAM > Ferramentas",
    "v1": "Sessão não encontrada"
  },
  {
    "codigo": "DADG-PAG-103",
    "area": "PAG",
    "titulo": "Credencial do Mercado Pago inválida",
    "causa": "Token de acesso vencido ou revogado.",
    "acao": "Gere um token novo no Mercado Pago e troque em Integrações.",
    "onde": "Configurações > Integrações",
    "v1": null
  },
  {
    "codigo": "DADG-PAG-130",
    "area": "PAG",
    "titulo": "Cobranças não carregaram",
    "causa": "A consulta das cobranças do evento falhou no servidor.",
    "acao": "",
    "onde": "pagamentos--erro",
    "v1": "app/event-payments/page.tsx:36, app/api/v1/admin/event-payments/route.ts:1"
  },
  {
    "codigo": "DADG-PAG-131",
    "area": "PAG",
    "titulo": "Conciliação indisponível",
    "causa": "A consulta ao Mercado Pago (conferir pedido) não respondeu: tempo esgotado ou serviço fora do ar. Credencial inválida tem código próprio, DADG-PAG-103.",
    "acao": "",
    "onde": "pagamentos--conciliacao-indisponivel",
    "v1": "app/event-payments/page.tsx:36, app/api/v1/events/[id]/payments/[orderId]/reconcile/route.ts:1"
  },
  {
    "codigo": "DADG-PAG-132",
    "area": "PAG",
    "titulo": "Aviso do Mercado Pago não chegou",
    "causa": "O webhook de pagamento não foi recebido ou falhou ao processar; o pedido ficou sem atualização.",
    "acao": "",
    "onde": "pagamentos--webhook",
    "v1": "app/api/events/webhook/route.ts:1"
  },
  {
    "codigo": "DADG-PRD-001",
    "area": "PRD",
    "titulo": "Endereço de e-mail já existe",
    "causa": "Já há uma caixa com esse endereço.",
    "acao": "Escolha outro endereço ou use a caixa existente.",
    "onde": "Produtos DADG > E-mail",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-002",
    "area": "PRD",
    "titulo": "Pessoa já usa o CRM",
    "causa": "O e-mail já é usuário do CRM.",
    "acao": "Troque o papel na lista.",
    "onde": "Produtos DADG > CRM WhatsApp",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-003",
    "area": "PRD",
    "titulo": "Cota acima do espaço livre",
    "causa": "A cota pedida passa do espaço livre do plano.",
    "acao": "Escolha uma cota menor ou libere espaço.",
    "onde": "Produtos DADG > E-mail",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-004",
    "area": "PRD",
    "titulo": "Dados da conta inválidos",
    "causa": "Nome, e-mail ou endereço da caixa fora do padrão.",
    "acao": "Use letras minúsculas, números, ponto, hífen ou _ no endereço.",
    "onde": "Produtos DADG",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-005",
    "area": "PRD",
    "titulo": "Conta do sistema",
    "causa": "Conta usada pelo próprio sistema (admin, não-responda, ouvidoria); não se apaga por aqui.",
    "acao": "Nada a fazer.",
    "onde": "Produtos DADG",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-101",
    "area": "PRD",
    "titulo": "CRM sem resposta",
    "causa": "O CRM em crm.dadg.com.br não respondeu.",
    "acao": "Abra o CRM direto; se não abrir, veja a situação do servidor.",
    "onde": "Produtos DADG > CRM WhatsApp",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-102",
    "area": "PRD",
    "titulo": "Servidor de e-mail sem resposta",
    "causa": "O servidor das caixas @dadg.com.br não respondeu.",
    "acao": "Tente mais tarde; as mensagens não se perdem.",
    "onde": "Produtos DADG > E-mail",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-103",
    "area": "PRD",
    "titulo": "WhatsApp desconectado",
    "causa": "O número saiu da sessão (celular sem internet ou desconectado).",
    "acao": "Leia o QR Code de novo no CRM.",
    "onde": "Produtos DADG > CRM WhatsApp",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-104",
    "area": "PRD",
    "titulo": "Senha não redefinida",
    "causa": "O CRM ou o servidor de e-mail não aceitou a troca.",
    "acao": "Tente de novo.",
    "onde": "Produtos DADG (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-PRD-105",
    "area": "PRD",
    "titulo": "Produto não configurado no painel",
    "causa": "Faltam as variáveis do CRM ou do e-mail no servidor.",
    "acao": "O TI configura as variáveis (docs/v2-variaveis.md).",
    "onde": "Produtos DADG",
    "v1": null
  },
  {
    "codigo": "DADG-PRE-001",
    "area": "PRE",
    "titulo": "Aluno sem inscrição",
    "causa": "O QR Code é de um aluno que não tem inscrição neste evento.",
    "acao": "",
    "onde": "presenca-lista--leitor-sem-inscricao",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:164"
  },
  {
    "codigo": "DADG-PRE-002",
    "area": "PRE",
    "titulo": "Inscrição não confirmada",
    "causa": "A inscrição existe, mas ainda não foi confirmada (pagamento pendente, em revisão ou expirado).",
    "acao": "",
    "onde": "presenca-lista--leitor-nao-confirmada",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:166"
  },
  {
    "codigo": "DADG-PRE-003",
    "area": "PRE",
    "titulo": "Saída sem entrada",
    "causa": "Leitura no modo Saída de quem não tem entrada registrada nesta etapa.",
    "acao": "",
    "onde": "presenca-lista--leitor-entrada-pendente",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:180"
  },
  {
    "codigo": "DADG-PRE-004",
    "area": "PRE",
    "titulo": "Câmera indisponível",
    "causa": "O navegador negou a permissão da câmera ou o aparelho não tem câmera disponível.",
    "acao": "",
    "onde": "presenca-lista--leitor-camera",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:224"
  },
  {
    "codigo": "DADG-PRE-101",
    "area": "PRE",
    "titulo": "Eventos da presença não carregaram",
    "causa": "A consulta dos eventos com cronograma falhou no servidor.",
    "acao": "",
    "onde": "presenca--erro",
    "v1": "app/presenca/page.tsx:65"
  },
  {
    "codigo": "DADG-PRE-102",
    "area": "PRE",
    "titulo": "Presença não registrada",
    "causa": "O servidor recebeu a leitura do QR Code, mas não gravou a presença (erro interno).",
    "acao": "",
    "onde": "presenca-lista--leitor-nao-registrada",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:193"
  },
  {
    "codigo": "DADG-PRE-103",
    "area": "PRE",
    "titulo": "Falha de conexão no leitor",
    "causa": "Sem resposta do servidor ao validar o QR Code (rede caiu ou tempo esgotado).",
    "acao": "",
    "onde": "presenca-lista--leitor-conexao",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:197"
  },
  {
    "codigo": "DADG-PRE-104",
    "area": "PRE",
    "titulo": "Lista de presença não carregou",
    "causa": "A consulta dos participantes e presenças da etapa falhou no servidor.",
    "acao": "",
    "onde": "presenca-lista--erro",
    "v1": null
  },
  {
    "codigo": "DADG-PRE-105",
    "area": "PRE",
    "titulo": "Ação da linha não gravada",
    "causa": "Entrada ou saída manual, remover presença ou cancelar inscrição falhou no servidor.",
    "acao": "",
    "onde": "presenca-lista--linha-estados",
    "v1": "app/todosEventos/[id]/presenca/page.tsx:576"
  },
  {
    "codigo": "DADG-SIS-001",
    "area": "SIS",
    "titulo": "Pedido inválido",
    "causa": "O painel mandou dados num formato que o servidor não aceita (JSON quebrado ou campo faltando).",
    "acao": "Recarregue a página e tente de novo. Se repetir, informe o código ao TI.",
    "onde": "Qualquer tela (servidor)",
    "v1": null
  },
  {
    "codigo": "DADG-SIS-002",
    "area": "SIS",
    "titulo": "Rota não mapeada",
    "causa": "A rota existe mas não está no mapa de permissões (route-policies.ts nega por padrão).",
    "acao": "O TI inclui a rota no API_ROUTE_MAP.",
    "onde": "Qualquer tela (servidor)",
    "v1": "ROUTE_NOT_MAPPED"
  },
  {
    "codigo": "DADG-SIS-004",
    "area": "SIS",
    "titulo": "Página não encontrada",
    "causa": "Link errado ou página que mudou de lugar.",
    "acao": "Volte e procure pelo menu ou pela busca.",
    "onde": "Ajuda > Artigo e qualquer link quebrado",
    "v1": null
  },
  {
    "codigo": "DADG-SIS-101",
    "area": "SIS",
    "titulo": "Servidor não respondeu",
    "causa": "O servidor do painel não respondeu a tempo.",
    "acao": "Recarregue em alguns minutos.",
    "onde": "Dashboard e telas sem código próprio",
    "v1": null
  },
  {
    "codigo": "DADG-SIS-110",
    "area": "SIS",
    "titulo": "Histórico não carregou",
    "causa": "A consulta do histórico de modificações falhou no servidor.",
    "acao": "",
    "onde": "historico--erro",
    "v1": null
  },
  {
    "codigo": "DADG-USR-001",
    "area": "USR",
    "titulo": "CPF inválido",
    "causa": "Os dígitos do CPF não conferem.",
    "acao": "Confira os 11 números.",
    "onde": "Usuários > Perfil",
    "v1": "CPF inválido"
  },
  {
    "codigo": "DADG-USR-002",
    "area": "USR",
    "titulo": "E-mail já cadastrado",
    "causa": "Já existe perfil com esse e-mail.",
    "acao": "Abra o perfil existente em vez de criar outro.",
    "onde": "Usuários > Criar usuário",
    "v1": null
  },
  {
    "codigo": "DADG-USR-003",
    "area": "USR",
    "titulo": "Nome ou e-mail faltando",
    "causa": "Criar usuário exige nome completo e e-mail.",
    "acao": "Preencha os campos marcados.",
    "onde": "Usuários > Criar usuário",
    "v1": null
  },
  {
    "codigo": "DADG-USR-004",
    "area": "USR",
    "titulo": "Perfil não encontrado",
    "causa": "Link errado ou perfil apagado pelo aluno.",
    "acao": "Volte a Usuários e busque pelo nome ou CPF.",
    "onde": "Usuários > Perfil",
    "v1": "Perfil não encontrado"
  },
  {
    "codigo": "DADG-USR-101",
    "area": "USR",
    "titulo": "Perfis não carregaram",
    "causa": "O servidor não respondeu ao listar.",
    "acao": "Recarregue.",
    "onde": "Usuários",
    "v1": "Erro ao carregar"
  },
  {
    "codigo": "DADG-USR-102",
    "area": "USR",
    "titulo": "Perfil não carregou",
    "causa": "O servidor não respondeu ao abrir o perfil.",
    "acao": "Recarregue.",
    "onde": "Usuários > Perfil",
    "v1": "Erro ao carregar"
  },
  {
    "codigo": "DADG-USR-103",
    "area": "USR",
    "titulo": "Perfil não salvo",
    "causa": "A conexão caiu ao salvar a correção.",
    "acao": "Tente de novo; a correção continua na tela.",
    "onde": "Usuários > Perfil (toast)",
    "v1": "Erro ao salvar"
  },
  {
    "codigo": "DADG-USR-104",
    "area": "USR",
    "titulo": "Convite não enviado",
    "causa": "O perfil foi criado, mas o e-mail do convite falhou.",
    "acao": "Use Reenviar convite no perfil.",
    "onde": "Usuários (toast)",
    "v1": null
  },
  {
    "codigo": "DADG-USR-105",
    "area": "USR",
    "titulo": "Conta não criada no login do DADG",
    "causa": "O login do DADG recusou a criação (servidor fora ou permissão do token).",
    "acao": "Tente de novo; se repetir, veja Integrações > Login do DADG.",
    "onde": "Usuários > Criar usuário",
    "v1": null
  },
  {
    "codigo": "DADG-VIN-101",
    "area": "VIN",
    "titulo": "Decisão em grupo salva pela metade",
    "causa": "Ao aprovar, rejeitar ou revogar vários pedidos de uma vez, parte das gravações falhou no servidor.",
    "acao": "",
    "onde": "vinculos--erro-grupo",
    "v1": "app/certificate-claims/page.tsx:75"
  },
  {
    "codigo": "DADG-VIN-102",
    "area": "VIN",
    "titulo": "Pedidos de vínculo não carregaram",
    "causa": "A consulta das solicitações de vínculo falhou no servidor.",
    "acao": "",
    "onde": "vinculos--erro",
    "v1": "app/certificate-claims/page.tsx:75"
  }
];

export type Codigo =
  | "DADG-ARQ-101"
  | "DADG-ARQ-102"
  | "DADG-AUT-001"
  | "DADG-AUT-002"
  | "DADG-AUT-003"
  | "DADG-AUT-101"
  | "DADG-AVI-001"
  | "DADG-AVI-002"
  | "DADG-AVI-003"
  | "DADG-AVI-101"
  | "DADG-AVI-102"
  | "DADG-AVI-103"
  | "DADG-AVI-104"
  | "DADG-BD-101"
  | "DADG-BLG-001"
  | "DADG-BLG-002"
  | "DADG-BLG-003"
  | "DADG-BLG-004"
  | "DADG-BLG-101"
  | "DADG-BLG-102"
  | "DADG-BLG-103"
  | "DADG-BLG-104"
  | "DADG-BLG-105"
  | "DADG-BLG-106"
  | "DADG-CFG-001"
  | "DADG-CFG-002"
  | "DADG-CFG-003"
  | "DADG-CFG-004"
  | "DADG-CFG-005"
  | "DADG-CFG-006"
  | "DADG-CFG-101"
  | "DADG-CFG-102"
  | "DADG-CFG-103"
  | "DADG-CFG-104"
  | "DADG-CLM-001"
  | "DADG-CLM-002"
  | "DADG-CLM-003"
  | "DADG-CLM-004"
  | "DADG-CLM-005"
  | "DADG-CLM-006"
  | "DADG-CLM-007"
  | "DADG-CLM-008"
  | "DADG-CLM-009"
  | "DADG-CLM-010"
  | "DADG-CLM-011"
  | "DADG-CLM-012"
  | "DADG-CLM-013"
  | "DADG-CLM-014"
  | "DADG-CLM-015"
  | "DADG-CLM-016"
  | "DADG-CLM-017"
  | "DADG-CLM-018"
  | "DADG-CLM-019"
  | "DADG-CLM-020"
  | "DADG-CLM-021"
  | "DADG-CLM-022"
  | "DADG-CLM-023"
  | "DADG-CLM-024"
  | "DADG-CLM-025"
  | "DADG-CLM-026"
  | "DADG-CLM-027"
  | "DADG-CLM-028"
  | "DADG-CLM-101"
  | "DADG-CLM-102"
  | "DADG-CLM-103"
  | "DADG-CLM-104"
  | "DADG-CLM-105"
  | "DADG-CLM-106"
  | "DADG-CLM-107"
  | "DADG-CLM-108"
  | "DADG-CLM-109"
  | "DADG-CLM-110"
  | "DADG-CLM-111"
  | "DADG-CLM-112"
  | "DADG-CLM-113"
  | "DADG-CLM-114"
  | "DADG-CLM-115"
  | "DADG-CLM-116"
  | "DADG-CRT-001"
  | "DADG-CRT-002"
  | "DADG-CRT-003"
  | "DADG-CRT-004"
  | "DADG-CRT-005"
  | "DADG-CRT-101"
  | "DADG-CRT-102"
  | "DADG-CRT-103"
  | "DADG-CRT-104"
  | "DADG-CRT-105"
  | "DADG-CRT-106"
  | "DADG-CRT-107"
  | "DADG-CRT-108"
  | "DADG-CRT-109"
  | "DADG-CRT-110"
  | "DADG-CRT-111"
  | "DADG-CRT-112"
  | "DADG-EMI-001"
  | "DADG-EMI-002"
  | "DADG-EMI-003"
  | "DADG-EMI-004"
  | "DADG-EMI-005"
  | "DADG-EMI-101"
  | "DADG-EMI-102"
  | "DADG-EMI-103"
  | "DADG-EMI-104"
  | "DADG-EMI-105"
  | "DADG-EQP-001"
  | "DADG-EQP-002"
  | "DADG-EQP-003"
  | "DADG-EQP-101"
  | "DADG-EQP-102"
  | "DADG-EQP-103"
  | "DADG-EVT-001"
  | "DADG-EVT-002"
  | "DADG-EVT-004"
  | "DADG-EVT-101"
  | "DADG-EVT-102"
  | "DADG-EVT-103"
  | "DADG-INS-001"
  | "DADG-INS-101"
  | "DADG-INS-102"
  | "DADG-LIX-001"
  | "DADG-LIX-002"
  | "DADG-LIX-003"
  | "DADG-LIX-004"
  | "DADG-LIX-101"
  | "DADG-LIX-102"
  | "DADG-LIX-103"
  | "DADG-LIX-104"
  | "DADG-MAIL-101"
  | "DADG-MAIL-102"
  | "DADG-MAIL-103"
  | "DADG-MAIL-104"
  | "DADG-MAIL-105"
  | "DADG-MAIL-106"
  | "DADG-MOD-001"
  | "DADG-MOD-002"
  | "DADG-MOD-003"
  | "DADG-MOD-101"
  | "DADG-MOD-102"
  | "DADG-MOD-103"
  | "DADG-OUV-001"
  | "DADG-OUV-002"
  | "DADG-OUV-003"
  | "DADG-OUV-004"
  | "DADG-OUV-005"
  | "DADG-OUV-006"
  | "DADG-OUV-101"
  | "DADG-OUV-102"
  | "DADG-OUV-103"
  | "DADG-PAG-030"
  | "DADG-PAG-031"
  | "DADG-PAG-101"
  | "DADG-PAG-102"
  | "DADG-PAG-103"
  | "DADG-PAG-130"
  | "DADG-PAG-131"
  | "DADG-PAG-132"
  | "DADG-PRD-001"
  | "DADG-PRD-002"
  | "DADG-PRD-003"
  | "DADG-PRD-004"
  | "DADG-PRD-005"
  | "DADG-PRD-101"
  | "DADG-PRD-102"
  | "DADG-PRD-103"
  | "DADG-PRD-104"
  | "DADG-PRD-105"
  | "DADG-PRE-001"
  | "DADG-PRE-002"
  | "DADG-PRE-003"
  | "DADG-PRE-004"
  | "DADG-PRE-101"
  | "DADG-PRE-102"
  | "DADG-PRE-103"
  | "DADG-PRE-104"
  | "DADG-PRE-105"
  | "DADG-SIS-001"
  | "DADG-SIS-002"
  | "DADG-SIS-004"
  | "DADG-SIS-101"
  | "DADG-SIS-110"
  | "DADG-USR-001"
  | "DADG-USR-002"
  | "DADG-USR-003"
  | "DADG-USR-004"
  | "DADG-USR-101"
  | "DADG-USR-102"
  | "DADG-USR-103"
  | "DADG-USR-104"
  | "DADG-USR-105"
  | "DADG-VIN-101"
  | "DADG-VIN-102";
