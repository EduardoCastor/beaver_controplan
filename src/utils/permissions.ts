import type { AppPermissions, AuthUser, PermissionKey, UserRole } from '../types/erp.ts';

export const EMPTY_PERMISSIONS: AppPermissions = {
  overview: false,
  dashboard: false,
  orders: false,
  productsSales: false,
  productsStockPurchase: false,
  export: false,
  admin: false,
};

export const FULL_ADMIN_PERMISSIONS: AppPermissions = {
  overview: true,
  dashboard: true,
  orders: true,
  productsSales: true,
  productsStockPurchase: true,
  export: true,
  admin: true,
};

export const GESTOR_PERMISSIONS: AppPermissions = {
  overview: true,
  dashboard: true,
  orders: true,
  productsSales: true,
  productsStockPurchase: true,
  export: true,
  admin: false,
};

export const CONSULTA_PERMISSIONS: AppPermissions = {
  overview: true,
  dashboard: true,
  orders: true,
  productsSales: true,
  productsStockPurchase: true,
  export: true,
  admin: false,
};

export interface ControplanGroupInput {
  grupoId: number;
  nome: string;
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
      overview: false,
      dashboard: false,
      orders: false,
      productsSales: true,
      productsStockPurchase: true,
      export: true,
      admin: false,
    },
  },
  121: {
    // Logistica
    role: 'gestor',
    permissions: {
      overview: false,
      dashboard: false,
      orders: true,
      productsSales: false,
      productsStockPurchase: true,
      export: true,
      admin: false,
    },
  },
  119: {
    // Cnt_Pagar (somente consulta de ranking/visão de clientes)
    role: 'consulta',
    permissions: {
      overview: true,
      dashboard: false,
      orders: false,
      productsSales: false,
      productsStockPurchase: false,
      export: false,
      admin: false,
    },
  },
  122: BLOCKED_RULE, // Cnt_Receber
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

export function resolveControplanAccess(groups: ControplanGroupInput[]): {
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
    return { ...user.permissions };
  }
  return getRoleFallbackPermissions(user.role);
}

export function hasPermission(
  user: AuthUser | null | undefined,
  required: PermissionKey | PermissionKey[],
): boolean {
  const perms = getEffectivePermissions(user);
  const list = Array.isArray(required) ? required : [required];
  return list.some((k) => perms[k]);
}

export type AppPageId = 'overview' | 'dashboard' | 'orders' | 'products' | 'settings';

export function getFirstAllowedPage(permissions: AppPermissions): AppPageId {
  if (permissions.overview) return 'overview';
  if (permissions.dashboard) return 'dashboard';
  if (permissions.orders) return 'orders';
  if (permissions.productsSales || permissions.productsStockPurchase) return 'products';
  if (permissions.admin) return 'settings';
  return 'overview';
}
