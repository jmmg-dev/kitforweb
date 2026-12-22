# Cómo funciona el servidor MCP de kitforweb

Esta guía explica el servidor MCP de kitforweb siguiendo su código: qué recibe, cómo elige y ejecuta cada herramienta y qué devuelve al asistente. El resto de la aplicación (rutas, páginas, componentes) está en [la guía de la aplicación](app-flow.es.md). Para instalar y arrancar el proyecto, mira el [README](../README.md).

[English version](mcp.en.md)

## Índice

1. [Lo mínimo de MCP](#lo-mínimo-de-mcp)
2. [Mapa](#mapa)
3. [El endpoint](#el-endpoint)
4. [Recorrido de una petición](#recorrido-de-una-petición)
5. [Herramientas](#herramientas)
6. [Prompts, recursos e instrucciones](#prompts-recursos-e-instrucciones)
7. [Lo que comparte con la web](#lo-que-comparte-con-la-web)
8. [Errores y límites](#errores-y-límites)
9. [Probarlo](#probarlo)
10. [Paso a paso: añadir un parámetro a una herramienta](#paso-a-paso-añadir-un-parámetro-a-una-herramienta)
11. [Qué tocar para cada cambio](#qué-tocar-para-cada-cambio)
12. [Librerías](#librerías)
13. [Glosario](#glosario)

## Lo mínimo de MCP

**MCP (Model Context Protocol)** es un protocolo para que un asistente de IA (Claude, Cursor, VS Code con Copilot…) use programas externos. El asistente es el **cliente**; kitforweb es el **servidor**.

Los mensajes son **JSON-RPC 2.0**: un objeto JSON con `method` (qué se pide), `params` (los datos) e `id` (para emparejar la respuesta). Los métodos que usa este servidor:

| Método       | Para qué                                                                                    |
| ------------ | ------------------------------------------------------------------------------------------- |
| `initialize` | El cliente se presenta; el servidor responde con su nombre, sus iconos y sus instrucciones. |
| `tools/list` | El cliente pide la lista de herramientas, con su descripción y su esquema de parámetros.    |
| `tools/call` | El cliente ejecuta una herramienta con unos argumentos y recibe el resultado.               |

Un servidor MCP puede ofrecer cuatro cosas. Este solo usa dos:

- **Herramientas** (_tools_): funciones que el modelo decide llamar. Cada una tiene un nombre, una descripción que el modelo lee para elegirla y un **esquema** que dice qué parámetros acepta. Aquí hay una por cada herramienta publicada en la web.
- **Instrucciones** (_instructions_): un texto que el cliente pasa al modelo al conectarse, con las reglas para usar el servidor.
- **Prompts** y **recursos**: no se usan (ver [Prompts, recursos e instrucciones](#prompts-recursos-e-instrucciones)).

El **transporte** es cómo viajan los mensajes. Aquí es **Streamable HTTP**: cada mensaje es un `POST` a `https://kitforweb.com/mcp` y la respuesta llega en el cuerpo. El servidor es **sin estado** (_stateless_): no recuerda nada entre peticiones.

## Mapa

```
src/
├── app/
│   ├── mcp/route.ts             el endpoint /mcp: recibe el POST y devuelve la respuesta
│   └── [locale]/mcp/page.tsx    la página /es/mcp que explica cómo instalar el servidor
└── mcp/
    ├── server.ts                crea el servidor, registra las herramientas y redacta cada respuesta
    ├── define.ts                el contrato de una herramienta (defineTool) y ayudas comunes
    ├── context.ts               los textos de cada respuesta en el idioma del usuario
    ├── messages.ts              los textos propios del servidor, en los cuatro idiomas
    ├── clients.ts               versión, URL del servidor y configuración para cada cliente
    └── tools/
        ├── index.ts             mcpTools: qué hace el servidor con cada id de herramienta
        ├── json.ts              JSON, JSON Schema, CSV, YAML, XML, .env
        ├── security.ts          JWT, Base64, hashes, contraseñas, UUID, claves, certificados
        ├── http.ts              URL, curl, códigos y cabeceras HTTP, User-Agent, meta tags, OpenAPI
        ├── media.ts             SVG, favicon, WebP, QR, Markdown, Mermaid
        ├── text.ts              SQL, diferencias de texto, expresiones regulares, mayúsculas y minúsculas
        ├── encoding.ts          entidades HTML, Unicode, Punycode, bases numéricas, gzip, fechas, cron
        ├── dev.ts               CIDR, chmod, semver, Docker, HTML ↔ JSX, SVG ↔ React, playground, teclado
        └── css.ts               clamp(), escalas tipográficas y de color, unidades, sombras, curvas, degradados, contraste
```

Las funciones que calculan de verdad (formatear JSON, convertir YAML…) no están aquí: están en `src/lib/utils/` y son las mismas que usa la web.

## El endpoint

[`route.ts`](../src/app/mcp/route.ts) es un **Route Handler** de Next.js: un archivo `route.ts` dentro de `app/` que responde a peticiones HTTP en lugar de pintar una página. Cada función exportada con el nombre de un método (`POST`, `GET`, `OPTIONS`) atiende ese método. Se ejecuta en el servidor, en Node.js, en cada petición.

El [`proxy`](../src/proxy.ts) deja pasar `/mcp` sin tocarlo (su `matcher` lo excluye), así que la petición llega directamente a `route.ts`.

| Petición                             | Respuesta                                                                                      | Dónde     |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- | --------- |
| `POST /mcp` con un mensaje JSON-RPC  | La respuesta JSON-RPC (`200`), con las cabeceras CORS.                                         | `POST`    |
| `POST /mcp` con más de `MAX_KB` KB   | `413` con el error JSON-RPC `-32600`, sin crear el servidor.                                   | `POST`    |
| `OPTIONS /mcp` (comprobación CORS)   | `204` vacío con las cabeceras CORS.                                                            | `OPTIONS` |
| `GET /mcp` desde un navegador        | `302` a la página del MCP en el idioma de la cookie `NEXT_LOCALE` o del navegador (`/es/mcp`). | `GET`     |
| `GET /mcp` de cualquier otro cliente | `405` con el error JSON-RPC `-32000`: este servidor solo acepta `POST`.                        | `GET`     |

- **Sin sesión**: el transporte se crea con `sessionIdGenerator: undefined`, así que no hay cabecera `Mcp-Session-Id` ni nada guardado entre peticiones.
- **Respuesta JSON**: `enableJsonResponse: true` hace que la respuesta sea un JSON normal y no un flujo de eventos (SSE).
- **CORS abierto** (`Access-Control-Allow-Origin: *`) para que puedan conectarse clientes que corren en un navegador. `Cache-Control: no-store` evita que nadie guarde las respuestas.
- **Límites**: el cuerpo no puede pasar de `MAX_KB` KB (en [`define.ts`](../src/mcp/define.ts)); `readBody` lo lee entero porque `Content-Length` puede faltar o mentir. Cada herramienta tiene `TIMEOUT_MS` para calcular (en [`server.ts`](../src/mcp/server.ts)).
- **Enlaces en desarrollo**: con `npm run dev`, el servidor recibe como origen el de la petición (`http://localhost:3000`), y los enlaces de las respuestas llevan a la web local en lugar de a la publicada.

## Recorrido de una petición

Ejemplo: el usuario pide a su asistente «valida este JSON» en español. El asistente ya se ha conectado (`initialize`), ha leído la lista de herramientas (`tools/list`) y elige `json_format`. Envía:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": { "name": "json_format", "arguments": { "json": "{\"a\":1}", "lang": "es" } }
}
```

| Fichero                                               | Función             | Qué hace                                                                                                                                         |
| ----------------------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`route.ts`](../src/app/mcp/route.ts)                 | `POST`, `readBody`  | Lee el cuerpo y rechaza los que pasan del límite. Calcula el origen de los enlaces (solo en desarrollo).                                         |
| [`server.ts`](../src/mcp/server.ts)                   | `createMcpServer`   | Crea un `McpServer` nuevo con el nombre, los iconos y las instrucciones, y registra una herramienta por cada una publicada en `tools`.           |
| [`route.ts`](../src/app/mcp/route.ts)                 | `POST`              | Conecta el servidor a un transporte Streamable HTTP sin sesión y le pasa la petición con `handleRequest`.                                        |
| SDK de MCP                                            |                     | Lee el JSON-RPC, busca la herramienta `json_format` y valida los argumentos con su esquema Zod. Si no encajan, responde con un error.            |
| [`server.ts`](../src/mcp/server.ts)                   | `registerTool`      | El manejador de la herramienta separa `lang` del resto de argumentos.                                                                            |
| [`context.ts`](../src/mcp/context.ts)                 | `createContext`     | Prepara los textos en español: los del servidor, los de la página de la herramienta y los de los errores de los analizadores.                    |
| [`server.ts`](../src/mcp/server.ts)                   | `runWithTimeout`    | Ejecuta la herramienta con un tiempo máximo.                                                                                                     |
| [`json.ts`](../src/mcp/tools/json.ts)                 | `jsonFormat`        | Analiza el JSON con `analyzeJson` y lo formatea con `formatJson`. Devuelve un `McpOutcome`: válido, el JSON en un bloque y los datos del enlace. |
| [`server.ts`](../src/mcp/server.ts)                   | `answer`, `toolUrl` | Redacta el texto: firma, «Válido.», el bloque de código y el enlace a la página con el contenido comprimido en `#data=…`.                        |
| [`tool-link.ts`](../src/lib/utils/share/tool-link.ts) | `encodeToolLink`    | Comprime los datos del enlace (deflate + base64url). Si la URL pasa de `MAX_TOOL_LINK` caracteres, el enlace abre la herramienta vacía.          |
| [`route.ts`](../src/app/mcp/route.ts)                 | `POST`              | Añade las cabeceras CORS a la respuesta del transporte, la devuelve y cierra el servidor.                                                        |

Lo que recibe el asistente (el texto, resumido):

````text
`❯▮ kitforweb · json_format`
Válido.
```json
{
  "a": 1
}
```
[Abrir en kitforweb.com](https://kitforweb.com/es/formatear-json#data=eJw…)
````

La primera línea es la **firma**: la marca del logo, el nombre del sitio y la herramienta. Es lo que muestran los clientes cuando la respuesta está plegada. Si el JSON tuviera errores, en lugar de «Válido.» vendría «No es válido.» y una línea por error con su línea y columna.

Al abrir el enlace, la página de la herramienta descomprime `#data=…` y arranca con ese contenido y esas opciones (lo cuenta la [guía de la aplicación](app-flow.es.md)).

## Herramientas

Cada herramienta del MCP es un objeto creado con `defineTool` en [`define.ts`](../src/mcp/define.ts):

- `description`: cuándo usarla y qué devuelve. El modelo la lee para elegir.
- `input`: los parámetros, como esquema Zod. Cada uno lleva su propia descripción.
- `run(args, context)`: calcula y devuelve un `McpOutcome` con `valid` (si había algo que validar), `lines` (texto), `code` (bloques de código) y `link` (el estado con el que se abrirá la página).

Reglas comunes a todas:

- El nombre en el MCP es el id de la herramienta con guiones bajos (`json-format` → `json_format`), con `mcpToolName` de [`clients.ts`](../src/mcp/clients.ts).
- Todas aceptan además `lang` (`en`, `es`, `fr`, `pt`), que añade `createMcpServer`. Define el idioma de la respuesta y de la página enlazada.
- Todas se registran como de solo lectura (`readOnlyHint`): no cambian nada fuera de la respuesta.
- Solo se ofrecen las herramientas **publicadas** en el registro ([`tools.ts`](../src/config/tools.ts)). [`index.ts`](../src/mcp/tools/index.ts) tiene una entrada por cada id, publicada o no, y el proyecto no compila si falta alguna.
- Los conversores tienen un parámetro `to` con el formato de destino; el enlace lleva `direction` para que la página se abra en ese sentido.
- **Las herramientas que manejan secretos no los reciben**: devuelven solo su página con las opciones puestas (`onPage`), y el usuario escribe el secreto en su navegador. Igual las que trabajan con imágenes, que no caben en un enlace.

Las tablas siguientes recogen cada herramienta, agrupadas por archivo. «Solo página» significa que usa `onPage`.

### JSON, YAML, CSV y XML

| Fichero                               | Función      | Herramienta   | Qué hace                                                                                                   |
| ------------------------------------- | ------------ | ------------- | ---------------------------------------------------------------------------------------------------------- |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonFormat` | `json_format` | Valida el JSON y lo formatea o minifica, con las claves ordenadas si se pide. Errores con línea y columna. |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonDiff`   | `json_diff`   | Compara dos JSON por estructura con `diffJson` y lista cada ruta añadida, quitada o cambiada.              |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonSchema` | `json_schema` | Según `action`: valida datos contra un esquema, genera un esquema o lo convierte a Zod u OpenAPI.          |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonMock`   | `json_mock`   | Genera registros de prueba con la forma de un JSON de ejemplo; la misma `seed` da los mismos datos.        |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonToTs`   | `json_to_ts`  | JSON → tipos de TypeScript con `jsonToTypes`, o TypeScript → JSON de ejemplo con `tsToJson`.               |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonCsv`    | `json_csv`    | JSON ↔ CSV; los objetos anidados pasan a columnas como `address.city`.                                     |
| [`json.ts`](../src/mcp/tools/json.ts) | `envJson`    | `env_json`    | Solo página: el `.env` tiene secretos. Abre el conversor en el sentido y con las opciones pedidas.         |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonYaml`   | `json_yaml`   | JSON ↔ YAML, validando la entrada.                                                                         |
| [`json.ts`](../src/mcp/tools/json.ts) | `xmlFormat`  | `xml_format`  | Valida el XML y lo formatea o minifica.                                                                    |
| [`json.ts`](../src/mcp/tools/json.ts) | `xmlJson`    | `xml_json`    | XML ↔ JSON, con el prefijo de los atributos configurable.                                                  |

### Seguridad

| Fichero                                       | Función             | Herramienta          | Qué hace                                                                                   |
| --------------------------------------------- | ------------------- | -------------------- | ------------------------------------------------------------------------------------------ |
| [`security.ts`](../src/mcp/tools/security.ts) | `jwtDecoder`        | `jwt_decoder`        | Solo página: el usuario pega el token allí.                                                |
| [`security.ts`](../src/mcp/tools/security.ts) | `jwtGenerator`      | `jwt_generator`      | Solo página, con el algoritmo, la caducidad y el `kid` ya puestos.                         |
| [`security.ts`](../src/mcp/tools/security.ts) | `base64`            | `base64`             | Codifica o decodifica texto en Base64. Si al decodificar sale un binario, dice su tipo.    |
| [`security.ts`](../src/mcp/tools/security.ts) | `hash`              | `hash`               | Solo página.                                                                               |
| [`security.ts`](../src/mcp/tools/security.ts) | `hmac`              | `hmac`               | Solo página, con el algoritmo y la codificación de la clave.                               |
| [`security.ts`](../src/mcp/tools/security.ts) | `bcrypt`            | `bcrypt`             | Solo página, con el coste.                                                                 |
| [`security.ts`](../src/mcp/tools/security.ts) | `passwordGenerator` | `password_generator` | Solo página: las contraseñas se generan en el navegador y nunca pasan por la conversación. |
| [`security.ts`](../src/mcp/tools/security.ts) | `uuid`              | `uuid`               | Genera UUID v4 o v7, o valida uno y dice su versión, su variante y su fecha.               |
| [`security.ts`](../src/mcp/tools/security.ts) | `keypair`           | `keypair`            | Solo página, con el tipo de clave y la curva o el tamaño.                                  |
| [`security.ts`](../src/mcp/tools/security.ts) | `x509`              | `x509`               | Solo página: el usuario pega el certificado allí.                                          |

### HTTP y web

| Fichero                               | Función         | Herramienta      | Qué hace                                                                                                 |
| ------------------------------------- | --------------- | ---------------- | -------------------------------------------------------------------------------------------------------- |
| [`http.ts`](../src/mcp/tools/http.ts) | `urlEncode`     | `url_encode`     | Decodifica, o codifica en las tres variantes habituales (`encodeURIComponent`, `encodeURI`, formulario). |
| [`http.ts`](../src/mcp/tools/http.ts) | `urlParams`     | `url_params`     | Separa una URL en protocolo, host, ruta, parámetros decodificados y fragmento.                           |
| [`http.ts`](../src/mcp/tools/http.ts) | `curlToFetch`   | `curl_to_fetch`  | curl → fetch, axios o Angular HttpClient con `parseCurl`, o JavaScript → curl con `jsToCurl`.            |
| [`http.ts`](../src/mcp/tools/http.ts) | `httpStatus`    | `http_status`    | Busca códigos HTTP por número o por nombre y explica cada uno.                                           |
| [`http.ts`](../src/mcp/tools/http.ts) | `httpHeaders`   | `http_headers`   | Analiza cabeceras de respuesta con `analyzeHeaders`: seguridad, CORS, cookies y caché, con su gravedad.  |
| [`http.ts`](../src/mcp/tools/http.ts) | `userAgent`     | `user_agent`     | Lee un User-Agent: navegador, motor, sistema, dispositivo y si es un bot.                                |
| [`http.ts`](../src/mcp/tools/http.ts) | `metaTags`      | `meta_tags`      | Genera las meta tags (Open Graph y Twitter incluidas) y avisa si el título o la descripción son largos.  |
| [`http.ts`](../src/mcp/tools/http.ts) | `openapiViewer` | `openapi_viewer` | Valida un documento OpenAPI o Swagger y lista sus operaciones y sus problemas.                           |

### Imágenes y documentos

| Fichero                                 | Función       | Herramienta    | Qué hace                                                                                                       |
| --------------------------------------- | ------------- | -------------- | -------------------------------------------------------------------------------------------------------------- |
| [`media.ts`](../src/mcp/tools/media.ts) | `svgOptimize` | `svg_optimize` | Optimiza el SVG con SVGO y dice los bytes antes y después.                                                     |
| [`media.ts`](../src/mcp/tools/media.ts) | `favicon`     | `favicon`      | Solo página: la imagen se abre allí.                                                                           |
| [`media.ts`](../src/mcp/tools/media.ts) | `webp`        | `webp`         | Solo página, con la calidad y el ancho máximo.                                                                 |
| [`media.ts`](../src/mcp/tools/media.ts) | `qr`          | `qr`           | Comprueba que el texto cabe en un QR. Para Wi-Fi o contacto abre la página rellena; nunca lleva la contraseña. |
| [`media.ts`](../src/mcp/tools/media.ts) | `markdown`    | `markdown`     | Devuelve las estadísticas y el índice de títulos; con `table_of_contents`, el documento con el índice dentro.  |
| [`media.ts`](../src/mcp/tools/media.ts) | `mermaid`     | `mermaid`      | Valida el diagrama con `parseMermaid` y dice su tipo. No lo dibuja: lo dibuja la página.                       |

### Texto, SQL y expresiones regulares

| Fichero                               | Función         | Herramienta      | Qué hace                                                                                                    |
| ------------------------------------- | --------------- | ---------------- | ----------------------------------------------------------------------------------------------------------- |
| [`text.ts`](../src/mcp/tools/text.ts) | `sqlFormatter`  | `sql_formatter`  | Valida y formatea el SQL para un dialecto, o lo minifica.                                                   |
| [`text.ts`](../src/mcp/tools/text.ts) | `sqlEr`         | `sql_er`         | Lee los `CREATE TABLE` con `parseSchema` y devuelve el diagrama entidad-relación en Mermaid.                |
| [`text.ts`](../src/mcp/tools/text.ts) | `textDiff`      | `text_diff`      | Compara dos textos línea a línea y devuelve un parche unificado.                                            |
| [`text.ts`](../src/mcp/tools/text.ts) | `regexTester`   | `regex_tester`   | Prueba la expresión contra cada línea con `runRegexTest` (✓ / ✗ y lo capturado) y la explica parte a parte. |
| [`text.ts`](../src/mcp/tools/text.ts) | `regexBuilder`  | `regex_builder`  | Valida la expresión y la exporta a otro lenguaje o librería.                                                |
| [`text.ts`](../src/mcp/tools/text.ts) | `regexLibrary`  | `regex_library`  | Devuelve una expresión probada para un formato común, con ejemplos que casan y que no.                      |
| [`text.ts`](../src/mcp/tools/text.ts) | `caseConverter` | `case_converter` | Convierte a camelCase, snake_case, kebab-case… y dice en qué estilo estaba la entrada.                      |

### Codificación, fechas y tiempo

| Fichero                                       | Función        | Herramienta     | Qué hace                                                                              |
| --------------------------------------------- | -------------- | --------------- | ------------------------------------------------------------------------------------- |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `htmlEntities` | `html_entities` | Codifica o decodifica entidades HTML.                                                 |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `unicode`      | `unicode`       | Analiza cada carácter: punto de código, categoría y bytes UTF-8; detecta invisibles.  |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `punycode`     | `punycode`      | Convierte dominios internacionales entre Unicode y ASCII (`xn--`).                    |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `numberBase`   | `number_base`   | Convierte enteros entre bases, o un texto a sus bytes UTF-8 y al revés.               |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `gzip`         | `gzip`          | Comprime texto con gzip o deflate a Base64, o lo descomprime.                         |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `timestamp`    | `timestamp`     | Convierte un timestamp Unix o una fecha a todos los formatos habituales.              |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `timezones`    | `timezones`     | Pasa una fecha y hora de una zona horaria a otras.                                    |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `dateDiff`     | `date_diff`     | Calcula el tiempo entre dos fechas, o suma o resta tiempo a una fecha.                |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `cron`         | `cron`          | Valida una expresión cron, la describe con palabras y lista sus próximas ejecuciones. |

### Desarrollo e infraestructura

| Fichero                             | Función          | Herramienta      | Qué hace                                                                                          |
| ----------------------------------- | ---------------- | ---------------- | ------------------------------------------------------------------------------------------------- |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `cidr`           | `cidr`           | Calcula una red IPv4 o IPv6, comprueba si una dirección pertenece a ella y la divide en subredes. |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `chmod`          | `chmod`          | Convierte permisos Unix entre octal y simbólico y avisa de los inseguros.                         |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `semver`         | `semver`         | Comprueba si una versión cumple un rango de npm y ordena versiones.                               |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `dockerCompose`  | `docker_compose` | `docker run` ↔ Docker Compose, con la línea del error si lo hay.                                  |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `htmlToJsxTool`  | `html_to_jsx`    | HTML ↔ JSX.                                                                                       |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `svgToReactTool` | `svg_to_react`   | SVG ↔ componente de React.                                                                        |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `playground`     | `playground`     | Abre HTML, CSS y JavaScript en el playground, que los ejecuta en una vista previa aislada.        |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `keyboard`       | `keyboard`       | Solo página: el usuario pulsa las teclas allí.                                                    |

### CSS

| Fichero                             | Función          | Herramienta       | Qué hace                                                                     |
| ----------------------------------- | ---------------- | ----------------- | ---------------------------------------------------------------------------- |
| [`css.ts`](../src/mcp/tools/css.ts) | `cssClamp`       | `css_clamp`       | Calcula un `clamp()` fluido entre dos tamaños y dos anchos de pantalla.      |
| [`css.ts`](../src/mcp/tools/css.ts) | `typeScale`      | `type_scale`      | Genera una escala tipográfica fluida, como variables CSS o tema de Tailwind. |
| [`css.ts`](../src/mcp/tools/css.ts) | `pxRem`          | `px_rem`          | Convierte las longitudes de un CSS entre px, rem y em.                       |
| [`css.ts`](../src/mcp/tools/css.ts) | `boxShadow`      | `box_shadow`      | Valida un `box-shadow`, lo devuelve normalizado y abre el editor visual.     |
| [`css.ts`](../src/mcp/tools/css.ts) | `cubicBezier`    | `cubic_bezier`    | Lo mismo con una curva `cubic-bezier()`.                                     |
| [`css.ts`](../src/mcp/tools/css.ts) | `gradient`       | `gradient`        | Lo mismo con un degradado lineal, radial o cónico.                           |
| [`css.ts`](../src/mcp/tools/css.ts) | `colorConverter` | `color_converter` | Convierte un color a hex, RGB, HSL y OKLCH, con su nombre o el más cercano.  |
| [`css.ts`](../src/mcp/tools/css.ts) | `colorScale`     | `color_scale`     | Genera una escala de color de 50 a 950 a partir de un color.                 |
| [`css.ts`](../src/mcp/tools/css.ts) | `contrast`       | `contrast`        | Comprueba el contraste entre texto y fondo según WCAG AA y AAA.              |

## Prompts, recursos e instrucciones

- **Instrucciones**: `INSTRUCTIONS`, en [`server.ts`](../src/mcp/server.ts), se envía en la respuesta a `initialize`. Resumidas: qué es kitforweb; usar sus herramientas en lugar de calcular a mano; mandar el contenido tal como lo tiene el usuario, sin corregirlo; cómo funciona `to` en los conversores; no enviar nunca secretos (las herramientas que los usan solo devuelven su página); pasar `lang` con el idioma del usuario; copiar el enlace tal cual, y preguntar antes de cambiar un archivo del proyecto del usuario con un resultado.
- **Información del servidor**: nombre, versión (`MCP_VERSION` en [`clients.ts`](../src/mcp/clients.ts)), web e iconos (el favicon en sus tres formatos), en `createMcpServer`.
- **Prompts y recursos**: no hay ninguno registrado. `prompts/list` o `resources/list` responden con el error JSON-RPC `-32601` (método no encontrado), que es lo que hace el SDK cuando no se registran.

## Lo que comparte con la web

| Qué                       | Cómo                                                                                                                                                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| El cálculo                | Cada herramienta importa las mismas funciones de `src/lib/utils/` que usa su página: el resultado del MCP y el de la web coinciden.                                                                                                            |
| La lista de herramientas  | `createMcpServer` recorre `tools` de [`tools.ts`](../src/config/tools.ts): publicar una herramienta en la web la añade al MCP.                                                                                                                 |
| Los textos                | [`context.ts`](../src/mcp/context.ts) usa los mensajes de la página de cada herramienta y los de los errores de la web. [`messages.ts`](../src/mcp/messages.ts) solo tiene lo que no está en ninguna página.                                   |
| Los enlaces               | `toolUrl` construye la URL con `toolPath` (el slug de cada idioma) y `encodeToolLink`, el mismo formato que el botón Compartir. La página lo lee con `toolLink.receive` en [`tool-workspace.tsx`](../src/components/tools/tool-workspace.tsx). |
| Los nombres de los campos | `link` usa los nombres de los campos de `useToolInput` y `useToolOption` de cada página (`main`, `mode`, `indent`…): si no coinciden, la página ignora ese dato.                                                                               |
| La página de instalación  | [`page.tsx`](../src/app/[locale]/mcp/page.tsx) muestra `MCP_URL`, la configuración de cada cliente (`MCP_CLIENTS`) y la lista de herramientas con su nombre en el MCP.                                                                         |

## Errores y límites

| Qué pasa                                                      | Qué responde                                                                                                         | Dónde                                                   |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| El cuerpo pasa de `MAX_KB` KB                                 | HTTP `413`, error `-32600` «Request too large».                                                                      | `POST` en [`route.ts`](../src/app/mcp/route.ts)         |
| El cuerpo no es JSON                                          | HTTP `400`, error `-32700` «Parse error».                                                                            | SDK (transporte)                                        |
| El cliente no acepta `application/json` y `text/event-stream` | HTTP `406`, error `-32000` «Not Acceptable».                                                                         | SDK (transporte)                                        |
| `GET` que no viene de un navegador                            | HTTP `405`, error `-32000`.                                                                                          | `GET` en [`route.ts`](../src/app/mcp/route.ts)          |
| Método que no existe (`prompts/list`)                         | Error `-32601` «Method not found».                                                                                   | SDK                                                     |
| Herramienta que no existe                                     | Resultado con `isError: true` y el texto «MCP error -32602: Tool … not found».                                       | SDK                                                     |
| Argumentos que no cumplen el esquema                          | Resultado con `isError: true` y el error de validación de Zod (por ejemplo, `count` mayor que 100).                  | SDK                                                     |
| Un texto pasa del máximo de `text()`                          | Igual que el anterior: el esquema limita cada texto a `MAX_KB` mil caracteres.                                       | `text` en [`define.ts`](../src/mcp/define.ts)           |
| La herramienta tarda más de `TIMEOUT_MS`                      | `isError: true`, el mensaje «timeout» (una expresión regular con backtracking catastrófico) y el enlace a la página. | `runWithTimeout` en [`server.ts`](../src/mcp/server.ts) |
| La herramienta lanza un error                                 | `isError: true`, «No se ha podido procesar…» con el motivo, y el enlace a la página vacía.                           | `registerTool` en [`server.ts`](../src/mcp/server.ts)   |
| El enlace pasa de `MAX_TOOL_LINK` caracteres                  | Respuesta normal, con un aviso y el enlace a la herramienta vacía (el usuario pega allí el contenido).               | `toolUrl` en [`server.ts`](../src/mcp/server.ts)        |
| La entrada no es válida (JSON mal formado…)                   | Respuesta normal (no es un error del servidor): «No es válido.» y una línea por error.                               | Cada herramienta                                        |

`runWithTimeout` usa `runInNewContext` de `node:vm` solo para poder cortar el cálculo: V8 únicamente interrumpe código lanzado a través de `vm`. No es un entorno aislado y no ejecuta código del usuario.

## Probarlo

**Tests** (con Vitest, desde PowerShell: `npx vitest run src/mcp src/app/mcp`):

| Fichero                                           | Qué comprueba                                                                                                                                                                    |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`route.test.ts`](../src/app/mcp/route.test.ts)   | El endpoint: respuesta sin sesión y con CORS, enlaces locales en desarrollo, límite de tamaño, `OPTIONS` y la redirección del navegador.                                         |
| [`server.test.ts`](../src/mcp/server.test.ts)     | El servidor con un cliente real del SDK en memoria: solo las herramientas publicadas, la firma, los idiomas, el enlace, el tiempo máximo y los errores.                          |
| [`tools.test.ts`](../src/mcp/tools/tools.test.ts) | Cada herramienta por separado, con sus argumentos pasados por su esquema. Falla si alguna herramienta no tiene al menos un caso, y comprueba que las de secretos no los aceptan. |

**Conectarlo en local**: con `npm run dev` en marcha, añade el servidor a Claude Code con

```bash
claude mcp add --transport http kitforweb-local http://localhost:3000/mcp
```

Los enlaces de las respuestas llevarán a `http://localhost:3000`.

**Una herramienta a mano**, con curl (las dos cabeceras `accept` son obligatorias):

```bash
curl -s http://localhost:3000/mcp \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"json_format","arguments":{"json":"{\"a\":1}","lang":"es"}}}'
```

Con `"method":"tools/list"` y sin `params` se ve la lista de herramientas con sus esquemas.

## Paso a paso: añadir un parámetro a una herramienta

El cambio más habitual es que el MCP abra la página con una opción que ya tiene la web. Ejemplo: la página de diferencias de texto tiene el interruptor «Solo cambios» (`onlyChanges` en `useToolOption`), pero `text_diff` no lo ofrece. Estos pasos están comprobados en una copia del proyecto: compila y los tests del MCP pasan.

1. **El parámetro y su enlace**, en [`text.ts`](../src/mcp/tools/text.ts). Añade el parámetro a `input` y pásalo a `link` con el nombre del campo de la página:

   ```ts
   export const textDiff = defineTool({
     description: "Compare two texts or versions of a file line by line. Returns a unified patch.",
     input: {
       left: text("Original text."),
       right: text("Modified text."),
       ignore_whitespace: flag("Ignore changes in spaces."),
       ignore_case: flag("Ignore upper and lower case."),
       only_changes: flag("The page shows only the changed lines and three lines around them."),
     },
     run(
       {
         left,
         right,
         ignore_whitespace: ignoreWhitespace = false,
         ignore_case: ignoreCase = false,
         only_changes: onlyChanges = false,
       },
       { t, page },
     ) {
       const link = { main: left, right, ignoreWhitespace, ignoreCase, onlyChanges };
       // … el resto sigue igual
   ```

2. **Un caso de test**, en el array `cases` de [`tools.test.ts`](../src/mcp/tools/tools.test.ts):

   ```ts
   ["text-diff", { left: "a", right: "b", only_changes: true }, undefined, "1 line added", { onlyChanges: true }],
   ```

3. **Comprueba**: `npx vitest run src/mcp` y `npm run typecheck`. Para verlo de verdad, llama a `text_diff` con `"only_changes": true` (con curl, como en [Probarlo](#probarlo)) y abre el enlace: la página arranca con «Solo cambios» activado.

**Por qué basta con eso.** El SDK lee el esquema de `input` para validar los argumentos y para describir el parámetro en `tools/list`, así que el asistente lo ve sin tocar nada más. `answer` comprime `link` en el enlace, y la página aplica cada campo cuyo nombre coincide con uno de sus `useToolOption`. Los parámetros van en inglés y con guiones bajos (`only_changes`), como el resto; los campos de `link`, con el nombre exacto de la página.

## Qué tocar para cada cambio

| Quiero…                                                      | Fichero                                                                                                                                              |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cambiar lo que hace o devuelve una herramienta               | Su archivo en [`src/mcp/tools/`](../src/mcp/tools/)                                                                                                  |
| Añadir la herramienta MCP de una herramienta nueva de la web | Su archivo en [`src/mcp/tools/`](../src/mcp/tools/) y [`index.ts`](../src/mcp/tools/index.ts) (paso 6 de la [guía de la aplicación](app-flow.es.md)) |
| Ofrecer o dejar de ofrecer una herramienta                   | Publicarla u ocultarla en [`tools.ts`](../src/config/tools.ts); el MCP sigue al registro                                                             |
| Cambiar un texto propio de las respuestas                    | [`messages.ts`](../src/mcp/messages.ts), en los cuatro idiomas                                                                                       |
| Cambiar las instrucciones, la firma o el tiempo máximo       | [`server.ts`](../src/mcp/server.ts)                                                                                                                  |
| Cambiar el límite de tamaño                                  | `MAX_KB` en [`define.ts`](../src/mcp/define.ts)                                                                                                      |
| Cambiar CORS o la redirección del navegador                  | [`route.ts`](../src/app/mcp/route.ts)                                                                                                                |
| Cambiar la versión o cómo se instala en cada cliente         | [`clients.ts`](../src/mcp/clients.ts)                                                                                                                |
| Cambiar la página que explica el MCP                         | [`page.tsx`](../src/app/[locale]/mcp/page.tsx) y el espacio `mcp` de los mensajes                                                                    |

## Librerías

| Librería                    | Qué hace                                                                                                                                  | Dónde verla                                                                |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `@modelcontextprotocol/sdk` | El protocolo: `McpServer` registra las herramientas y responde a cada método; el transporte Streamable HTTP lee y escribe las peticiones. | [`server.ts`](../src/mcp/server.ts), [`route.ts`](../src/app/mcp/route.ts) |
| `zod`                       | El esquema de cada herramienta: valida los argumentos y el SDK lo convierte en el JSON Schema que ve el asistente.                        | [`define.ts`](../src/mcp/define.ts)                                        |
| `next-intl`                 | `createTranslator` prepara los textos de cada respuesta en el idioma del usuario, fuera de React.                                         | [`context.ts`](../src/mcp/context.ts)                                      |
| `mermaid`, `dompurify`      | Validan los diagramas de Mermaid; DOMPurify se sustituye por una versión vacía porque en el servidor no hay DOM ni se dibuja nada.        | [`media.ts`](../src/mcp/tools/media.ts)                                    |
| `node:vm`                   | Módulo de Node.js: `runInNewContext` permite cortar una herramienta que pasa del tiempo máximo.                                           | [`server.ts`](../src/mcp/server.ts)                                        |

Las demás librerías que llegan al MCP (SVGO, el formateador de SQL, YAML, quicktype…) lo hacen a través de las funciones de `src/lib/utils/`; están en el apartado de librerías de la [guía de la aplicación](app-flow.es.md).

## Glosario

- **MCP (Model Context Protocol)**: protocolo para que un asistente de IA use herramientas externas.
- **Cliente MCP**: el programa del asistente que se conecta al servidor (Claude, Cursor, VS Code…).
- **JSON-RPC 2.0**: formato de los mensajes: `method`, `params` e `id` en la petición; `result` o `error` en la respuesta.
- **Herramienta (tool)**: función del servidor con nombre, descripción y esquema que el modelo puede llamar.
- **Esquema de entrada**: la descripción de los parámetros de una herramienta. Aquí se escribe con Zod y viaja como JSON Schema.
- **Instrucciones**: texto que el servidor envía al conectarse para decirle al modelo cómo usarlo.
- **Streamable HTTP**: transporte de MCP en el que cada mensaje es un `POST` HTTP.
- **Sin estado (stateless)**: el servidor no guarda nada entre peticiones; cada una crea su propio servidor.
- **CORS**: cabeceras que permiten que una página de otro dominio llame al endpoint desde el navegador.
- **`isError`**: marca de un resultado de herramienta que ha fallado; el asistente lo lee como error, no como respuesta.
- **Route Handler**: archivo `route.ts` de Next.js que responde a peticiones HTTP en lugar de pintar una página.
- **Firma**: la primera línea de cada respuesta, con la marca de kitforweb y el nombre de la herramienta.
