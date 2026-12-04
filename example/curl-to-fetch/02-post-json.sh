curl 'https://api.example.com/v1/orders' \
  -H 'accept: application/json' \
  -H 'content-type: application/json' \
  --data-raw '{"productId":42,"quantity":2,"coupon":null,"gift":true,"tags":["express","fragile"]}'
