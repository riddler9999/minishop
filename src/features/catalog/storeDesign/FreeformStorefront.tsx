import {createElement, type ReactNode} from 'react';
import {compileFreeform, type FreeformDesign, type FreeformPage, type FreeformContext, type RenderNode} from '@/domain/storeDesign/freeform';

function renderNode(node: RenderNode, commerce: ReactNode): ReactNode {
  const props = {key:node.className,className:node.className};
  if (node.tag === 'img') return node.src ? createElement('img',{...props,src:node.src,alt:node.alt,loading:'lazy'}) : null;
  if (node.commerce) return createElement('div',props,commerce);
  return createElement(node.tag,{...props,...(node.href ? {href:node.href} : {})},node.text,...node.children.map(child=>renderNode(child,commerce)));
}

export function FreeformStorefront({design,page,context,commerce}: {design:FreeformDesign;page:FreeformPage;context:FreeformContext;commerce?:ReactNode}) {
  const compiled = compileFreeform(design,page,context);
  return <div className="msf-root"><style>{compiled.css}</style>{compiled.nodes.map(node=>renderNode(node,commerce))}</div>;
}
