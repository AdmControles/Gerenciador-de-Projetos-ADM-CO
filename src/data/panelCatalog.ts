import {PanelCatalogItem} from '../types/portal';

const RAW_PANEL_TSV = `% atendimento de ganho de projeto planejado x realizado (por classe)\tGestão do Ativo Imobilizado
% de Recusa Processo de Compra de Ativo Imobilizado\tGestão do Ativo Imobilizado
% Inventários sobre Movimentação - Recebimentos ou produção (grãos e Agro)\tGrãos e Agropecuária
% Laudo Validado Após Desmobilização\tGestão do Ativo Imobilizado
Abertura de motivos do COGI\tApontamento de Produção
Absenteísmo\tPessoas e Segurança
Acerto de Lote\tGrãos e Agropecuária
Acessos Databricks\tADM & CO
Acessos e Chamados\tADM & CO
Acidentes (ASA/ACA/etc)\tPessoas e Segurança
Ações Auditorias Internas\tADM & CO
Ações RAA - Motivos de RAA\tEstoque
Actio\tADM & CO
Acuracidade de estoques Almoxarifado\tAlmoxarifado
Aderência a Política de Inventário de Ativos\tGestão do Ativo Imobilizado
Aderência Apontamento Elaborado\tApontamento de Produção
Aderência Dossiê\tEstoque
Agendamento vs Recepção\tGrãos e Agropecuária
Ajuste Geografia 2025\tADM & CO
Ajuste Pessoas\tPessoas e Segurança
Ajustes de Inventários de Estoques\tGestão de Estoque
Ajustes de Inventários de Estoques - Databricks\tGestão de Estoque
Ajustes de Inventários de Estoques - Meio/Fim\tGestão de Estoque
Ajustes de Inventários de Estoques - Metas por VP\tGestão de Estoque
Análise de RAAs de Inventários de Estoque\tGestão de Estoque
Anomalias de Estoque\tGestão de Estoque
Anomalias Tranferências\tAlmoxarifado
Anomalias Tratadas x Anomalias Apontadas (RAA)\tControladoria Corporativa
Apontamento de Ordens Fictícias\tApontamento de Produção
Apontamento de Produção\tApontamento de Produção
Ativação em Andamento\tAtivo
Ativos Alteração Status x Laudo Existente SAP\tGestão do Ativo Imobilizado
Ausências Remuneradas\tPessoas e Segurança
Automatização Processos Excel DVZ\tGrãos e Agropecuária
Avos de Férias\tPessoas e Segurança
Backup de Dashboards e Parada de Atualizações\tADM & CO
Baixa do Ativo Imobilizado\tGestão do Ativo Imobilizado
Baixas de Ativos\tGestão do Ativo Imobilizado
Banco de Horas (nº de horas)\tPessoas e Segurança
Bases Globais Dir Riscos, Controles, Controladoria e Facilities\tADM & CO
Bloqueio R\tGrãos e Agropecuária
Bloqueios de Pagamento em Commodities (Bloqueio Q)\tGrãos e Agropecuária
Book Técnico\tADM & CO
Cadastro de RAA\tAlmoxarifado
Canhotos Pendentes\tRecebimento e Expedição
Capacidade de Armazenagem e Controle de Estoques\tGrãos e Agropecuária
CAPEX Diretoria\tADM & CO
Certificação Sanitária\tRecebimento e Expedição
Certificações China\tRecebimento e Expedição
Certificados de Balança\tADM & CO
Check de metas - Auditoria\tADM & CO
Check Peso\tRecebimento e Expedição
CheckList de Monitoramento Base Segura - Almoxarifado\tADM & CO
CheckList de Monitoramento Base Segura - Plano de ação\tADM & CO
Classificação Manual de Umidade\tGrãos e Agropecuária
COGI\tApontamento de Produção
COGI > 3\tApontamento de Produção
COGI > 3 dias\tApontamento de Produção
COGI Abertas\tApontamento de Produção
COGI Deletadas\tApontamento de Produção
Compras Delegadas (Pequenas compras)\tADM & CO
Consumo de lote futuro\tApontamento de Produção
Consumo Real\tApontamento de Produção
Controle de Absenteísmo de Terceiros\tCIEX Facilities
Controle de Acesso por Catraca\tCIEX Facilities
Controle de Licenças\tApontamento de Produção
Controle de Pagamento de Integrados\tGrãos e Agropecuária
Controle de Pragas\tCIEX Facilities
Controle de Provisão Fretes e Pedágios\tRecebimento e Expedição
Controle de registro de apontamento de ovos\tGrãos e Agropecuária
Controle de Requisições de Compras (RC)\tADM & CO
Controle de sobra de ração\tGrãos e Agropecuária
Controle Desembaraço SEFAZ - Devolução VD/D\tRecebimento e Expedição
Cookpit Pessoas\tPessoas e Segurança
Copa e Lanches\tCIEX Facilities
Cota Aprendiz\tADM & CO
Cota PCD\tPessoas e Segurança
Cronograma de inventario de Ativo\tGestão do Ativo Imobilizado
Cronograma de Inventários de Ativos\tGestão do Ativo Imobilizado
Cronograma de Inventários de Estoque\tGestão de Estoque
Cronograma de Inventários Fim de Estoques\tGestão de Estoque
Custo equipamento de movimentação: contemplando mau uso\tAlmoxarifado
Databricks Ambiente DEV\tADM & CO
DE PARAS Controladoria\tControladoria Corporativa
Demostrativo do Relatório Individual\tGrãos e Agropecuária
Demostrativo do Relatório Individual de Produção Integrado - RIPI\tGrãos e Agropecuária
Deteriorados\tLojas
Divergências - Recebimento de Grãos sem Tratativas: Classificação\tGrãos e Agropecuária
Divergências - Recebimento de Grãos sem Tratativas: Peso\tGrãos e Agropecuária
Divergências de Grãos\tGrãos e Agropecuária
DMS Provisionado\tAlmoxarifado
Doações e Patrocínios\tADM & CO
Documentação de inventários\tAlmoxarifado
Eliminação de Cogi\tApontamento de Produção
Entrega de Ordens do Fomento (Fora do Prazo)\tApontamento de Produção
Estoque Absoluto\tAlmoxarifado
Estoque Global\tGrãos e Agropecuária
Estoques Globais (Diretos e Indiretos)\tGestão de Estoque
Estoques Segurados\tSeguros
Estorno e Complemento\tApontamento de Produção
Estornos de Baixas de Almoxarifado\tAlmoxarifado
Evidências Contas de Frete\tRecebimento e Expedição
Excedentes Diretos\tAlmoxarifado
Facilities Sites Corporativos\tCIEX Facilities
Faturamento\tRecebimento e Expedição
Faturamentos Indevidos Pós-Fechamento\tRecebimento e Expedição
Fechamento em atraso\tApontamento de Produção
Fechamento em atraso + Ordens fictícias (Criar)\tApontamento de Produção
Frete Agropecuário\tGrãos e Agropecuária
Fretes Agro\tGrãos e Agropecuária
Fretes Chupim\tGrãos e Agropecuária
Fretes Pendentes Grãos\tGrãos e Agropecuária
Frota Leve\tCIEX Facilities
GA na controladoria e Facilities - Visão OPEX - Atendimento de manutenção\tADM & CO
Geografia\tADM & CO
Gerenciador de Projetos\tADM & CO
Gerenciador de Projetos ADM&CO (BI)\tADM & CO
Gestão de Ativos Disponiveis\tAtivo
Gestão de Materiais por Depósito, Valores e provisões\tAlmoxarifado
Gestão de Materiais: sem Consumo/Plano/Validade\tAlmoxarifado
Gestão de Resíduos - Grãos\tGrãos e Agropecuária
Gestão do apontamento\tApontamento de Produção
Gestão do Apontamento Automático\tApontamento de Produção
Gestão Integrada de Segurança\tPessoas e Segurança
Gestão Integrada de Segurança - GIS\tPessoas e Segurança
Gestão Integrada de Segurança Treinamentos\tPessoas e Segurança
Gestão Orçamentária - Viagens\tADM & CO
Giro de Estoque\tGestão de Estoque
GMG\tADM & CO
GMG (Viagens)\tADM & CO
GMG Global Facilities\tADM & CO
GNF\tRecebimento e Expedição
Grãos - Geral\tGrãos e Agropecuária
Headcount\tPessoas e Segurança
Horas Anistiadas\tPessoas e Segurança
Horas Extras\tPessoas e Segurança
Horas Extras Pagas\tPessoas e Segurança
Ideias em Ação\tADM & CO
Indicador de diversidade (H/M, imigrantes, cor, estudo, idade, Mulheres na liderança, indigenas)\tPessoas e Segurança
Indice de Segurança (frequencia e gravidade)\tPessoas e Segurança
Indisponibilidade de Estoques\tGestão de Estoque
Inventário de Ativos\tControladoria Corporativa
Inventário de Grãos e Rações\tGrãos e Agropecuária
Inventário Realizado x Valor Total de Estoques\tEstoque
Inventários sobre Movimentação - Recebimentos ou produção\tGrãos e Agropecuária
IPTU's\tReal Estate
Jornal Diretoria Github Homolog/Prod\tADM & CO
Lançamento de Frete\tRecebimento e Expedição
Lavanderia e Uniformes\tCIEX Facilities
Limpeza e Jardinagem\tCIEX Facilities
Locações\tReal Estate
Macro DVZ Funcionários Temporários\tGrãos e Agropecuária
Manual de Indicadores\tADM & CO
Materiais Ociosos\tRecebimento e Expedição
Material de Higiene pessoal\tCIEX Facilities
Matriz Controladoria (Geografia 2024)\tADM & CO
Migração Base GMG\tADM & CO
Migrar Relatórios\tADM & CO
Momento Riscos\tADM & CO
Monitor de Acompanhamento de Faturamento para Indústria\tRecebimento e Expedição
Monitor de Pendências de Fechamento\tApontamento de Produção
Monitoramento dos check list de aplicação nas instalações\tADM & CO
Monitoramento Estoques Restaurantes\tCIEX Facilities
Moradias\tReal Estate
Movimentação e provisão\tAlmoxarifado
Movimentações de Grãos & Ticket de Pesagem vs Nota Fiscal\tGrãos e Agropecuária
Movimentações Manuais Agro\tGrãos e Agropecuária
NF Preço Divergente com Pedido\tGrãos e Agropecuária
NFs emitidas x Tickets de pesagens Rações\tGrãos e Agropecuária
NFs Pendentes de Retorno de Conserto\tADM & CO
Nº Ações em atraso Seo\tEstoque
Nº de Anomalias Tratadas x Nº de Anomalias Apontadas (RAA)\tGestão do Ativo Imobilizado
Notas Fiscais Bloqueadas - Grãos\tGrãos e Agropecuária
Notas Fiscais de Serviço Pendentes de Lançamento\tRecebimento e Expedição
Nova ferramenta - Versionar codigos entre a equipe\tADM & CO
Novo Workspace Dir. Riscos, Controles, Controladoria e Facilities\tADM & CO
Novos Indicadores, Melhorias e Correções\tADM & CO
Obrigações Legais\tReal Estate
Ocorrências de Ponto\tPessoas e Segurança
Ofensores de Fechamento (Centros com Atraso)\tApontamento de Produção
Ordem Cust pendente de aprovação\tApontamento de Produção
Ordens de Investimento em Andamento\tGestão do Ativo Imobilizado
Organização de bases do Sharepoint\tADM & CO
Pagamentos complementos após fechamento lotes\tGrãos e Agropecuária
Pagamentos de Fretes\tGrãos e Agropecuária
Pagamentos de Multas por Erros Doc. Fiscais\tRecebimento e Expedição
Painel de Conformidade de Alojamentos\tRecebimento e Expedição
Painel de Performance Incubatório\tGrãos e Agropecuária
Painel Descontos e Investimentos Comerciais - Clientes\tControladoria Corporativa
Painel Gerencial de Gente\tPessoas e Segurança
Painel Indicadores Técnicos\tADM & CO
Painel Integrado de Performance dos Restaurantes\tCIEX Facilities
PCD\tPessoas e Segurança
Pendências de Ajustes de Ponto\tPessoas e Segurança
Pendencias de RAA\tEstoque
Pendências nas contas de Fretes e Pedágios\tRecebimento e Expedição
Perdas\tADM & CO
Perdas Operacionais com Sinistros\tADM & CO
Período de Competência de Fretes Agro\tGrãos e Agropecuária
Pesagens Manuais e Tickets Cancelados\tRecebimento e Expedição
Pin Suframa\tRecebimento e Expedição
Planejamento de Inventário\tEstoque
Planejamento de Inventário - Anomalias de estoque\tEstoque
Planejamento de Inventário - inventário de terceiros\tEstoque
Planilha Certificados China\tRecebimento e Expedição
PNs\tADM & CO
PO X Headcount\tPessoas e Segurança
Pontos de Auditoria\tADM & CO
POP Líderes\tPessoas e Segurança
Postergação/Atraso de Ordem de Investimento\tADM & CO
Processos Administrativos\tApontamento de Produção
Produtos vencidos / lote vencido\tApontamento de Produção
Produtos vencidos / lote vencido (Criar)\tApontamento de Produção
Programação de Inventário\tGestão de Estoque
Projeto Revisão de Processos e Controles\tADM & CO
Protestos e PEFIN\tRecebimento e Expedição
Provisão de Perdas\tAlmoxarifado
Provisões Fretes\tGrãos e Agropecuária
Puxar acessos - Férias Leandro\tADM & CO
Quadro de Pessoal (HC)\tPessoas e Segurança
Quebra de Alçada Inventário Meio\tGestão de Estoque
Recebimentos FOB x Registros de Fretes\tGrãos e Agropecuária
Redução do Absoluto (R$)\tGestão de Estoque
Registro de Não Conformidade\tCIEX Facilities
Registro de Nota Fiscal (Preço) em Divergência com Pedido de Compras\tADM & CO
Regularidade Entrada de Grãos\tGrãos e Agropecuária
Remessas de Conserto pendentes de Lançamento\tRecebimento e Expedição
Reporte Planos de Ação Auditoria Interna\tADM & CO
Requisições de Compras - Controladoria Corporativa\tControladoria Corporativa
Requisições Fora do Fluxo\tControladoria Corporativa
Resultados do Controle NSOX\tADM & CO
Retificação de lote\tApontamento de Produção
Revisão de Fontes Dashboards\tADM & CO
Rota SEO\tCIEX Facilities
RPA Processos DVZ\tGrãos e Agropecuária
Saldo depósito 60\tApontamento de Produção
Saldo em Túnel\tGestão de Estoque
Segurança Eletrônica\tSegurança e Inteligência Patrimonial
Segurança Patrimonial\tSegurança e Inteligência Patrimonial
Sinistralidade de Seguros\tSeguros
Sinistros de Transporte Nacional\tADM & CO
Sinistros Patrimoniais\tADM & CO
Sla Acerto de Lote\tGrãos e Agropecuária
Solicitação de Táxi\tCIEX Facilities
Status Ativo SAP AM x SAP PM\tGestão do Ativo Imobilizado
Status Ticket - Grãos\tGrãos e Agropecuária
Suframa\tRecebimento e Expedição
Taxa de Ocupação\tAlmoxarifado
Taxa de Ocupação - Visão Geral\tAlmoxarifado
Taxa de Ocupação - Volumetria de Estoques Almoxarifados e CDMs - Indicador Excedentes Indiretos\tAlmoxarifado
Taxa de Recuperação de Ativo Vendido\tGestão do Ativo Imobilizado
Tempo de Descarga\tGrãos e Agropecuária
Tickets de Pesagens x Notas Fiscais\tGrãos e Agropecuária
TMP - Tempo Médio de Permanência - Grãos\tGrãos e Agropecuária
TPM\tGrãos e Agropecuária
Transferências - Materiais Indiretos\tApontamento de Produção
Transporte e Fretado\tCIEX Facilities
Troca de Notas\tGrãos e Agropecuária
Troca de Posições\tGrãos e Agropecuária
Turnover 180 Dias\tPessoas e Segurança
Turnover Geral\tPessoas e Segurança
Turnover Grupo Controle\tPessoas e Segurança
Validação Bases de Migração S4\tADM & CO
Validação de Contratos Jurídicos\tControladoria Corporativa
Valor Ativos Transferidos / Reutilizados / Venda\tGestão do Ativo Imobilizado
Viagens\tADM & CO
Viagens AVIPAM Nacional\tADM & CO
Viagens FCM internacional\tADM & CO
Viagens VIPAM\tADM & CO
Visão Documental estoque + RAA - CokPIT\tEstoque
Volume Balança Manual\tRecebimento e Expedição
Volumetria de CTEs\tADM & CO
Volumetria de documentos fiscais registrados e emitidos\tRecebimento e Expedição
Volumetria de Estoques Almoxarifados e CDM\tAlmoxarifado
Volumetria de Grãos\tGrãos e Agropecuária
Volumetria de NFs de Fretes\tRecebimento e Expedição
Volumetria de NFs Emitidas\tADM & CO
Volumetria de NFs Recebidas\tADM & CO
Volumetria de Notas Fiscais\tADM & CO
Volumetria de Notas Fiscais de Devolução de Cliente em desacordo\tRecebimento e Expedição
Volumetria Kton Expedido\tADM & CO
Volumetrias de Grãos por tipo de Operação\tGrãos e Agropecuária
Workspace GBL - Diretoria de Riscos - Self BI\tADM & CO
XML\tRecebimento e Expedição
XML - Notas de Produtores\tControladoria Corporativa
Zerados\tAlmoxarifado`;

export const PANEL_CATALOG: PanelCatalogItem[] = RAW_PANEL_TSV.split('\n')
  .map((line) => {
    const [title, category] = line.split('\t');
    return {
      title: (title || '').trim(),
      category: (category || '').trim(),
    };
  })
  .filter((item) => item.title.length > 0);

export const PANEL_CATEGORIES: string[] = Array.from(
  new Set(PANEL_CATALOG.map((item) => item.category).filter(Boolean))
).sort((a, b) => a.localeCompare(b, 'pt-BR'));

export function findCatalogPanel(title: string): PanelCatalogItem | undefined {
  const normalized = title.trim().toLowerCase();
  return PANEL_CATALOG.find((item) => item.title.toLowerCase() === normalized);
}
