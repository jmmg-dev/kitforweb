curl -sSL -v -k \
  --max-time 10 --retry 3 --connect-timeout 5 \
  -o response.json -w '%{http_code}' \
  --cacert ca.pem \
  https://self-signed.example.com/api/health
