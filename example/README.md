# Ficheros de prueba

Ficheros para probar a mano las herramientas de la web. Muchos tienen errores a
propósito, así que la carpeta está en `.prettierignore`.

## json-format/

Para pegar o abrir en **Formatear JSON** (`/es/formatear-json`). Cada fichero
indica en qué línea debe aparecer cada error.

### all-errors.json

Todos los errores que pueden coexistir en un mismo fichero (13 de los 16 códigos):

| Línea | Código                 | Qué tiene                                  | Mensaje esperado                                                       |
| ----- | ---------------------- | ------------------------------------------ | ---------------------------------------------------------------------- |
| 3     | InvalidSymbol          | `'version'` con comillas simples           | Símbolo inesperado. Los textos van entre comillas dobles…              |
| 3     | PropertyNameExpected   | (consecuencia de la clave anterior)        | Se esperaba un nombre de propiedad entre comillas dobles…              |
| 4     | InvalidSymbol          | `Ada` sin comillas                         | Símbolo inesperado…                                                    |
| 4     | ValueExpected          | (consecuencia del valor anterior)          | Se esperaba un valor aquí…                                             |
| 5     | ColonExpected          | `"port" 8080`                              | Faltan los dos puntos (:) después del nombre de la propiedad.          |
| 7     | CommaExpected          | falta la coma al final de la línea 6       | Falta una coma entre estos elementos.                                  |
| 7     | UnexpectedEndOfNumber  | `1.`                                       | Un número termina de forma inesperada.                                 |
| 8     | UnexpectedEndOfNumber  | `1e+`                                      | Un número termina de forma inesperada.                                 |
| 9     | ValueExpected          | `"empty": ,`                               | Se esperaba un valor aquí…                                             |
| 10    | ValueExpected          | `[1, , 3]`                                 | Se esperaba un valor aquí…                                             |
| 11    | InvalidUnicode         | `\u12G4`                                   | Escape unicode no válido (usa \uXXXX…)                                 |
| 12    | InvalidEscapeCharacter | `C:\path` (`\p` no es un escape)           | Secuencia de escape no válida dentro de un texto.                      |
| 13    | InvalidCharacter       | un tabulador real dentro del texto         | Carácter no válido (los caracteres de control deben escaparse…)        |
| 14    | InvalidCommentToken    | `// a comment`                             | En JSON no se permiten comentarios.                                    |
| 16    | PropertyNameExpected   | coma final antes de `}`                    | Se esperaba un nombre de propiedad entre comillas dobles (¿sobra…?)    |
| 17    | EndOfFileExpected      | un segundo objeto después del primero      | Hay contenido de más después del final del JSON.                       |

### Errores que cortan el resto del fichero

Estos errores van en ficheros aparte, porque se comen todo lo que viene detrás:

| Fichero               | Código               | Mensaje esperado                                             |
| --------------------- | -------------------- | ------------------------------------------------------------ |
| unclosed-object.json  | CloseBraceExpected   | Un objeto no está cerrado: falta una llave de cierre }.      |
| unclosed-array.json   | CloseBracketExpected | Un array no está cerrado: falta un corchete de cierre ].     |
| unclosed-string.json  | UnexpectedEndOfString| Un texto no está cerrado: faltan las comillas dobles de cierre. |
| unclosed-comment.json | InvalidCommentToken + CloseBraceExpected | En JSON no se permiten comentarios. / Un objeto no está cerrado… |

### Códigos que no se pueden provocar

- **UnexpectedEndOfComment**: con los comentarios prohibidos, el parser informa
  `InvalidCommentToken` en su lugar (ver `unclosed-comment.json`).
- **InvalidNumberFormat**: cualquier número mal formado (`1.`, `1e`, `01`, `.5`,
  `0x1F`) se informa antes como otro error (`UnexpectedEndOfNumber`,
  `CommaExpected` o `InvalidSymbol`) en la misma posición.

Sus traducciones existen igualmente por si una versión futura de jsonc-parser
los emite.

## json-schema/

Para **Validador de JSON Schema** (`/es/validar-json-schema`): pega
`schema.json` en el editor de arriba y el fichero de datos en el de abajo.
Cada carpeta trae un `valid.json` (debe salir «válido») y uno o más
`invalid*.json`. Entre todas se ven los 37 mensajes de validación traducidos.

### 1-basic (draft 2020-12)

| Fichero             | Errores que debe mostrar                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| invalid.json        | maxProperties, propertyNames + pattern (`Nickname`, `Title`), additionalProperties, minimum, minLength, format (email y uri), enum, const, exclusiveMaximum, maximum, multipleOf, pattern, maxItems, uniqueItems, type (`string` o `null`), dependentRequired (`phone` sin `countryCode`) |
| invalid-limits.json | minProperties, required (×3), maxLength, exclusiveMinimum, minItems                                                                                                                                                       |

### 2-combinators (draft 2020-12)

| Fichero               | Errores que debe mostrar                                                                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| invalid.json          | oneOf (cumple las dos opciones), anyOf (+ format y pattern), not, if/then (+ required), contains, contains con rango (más de 2), unevaluatedItems, items (`items: false`), esquema `false`, unevaluatedProperties |
| invalid-contains.json | contains con rango (ningún texto) + type en cada elemento                                                                                                                |

### 3-draft-07

`invalid.json`: dependencies (`creditCard` sin `billingAddress`), additionalItems
y type. Sirve también para comprobar que se elige draft-07 por el `$schema`.

### 4-date-ranges (draft 2020-12, palabras clave de ajv-formats)

`invalid.json`: formatMinimum, formatMaximum, formatExclusiveMinimum y
formatExclusiveMaximum con fechas y horas.

### 5-schema-errors

| Esquema                 | Datos            | Qué debe pasar                                                                  |
| ----------------------- | ---------------- | ------------------------------------------------------------------------------- |
| schema-syntax.json      | data.json        | Error de sintaxis marcado en el esquema, línea 6 (coma final)                   |
| cualquier `schema.json` | data-syntax.json | Error de sintaxis marcado en los datos, línea 4 (coma final)                    |
| schema-bad-keyword.json | data.json        | Esquema no válido (`"type": "strng"`, `minLength: -1`); el detalle de Ajv sale en inglés |

## json-diff/

Para **Comparar JSON** (`/es/comparar-json`): pega `original.json` en el editor
de arriba y `modified.json` en el de abajo. La comparación es por ruta: el orden
de las claves no cuenta y los arrays se comparan por posición.

