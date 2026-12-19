docker run -d --name job --env-file .env --env-file ./secrets.env -e API_TOKEN -e LOG_LEVEL=info acme/job
