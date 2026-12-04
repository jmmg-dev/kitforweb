curl 'https://api.example.com/v1/products?category=shoes&page=2' \
  -H 'accept: application/json, text/plain, */*' \
  -H 'accept-language: es-ES,es;q=0.9,en;q=0.8' \
  -H 'authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI0MiJ9.c2lnbmF0dXJl' \
  -b 'session=abc123; theme=dark' \
  -H 'origin: https://shop.example.com' \
  -H 'referer: https://shop.example.com/' \
  -H 'sec-fetch-mode: cors' \
  -H 'user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' \
  --compressed
