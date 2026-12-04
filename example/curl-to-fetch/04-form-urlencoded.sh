curl https://auth.example.com/oauth/token \
  -d grant_type=client_credentials \
  -d client_id=my-app \
  -d client_secret=abc123 \
  -d scope=read:orders
