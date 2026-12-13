import base64, json, re, subprocess, tempfile
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
import fitz


def illustrations(page, task):
    """Keep neighbouring labels and molecules together, even for composite diagrams."""
    bounds = page.rect
    headings = []
    for block in page.get_text("blocks", flags=0):
        match = re.match(r'\s*(?:задание|вопрос|задача)\s*№?\s*(\d+)', block[4], re.I)
        if match:
            headings.append(((fitz.Rect(block[:4]) * page.rotation_matrix).y0, int(match[1])))
    regions = [(bounds.y0, task), *sorted(headings)]
    images = [fitz.Rect(i['bbox']) * page.rotation_matrix for i in page.get_image_info()]
    boxes = []
    for index, (top, task) in enumerate(regions):
        end = regions[index+1][0] if index+1 < len(regions) else bounds.height
        pictures = [r for r in images if top <= (r.y0+r.y1)/2 < end
                    and r.width >= 10 and r.height >= 10 and r.get_area() < bounds.get_area() * .85]
        if not pictures:
            continue
        rect = fitz.Rect(pictures[0])
        for picture in pictures[1:]:
            rect |= picture
        rect = (rect + (-24, -6, 24, 6)) & fitz.Rect(0, top, bounds.width, end)
        if not rect.is_empty:
            box = [round(v * 1000 / (bounds.width if i % 2 == 0 else bounds.height))
                   for i, v in enumerate(rect)]
            boxes.append(dict(task=task, box=box))
    return boxes, regions[-1][1]


class Renderer(BaseHTTPRequestHandler):
    def do_POST(self):
        try:
            ext = self.path[1:]
            inspect = ext.startswith('inspect/')
            if inspect:
                ext = ext[8:]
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
                    texts = []
                    pictures = []
                    task = 0
                    total = 0
                    for page in doc:
                        scale = 1440 / max(page.rect.width, page.rect.height)
                        pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale))
                        image = base64.b64encode(pix.tobytes('png')).decode()
                        total += len(image)
                        if total > 100000000:
                            return self.send_error(413)
                        pages.append(image)
                        if inspect:
                            texts.append(page.get_text())
                            boxes, task = illustrations(page, task)
                            pictures.extend(dict(page=len(pages), **box) for box in boxes)
            data = json.dumps(dict(pages=pages, pictures=pictures, texts=texts) if inspect else pages).encode()
        except Exception:
            return self.send_error(422)
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


HTTPServer(('0.0.0.0', 9071), Renderer).serve_forever()
