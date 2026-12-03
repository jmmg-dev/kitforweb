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
