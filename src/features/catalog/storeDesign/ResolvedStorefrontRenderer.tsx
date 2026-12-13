import {useEffect, useState} from 'react';
import {getCachedShopInfo} from '@/features/tenancy/shopResolver';
import {FreeformStorefront} from './FreeformStorefront';
import type {Product} from '@/domain/product';
import type {ProductSource} from '@/domain/storeDesign';
import {loadStorefrontSectionProducts} from './sectionProducts';
import {StorefrontRenderer, type StorefrontRendererProps} from './StorefrontRenderer';

type Props = Omit<StorefrontRendererProps, 'sectionProductsById'> & {
  loadSectionProducts: (source: ProductSource) => Promise<{products: Product[]}>;
  excludeProductId?: string;
};

export function ResolvedStorefrontRenderer({loadSectionProducts, excludeProductId, ...rendererProps}: Props) {
  const [sectionProductsById, setSectionProductsById] = useState<Record<string, Product[]>>({});

  useEffect(() => {
    let alive = true;
    setSectionProductsById({});
    if (rendererProps.document.freeform) return;
    void loadStorefrontSectionProducts(rendererProps.document, rendererProps.template, loadSectionProducts, excludeProductId).then((productsById) => {
      if (alive) setSectionProductsById(productsById);
    });

    return () => { alive = false; };
  }, [excludeProductId, loadSectionProducts, rendererProps.document, rendererProps.template]);

  const shop = getCachedShopInfo();
  if (shop && rendererProps.document.freeform) {
    return <FreeformStorefront design={rendererProps.document.freeform} page={rendererProps.template} context={{shopName:shop.name,basePath:'/s/'+shop.slug,products:rendererProps.products??[],product:rendererProps.product,categories:rendererProps.categories}} commerce={rendererProps.renderRequiredCommerce?.(rendererProps.document.globalSettings.buyNow)} />;
  }
  return <StorefrontRenderer {...rendererProps} sectionProductsById={sectionProductsById} />;
}
