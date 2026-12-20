'use client';

import { useEffect, useRef, useState } from 'react';

const SWAGGER_BASE = '/vendor/swagger-ui/5.36.0';

type SwaggerUIBundle = (options: {
  url: string;
  domNode: HTMLElement;
  deepLinking?: boolean;
  docExpansion?: 'list' | 'full' | 'none';
}) => unknown;

declare global {
  interface Window {
    SwaggerUIBundle?: SwaggerUIBundle;
  }
}

export default function SwaggerUi() {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const el = document.documentElement;
    const sync = () => el.classList.toggle('dark-mode', el.getAttribute('data-theme') !== 'light');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      observer.disconnect();
      el.classList.remove('dark-mode');
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${SWAGGER_BASE}/swagger-ui.css`;
    document.head.appendChild(link);
    const script = document.createElement('script');
    script.src = `${SWAGGER_BASE}/swagger-ui-bundle.js`;
    script.async = true;
    script.onload = () => {
      if (cancelled || !ref.current || !window.SwaggerUIBundle) return;
      try {
        window.SwaggerUIBundle({
          url: '/openapi.json',
          domNode: ref.current,
          deepLinking: true,
          docExpansion: 'list',
        });
      } catch {
        setError(true);
      }
    };
    script.onerror = () => {
      if (!cancelled) setError(true);
    };
    document.body.appendChild(script);
    return () => {
      cancelled = true;
      script.onload = null;
      script.onerror = null;
      script.remove();
      link.remove();
    };
  }, []);

  if (error) {
    return (
      <p className="admin-empty">
        Failed to load the interactive API reference. The raw OpenAPI document is at{' '}
        <code>/openapi.json</code>.
      </p>
    );
  }

  return <div ref={ref} className="swagger-wrap" />;
}
