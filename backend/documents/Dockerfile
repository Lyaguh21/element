FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends libreoffice-writer libreoffice-impress python3-fitz fonts-liberation fonts-crosextra-carlito && rm -rf /var/lib/apt/lists/*
ENV HOME=/tmp
USER 65534
COPY server.py /server.py
CMD ["python3","/server.py"]
