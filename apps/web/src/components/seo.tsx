import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

export function ScrollManager() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

export function Seo({
  title,
  description,
  image,
  noIndex = false,
}: {
  title: string;
  description?: string;
  image?: string | null;
  noIndex?: boolean;
}) {
  useEffect(() => {
    const fullTitle =
      title === 'Home' ? 'SPEC · Software Programming and Engineering Club' : `${title} · SPEC`;
    document.title = fullTitle;
    const setMeta = (key: string, value: string, property = false) => {
      const attribute = property ? 'property' : 'name';
      let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
      if (!element) {
        element = document.createElement('meta');
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
      }
      element.setAttribute('content', value);
    };
    if (description) setMeta('description', description);
    setMeta('og:title', fullTitle, true);
    if (description) setMeta('og:description', description, true);
    setMeta('robots', noIndex ? 'noindex,nofollow' : 'index,follow');
    if (image) setMeta('og:image', image, true);
  }, [title, description, image, noIndex]);
  return null;
}
