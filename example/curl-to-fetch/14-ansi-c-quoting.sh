curl 'https://api.example.com/v1/notes' \
  -H 'content-type: application/json' \
  --data-raw $'{"title":"It\'s done","body":"line 1\\nline 2"}'
