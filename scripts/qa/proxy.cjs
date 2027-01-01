/* eslint-disable @typescript-eslint/no-require-imports -- standalone CommonJS QA runner */
// QA-only local TLS proxy for testing the genuine production cookie / CSRF configuration.
const https = require("node:https");
const http = require("node:http");
const fs = require("node:fs");
if (process.env.ROCKET_QA !== "1") throw new Error("QA only");
const server = https.createServer({ key: fs.readFileSync("/tmp/rocket-qa-key.pem"), cert: fs.readFileSync("/tmp/rocket-qa-cert.pem") }, (request, response) => {
 const proxy = http.request({hostname:"127.0.0.1",port:3000,path:request.url,method:request.method,headers:{...request.headers,"x-forwarded-proto":"https","x-forwarded-host":request.headers.host}}, result=>{
  response.writeHead(result.statusCode,result.headers);result.pipe(response);
 });
 proxy.on("error",()=>{response.writeHead(502);response.end("QA server unavailable")});
 request.pipe(proxy);
});
server.listen(3443,"127.0.0.1");
