import { useState } from 'react';
import { CalendarClock, ShoppingCart, TrendingUp, Warehouse } from 'lucide-react';
import { ProductDetailDrawer } from '../components/products/ProductDetailDrawer';
import { ProductPurchasesTab } from '../components/products/ProductPurchasesTab';
import { ProductSalesTab } from '../components/products/ProductSalesTab';
import { ProductStockTab } from '../components/products/ProductStockTab';
import { ProductValidityTab } from '../components/products/ProductValidityTab';
import type { CatalogosMeta } from '../types/erp';
import type { ProductAreaTab } from '../types/products';

interface ProductsPageProps {
  catalogs: CatalogosMeta | null;
  defaultBillingStatuses: string[];
  isAdmin: boolean;
  timezone: string;
  onSaveDefaultBillingStatuses: (codes: string[]) => Promise<void>;
}

const AREA_TABS: Array<{
  id: ProductAreaTab;
  label: string;
  subtitle: string;
  icon: typeof ShoppingCart;
}> = [
  {
    id: 'purchases',
    label: 'Últimas Compras',
    subtitle: 'Entradas por fornecedor e último custo de aquisição',
    icon: ShoppingCart,
  },
  {
    id: 'sales',
    label: 'Últimas Vendas',
    subtitle: 'Saída comercial, giro e itens sem venda recente',
    icon: TrendingUp,
  },
  {
    id: 'stock',
    label: 'Estoque',
    subtitle: 'Posição atual consolidada, mínimos e movimentações',
    icon: Warehouse,
  },
  {
    id: 'validity',
    label: 'Validades',
    subtitle: 'Controle de lotes, vencimentos próximos e risco',
    icon: CalendarClock,
  },
];

export function ProductsPage({
  catalogs,
  defaultBillingStatuses,
  isAdmin,
  timezone,
  onSaveDefaultBillingStatuses,
}: ProductsPageProps) {
  const [activeTab, setActiveTab] = useState<ProductAreaTab>('purchases');
  const [selectedProduct, setSelectedProduct] = useState<{
    produtoId: number;
    tab: ProductAreaTab;
  } | null>(null);

  return (
    <div className="space-y-4">
      {/* Navegação das 4 áreas de gestão de produtos */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5">
        {AREA_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`text-left px-3.5 py-2.5 rounded-lg transition-colors cursor-pointer flex items-start gap-2.5 ${
                active
                  ? 'bg-slate-900 text-white dark:bg-blue-600'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-white' : 'text-slate-500'}`} />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">{tab.label}</div>
                <div
                  className={`text-[11px] truncate mt-0.5 ${
                    active ? 'text-slate-200 dark:text-blue-100' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {tab.subtitle}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {activeTab === 'purchases' && (
        <ProductPurchasesTab
          timezone={timezone}
          onSelectProduct={(produtoId) => setSelectedProduct({ produtoId, tab: 'purchases' })}
        />
      )}

      {activeTab === 'sales' && (
        <ProductSalesTab
          catalogs={catalogs}
          defaultBillingStatuses={defaultBillingStatuses}
          isAdmin={isAdmin}
          timezone={timezone}
          onSaveDefaultBillingStatuses={onSaveDefaultBillingStatuses}
          onSelectProduct={(produtoId) => setSelectedProduct({ produtoId, tab: 'sales' })}
        />
      )}

      {activeTab === 'stock' && (
        <ProductStockTab
          timezone={timezone}
          onSelectProduct={(produtoId) => setSelectedProduct({ produtoId, tab: 'stock' })}
        />
      )}

      {activeTab === 'validity' && (
        <ProductValidityTab
          timezone={timezone}
          onSelectProduct={(produtoId) => setSelectedProduct({ produtoId, tab: 'validity' })}
        />
      )}

      {selectedProduct && (
        <ProductDetailDrawer
          produtoId={selectedProduct.produtoId}
          initialTab={selectedProduct.tab}
          billingStatuses={defaultBillingStatuses}
          timezone={timezone}
          onClose={() => setSelectedProduct(null)}
        />
      )}
    </div>
  );
}
