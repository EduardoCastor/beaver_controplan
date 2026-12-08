import type { OrigemPedido, SituacaoCategoria, StatusCatalogoItem } from '../../src/types/erp.ts';

export const SITUACAO_LABELS: Record<SituacaoCategoria, string> = {
  aguardando_confirmacao: 'Aguardando confirmação',
  aguardando_pagamento: 'Aguardando pagamento',
  confirmado: 'Confirmado',
  faturado: 'Faturado',
  cancelado: 'Cancelado',
  devolvido: 'Devolvido',
  outros: 'Outros',
};

// Classificação padrão derivada diretamente do cadastro real de dbo.status e regras observadas no banco.
// Pode ser sobrescrita dinamicamente pelo administrador em Configurações sem hardcode imutável.
const DEFAULT_CODE_CATEGORY: Record<string, { categoria: SituacaoCategoria; obs: string }> = {
  PD: { categoria: 'aguardando_confirmacao', obs: 'Pré-venda pendente de confirmação/separação' },
  OR: { categoria: 'aguardando_confirmacao', obs: 'Orçamento ainda não convertido em pedido' },
  PA: { categoria: 'aguardando_confirmacao', obs: 'Pedido em análise comercial' },
  PE: { categoria: 'aguardando_confirmacao', obs: 'Pendente de auditoria interna' },
  EF: { categoria: 'aguardando_confirmacao', obs: 'Item em falta aguardando regularização' },
  EC: { categoria: 'aguardando_confirmacao', obs: 'Encomenda aguardando processamento' },
  CO: { categoria: 'aguardando_confirmacao', obs: 'Encomenda registrada aguardando recebimento' },
  OF: { categoria: 'aguardando_confirmacao', obs: 'Registro off-line aguardando sincronização' },
  BF: { categoria: 'aguardando_pagamento', obs: 'Bloqueio financeiro ativo' },
  LF: { categoria: 'confirmado', obs: 'Liberação financeira concedida' },
  SP: { categoria: 'confirmado', obs: 'Pedido separado em estoque' },
  SE: { categoria: 'confirmado', obs: 'Separado parcialmente' },
  EP: { categoria: 'confirmado', obs: 'Origem entregue parcialmente' },
  ET: { categoria: 'faturado', obs: 'Em trânsito / expedido com venda vinculada' },
  EN: { categoria: 'faturado', obs: 'Entregue ao cliente' },
  CF: { categoria: 'faturado', obs: 'Cupom / documento fiscal emitido' },
  CN: { categoria: 'cancelado', obs: 'Cancelado no ERP' },
  CE: { categoria: 'cancelado', obs: 'Encomenda cancelada' },
  AD: { categoria: 'devolvido', obs: 'Processo de devolução em aberto' },
  DV: { categoria: 'devolvido', obs: 'Venda/pré-venda devolvida' },
  TF: { categoria: 'outros', obs: 'Transferência concluída entre estoques' },
  TR: { categoria: 'outros', obs: 'Em transferência interna' },
  RE: { categoria: 'outros', obs: 'Recebimento interno' },
  SC: { categoria: 'outros', obs: 'Sincronizado internamente' },
};

export function classifyStatusRow(
  statusId: number,
  cdStatusRaw: string,
  dsStatusRaw: string,
  overrides: Record<number, SituacaoCategoria> = {},
): StatusCatalogoItem {
  const cdStatus = (cdStatusRaw || '').trim().toUpperCase();
  const dsStatus = (dsStatusRaw || '').trim();
  const overrideCat = overrides[statusId];
  const fallback = DEFAULT_CODE_CATEGORY[cdStatus] || {
    categoria: 'outros' as SituacaoCategoria,
    obs: 'Classificação padrão para código não mapeado',
  };
  const categoria = overrideCat || fallback.categoria;

  return {
    statusId,
    cdStatus,
    dsStatus,
    categoria,
    categoriaLabel: SITUACAO_LABELS[categoria],
    origemObservacao: overrideCat ? 'Personalizado nas configurações' : fallback.obs,
  };
}

/**
 * Resolve a situação operacional final de um pedido considerando:
 * 1) dt_cancela IS NOT NULL (regra crítica: NotaVenda cancelada mantém Statusid original)
 * 2) Flag DEVOLUCAO = 1
 * 3) NotaFiscalId existente quando não está cancelado/devolvido
 * 4) Mapeamento dinâmico de dbo.status
 */
export function resolveOrderSituacao(params: {
  origem: OrigemPedido;
  statusId: number;
  cdStatus: string;
  dtCancelamento: string | null;
  devolucaoFlag?: boolean;
  notaFiscalId: number | null;
  nfCancelada?: boolean;
  overrides?: Record<number, SituacaoCategoria>;
}): { categoria: SituacaoCategoria; label: string; cancelado: boolean } {
  const cd = (params.cdStatus || '').trim().toUpperCase();
  const isCanceled = Boolean(params.dtCancelamento) || cd === 'CN' || cd === 'CE';

  if (isCanceled) {
    return {
      categoria: 'cancelado',
      label: SITUACAO_LABELS.cancelado,
      cancelado: true,
    };
  }

  if (params.devolucaoFlag || cd === 'DV' || cd === 'AD') {
    return {
      categoria: 'devolvido',
      label: SITUACAO_LABELS.devolvido,
      cancelado: false,
    };
  }

  const base = classifyStatusRow(params.statusId, cd, '', params.overrides);

  // Se possui NF ativa e não foi classificado manualmente como outros/aguardando, reflete faturado
  if (params.notaFiscalId && !params.nfCancelada && base.categoria === 'confirmado') {
    return {
      categoria: 'faturado',
      label: SITUACAO_LABELS.faturado,
      cancelado: false,
    };
  }

  return {
    categoria: base.categoria,
    label: base.categoriaLabel,
    cancelado: false,
  };
}
