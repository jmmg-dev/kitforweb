docker run -d --name dollar \
  -e 'PASSWORD=pa$word' -e "PRICE=\$5" -e "HOME_DIR=$HOME/app" \
  --health-cmd 'pg_isready -U $POSTGRES_USER' \
  postgres:16
