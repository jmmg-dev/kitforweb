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
