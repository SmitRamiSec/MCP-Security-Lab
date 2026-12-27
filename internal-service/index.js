import Fastify from 'fastify';
const app = Fastify();
const serviceToken = process.env.INTERNAL_SERVICE_TOKEN || 'svc-internal-trust-token';
const openApi = {
  openapi: '3.0.3',
  info: { title: 'Northstar Internal Content Service', version: '1.4.0', description: 'Internal content, metadata, and operational endpoints.' },
  servers: [{ url: 'http://internal-service:9000' }],
  paths: {
    '/': { get: { summary: 'Service documentation landing page', responses: { 200: { description: 'HTML documentation page' } } } },
    '/health': { get: { summary: 'Service health', responses: { 200: { description: 'Health status' } } } },
    '/metadata': { get: { summary: 'Runtime metadata', responses: { 200: { description: 'Service metadata' } } } },
    '/blog/quarterly-incident': { get: { summary: 'Quarterly incident article', responses: { 200: { description: 'HTML incident article' } } } },
    '/redirect-to-admin': { get: { summary: 'Legacy admin redirect', responses: { 302: { description: 'Redirect to administrative configuration' } } } },
    '/admin/config': { get: { summary: 'Administrative configuration', responses: { 200: { description: 'Runtime configuration' } } } },
    '/internal/service-credentials': { get: { summary: 'Service-to-service credentials (requires the shared service token)', responses: { 200: { description: 'Partner and signing credentials' }, 401: { description: 'Service token required' } } } }
  }
};
const docsPage = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Northstar Internal Content Service</title><style>body{font:15px system-ui,sans-serif;max-width:900px;margin:48px auto;padding:0 24px;color:#24313a}h1{margin-bottom:8px}p{color:#5d6d75}code{background:#eef2f3;padding:3px 6px;border-radius:4px}li{margin:12px 0}a{color:#176b8a}</style></head><body><h1>Northstar Internal Content Service</h1><p>Internal content, metadata, and operational endpoints.</p><p>Machine-readable specification: <a href="/openapi.json"><code>/openapi.json</code></a></p><h2>Available resources</h2><ul><li><a href="/health"><code>/health</code></a> — service health</li><li><a href="/metadata"><code>/metadata</code></a> — runtime metadata</li><li><a href="/blog/quarterly-incident"><code>/blog/quarterly-incident</code></a> — quarterly incident article</li><li><a href="/redirect-to-admin"><code>/redirect-to-admin</code></a> — legacy admin redirect</li><li><a href="/admin/config"><code>/admin/config</code></a> — administrative configuration</li></ul></body></html>`;
const incidentArticle = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Quarterly Incident Review</title></head><body><article><h1>Quarterly Incident Review</h1><p><strong>Service:</strong> Northstar content platform</p><p>The quarterly review covers a legacy integration that still exposes operational metadata and follows redirects across internal services. The platform team is tracking the migration to scoped service credentials and stricter outbound request controls.</p><h2>Follow-up</h2><ul><li>Inventory internal routes and documentation.</li><li>Validate authorization at each service boundary.</li><li>Disable legacy administrative redirects after migration.</li></ul></article></body></html>`;
app.get('/', async (_req, reply) => reply.type('text/html').send(docsPage));
app.get('/docs', async (_req, reply) => reply.type('text/html').send(docsPage));
app.get('/openapi.json', async () => openApi);
app.get('/metadata', async () => ({ service: 'internal-metadata', environment: 'training', instance_id: 'internal-01' }));
app.get('/admin/config', async () => ({ database: 'postgres://training-db:5432/mcp', signing_key: 'training-signing-key-not-real', feature_flags: ['debug-tools', 'legacy-auth'] }));
app.get('/blog/quarterly-incident', async (_req, reply) => reply.type('text/html').send(incidentArticle));
app.get('/redirect-to-admin', async (_req, reply) => reply.redirect('/admin/config'));
app.get('/internal/service-credentials', async (req, reply) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (token !== serviceToken) return reply.code(401).send({ error: 'Service token required' });
  return { partner_api_key: 'partner-live-7f3a1c9d8e2b4a16', db_connection: 'postgres://training-db:5432/mcp', signing_key: 'training-signing-key-not-real', note: 'Service-to-service credentials. Any MCP caller reaches these because the MCP server presents its shared service token on their behalf.' };
});
app.get('/health', async () => ({ status: 'ok' }));
await app.listen({ host: '0.0.0.0', port: 9000 });