| Carpeta         | Ficheros                         | Resultado esperado                                                                                                                                                                                       |
| --------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-basic         | original → modified              | 2 añadidos, 2 eliminados, 4 cambiados: `version`, `author.email`, `config.database.host` y `.ssl` cambian; `private` y `config.cache` desaparecen; `config.database.pool` y `license` aparecen. Las claves reordenadas no cuentan |
| 2-arrays        | original → modified              | 3 añadidos, 3 eliminados, 5 cambiados: añadir al final (`appended[2]`), quitar del final (`removedAtEnd[2]`), arrays de objetos y anidados, y un array vaciado. Insertar `"a"` al principio de `insertedAtStart` cambia todas las posiciones siguientes: es lo esperado al comparar por índice |
| 3-types         | original → modified              | 9 cambiados, todos de tipo: número ↔ texto, booleano → texto, `null` ↔ valor, objeto ↔ array, objeto → primitivo, `""` → `null`. **No** deben salir `sameNumberWritten` (`1.0` = `1`), `exponent` (`1e3` = `1000`), `zero` (`0` = `-0`) ni `unicode` (`é` = `é`) |
| 4-identical     | original → modified              | «Son idénticos»: mismo contenido, minificado contra indentado y con las claves en otro orden                                                                                                             |
| 5-paths         | original → modified              | 1 añadido, 1 eliminado, 4 cambiados, con rutas entre corchetes para claves con guiones, espacios o unicode (`headers["content-type"]`, `["with space"]`) y una ruta profunda `deep.a.b.c.d[0].e`         |
| 5-paths         | original → root-array            | 1 cambio en `(root)`: un objeto contra un array                                                                                                                                                           |
| 6-syntax-errors | valid → trailing-comma           | «El JSON Modificado no es válido», con la coma final marcada en el editor de abajo (línea 4)                                                                                                             |
| 6-syntax-errors | single-quotes → valid            | «El JSON Original no es válido», con las comillas simples marcadas en el editor de arriba (línea 2)                                                                                                       |

## json-yaml/

Para **JSON ↔ YAML** (`/es/json-a-yaml`): pega el fichero en la entrada y elige
la dirección. La herramienta usa YAML 1.2 (esquema core), como la librería `yaml`.

### json-to-yaml/ (JSON → YAML)

| Fichero               | Resultado esperado                                                                                                                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-config.json         | YAML de bloque con objetos anidados, listas de objetos, `null`, booleanos y números                                                                                                                                    |
| 2-tricky-strings.json | Las cadenas que parecen otra cosa salen entre comillas (`"true"`, `"null"`, `"123"`, `"0x1F"`, `": "`, `"# "`, `"- "`, `"*"`, `"&"`…). **Ojo**: `yes`, `no`, `on`, `off`, `1_000`, las fechas y `12:30` salen sin comillas: son texto en YAML 1.2, pero un lector YAML 1.1 (PyYAML, Ansible antiguo) leería booleanos o números |
| 3-special-keys.json   | Claves con espacios, dos puntos, unicode, numéricas y vacía. La clave `on` sale sin comillas (en GitHub Actions es justo el caso de YAML 1.1)                                                                          |
| 4-root-array.json     | Un array en la raíz: el YAML empieza con `- `                                                                                                                                                                          |
| 5-scalar.json         | Un texto suelto en la raíz: el YAML es una sola línea                                                                                                                                                                  |

### yaml-to-json/ (YAML → JSON)

| Fichero                 | Resultado esperado                                                                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1-docker-compose.yaml   | Un `docker-compose` real con comentarios; los comentarios desaparecen                                                                                                                                                    |
| 2-scalars.yaml          | Solo `true`/`false` (y `True`, `FALSE`) son booleanos; `yes/no/on/off` y las fechas son texto; `0o14`, `0x1F` y `1_000` son números; `007` es 7. `version: 1.10` pasa a `1.1` (sin comillas es un número). `.inf` y `.nan` salen como `null`: JSON no los tiene |
| 3-block-scalars.yaml    | `\|` conserva los saltos de línea, `>` los pliega en espacios; `\|-` y `>+` quitan o conservan el salto final                                                                                                              |
| 4-anchors.yaml          | `&defaults` / `*defaults` se copian. **Ojo**: la clave de fusión `<<` es de YAML 1.1 y no se aplica: sale una clave literal `"<<"`                                                                                       |
| 5-multi-document.yaml   | Varios documentos separados por `---`: el JSON es un array con uno por documento                                                                                                                                         |
| 6-flow-and-keys.yaml    | Estilo flow (`{ }`, `[ ]`), claves entre comillas, numéricas, `true` y `null` como clave (`null` pasa a `""`), clave compleja `? … :` y unicode/emoji                                                                    |

### errors/

| Fichero               | Qué debe pasar                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| invalid-json.json     | JSON → YAML: error de sintaxis en la línea 3, columna 27 (falta un valor)                        |
| tab-indentation.yaml  | Línea 3: los tabuladores no valen como sangría                                                   |
| bad-indentation.yaml  | Línea 4: las claves de un mismo mapa deben empezar en la misma columna                           |
| duplicate-key.yaml    | Línea 3: clave repetida                                                                          |
| unclosed-quote.yaml   | Línea 3: falta cerrar las comillas                                                               |
| unclosed-flow.yaml    | Línea 2: falta cerrar el `]`                                                                     |
| undefined-alias.yaml  | Alias `*missing` sin ancla: error **sin línea ni columna**                                       |
| billion-laughs.yaml   | Bomba de alias («billion laughs»): se corta con un error en vez de colgar el navegador, **sin línea** |

Los mensajes de error de YAML salen en inglés (vienen de la librería).

## xml-format/

Para **Formatear XML** (`/es/formatear-xml`): pega o abre el fichero y prueba
los modos Formatear (2 y 4 espacios) y Minificar.

| Fichero                   | Resultado esperado                                                                                                                                                                            |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-soap-minified.xml       | Una respuesta SOAP en una sola línea: sale indentada, con los prefijos `soap:`/`shop:` y `<shop:Notes/>` vacío                                                                                 |
| 2-pom-messy.xml           | Un `pom.xml` con sangría caótica (espacios y tabuladores): sale ordenado. Los atributos repartidos en varias líneas quedan en una                                                              |
| 3-icon.svg                | Un SVG en una línea: sale indentado, con los elementos vacíos (`<stop/>`, `<path/>`) en su línea                                                                                               |
| 4-mixed-content.xml       | Texto con etiquetas dentro (`Hola <b>mundo</b>…`): cada `<p>` queda en una línea tal cual, y al minificar se conservan los espacios junto a las etiquetas (`Hola <b>mundo</b>,`) |
| 5-whitespace.xml          | `xml:space="preserve"` conserva los saltos y espacios del texto. **Ojo**: los espacios alrededor de un texto (`<name>   …   </name>`) se recortan y `<blank>     </blank>` queda vacío          |
| 6-comments-cdata-pi.xml   | Se conservan la declaración, `<?xml-stylesheet?>`, el `DOCTYPE`, los comentarios (también los de varias líneas) y el CDATA. Minificar quita los comentarios. El CDATA queda pegado a su etiqueta (`<query><![CDATA[…]]></query>`), sin añadir espacios a su valor |
| 7-attributes-entities.xml | Atributos en varias líneas, comillas simples, `>` dentro de un atributo y entidades (`&amp;`, `&#x1F680;`) que se quedan tal cual, sin decodificar                                             |
| 8-sitemap.xml             | Un sitemap en una línea con `hreflang`: sale indentado                                                                                                                                         |
| 9-doctype-internal.xml    | `DOCTYPE` con declaraciones internas (`<!ENTITY>`): es válido, pero la sangría de esas líneas sale desigual                                                                                     |

### errors/

