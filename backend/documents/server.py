import base64, json, subprocess, tempfile
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import fitz


class Renderer(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            ext = self.path[1:]
            size = int(self.headers['Content-Length'])
            if ext.startswith('crop/') and 0 < size <= 12000000:
                x, y, right, bottom = map(int, ext.split('/')[1:])
                with fitz.open(stream=self.rfile.read(size), filetype='png') as doc:
                    page = doc[0]
                    w, h = page.rect.width / 1000, page.rect.height / 1000
                    rect = fitz.Rect(x*w, y*h, right*w, bottom*h)
                    data = page.get_pixmap(matrix=fitz.Matrix(1.33, 1.33), clip=rect).tobytes('png')
                self.send_response(200)
                self.send_header('Content-Type', 'image/png')
                self.end_headers()
                self.wfile.write(data)
                return
            if ext not in ('doc', 'docx', 'ppt', 'pptx', 'pdf') or not 0 < size <= 52428800:
                return self.send_error(400)
            with tempfile.TemporaryDirectory() as directory:
                root = Path(directory)
                src = root / ('file.' + ext)
                src.write_bytes(self.rfile.read(size))
                if ext != 'pdf':
                    subprocess.run(['soffice', '-env:UserInstallation=' + (root / 'profile').as_uri(),
                                    '--headless', '--convert-to', 'pdf', '--outdir', directory, str(src)],
                                   timeout=50, check=True, cwd=directory)
                with fitz.open(root / 'file.pdf') as doc:
                    if not 1 <= len(doc) <= 150:
                        return self.send_error(422)
                    pages = []
                    total = 0
                    for page in doc:
                        scale = 1440 / max(page.rect.width, page.rect.height)
                        pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale))
                        image = base64.b64encode(pix.tobytes('png')).decode()
                        total += len(image)
                        if total > 100000000:
                            return self.send_error(413)
                        pages.append(image)
            data = json.dumps(pages).encode()
        except Exception:
            return self.send_error(422)
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


HTTPServer(('0.0.0.0', 9071), Renderer).serve_forever()
