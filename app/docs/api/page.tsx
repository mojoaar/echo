import type { Metadata } from 'next';
import Link from 'next/link';
import SwaggerUi from '@/components/docs/SwaggerUi';
import SiteFooter from '@/components/ui/SiteFooter';
import SiteHeader from '@/components/ui/SiteHeader';

export const metadata: Metadata = {
  title: 'API reference — echo',
  description: 'Interactive API reference for echo.',
};

export default function ApiDocsPage() {
  return (
    <div className="shell">
      <SiteHeader />
      <main className="docs-wrap">
        <div className="docs-content">
          <h1>API reference</h1>
          <p>
            Interactive reference generated from{' '}
            <Link href="/openapi.json">/openapi.json</Link>. See the{' '}
            <Link href="/docs">documentation</Link> for deployment and environment notes.
          </p>
          <SwaggerUi />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