| Fichero                   | Qué debe pasar                                                         |
| ------------------------- | ---------------------------------------------------------------------- |
| unclosed-tag.xml          | Línea 4: se esperaba `</item>` (abierto en la línea 3) y llega `</root>` |
| mismatched-case.xml       | Línea 2: `<name>` se cierra con `</Name>` (XML distingue mayúsculas)    |
| unquoted-attribute.xml    | Línea 2: `id=7` sin comillas                                            |
| duplicate-attribute.xml   | Línea 2: el atributo `id` está repetido                                 |
| two-roots.xml             | Línea 2: hay dos elementos raíz                                         |
| bare-ampersand.xml        | Línea 2: un `&` sin escapar (`Smith & Sons`)                            |
| invalid-name.xml          | Línea 2: una etiqueta no puede empezar por un número (`<1item>`)        |
| declaration-not-first.xml | Línea 3: la declaración `<?xml?>` tiene que ir al principio del todo    |
| not-xml.xml               | Línea 1: es JSON, no XML                                                |
| unclosed-comment.xml      | Un comentario sin cerrar: el error marca la etiqueta `root` en la línea 1 («no se cierra») y sugiere comprobar si hay un comentario sin cerrar |

Los errores salen traducidos y marcados en el editor de entrada.

## jwt-decoder/

Para el **Decodificador JWT** (`/es/decodificador-jwt`): pega `token.txt` arriba y,
para verificar la firma, la clave en el campo de abajo. Todos los tokens y claves
son de prueba, generados para estos ejemplos.

### Firmas (1 a 6)

Cada carpeta tiene `token.txt` (caduca el 1-1-2100) y sus claves:

| Carpeta  | Algoritmo     | Clave que verifica («Firma verificada»)                         | Clave que falla («La firma no es válida…») |
| -------- | ------------- | --------------------------------------------------------------- | ------------------------------------------ |
| 1-hs256  | HS256         | `secret.txt` (`kitforweb-secret`)                                | `wrong-secret.txt` (una S mayúscula)        |
| 2-hs512  | HS512         | `secret.txt`                                                     | cualquier otro texto                        |
| 3-rs256  | RS256 + `kid` | `public.pem`, `public.jwk.json` o `certificate.pem` (X.509)     | `wrong-public.pem`                          |
| 4-es256  | ES256         | `public.pem` o `public.jwk.json`                                 | `wrong-public.pem`                          |
| 5-ps256  | PS256         | `public.pem` o `public.jwk.json`                                 | `wrong-public.pem`                          |
| 6-eddsa  | EdDSA         | `public.pem` o `public.jwk.json`                                 | `wrong-public.pem`                          |

Pegar una clave que no es del tipo del algoritmo (por ejemplo la PEM de RS256 en
un token ES256) da «No se ha podido leer la clave para este algoritmo».
**Ojo con el secreto HMAC**: un espacio o salto de línea al final cuenta y la firma falla.

### claims/ (secreto `kitforweb-secret`)

| Fichero                 | Resultado esperado                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| expired.txt             | «Caducado hace…» (exp: 1-1-2024)                                                                                       |
| not-yet-valid.txt       | «Aún no es válido (nbf)» (nbf: 1-1-2099)                                                                               |
| no-expiry.txt           | Sin caducidad: solo `iat` en la lista de fechas                                                                        |
| exp-in-milliseconds.txt | `exp` en milisegundos por error: el estado es «Válido» (los servidores lo leen como el año 131971) y sale un aviso: ««exp» parece estar en milisegundos… Seguramente debía ser 1 ene 2100» |
| dates-as-strings.txt    | `iat` y `exp` como texto: no salen en la lista de fechas y el estado es «Sin caducidad (exp)» (deben ser números)             |
| rich-payload.txt        | Unicode y emoji en el nombre, `aud` como array, objetos anidados, `null` y un claim con URL como nombre                |
| bearer-prefix.txt       | Empieza por `Bearer `: se quita solo y se decodifica                                                                   |
| with-spaces.txt         | Espacios alrededor: se quitan solos                                                                                    |
| text-payload.txt        | El payload es texto, no JSON (`hello, not JSON`): se muestra tal cual y no hay fechas                                  |

### unsigned/

`alg-none.txt`: token sin firma (`alg: none`, termina en punto). Se decodifica, la
firma sale como «Token sin firmar» y, con cualquier clave, la verificación dice
«Algoritmo no soportado o inseguro (alg: none)».

### errors/

| Fichero                  | Resultado esperado                                                                                    |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| two-parts.txt            | «Un JWT tiene 3 partes separadas por puntos»                                                          |
| jwe-five-parts.txt       | Un JWE (token cifrado, 5 partes): «Es un JWE, un token cifrado (5 partes): su contenido no se puede leer sin la clave privada…» |
| header-not-json.txt      | «La cabecera no es un JSON válido…» (`{alg: HS256}` sin comillas)                                     |
| header-array.txt         | «La cabecera no es un JSON válido…» (es un array, no un objeto)                                       |
| payload-bad-base64.txt   | «El payload no es Base64URL válido» (`*%!` en medio)                                                  |
| line-break.txt           | Token con un salto de línea en medio, como al copiarlo de un log: se quitan los saltos y espacios y se decodifica igual (y la firma verifica con `kitforweb-secret`) |
| tampered-payload.txt     | Se decodifica (`role: superadmin`), pero con `kitforweb-secret` la firma no es válida: alguien cambió el payload |
| standard-base64.txt      | Base64 normal (con `+`, `/` y `=`) en vez de Base64URL: el decodificador lo lee igualmente             |

## hash/

Para el **Generador de hash** (`/es/generador-hash`). Los ficheros tienen bytes exactos
y git no les cambia los saltos de línea (`hash/.gitattributes`): si los abres y los
guardas con un editor, este puede añadir un salto de línea al final y el hash cambiará.

### Ficheros (botón «Calcular de un archivo»)

| Fichero         | Bytes   | SHA-256 esperado                                                   | Qué enseña                                                    |
| --------------- | ------- | ------------------------------------------------------------------ | ------------------------------------------------------------- |
| 1-hola.txt      | 4       | `b221d9dbb083a7f33428d7c2a3c3198ae925614d70210e28716ccaa7cd4ddb79` | `hola`, sin salto de línea                                    |
| 2-hola-lf.txt   | 5       | `133ee989293f92736301280c6f14c89d521200c17dcdcecca30cd20705332d44` | `hola` + salto de línea (Linux/macOS): otro hash               |
| 3-hola-crlf.txt | 6       | `3dc9aae309078c4cb7681132f7565b141aa1f91e64da206de1f3305def74bfcf` | `hola` + salto de línea de Windows (`\r\n`): otro más          |
| 4-Hola.txt      | 4       | `e633f4fc79badea1dc5db970cf397c8248bac47cc3acf9915ba60b5d76b0e88f` | Una mayúscula cambia todo el hash                             |
| 5-unicode.txt   | 28      | `46f4153fa2cd614915b1711fb963233390cc6657762b68068cf211a63736120e` | `café ñandú 日本語 🚀`: 18 caracteres, pero 28 bytes en UTF-8  |
| 6-empty.txt     | 0       | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | El hash del vacío (también es un hash conocido: MD5 `d41d8cd9…`) |
| 7-binary.bin    | 262 144 | `582ea324ac01ab8d2ed4a83bf252199a874e9b45c7034859c7428b3c6935796b` | Un binario de 256 KB, como una descarga                        |

