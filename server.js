// Fallback web server for start_game.bat, used only when Python isn't installed.
const http = require("http");
const fs = require("fs");
const path = require("path");

const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mp4": "video/mp4" };

http.createServer((request, response) => {
  const name = decodeURIComponent(request.url.split("?")[0]).slice(1) || "index.html";
  const type = TYPES[path.extname(name)];
  // Only plain file names from this folder, so nothing outside it can be read.
  if (!type || path.basename(name) !== name || !fs.existsSync(path.join(__dirname, name))) {
    response.writeHead(404).end("Not found");
    return;
  }
  response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-cache" });
  fs.createReadStream(path.join(__dirname, name)).pipe(response);
}).listen(Number(process.argv[2]) || 8000, "127.0.0.1");
