import type { AppPermissions, AuthUser, PermissionKey, UserRole } from '../types/erp.ts';

export const EMPTY_PERMISSIONS: AppPermissions = {
  overview: false,
  dashboard: false,
  orders: false,
  productsSales: false,
  productsStockPurchase: false,
  export: false,
  admin: false,
  financialOverview: false,
  financialReceivable: false,
  financialPayable: false,
  financialCashFlow: false,
  financialDelinquency: false,
  financialSuppliers: false,
};

export const FULL_ADMIN_PERMISSIONS: AppPermissions = {
  overview: true,
  dashboard: true,
  orders: true,
  productsSales: true,
  productsStockPurchase: true,
  export: true,
  admin: true,
  // Permissões financeiras no ControPlan dependem exclusivamente de Menu.dbo.Menu / GrupoMenu
  financialOverview: false,
  financialReceivable: false,
  financialPayable: false,
  financialCashFlow: false,
  financialDelinquency: false,
  financialSuppliers: false,
};

export const DEMO_ADMIN_PERMISSIONS: AppPermissions = {
  ...FULL_ADMIN_PERMISSIONS,
  financialOverview: true,
  financialReceivable: true,
  financialPayable: true,
  financialCashFlow: true,
  financialDelinquency: true,
  financialSuppliers: true,
};

export const GESTOR_PERMISSIONS: AppPermissions = {
  overview: true,
  dashboard: true,
  orders: true,
  productsSales: true,
  productsStockPurchase: true,
  export: true,
  admin: false,
  financialOverview: false,
  financialReceivable: false,
  financialPayable: false,
  financialCashFlow: false,
  financialDelinquency: false,
  financialSuppliers: false,
};

export const CONSULTA_PERMISSIONS: AppPermissions = {
  overview: true,
  dashboard: true,
  orders: true,
  productsSales: true,
  productsStockPurchase: true,
  export: true,
  admin: false,
  financialOverview: false,
  financialReceivable: false,
  financialPayable: false,
  financialCashFlow: false,
  financialDelinquency: false,
  financialSuppliers: false,
};

export interface ControplanGroupInput {
  grupoId: number;
  nome: string;
}

export interface ControplanFinancialMenuInput {
  menuId: number;
  acao: string;
  caption?: string;
}

interface GroupRule {
  role: UserRole;
  permissions: AppPermissions;
}

const COMMERCIAL_FULL_RULE: GroupRule = {
  role: 'gestor',
  permissions: { ...GESTOR_PERMISSIONS },
};

const BLOCKED_RULE: GroupRule = {
  role: 'consulta',
  permissions: { ...EMPTY_PERMISSIONS },
};

const GROUP_RULES_BY_ID: Record<number, GroupRule> = {
  1: { role: 'admin', permissions: { ...FULL_ADMIN_PERMISSIONS } }, // Administradores
  109: COMMERCIAL_FULL_RULE, // Supervisores
  127: COMMERCIAL_FULL_RULE, // TI
  126: COMMERCIAL_FULL_RULE, // Financeiro
  118: COMMERCIAL_FULL_RULE, // Comercial
  125: {
    // Compras
    role: 'gestor',
    permissions: {
      ...EMPTY_PERMISSIONS,
      productsSales: true,
      productsStockPurchase: true,
      export: true,
    },
  },
  121: {
    // Logistica
    role: 'gestor',
    permissions: {
      ...EMPTY_PERMISSIONS,
      orders: true,
      productsStockPurchase: true,
      export: true,
    },
  },
  119: {
    // Cnt_Pagar (comercial: somente visão geral de clientes; financeiro: via Menu Financeiro)
    role: 'consulta',
    permissions: {
      ...EMPTY_PERMISSIONS,
      overview: true,
    },
  },
  122: BLOCKED_RULE, // Cnt_Receber (comercial bloqueado; financeiro CR/inadimplência via Menu Financeiro)
  117: BLOCKED_RULE, // Caixa
  124: BLOCKED_RULE, // NFCE
  128: BLOCKED_RULE, // Fechar_Inv (grupo auxiliar)
};

const GROUP_RULES_BY_NAME: Record<string, GroupRule> = {
  ADMINISTRADORES: GROUP_RULES_BY_ID[1],
  SUPERVISORES: GROUP_RULES_BY_ID[109],
  TI: GROUP_RULES_BY_ID[127],
  FINANCEIRO: GROUP_RULES_BY_ID[126],
  COMERCIAL: GROUP_RULES_BY_ID[118],
  COMPRAS: GROUP_RULES_BY_ID[125],
  LOGISTICA: GROUP_RULES_BY_ID[121],
  CNT_PAGAR: GROUP_RULES_BY_ID[119],
  CNT_RECEBER: GROUP_RULES_BY_ID[122],
  CAIXA: GROUP_RULES_BY_ID[117],
  NFCE: GROUP_RULES_BY_ID[124],
  FECHAR_INV: GROUP_RULES_BY_ID[128],
};

function roleRank(role: UserRole): number {
  if (role === 'admin') return 3;
  if (role === 'gestor') return 2;
  return 1;
}

export function resolveControplanFinancialPermissions(
  visibleMenus: ControplanFinancialMenuInput[] = [],
): Pick<
  AppPermissions,
  | 'financialOverview'
  | 'financialReceivable'
  | 'financialPayable'
  | 'financialCashFlow'
  | 'financialDelinquency'
  | 'financialSuppliers'