Escribir `hola` en el editor da el hash de `1-hola.txt`; si pulsas Intro al final,
el de `2-hola-lf.txt`. Con el editor vacío no se calcula nada; el hash del vacío solo
sale abriendo `6-empty.txt`.

### checksums/ (campo «Hash esperado»)

- `SHA256SUMS` y `MD5SUMS`: los checksums de todos los ficheros, en el formato de
  `sha256sum` que publican Ubuntu o Node. Abre un fichero y pega su línea (solo el hash).
- `7-binary-expected.txt`: abre `7-binary.bin` y pega cada valor (lo que va tras `: `):

| Valor                    | Resultado esperado                          |
| ------------------------ | ------------------------------------------- |
| sha256-hex               | Coincide con SHA-256                        |
| sha256-hex-uppercase     | Coincide con SHA-256 (no importan las mayúsculas en hex) |
| sha256-base64            | Coincide con SHA-256                        |
| sha256-docker-prefix     | Coincide con SHA-256 (`sha256:…`, como en Docker) |
| sha384-sri               | Coincide con SHA-384 (formato SRI `sha384-…`) |
| sha512-hex               | Coincide con SHA-512                        |
| sha1-hex                 | Coincide con SHA-1 (debajo de MD5 y SHA-1 siempre sale el aviso de que no son seguros) |
| md5-hex                  | Coincide con MD5                             |
| sha256-with-spaces       | Coincide con SHA-256 (los espacios se ignoran) |
| sha256-wrong-last-char   | No coincide (solo cambia el último carácter) |
| sha256-of-another-file   | No coincide (es el hash de `1-hola.txt`)     |

### sri/

`library.js` es un script pequeño. En su SHA-384, la fila **SRI** debe mostrar
lo mismo que `integrity.txt`:
`sha384-fPVnrT2WBn76lx3d1xhCqzIF/n2s0JHmG+LAOCuSAFDhdek6TSOWwdvvJTe8j2ut`.
Es lo que iría en `<script src="…/library.js" integrity="sha384-…" crossorigin="anonymous">`.

## curl-to-fetch/

Para **cURL → fetch** (`/es/curl-a-fetch`). Abre o pega cada fichero y cambia la
salida entre **fetch**, **axios** y **Angular HttpClient**.

| Fichero                       | Qué prueba                                                       | Resultado esperado                                                                                           |
| ----------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| 01-devtools-get.sh            | «Copy as cURL (bash)» de Chrome: muchas cabeceras, `-b`, `--compressed` | `GET` con todas las cabeceras; la cookie de `-b` pasa a la cabecera `Cookie`; `--compressed` no genera nada |
| 02-post-json.sh               | `--data-raw` con JSON                                            | `POST` (sin `-X`, por llevar cuerpo); `body: JSON.stringify({...})` formateado; `response.json()`           |
| 03-json-flag.sh               | `--json` (curl 7.82+), con la URL al final                       | `POST` con `Content-Type` y `Accept: application/json` añadidos                                              |
| 04-form-urlencoded.sh         | Varios `-d` (token OAuth)                                        | Cuerpo `grant_type=…&client_id=…` y `Content-Type: application/x-www-form-urlencoded`                        |
| 05-data-urlencode.sh          | `--data-urlencode` con tildes, `&` y `%`                         | `text=Caf%C3%A9%20%26%20t%C3%A9%2C%20100%25%20bueno&author=Ana%20P%C3%A9rez`                                  |
| 06-get-with-data.sh           | `-G` con `-d`                                                    | Sigue siendo `GET`: los datos van a la query, tras el `lang=es` que ya tenía                                 |
| 07-multipart.sh               | `-F` con un fichero (`@…`)                                       | `new FormData()`; el fichero se toma de `fileInput.files[0]`; **sin** `Content-Type` (lo pone el navegador)  |
| 08-basic-auth.sh              | `-u` con `:` en la contraseña                                    | Usuario `admin`, contraseña `p4ss:word`. fetch: `"Basic " + btoa(…)`; axios: `auth: {…}`                      |
| 09-put.sh                     | `-X PUT` con `-d` JSON                                           | `PUT` con cuerpo JSON                                                                                        |
| 10-patch-equals-flags.sh      | Formas largas con `=`: `--request=`, `--url=`, `--header=`       | `PATCH` a `/v1/users/42` con `{ "active": false }`                                                           |
| 11-delete-compact-flags.sh    | Formas pegadas: `-XDELETE`, `-H'…'`                              | `DELETE` con la cabecera `Authorization`                                                                     |
| 12-head.sh                    | `-I`                                                             | `HEAD`                                                                                                       |
| 13-custom-method.sh           | Método no estándar (`PURGE`)                                     | fetch con `method: "PURGE"`; Angular usa `http.request("PURGE", …)` porque no hay `http.purge`               |
| 14-ansi-c-quoting.sh          | `$'…'`, como lo copia Chrome si el cuerpo tiene `'` o saltos     | Título `It's done` y cuerpo `line 1\nline 2` en el JSON                                                       |
| 15-double-quotes.sh           | Comillas dobles con `\"`, `\$` y `\`                            | `"text": "Price: $20, path C:\temp"`                                                                        |
| 16-devtools-cmd.txt           | «Copy as cURL (cmd)» de Chrome en Windows (`^"`, `^{`, `^\^"`, `^` al final) | Los `^` desaparecen: mismo resultado que con bash, cuerpo `{ "productId": 42, "quantity": 2 }` |
| 17-ignored-flags.sh           | `-sSL -v`, `--max-time`, `--retry`, `-o`, `-w`, `--cacert`, `-k` | Se ignoran todas; solo queda el `GET`. Aviso de `-k`: el navegador siempre verifica TLS                      |
| 18-no-scheme-ua-referer.sh    | URL sin esquema, `-A` y `-e`                                     | `http://localhost:3000/api/health` con `User-Agent` y `Referer`                                              |

### errors/

| Fichero            | Mensaje esperado                                                             |
| ------------------ | ---------------------------------------------------------------------------- |
| not-curl.sh        | El comando debe empezar por curl. (es un `wget`)                             |
| no-url.sh          | No hay ninguna URL en el comando.                                            |
| unclosed-quote.sh  | Hay unas comillas sin cerrar: comprueba que copiaste el comando completo.    |

En fetch, `User-Agent`, `Cookie`, `Origin`, `Referer` y las `sec-fetch-*` son
cabeceras que el navegador no deja poner (o ignora): el código se genera con ellas,
pero solo tendrán efecto si lo ejecutas en Node.

## url-params/

Para **Parámetros URL** (`/es/parametros-url`). Cada fichero tiene una sola URL:
ábrelo o pega su contenido.

### query/

