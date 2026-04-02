// Keep process alive - dev server already running via background task
const http = require('http');
const server = http.createServer((req, res) => {
  // Proxy to the actual vite server
  const proxy = http.request({ host: '127.0.0.1', port: 5173, path: req.url, method: req.method, headers: req.headers }, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res);
  });
  req.pipe(proxy);
});
server.listen(5174, () => console.log('Proxy on 5174'));