> {
  const acoes = new Set<string>();
  const menuIds = new Set<number>();

  for (const item of visibleMenus) {
    if (Number.isInteger(item.menuId) && item.menuId > 0) {
      menuIds.add(item.menuId);
    }
    const normalizedAction = (item.acao || '').split(',')[0].trim().toLowerCase();
    if (normalizedAction) {
      acoes.add(normalizedAction);
    }
  }

  const has = (id: number, ...actions: string[]): boolean =>
    menuIds.has(id) || actions.some((a) => acoes.has(a));

  const financialCashFlow = has(5784, 'finfluxodecaixa');
  const financialOverview =
    has(16631, 'finposicaofinanceira') ||
    has(16690, 'finextratodia') ||
    financialCashFlow;
  const financialReceivable =
    has(5760, 'recagenda') ||
    has(6146, 'relcontasrec') ||
    has(5761, 'reccliente') ||
    has(16598, 'recfinanceiro');
  const financialPayable =
    has(5765, 'pagagenda') ||
    has(16542, 'relcontaspag') ||
    has(5766, 'pagfornecedor');
  const financialDelinquency =
    has(16543, 'reltitulosvenc') ||
    has(5760, 'recagenda') ||
    has(5761, 'reccliente');
  const financialSuppliers =
    has(5766, 'pagfornecedor') ||
    has(16542, 'relcontaspag') ||
    has(5765, 'pagagenda');

  return {
    financialOverview,
    financialReceivable,
    financialPayable,
    financialCashFlow,
    financialDelinquency,
    financialSuppliers,
  };
}

export function resolveControplanAccess(
  groups: ControplanGroupInput[],
  visibleFinancialMenus: ControplanFinancialMenuInput[] = [],
): {
  role: UserRole;
  permissions: AppPermissions;
  hasWebAccess: boolean;
  groupNames: string[];
} {
  const merged: AppPermissions = { ...EMPTY_PERMISSIONS };
  let highestRole: UserRole = 'consulta';
  const seenNames = new Set<string>();
  const groupNames: string[] = [];

  for (const group of groups) {
    const cleanName = group.nome.trim();
    if (cleanName && !seenNames.has(cleanName.toUpperCase())) {
      seenNames.add(cleanName.toUpperCase());
      groupNames.push(cleanName);
    }

    const rule =
      GROUP_RULES_BY_ID[group.grupoId] ||
      GROUP_RULES_BY_NAME[cleanName.toUpperCase()];

    if (!rule) continue;

    if (roleRank(rule.role) > roleRank(highestRole)) {
      highestRole = rule.role;
    }

    (Object.keys(merged) as PermissionKey[]).forEach((key) => {
      if (rule.permissions[key]) {
        merged[key] = true;
      }
    });
  }

  // Permissões financeiras derivam exclusivamente do Menu Financeiro autorizado no ControPlan
  const financialPerms = resolveControplanFinancialPermissions(visibleFinancialMenus);
  merged.financialOverview = financialPerms.financialOverview;
  merged.financialReceivable = financialPerms.financialReceivable;
  merged.financialPayable = financialPerms.financialPayable;
  merged.financialCashFlow = financialPerms.financialCashFlow;
  merged.financialDelinquency = financialPerms.financialDelinquency;
  merged.financialSuppliers = financialPerms.financialSuppliers;

  const hasWebAccess = (Object.keys(merged) as PermissionKey[]).some((k) => merged[k]);

  return {
    role: highestRole,
    permissions: merged,
    hasWebAccess,
    groupNames,
  };
}

export function getRoleFallbackPermissions(role: UserRole): AppPermissions {
  if (role === 'admin') return { ...FULL_ADMIN_PERMISSIONS };
  if (role === 'gestor') return { ...GESTOR_PERMISSIONS };
  return { ...CONSULTA_PERMISSIONS };
}

export function getEffectivePermissions(user: AuthUser | null | undefined): AppPermissions {
  if (!user) return { ...EMPTY_PERMISSIONS };
  if (user.permissions) {
    return { ...EMPTY_PERMISSIONS, ...user.permissions };
  }
  return getRoleFallbackPermissions(user.role);
}

export function hasAnyFinancialPermission(permissions: AppPermissions): boolean {
  return (
    permissions.financialOverview ||
    permissions.financialReceivable ||
    permissions.financialPayable ||
    permissions.financialCashFlow ||
    permissions.financialDelinquency ||
    permissions.financialSuppliers
  );
}

export function hasPermission(
  user: AuthUser | null | undefined,
  required: PermissionKey | PermissionKey[],
): boolean {
  const perms = getEffectivePermissions(user);
  const list = Array.isArray(required) ? required : [required];
  return list.some((k) => perms[k]);
}

export type AppPageId = 'overview' | 'dashboard' | 'orders' | 'products' | 'financial' | 'settings';

export function getFirstAllowedPage(permissions: AppPermissions): AppPageId {
  if (permissions.overview) return 'overview';
  if (permissions.dashboard) return 'dashboard';
  if (permissions.orders) return 'orders';
  if (permissions.productsSales || permissions.productsStockPurchase) return 'products';
  if (hasAnyFinancialPermission(permissions)) return 'financial';
  if (permissions.admin) return 'settings';
  return 'overview';
}