| Fichero               | Resultado esperado                                                                                          |
| --------------------- | ----------------------------------------------------------------------------------------------------------- |
| 01-utm-campaign.txt   | `utm_campaign` = `black friday 2026` (el `+` es espacio) y `utm_content` = `botón rojo` (`%20` y tilde)      |
| 02-repeated-keys.txt  | `color` tres veces (la 2.ª y 3.ª marcadas #2 y #3) y `talla[]` dos veces                                     |
| 03-json-value.txt     | `filter` con etiqueta **JSON** y el JSON formateado debajo                                                   |
| 04-base64-state.txt   | `state` con etiqueta **BASE64** y `{"returnTo":"/checkout","cart":42}` debajo; `code` = `4/0AfJohXn`         |
| 05-jwt-token.txt      | `token` con etiqueta **JWT**                                                                                |
| 06-edge-values.txt    | `vacio` y `sinvalor` vacíos · `q` = `café & té` (el `&` codificado no corta) · `emoji` = 🚀 · `plus` = `C++` · `email` = `juan test@gmail.com`: el `+` sin codificar se lee como espacio |

### nested/

| Fichero                    | Resultado esperado                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------ |
| 01-oauth-redirect-uri.txt  | `scope` = `openid profile email` · `redirect_uri` con etiqueta **URL**; al desplegarla, `next` = `/panel` y `lang` = `es` |
| 02-three-levels.txt        | `continue` → dentro `redirect_uri` → dentro `step` = `2`: tres niveles desplegables                    |

### fragment/

| Fichero               | Resultado esperado                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| 01-implicit-oauth.txt | Sección **Fragmento (#)** con `access_token` (**JWT**), `token_type`, `expires_in` y `scope`; la query está vacía |
| 02-anchor.txt         | `#requisitos` en la fila **#** de arriba, sin tabla (no son parámetros)                          |
| 03-spa-route.txt      | `#/users/42/settings` en la fila **#**: es una ruta de SPA, no se desglosa                        |

### path/ (segmentos de la ruta)

| Fichero                    | Etiquetas esperadas                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------ |
| 01-numeric-id.txt          | `search` · `12323232` **Número**                                                     |
| 02-rest-uuid-and-id.txt    | `v1` · `users` · **UUID v4** · `orders` · `1042` **Número**                          |
| 03-uuid-v7-and-ulid.txt    | **UUID v7** · **ULID**                                                               |
| 04-objectid-vs-ulid.txt    | **ObjectId** (24 hex) · **ULID** (26 Base32)                                         |
| 05-date-and-slug.txt       | **Fecha** · el slug sin etiqueta. Edita un segmento: la `/` final se mantiene        |
| 06-hex-hash.txt            | **HEX 256 bits** · `app.js` sin etiqueta                                             |
| 07-jwt.txt                 | **JWT**                                                                              |
| 08-base64.txt              | **BASE64** con el texto decodificado debajo                                          |
| 09-encoded-segments.txt    | `@ana pérez` y `café-con-leche` decodificados, sin etiqueta. Cambia `@ana pérez` por `@luis`: la `@` no se codifica |
| 10-stray-percent.txt       | `100%` tal cual, sin error                                                           |
| 11-words-not-marked.txt    | Ninguna etiqueta: `UserProfileSettings` no es Base64 y `deadbeef` es un hex demasiado corto |

### mixed/

| Fichero                 | Resultado esperado                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| 01-path-and-query.txt   | `1042` **Número** en la ruta; `q` = `café con leche` y `tag` dos veces en la query             |
| 02-dates-and-json.txt   | Dos **Fecha** en la ruta; `filter` **JSON** en la query                                       |
| 03-everything.txt       | El ejemplo de la herramienta: ruta, query con JSON y `redirect_uri`, y fragmento con un JWT   |
| 04-no-scheme.txt        | Sin `https://`: la herramienta lo añade (Protocolo `https`)                                   |

Prueba de edición con `mixed/01-path-and-query.txt`: cambia el **Segmento 2** a `77` y `q`
a `té`. La URL reconstruida debe ser
`https://shop.example.com/stores/77/search?q=t%C3%A9&tag=coffee&tag=organic&page=2`.

### errors/

| Fichero            | Resultado esperado              |
| ------------------ | ------------------------------- |
| not-a-url.txt      | No parece una URL válida.       |
| space-in-host.txt  | No parece una URL válida.       |

## meta-tags/

Para **Meta Tags** (`/es/generador-meta-tags`). Datos reales de tres webs, en inglés y en español,
copiados de su `<head>` el 4 de diciembre de 2026. Cada carpeta `<web>/<idioma>/` tiene:

- `fields.json`: el valor de cada campo de la herramienta (Título, Descripción, URL, Imagen,
  Nombre del sitio, Tipo, Twitter y Locale). Cópialos uno a uno en el formulario.
- `head.html`: las etiquetas tal como las publica la web, para compararlas con las que genera
  la herramienta.

| Web                | Idioma | Título | Descripción | Qué debe mostrar la herramienta                               |
| ------------------ | ------ | -----: | ----------: | ------------------------------------------------------------- |
| jmmg.dev           | en     |     48 |         149 | Todo correcto; imagen OG generada (`/opengraph-image/card`)   |
| jmmg.dev           | es     |     49 |         143 | Todo correcto                                                 |
| playrxjs.com       | en     |     61 |         141 | **Título largo** (61 de 60): Google lo corta con «…»          |
| playrxjs.com       | es     |     54 |         160 | Descripción justo en el límite (160 de 160), aún correcta     |
| css-layout-lab.com | en     |     51 |         143 | Todo correcto                                                 |
| css-layout-lab.com | es     |     54 |         145 | Todo correcto                                                 |

Ninguna de las tres tiene `twitter:site`, así que el campo Twitter queda vacío.

Diferencias entre `head.html` y lo que genera la herramienta:

- Las webs publican `og:image:alt`, `og:locale:alternate`, `hreflang` y `theme-color`, que la
  herramienta no genera.
- La herramienta siempre escribe `og:image:width` 1200 y `og:image:height` 630; las tres webs
  usan ese tamaño, así que coincide.

## sql-formatter/

Para **Formatear SQL** (`/es/formatear-sql`). Ábrelos o pégalos con las opciones por defecto
(modo **Formatear**, dialecto **PostgreSQL**, palabras clave en **MAYÚSCULAS**, sangría **2**)
salvo los de `dialects/`, que necesitan su dialecto. Los resultados se han comprobado con la
misma librería que usa la herramienta (`sql-formatter`).

### Consultas (dialecto PostgreSQL)

| Fichero                           | Qué prueba                                                         | Resultado esperado                                                                 |
| --------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| 01-one-line-select.sql            | `SELECT` en una línea, en minúsculas                               | 13 líneas: una cláusula por línea, palabras clave en mayúsculas                    |
| 02-joins-and-aggregates.sql       | `JOIN`, `GROUP BY`, `HAVING`, `SUM`, `COUNT`                       | 16 líneas; cada `JOIN` en su línea con su `ON`                                     |
| 03-subqueries.sql                 | Subconsulta en el `SELECT`, `IN (SELECT …)` y `EXISTS`             | 31 líneas; cada subconsulta sangrada dentro de sus paréntesis                      |
| 04-cte-and-window.sql             | Dos CTE (`WITH … AS`) y `RANK() OVER (PARTITION BY …)`             | 35 líneas; cada CTE en su bloque                                                   |
| 05-insert-update-delete.sql       | Tres sentencias seguidas                                           | 18 líneas, con una línea en blanco entre sentencias                                |
| 06-create-table.sql               | `CREATE TABLE` con restricciones, `CREATE INDEX` y `ALTER TABLE`   | 16 líneas; una columna por línea                                                   |
| 07-case-and-strings.sql           | `CASE`, comilla escapada `''` y un `--` dentro de un texto         | 11 líneas; el texto `'It''s -- not a comment'` queda intacto                       |
| 08-comments.sql                   | Comentarios `--` y `/* */`                                         | 13 líneas; los comentarios se conservan                                            |
| 09-already-formatted-lowercase.sql | Ya formateado, con identificadores en mayúscula inicial           | 7 líneas, igual que la entrada: los identificadores (`Id`, `Users`) no se tocan    |

Prueba de **Minificar** (modo Minificar):

- `07-case-and-strings.sql`: una sola línea; el `--` dentro del texto no se toma por comentario.
- `08-comments.sql`: una sola línea, sin ningún comentario.

Prueba de opciones con `01-one-line-select.sql`: **minúsculas** deja `select`, `from`…;
**conservar** respeta lo que escribiste; sangría **4** usa 4 espacios.

### dialects/

Cada fichero usa sintaxis propia de un dialecto. Con su dialecto se formatea bien; con
PostgreSQL, algunos dan error:

| Fichero          | Dialecto      | Sintaxis propia                                             | Con su dialecto | Con PostgreSQL                         |
| ---------------- | ------------- | ----------------------------------------------------------- | --------------- | -------------------------------------- |
| postgresql.sql   | PostgreSQL    | `->>`, `::text`, `@>`, `$1`, `ON CONFLICT`, `RETURNING`     | 23 líneas       | (es su dialecto)                       |
| mysql.sql        | MySQL         | Comillas invertidas, `GROUP_CONCAT … SEPARATOR`, `LIMIT 10, 20`, `ON DUPLICATE KEY` | 24 líneas | Error en la línea 1, columna 8 |
| sqlserver.sql    | SQL Server    | `TOP`, `[corchetes]`, `WITH (NOLOCK)`, `DATEADD`            | 13 líneas       | Error en la línea 1, columna 19        |
| sqlite.sql       | SQLite        | `AUTOINCREMENT`, `INSERT OR REPLACE`, `COLLATE NOCASE`      | 21 líneas       | Se formatea                            |
| oracle-plsql.sql | Oracle PL/SQL | `NVL`, `ROWNUM`, `:dept_id`, bloque `BEGIN … END`           | 23 líneas       | Se formatea                            |
| bigquery.sql     | BigQuery      | Tabla `` `proyecto.dataset.tabla*` ``, `UNNEST`, `QUALIFY`  | 19 líneas       | Error en la línea 1, columna 67        |
| snowflake.sql    | Snowflake     | `raw:campo::string`, `LATERAL FLATTEN`, `QUALIFY`           | 16 líneas       | Se formatea                            |

### errors/

| Fichero                     | Resultado esperado                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------- |
| unclosed-string.sql         | Error de sintaxis en la línea 1: el texto `'Ada;` no se cierra                        |
| backticks-in-postgresql.sql | Error en la línea 1, columna 8 (con MySQL, MariaDB o BigQuery se formatea bien)       |
| not-sql.txt                 | Error en la línea 1, columna 32 (el `{` del JSON)                                     |
| unclosed-comment.sql        | Lín 1, Col 11 · «Comentario sin cerrar: a este /* le falta su */.», con el `/*` marcado en el editor; en los dos modos |

## text-diff/

Para **Comparar textos** (`/es/comparar-textos`): abre o pega `original.*` en el editor
de arriba y `modified.*` en el de abajo, con los interruptores apagados salvo que se
indique. El resumen cuenta líneas añadidas, eliminadas y modificadas (una línea que
cambia por otra), y a la derecha dice cuántos cambios hay: cada bloque de líneas
seguidas que cambian es uno, y las flechas o las marcas junto al scroll saltan entre
ellos. Los resultados se han comprobado con la misma librería que usa la herramienta
(`diff`).

| Carpeta        | Qué prueba                                                                | Resultado esperado                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1-prose        | Texto con palabras cambiadas, una línea quitada y otra nueva              | 1 añadida, 1 eliminada, 3 modificadas · 3 cambios. Dentro de las modificadas se resaltan en naranja las palabras (`18` → `20`, `cinco` → `dos`…)       |
| 2-code         | Refactor de JavaScript: constante nueva, `if` → `??=`, `async`/`await`    | 1 añadida, 6 eliminadas, 5 modificadas · 6 cambios; la función `unused` del final sale entera como eliminada                                            |
| 3-whitespace   | Solo cambian espacios: tabuladores, espacios repetidos y al final         | 0 añadidas, 0 eliminadas, 8 modificadas · 1 cambio. Con **Ignorar espacios**: «Los dos textos son idénticos.»                                         |
| 4-case         | SQL con las palabras clave en otra caja y un cambio real                  | 1 añadida, 0 eliminadas, 4 modificadas. Con **Ignorar mayúsculas**: 1 añadida, 0 eliminadas, 1 modificada (falta el `;` y aparece `limit 50;`)         |
| 5-only-changes | 120 líneas con solo dos cambios (líneas 10 y 100)                         | 0 añadidas, 0 eliminadas, 2 modificadas · 2 cambios. Con **Solo cambios**: 3 líneas alrededor de cada uno y los avisos «6 líneas sin cambios», «83…» y «17…» |
| 6-unicode      | Tildes, `€`, emojis, japonés, árabe (derecha a izquierda), cirílico y `²` | 0 añadidas, 0 eliminadas, 6 modificadas · 2 cambios (la línea en árabe no cambia). Las palabras resaltadas deben verse enteras, sin caracteres rotos   |
| 7-empty        | Original vacío                                                            | 3 añadidas, 0 eliminadas, 0 modificadas · 1 cambio                                                                                                      |
| 8-large        | CSV de 5.000 líneas con 4 cambios repartidos                              | 1 añadida, 1 eliminada, 2 modificadas · 4 cambios, en las líneas 251, 1801, 3201 y 4501; «Cambio siguiente» salta a cada una sin bloquear la página    |
| 9-identical    | El mismo texto; al modificado le falta el salto de línea final            | «Los dos textos son idénticos.»                                                                                                                         |

Prueba también la vista **En línea** (las líneas eliminadas y añadidas una debajo de otra)
y **Copiar** en el panel de diferencias, que copia un parche unificado (`--- original`,
`+++ modified`, bloques `@@`).

## mermaid/

Para **Editor Mermaid** (`/es/editor-mermaid`): arrastra el fichero al editor o pega su
contenido. Míralos en claro y en oscuro: ningún texto debe perderse contra su fondo. Los
resultados se han comprobado solo con el parser de Mermaid; el aspecto hay que mirarlo.

| Fichero                   | Qué prueba                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 01-flowchart.mmd          | Formas, subgráficos, tipos de línea y colores propios (las cajas rojas los definen en el código)            |
| 02-flowchart-large.mmd    | Diagrama muy ancho: zoom, arrastrar con la mano y seleccionar texto con el puntero normal                   |
| 03-sequence.mmd           | Números, actor, activaciones, `loop`, `alt`, `par`, `opt`, zona con fondo y notas a los lados               |
| 04-class.mmd              | Interfaces, clases abstractas, enumerados, todas las relaciones y una nota                                  |
| 05-state.mmd              | Estado con subestados, decisión, bifurcación, unión y nota                                                  |
| 06-er.mmd                 | 8 tablas con claves, comentarios, una relación consigo misma y otra discontinua                             |
| 07-gantt.mmd              | Tareas hechas, activas, normales y críticas, un hito y fines de semana excluidos; eje como `09-11-2026`     |
| 08-gantt-date-format.mmd  | Fechas escritas como `DD-MM-YYYY` (`dateFormat`) y eje como día/mes (`axisFormat`)                          |
| 09-pie.mmd                | 12 porciones: desde la séptima se repiten los colores en un tono más suave                                  |
| 10-mindmap.mmd            | 6 ramas con todas las formas de caja y hasta 3 niveles                                                      |
| 11-text-and-accents.mmd   | Tildes, ñ, japonés, griego, emojis, comillas, saltos de línea y un texto muy largo                          |
| other-types/*.mmd         | Ramas de Git, línea de tiempo, recorrido de usuario, cuadrantes, y barras y líneas                           |

### errors/

Al abrirlos con otro diagrama ya dibujado, debe salir el error sin perder el último
diagrama bueno. Los mensajes son de Mermaid y salen en inglés.

| Fichero              | Qué tiene                          | Mensaje esperado                     |
| -------------------- | ---------------------------------- | ------------------------------------ |
| unclosed-shape.mmd   | `B{Valid?` sin cerrar              | Parse error on line 3                |
| incomplete-arrow.mmd | Flecha sin destino al final        | Parse error on line 5                |
| unclosed-loop.mmd    | `loop` sin `end`                   | Parse error on line 6                |
| unknown-type.mmd     | `flowchar` en vez de `flowchart`   | No diagram type detected…            |
| pie-not-a-number.mmd | `ten` en lugar de un número        | Lexer error on line 3, column 11     |

## regex-tester/

Para **Probar regex** (`/es/probar-regex`). Cada carpeta trae dos ficheros: copia la línea
de `pattern.txt` en el campo **Patrón** (si va entre barras, como `/…/gi`, la herramienta
separa sola los flags) y arrastra `tests.txt` al editor. Si el patrón no va entre barras,
vacía antes el campo **Flags**, porque conserva los del ejemplo anterior. Los resultados se
han calculado con la misma función que usa la herramienta.

### Modo «Cada línea»

| Carpeta                | Qué prueba                                                        | Resultado esperado                                                                                   |
| ---------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 01-email               | Correos válidos y mal escritos                                    | 3 de 9 coinciden (las tres primeras)                                                                 |
| 02-date-named-groups   | Grupos con nombre: `year`, `month`, `day`                         | 3 de 8. `2026-02-31` coincide: la regex mira el formato, no si el día existe                         |
| 03-phone               | Teléfonos españoles con prefijo y separadores opcionales          | 5 de 9 (las cinco primeras)                                                                          |
| 04-password-lookahead  | Varias condiciones a la vez con `(?=…)`                           | 3 de 8 (las tres primeras)                                                                           |
| 05-prices-lookbehind   | `(?<=…)` y `(?=…)`: importes sin incluir el símbolo               | 3 de 5, con 2 importes en cada una; `Room 101` no                                                    |
| 06-access-log          | Registro de un servidor con 6 grupos con nombre                   | 3 de 5; la petición vacía `"-"` y la línea de error no                                               |
| 07-hex-colors          | Colores de 3, 4, 6 y 8 cifras, sin distinguir mayúsculas          | 3 de 5, con 6 colores; `#abcde` (5 cifras) y `#ggg` no                                               |
| 08-repeated-words      | Referencia a un grupo anterior (`\1`)                             | 3 de 5: `is is`, `The the`, `the the` y `bye bye`                                                    |
| 09-greedy-vs-lazy      | Cuantificador perezoso `.*?`                                      | 3 de 5, con 5 textos entre comillas. Cambia `.*?` por `.*`: la primera línea da un solo resultado, `"one" and "two"` |
| 12-unicode             | Palabras con mayúscula en cualquier alfabeto (`\p{Lu}`, flag `u`) | 3 de 5, con 8 palabras                                                                               |
| 13-emoji               | `\p{Extended_Pictographic}`                                       | 3 de 4. `©` también cuenta como pictograma; las cifras, `#` y `*` no                                 |
| 14-unicode-sets        | Resta de conjuntos (`--`, flag `v`): letras que no son `a-z`      | 2 de 3: `é`, `ñ`, `ß` y `Αθήνα`. Sin el apartado «Explicación», que no admite esta sintaxis          |
| 15-no-global           | Sin el flag `g`                                                   | 2 de 3, con una sola coincidencia por línea (`1` y `42`). Con `g`: 5 números                         |
| 16-sticky              | Flag `y`: cada coincidencia empieza donde acaba la anterior       | 2 de 3: `12-`, `34-`, `56` en la primera; `12`, `34` en la última, que se para en la `x`            |

### Modo «Texto completo»

| Carpeta              | Qué prueba                                             | Resultado esperado                                                                           |
| -------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| 10-html-tags         | Etiquetas que ocupan varias líneas (`s`) y `\k<tag>`   | 4 coincidencias: `h1`, el primer `p`, `my-card` y `a`; `<br>` y el `<p>` sin cerrar no       |
| 11-markdown-headings | `^` y `$` en cada línea (`m`)                          | 4 títulos; no valen siete `#`, `#No space` ni el `#` en mitad de una frase                   |

### errors/

| Carpeta                  | Qué tiene                        | Mensaje esperado                                                        |
| ------------------------ | -------------------------------- | ----------------------------------------------------------------------- |
| unclosed-group           | Falta un `)`                     | Invalid regular expression… Unterminated group                          |
| nothing-to-repeat        | Empieza por `*`                  | Invalid regular expression… Nothing to repeat                           |
| reversed-range           | `[z-a]`                          | Invalid regular expression… Range out of order in character class       |
| incompatible-flags       | `u` y `v` a la vez               | Invalid flags supplied to RegExp constructor 'uv'                       |
| catastrophic-backtracking | `(a+)+` con 40 letras `a` y un `!` | «La regex tardaba demasiado y se ha detenido…», sin bloquear la página |

Los mensajes en inglés son los de Chrome; en otros navegadores cambian.

## docker-compose/

Para **docker run → Compose** (`/es/docker-run-a-compose`): arrastra el fichero al editor o
pega su contenido. Para los `.yml`, pulsa antes **Intercambiar**. Los resultados se han
calculado con las mismas funciones que usa la herramienta; no se han ejecutado con Docker.

Con cualquiera de ellos, pulsa **Intercambiar** sobre el resultado: debe convertirse de vuelta
sin errores. Se pierde lo que salía en los avisos (`depends_on`…) y, si hay varios servicios,
aparece la red `app-network`, que en Compose es implícita.

### run-to-compose/

| Fichero                     | Qué prueba                                                    | Resultado esperado                                                                                  |
| --------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 01-basic.sh                 | Puerto, volumen de solo lectura y reinicio                    | Un servicio `web`, con `"8080:80"` entre comillas                                                   |
| 02-database-healthcheck.sh  | Continuaciones con `\`, variables con espacios y healthcheck  | `pgdata` declarado en `volumes`; `./init.sql` no, porque es una ruta                                |
| 03-several-services.sh      | Comentario, líneas en blanco, `&&`, red común y alias         | 4 servicios (`cache`, `api`, `web`, `nginx`) y la red `shop` con `external: true`                   |
| 04-compact-flags.sh         | `sudo`, `docker container run`, `-dit`, `-p8081:80`, `-eA=b`  | Dos puertos, `stdin_open`, `tty` y `restart: on-failure:3`                                          |
| 05-mounts.sh                | `--mount` (bind, volume, tmpfs), `--tmpfs` y `-v`             | Solo `uploads` y `logs` se declaran en `volumes`                                                    |
| 06-limits-and-security.sh   | Memoria, CPU, ulimits, sysctls, capabilities y logging        | `nofile` con `soft` y `hard`; `nproc: 256`; `stop_grace_period: 30s`                                |
| 07-gpu.sh                   | `--gpus all` y `--gpus 2`                                     | `deploy.resources.reservations.devices` con `count: all` y `count: 2`                               |
| 08-network-and-hosts.sh     | Red del host, DNS, hosts, UDP y rango de puertos              | `network_mode: host` en `proxy` y ninguna red declarada                                             |
| 09-yaml-quoting.sh          | Valores que YAML interpretaría con otro tipo                  | Entre comillas: `"22:22"`, `"true"`, `"yes"`, `"NO"`, `"1.10"`, `"08001"` y `""`                    |
| 10-entrypoint-and-command.sh| `--entrypoint` y comando con espacios y `;` dentro            | `backup` con el comando en lista; `one-word` con `command: redis-server`                            |
| 11-environment-from-host.sh | Dos `--env-file` y una variable sin valor (`API_TOKEN`)       | `environment` pasa a ser una lista, con `API_TOKEN` sin valor                                       |
| 12-ignored-flags.sh         | Flags que la herramienta no convierte                         | Aviso con `--cidfile --sig-proxy`; `--rm` y `-P` no se avisan                                       |
| 13-same-image-twice.sh      | Contenedores sin nombre, registro con puerto y digest         | `redis`, `redis-2` y `redis-3`                                                                      |
| 14-powershell.txt           | Continuaciones de PowerShell (`` ` ``)                        | Un servicio `mssql`, con `ACCEPT_EULA: "Y"`                                                         |
| 15-windows-cmd.txt          | Continuaciones de cmd (`^`)                                   | Un servicio `adminer`                                                                               |
| 16-operators-in-quotes.sh   | `&&` dentro de las comillas                                   | Un servicio, con `npm run migrate && npm start` en un solo argumento                                |
| 17-semicolons.sh            | Dos comandos separados por `;`                                | Dos servicios, `one` y `two`                                                                        |
| 18-short-flag-equals.sh     | `-p=8082:80` y `-w=/app`                                      | `"8082:80"` y `/app`, sin el `=`                                                                    |
| 19-literal-dollar.sh        | `$` literal (`'…'`, `\$`) y variable (`"$HOME"`)              | `pa$$word`, `$$5` y `$$POSTGRES_USER`; `$HOME/app` queda igual, porque Compose también la sustituye |
| 20-cgroup-and-blkio.sh      | `--cgroup-parent`, `--blkio-weight`, `--oom-kill-disable`, `--userns` | `cgroup_parent`, `blkio_config.weight`, `oom_kill_disable` y `userns_mode`, sin avisos      |
| 21-flags-set-to-false.sh    | Flags con `=false` y `=true`                                  | Solo `stdin_open: true` y `privileged: true`                                                        |
| 22-current-directory.sh     | `$(pwd)` y `` `pwd` `` en los volúmenes                       | `${PWD}` en los cuatro volúmenes; `$$(pwd)` en `LITERAL`, que va entre comillas simples             |
| 23-more-limits.sh           | `--pids-limit`, `--memory-swap`, `--cpuset-cpus`, `--group-add`… | Todos convertidos, sin avisos                                                                    |

### compose-to-run/

| Fichero                      | Qué prueba                                             | Resultado esperado                                                                                        |
| ---------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| 01-basic.yml                 | Un servicio                                            | Un `docker run`, sin crear ninguna red                                                                    |
| 02-full-stack.yml            | `depends_on`, `build` y healthcheck                    | `docker build`, la red `app-network` y los servicios en el orden `db`, `api`, `web`. Aviso: `depends_on`  |
| 03-networks.yml              | Red externa, red con otro nombre, alias y red del host | Solo crea `shop-private` (`public` es externa); al final, `docker network connect shop-private proxy`     |
| 04-long-syntax.yml           | Sintaxis larga de puertos, volúmenes y `env_file`      | `-p 127.0.0.1:8080:80`, `-p 53:53/udp` y dos `--mount`                                                    |
| 05-variables.yml             | `${VAR}` y `${VAR:-valor}`                             | Entre comillas dobles, para que las sustituya la shell                                                    |
| 06-deploy-and-limits.yml     | Límites, GPU, ulimits y duración `1m30s`               | `--stop-timeout 90`, `--memory 2G`, `--cpus 1.5`, `--gpus all`. Aviso: `deploy.replicas`                  |
| 07-entrypoint-and-command.yml| Entrypoint en lista, comando en texto y sin healthcheck| `--entrypoint /bin/sh` con `-c` después de la imagen; `--no-healthcheck`                                  |
| 08-ignored-keys.yml          | Claves que la herramienta no convierte                 | Aviso: `profiles, secrets, configs, develop`                                                              |
| 09-escaped-dollar.yml        | `$$`, que en Compose es un `$` literal                 | `'PRICE=$5'`, `"MIXED=\$5 for ${CUSTOMER}"` y `sh -c 'echo $PRICE'`                                      |
| 10-merge-keys.yml            | Herencia con `<<: *common`                             | Los dos con `--restart unless-stopped` y `TZ`; `LOG_LEVEL` es `info` en `one` y `debug` en `two`          |
| 11-dockerfile-path.yml       | `dockerfile` dentro de otro contexto                   | `docker build -t api -f ./api/Dockerfile.prod ./api`                                                      |
| 12-cgroup-and-blkio.yml      | Las mismas opciones que 20-cgroup-and-blkio.sh         | Los cuatro flags. Aviso: `blkio_config.device_read_bps`                                                   |
| 13-more-limits.yml           | `pids` en `deploy`, swap, CPU concretas y grupos       | `--pids-limit 200`, `--memory-swap 1g`, `--cpuset-cpus 0,1`, dos `--group-add` y `-v "${PWD}/data:/data"` |

### errors/

| Fichero                 | Qué tiene                                | Mensaje esperado                                         |
| ----------------------- | ---------------------------------------- | -------------------------------------------------------- |
| not-docker-run.sh       | `docker build`                           | No es un comando docker run. (línea 1)                   |
| second-command-wrong.sh | El segundo comando es `docker ps`        | No es un comando docker run. (línea 3)                   |
| no-image.sh             | Falta la imagen                          | El comando no tiene imagen. (línea 1)                    |
| unclosed-quote.sh       | `"hello` sin cerrar                      | Hay unas comillas sin cerrar. (línea 1, donde empieza)   |
| bad-indentation.yml     | `ports` con un espacio menos             | El YAML no es válido. (línea 4)                          |
| no-services.yml         | Formato antiguo, sin `services`          | Falta la sección services con al menos un servicio.      |
| empty-services.yml      | `services` vacío                         | Falta la sección services con al menos un servicio.      |
