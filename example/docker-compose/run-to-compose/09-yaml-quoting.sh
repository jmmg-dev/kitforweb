docker run -d --name quoting \
  -p 22:22 \
  -e DEBUG=true -e ENABLED=yes -e COUNTRY=NO -e VERSION=1.10 -e ZIP=08001 \
  -e EMPTY= -e URL="https://example.com/?a=1&b=2#top" -e 'JSON={"a": [1, 2]}' -e GREETING="¡Hola, señor! 🚀" \
  -l traefik.enable=true -l 'traefik.http.routers.app.rule=Host(`app.example.com`)' \
  alpine:3.20
