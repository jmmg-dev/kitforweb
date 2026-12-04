curl -X POST https://api.example.com/v1/users/42/avatar \
  -H 'authorization: Bearer my-token' \
  -F 'name=Ana Pérez' \
  -F 'public=true' \
  -F 'avatar=@./photos/ana.png'
