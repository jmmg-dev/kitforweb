docker run -d \
  --name postgres \
  -p 127.0.0.1:5432:5432 \
  -e POSTGRES_USER=app \
  -e POSTGRES_PASSWORD="change me, please" \
  -e POSTGRES_DB=shop \
  -v pgdata:/var/lib/postgresql/data \
  -v ./init.sql:/docker-entrypoint-initdb.d/init.sql:ro \
  --health-cmd "pg_isready -U app -d shop" \
  --health-interval 10s \
  --health-timeout 5s \
  --health-retries 5 \
  --health-start-period 30s \
  postgres:16-alpine
