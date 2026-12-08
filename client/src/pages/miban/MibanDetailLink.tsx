import type { CSSProperties, MouseEventHandler, ReactNode } from "react";
import { Link } from "wouter";

/** 独立静态详情页必须整页跳转，不能交给 wouter 当单页路由处理。 */
export function isStaticMibanDetailHref(href: string) {
  return /\.html(?:[?#]|$)/i.test(href);
}

type MibanDetailLinkProps = {
  href: string;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  "data-product-key"?: string;
};

export function MibanDetailLink({ href, children, ...props }: MibanDetailLinkProps) {
  if (isStaticMibanDetailHref(href)) {
    return <a href={href} {...props}>{children}</a>;
  }
  return <Link href={href} {...props}>{children}</Link>;
}
