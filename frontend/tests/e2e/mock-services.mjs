// Local stand-in for FBR DI (PRAL) and Resend, used by e2e tests.
// Start: node tests/e2e/mock-services.mjs   (port 4010)
// App env: FBR_API_BASE_URL=http://127.0.0.1:4010  RESEND_API_URL=http://127.0.0.1:4010
import http from 'node:http';

let seq = 0;
const emails = [];
const fbr = [];

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    const send = (code, body) => {
      res.writeHead(code, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const body = raw ? JSON.parse(raw) : {};
    if (req.method === 'GET' && req.url === '/last-email') return send(200, emails.at(-1) ?? null);
    if (req.method === 'GET' && req.url === '/last-fbr') return send(200, fbr.at(-1) ?? null);
    if (req.method === 'POST' && req.url === '/emails') {
      if (!String(req.headers.authorization).startsWith('Bearer '))
        return send(401, { message: 'Missing key' });
      emails.push({
        to: body.to,
        subject: body.subject,
        attachments: (body.attachments ?? []).map((a) => ({
          filename: a.filename,
          bytes: a.content.length,
        })),
      });
      return send(200, { id: `mock-${String(emails.length)}` });
    }
    if (req.method === 'POST' && /\/(post|validate)invoicedata(_sb)?$/.test(req.url)) {
      fbr.push({ url: req.url, auth: req.headers.authorization, body });
      if (req.headers.authorization !== 'Bearer sandbox-token-e2e-0001') return send(401, {});
      const bad = (body.items ?? [])
        .map((it, i) =>
          !it.hsCode
            ? {
                itemSNo: String(i + 1),
                statusCode: '01',
                status: 'Invalid',
                errorCode: '0019',
                error: 'HS code is required',
              }
            : null,
        )
        .filter(Boolean);
      const statuses = (body.items ?? []).map(
        (_, i) =>
          bad.find((b) => b.itemSNo === String(i + 1)) ?? {
            itemSNo: String(i + 1),
            statusCode: '00',
            status: 'Valid',
            errorCode: '',
            error: '',
          },
      );
      const ok = bad.length === 0;
      const isPost = req.url.includes('post');
      return send(200, {
        ...(ok &&
          isPost && {
            invoiceNumber: `${body.sellerNTNCNIC}DI${String(Date.now()).slice(-10)}${String(++seq).padStart(3, '0')}`,
          }),
        dated: new Date().toISOString(),
        validationResponse: {
          statusCode: '00',
          status: ok ? 'Valid' : 'Invalid',
          error: '',
          invoiceStatuses: statuses,
        },
      });
    }
    send(404, { message: 'not found' });
  });
});
server.listen(4010, '127.0.0.1', () => console.log('mock services on :4010'));
