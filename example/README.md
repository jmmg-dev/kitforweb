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
