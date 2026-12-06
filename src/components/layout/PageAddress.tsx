import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const SITE = "https://www.dzidziquist.com";

/**
 * Keeps the page's canonical address and og:url on the page being shown. The built page for the first route
 * visited sets them, but moving between pages in the app does not reload it, and Safari's Share button sends the
 * canonical address: without this, sharing a blog post reached from Resume shared the Resume page.
 */
export const PageAddress = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = pathname === "/" ? "/" : `${pathname.replace(/\/+$/, "")}/`;
    const url = SITE + path;
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
    document.querySelector('meta[property="og:url"]')?.setAttribute("content", url);
  }, [pathname]);
  return null;
};
