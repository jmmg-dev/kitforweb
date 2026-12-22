# Cómo funciona kitforweb por dentro

Esta guía recorre el código de kitforweb desde que llega una URL hasta que la herramienta responde a lo que escribes, para que puedas orientarte sin conocer Next.js. Para instalar y arrancar el proyecto, mira el [README](../README.md). [English version](app-flow.en.md).

## Índice

1. [Lo mínimo de Next.js para esta aplicación](#lo-mínimo-de-nextjs-para-esta-aplicación)
2. [Mapa del proyecto](#mapa-del-proyecto)
3. [Cómo se encajan las piezas](#cómo-se-encajan-las-piezas)
4. [Cómo se comunican](#cómo-se-comunican)
5. [Recorrido completo de una página](#recorrido-completo-de-una-página)
6. [Las demás rutas](#las-demás-rutas)
7. [Paso a paso: añadir una herramienta](#paso-a-paso-añadir-una-herramienta)
8. [Qué tocar para cada cambio](#qué-tocar-para-cada-cambio)
9. [Errores típicos](#errores-típicos)
10. [Librerías](#librerías)
11. [Glosario](#glosario)

## Lo mínimo de Next.js para esta aplicación

kitforweb usa Next.js con el **App Router**: la estructura de carpetas de [`src/app/`](../src/app/) es la tabla de rutas. Antes de tocar código de Next.js, consulta la documentación de la versión instalada en `node_modules/next/dist/docs/`, como pide [`AGENTS.md`](../AGENTS.md): esta versión cambia APIs respecto a las anteriores.

**De URL a archivo.** Cada carpeta es un tramo de la URL. Una carpeta entre corchetes es un tramo variable (un _parámetro de ruta_):

| URL                   | Carpeta                               | Parámetros                                 |
| --------------------- | ------------------------------------- | ------------------------------------------ |
| `/es`                 | `src/app/[locale]/page.tsx`           | `locale = "es"`                            |
| `/es/formatear-json`  | `src/app/[locale]/[slug]/page.tsx`    | `locale = "es"`, `slug = "formatear-json"` |
| `/es/mcp`             | `src/app/[locale]/mcp/page.tsx`       | `locale = "es"`                            |
| `/es/a/b` (no existe) | `src/app/[locale]/[...rest]/page.tsx` | `rest = ["a", "b"]`                        |

Una carpeta con nombre fijo (`mcp`) gana a una variable (`[slug]`) del mismo nivel.

**Archivos con un papel especial.** Next.js los busca por su nombre; nadie los importa:

| Nombre                                    | Qué hace                                                                                                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `layout.tsx`                              | Marco que envuelve todas las páginas de su carpeta y de las que hay dentro. Aquí está el `<html>`.             |
| `page.tsx`                                | La página de esa URL. Sin `page.tsx`, la carpeta no es una ruta.                                               |
| `not-found.tsx`                           | Lo que se ve cuando una página llama a `notFound()`.                                                           |
| `route.ts`                                | Un endpoint HTTP: exporta funciones `GET`, `POST`… en lugar de una página.                                     |
| `opengraph-image.tsx`, `twitter-image.ts` | Generan la imagen que se ve al compartir el enlace en redes.                                                   |
| `sitemap.ts`, `robots.ts`, `manifest.ts`  | Generan `/sitemap.xml`, `/robots.txt` y `/manifest.webmanifest`.                                               |
| `global-not-found.tsx`                    | La página 404 de las URLs que no entran en ningún layout.                                                      |
| [`proxy.ts`](../src/proxy.ts)             | Se ejecuta antes de cada petición que case con su `matcher` (en versiones anteriores se llamaba `middleware`). |

Dentro de una página o layout, Next.js reconoce estas exportaciones: `default` (el componente), `generateMetadata` (título, descripción, etiquetas SEO), `generateStaticParams` (qué valores de los parámetros se generan al compilar) y `dynamicParams` (qué pasa con un valor que no estaba en esa lista).

**Servidor y navegador.** Por defecto, un componente es un **componente de servidor**: se ejecuta en el servidor (o al compilar), genera HTML y su código no llega al navegador. Un archivo que empieza por `"use client"` es un **componente de cliente**: además se envía al navegador y allí puede usar estado (`useState`), efectos y eventos. En kitforweb:

- Las páginas, los layouts, el contenido SEO y los metadatos son de servidor.
- El marco tipo IDE ([`ide-shell.tsx`](../src/components/layout/ide-shell.tsx)), el detector de la home y todas las herramientas son de cliente.
- Las herramientas se cargan con `next/dynamic` y `ssr: false`: solo existen en el navegador y su código se descarga al abrirlas.

**Compilación estática.** Casi todo se genera al compilar (`next build`): una página HTML por idioma y por herramienta. El servidor solo calcula en el momento la redirección de `/`, el endpoint del MCP y las URLs desconocidas.

## Mapa del proyecto

```
src/
├── app/                     rutas: layouts, páginas, endpoints e imágenes para redes
│   ├── [locale]/            todo lo que cuelga de /en, /es, /fr y /pt
│   └── mcp/route.ts         el servidor MCP (/mcp)
├── proxy.ts                 redirige "/" al idioma del visitante
├── config/
│   ├── tools.ts             el registro de herramientas: la fuente de casi todo
│   ├── tool-loaders.ts      el import() del componente de cada herramienta (solo cliente)
│   └── site.ts              nombre, dominio y enlaces externos
├── components/
│   ├── layout/              el marco tipo IDE: explorador, pestañas, barra de estado, Ctrl+K, ajustes
│   ├── home/                piezas de la home: detector, panel del MCP, "Sobre el proyecto", pie
│   ├── shared/              piezas comunes a las herramientas: ToolShell, CodeEditor, botones
│   ├── tools/<id>/          una carpeta por herramienta, con su componente
│   ├── seo/                 el <script> de datos estructurados
│   └── ui/                  botones, diálogos, selects… (generados con shadcn/ui)
├── content/<id>/<idioma>.mdx  texto largo de cada herramienta (SEO y preguntas frecuentes)
├── i18n/
│   ├── messages/<idioma>.json  textos de la web
│   └── tools/<id>.json      textos de cada herramienta, con todos los idiomas en un archivo
├── hooks/                   hooks de React compartidos (estado de las herramientas, preferencias)
├── lib/                     lógica de la web: rutas, SEO, almacenamiento, paso de datos entre páginas
│   └── utils/               funciones puras de cada herramienta, sin React
├── mcp/                     las herramientas tal como las ofrece el servidor MCP
└── workers/                 Web Workers para los cálculos pesados
```

## Cómo se encajan las piezas

Para `/es/formatear-json`, Next.js anida estos componentes (de fuera a dentro):

```
src/app/[locale]/layout.tsx          <html lang="es"> y textos del idioma
└── IdeShell                         explorador, pestañas, <main>, barra de estado
    └── src/app/[locale]/[slug]/page.tsx   título, texto SEO y datos estructurados
        └── ToolWorkspace            elige y carga la herramienta (solo en el navegador)
            └── JsonFormat           la herramienta
                └── ToolShell        barra de acciones y los dos paneles
                    ├── CodeEditor   entrada
                    └── CodeEditor   resultado
```

Lo decide Next.js a partir de las carpetas: el layout de `[locale]` envuelve todo lo que hay debajo y le pasa la página como `children`. El layout se lo entrega a [`IdeShell`](../src/components/layout/ide-shell.tsx), que lo coloca dentro de `<main>`. A partir de la página, el anidamiento es el de los componentes de React: la página pinta `ToolWorkspace` y este elige la herramienta por su id.

No hay layout por encima de `[locale]`: el `<html>` lo pone [`layout.tsx`](../src/app/[locale]/layout.tsx), porque necesita conocer el idioma. Por eso las URLs sin idioma acaban en [`global-not-found.tsx`](../src/app/global-not-found.tsx), que trae su propio `<html>`.

## Cómo se comunican

| De → a                                        | Mecanismo                         | Ejemplo en el proyecto                                                                                                                                                                                  |
| --------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| URL → página                                  | Parámetros de ruta (`params`)     | [`page.tsx`](../src/app/[locale]/[slug]/page.tsx) lee `locale` y `slug` y busca la herramienta con `findToolBySlug`.                                                                                    |
| Página de servidor → componente de cliente    | Props                             | La página pasa `toolId` a [`ToolWorkspace`](../src/components/tools/tool-workspace.tsx).                                                                                                                |
| Herramienta → esqueleto común                 | Props                             | `JsonFormat` pasa a [`ToolShell`](../src/components/shared/tool-shell.tsx) los paneles, sus títulos y `onExample`, `onClear`, `onSwap`.                                                                 |
| Cualquier archivo → datos de las herramientas | Módulo común                      | [`tools.ts`](../src/config/tools.ts): slugs, grupo del menú, icono, si es sensible.                                                                                                                     |
| Servidor → navegador (textos)                 | Contexto de next-intl             | `NextIntlClientProvider` en el layout y en la página; los componentes los leen con `useTranslations`. [`clientMessages`](../src/i18n/messages.ts) decide qué textos se envían.                          |
| Componentes del marco entre sí                | Contexto de React                 | [`ide-context.tsx`](../src/components/layout/ide-context.tsx): explorador abierto, Ctrl+K, ajustes.                                                                                                     |
| Detector de la home → herramienta             | Memoria compartida (módulo)       | [`handoff.ts`](../src/lib/handoff.ts) guarda lo pegado; la herramienta lo lee al iniciarse. El contenido no pasa por la URL.                                                                            |
| Servidor MCP → herramienta                    | Fragmento de la URL (`#data=…`)   | [`tool-link.ts`](../src/lib/tool-link.ts) lo descomprime y [`use-tool-option.ts`](../src/hooks/use-tool-option.ts) lo aplica a cada opción.                                                             |
| Herramienta → botón Compartir                 | Memoria compartida (módulo)       | `useToolInput` y `useToolOption` apuntan su valor en [`share-state.ts`](../src/lib/share-state.ts); [`share-button.tsx`](../src/components/shared/share-button.tsx) lo comprime en un enlace `#data=…`. |
| Editor → barra de estado                      | Almacén externo                   | [`status-store.ts`](../src/lib/status-store.ts): línea, columna y tamaño del texto.                                                                                                                     |
| Preferencias del usuario                      | `localStorage` con prefijo `kfw:` | [`workspace-store.ts`](../src/lib/workspace-store.ts): favoritos, pestañas, tema y si se recuerda la última entrada de cada herramienta.                                                                |
| Preferencias que se ven antes de pintar       | Cookies y atributos en `<html>`   | [`layout-prefs.ts`](../src/lib/layout-prefs.ts): explorador plegado y filtro de favoritos (`data-explorer`, `data-favorites`).                                                                          |
| Idioma elegido                                | Cookie `NEXT_LOCALE`              | [`locale-links.tsx`](../src/components/layout/locale-links.tsx) la escribe; [`proxy.ts`](../src/proxy.ts) la lee al entrar en `/`.                                                                      |

## Recorrido completo de una página

Seguimos `/es/formatear-json`, el formateador de JSON. Todas las herramientas siguen este mismo camino; solo cambia el componente de la carpeta [`components/tools/`](../src/components/tools/).

Su entrada en el registro es esta (resumida):

```ts
{
  id: "json-format",
  group: "json",
  icon: Braces,
  slugs: { en: "json-formatter", es: "formatear-json", fr: "formater-json", pt: "formatar-json" },
  sensitive: false,
  detects: ["json"],
}
```

### 1. Construcción (`next build`)

| Fichero                                                                 | Función                         | Qué hace                                                                                        |
| ----------------------------------------------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------- |
| [`layout.tsx`](../src/app/[locale]/layout.tsx)                          | `generateStaticParams`          | Pide una versión por idioma (`en`, `es`, `fr`, `pt`).                                           |
| [`page.tsx`](../src/app/[locale]/[slug]/page.tsx)                       | `generateStaticParams`          | Para cada idioma, pide una página por herramienta del registro, con su slug en ese idioma.      |
| [`tools.ts`](../src/config/tools.ts)                                    | `tools`                         | La lista de herramientas publicadas. Las que están comentadas no generan página.                |
| [`opengraph-image.tsx`](../src/app/[locale]/[slug]/opengraph-image.tsx) | `generateStaticParams`, `Image` | Genera la imagen para redes de cada herramienta e idioma.                                       |
| [`sitemap.ts`](../src/app/sitemap.ts)                                   | `sitemap`                       | Escribe `/sitemap.xml` con la home, la página del MCP y cada herramienta en los cuatro idiomas. |

### 2. Petición

| Fichero                       | Función  | Qué hace                                                                                          |
| ----------------------------- | -------- | ------------------------------------------------------------------------------------------------- |
| [`proxy.ts`](../src/proxy.ts) | `config` | Su `matcher` deja pasar sin tocar las URLs que empiezan por un idioma, como `/es/formatear-json`. |
| [`proxy.ts`](../src/proxy.ts) | `proxy`  | Solo actúa en `/` (redirige al idioma) y en URLs sin idioma (las manda a la 404 global).          |

Como la página se generó al compilar, el servidor devuelve el HTML ya hecho.

### 3. Marco

| Fichero                                                   | Función                              | Qué hace                                                                                                                      | Dónde     |
| --------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | --------- |
| [`layout.tsx`](../src/app/[locale]/layout.tsx)            | `LocaleLayout`                       | Comprueba el idioma, pinta `<html lang>`, carga las fuentes y envuelve la página en `NextIntlClientProvider` e `IdeShell`.    | Servidor  |
| [`request.ts`](../src/i18n/request.ts)                    | `getRequestConfig`                   | Carga los textos del idioma y les añade los de cada herramienta.                                                              | Servidor  |
| [`messages.ts`](../src/i18n/messages.ts)                  | `withToolMessages`, `clientMessages` | El primero une los textos; el segundo elige el subconjunto que viaja al navegador (el marco y el nombre de cada herramienta). | Servidor  |
| [`layout.tsx`](../src/app/[locale]/layout.tsx)            | `generateMetadata`                   | Metadatos comunes: plantilla del título, idiomas alternativos, Open Graph.                                                    | Servidor  |
| [`workspace-store.ts`](../src/lib/workspace-store.ts)     | `themeBootScript`                    | Script en `<head>` que aplica el tema claro antes de pintar, si el usuario lo eligió.                                         | Navegador |
| [`layout-prefs.ts`](../src/lib/layout-prefs.ts)           | `layoutBootScript`                   | Script en `<head>` que marca `<html>` con el explorador plegado y el filtro de favoritos, leídos de las cookies.              | Navegador |
| [`ide-shell.tsx`](../src/components/layout/ide-shell.tsx) | `IdeShell`                           | El marco: explorador, pestañas, `<main>` con la página, barra de estado, navegación móvil y Ctrl+K.                           | Navegador |
| [`tab-bar.tsx`](../src/components/layout/tab-bar.tsx)     | `TabBar`                             | Detecta la herramienta por la URL con `toolFromPath` y abre su pestaña con `workspaceActions.visit`.                          | Navegador |

### 4. Página

| Fichero                                            | Función                                | Qué hace                                                                                                                  |
| -------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [`page.tsx`](../src/app/[locale]/[slug]/page.tsx)  | `resolve`                              | Valida el idioma y busca la herramienta por su slug; si no existe, llama a `notFound()`.                                  |
| [`page.tsx`](../src/app/[locale]/[slug]/page.tsx)  | `generateMetadata`                     | Título, descripción, palabras clave y enlaces `hreflang` a la misma herramienta en los otros idiomas.                     |
| [`seo.ts`](../src/lib/seo.ts)                      | `alternates`, `openGraph`, `pageTitle` | Construyen las etiquetas SEO con URLs absolutas a partir de `site.url`.                                                   |
| [`page.tsx`](../src/app/[locale]/[slug]/page.tsx)  | `ToolPage`                             | Pinta el `h1`, el texto corto, los datos estructurados (`WebApplication`, `BreadcrumbList`, `FAQPage`) y `ToolWorkspace`. |
| [`routes.ts`](../src/lib/routes.ts)                | `toolPath`                             | La URL de una herramienta en un idioma: `/es/formatear-json`.                                                             |
| [`json-ld.tsx`](../src/components/seo/json-ld.tsx) | `JsonLd`                               | Escribe los datos estructurados en un `<script type="application/ld+json">`.                                              |

### 5. Contenido

| Fichero                                                                  | Función                        | Qué hace                                                                                                                                                                                                         | Dónde     |
| ------------------------------------------------------------------------ | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| [`content.ts`](../src/lib/content.ts)                                    | `loadToolContent`              | Importa `src/content/json-format/es.mdx`; si no existe en ese idioma, el inglés.                                                                                                                                 | Servidor  |
| [`json-format/`](../src/content/json-format/)                            | `faq`                          | Un `.mdx` por idioma con el texto largo de la herramienta y sus preguntas frecuentes, que también alimentan los datos estructurados `FAQPage`.                                                                   | Servidor  |
| [`mdx-components.tsx`](../src/mdx-components.tsx)                        | `useMDXComponents`             | Ajusta cómo se pintan los títulos y enlaces del MDX.                                                                                                                                                             | Servidor  |
| [`info-dialog.tsx`](../src/components/shared/info-dialog.tsx)            | `InfoDialog`                   | Muestra ese contenido en un diálogo («Sobre esta herramienta»), aunque el HTML ya va en la página para los buscadores.                                                                                           | Navegador |
| [`tool-workspace.tsx`](../src/components/tools/tool-workspace.tsx)       | `ToolWorkspace`, `useToolLink` | Lee el posible enlace `#data=…` y, cuando está listo, monta la herramienta. Mientras, muestra un bloque de carga.                                                                                                | Navegador |
| [`tool-loaders.ts`](../src/config/tool-loaders.ts)                       | `toolLoaders`                  | El `import()` de cada herramienta. Solo lo importa `ToolWorkspace`: así el navegador descarga solo la herramienta abierta.                                                                                       | Navegador |
| [`json-format.tsx`](../src/components/tools/json-format/json-format.tsx) | `JsonFormat`                   | La herramienta: su estado, sus opciones y los dos paneles.                                                                                                                                                       | Navegador |
| [`tool-shell.tsx`](../src/components/shared/tool-shell.tsx)              | `ToolShell`                    | El esqueleto común: barra con Ejemplo, Limpiar, Intercambiar y Compartir, panel de entrada, panel de resultado con sus opciones y botones de copiar y de pantalla completa (`Panel`, solo en pantallas grandes). | Navegador |
| [`code-editor.tsx`](../src/components/shared/code-editor.tsx)            | `CodeEditor`                   | El editor CodeMirror, que también se descarga al usarse por primera vez.                                                                                                                                         | Navegador |

### 6. Interacción: pegar un JSON

1. Al montarse, `JsonFormat` pide su texto inicial con `useToolInput`. [`use-tool-input.ts`](../src/hooks/use-tool-input.ts) lo busca por orden en el enlace `#data=…`, en lo que dejó el detector de la home, en lo último que escribió el usuario (guardado en `localStorage`) y, si no hay nada, deja el editor vacío.
2. Cada opción (formatear o minificar, sangría, ordenar claves, vista) es un `useToolOption`, que funciona como `useState` pero puede tomar su valor del enlace.
3. Al escribir o pegar, el editor llama a `setInput`. `useDebounced` espera a que el texto deje de cambiar (150 ms) antes de analizarlo.
4. `analyzeJson` de [`analyze.ts`](../src/lib/utils/json/analyze.ts) valida el JSON. Si es válido, `formatJson` o `minifyJson` dan el resultado; si no, cada error vuelve con su línea y su columna.
5. Los errores se convierten en marcas sobre el editor (`diagnostics`) y el resultado se pinta en el segundo editor, de solo lectura.
6. A los 300 ms sin cambios, `usePersistInput` guarda el texto en `localStorage` para la próxima visita. Las herramientas marcadas como `sensitive` en el registro no guardan nada.

| Fichero                                                 | Función                                               | Qué hace                                                                                   |
| ------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [`use-tool-input.ts`](../src/hooks/use-tool-input.ts)   | `useToolInput`, `initialToolInput`, `usePersistInput` | Valor inicial de la entrada, su guardado en el navegador y su paso al enlace de Compartir. |
| [`use-tool-option.ts`](../src/hooks/use-tool-option.ts) | `useToolOption`                                       | Estado de una opción que un enlace puede fijar y que viaja en el de Compartir.             |
| [`use-debounced.ts`](../src/hooks/use-debounced.ts)     | `useDebounced`                                        | Devuelve el valor cuando lleva un rato sin cambiar.                                        |
| [`analyze.ts`](../src/lib/utils/json/analyze.ts)        | `analyzeJson`, `formatJson`, `minifyJson`, `sortKeys` | La lógica del formateador, sin React.                                                      |
| [`storage.ts`](../src/lib/storage.ts)                   | `readStorage`, `writeStorage`                         | Leen y escriben `localStorage` con el prefijo `kfw:` y sin fallar si está bloqueado.       |

## Las demás rutas

**Home (`/es`).** [`page.tsx`](../src/app/[locale]/page.tsx) pinta el título, el detector, el panel del MCP, la lista de herramientas agrupada con `groupedTools` y las secciones finales. El detector, [`smart-detector.tsx`](../src/components/home/smart-detector.tsx), reconoce lo que pegas con `detectTools` y, tras una cuenta atrás, guarda el contenido con `handoff.put` y navega a la herramienta con `router.push`. La herramienta lo recoge en el paso 1 de la interacción.

**Raíz (`/`).** [`proxy.ts`](../src/proxy.ts) elige el idioma con `preferredLocale` (la cookie `NEXT_LOCALE` y, si no hay, la cabecera `Accept-Language` del navegador) y redirige a `/es`, `/en`…

**Página del MCP (`/es/mcp`).** [`page.tsx`](../src/app/[locale]/mcp/page.tsx) explica cómo conectar el servidor. Su slug es el mismo en todos los idiomas.

**Servidor MCP (`/mcp`).** [`route.ts`](../src/app/mcp/route.ts) es un endpoint: `POST` crea el servidor con `createMcpServer` de [`server.ts`](../src/mcp/server.ts) y responde a la petición del asistente. `GET` desde un navegador redirige a la página del MCP. Cada herramienta del MCP está en [`src/mcp/tools/`](../src/mcp/tools/) y reutiliza las funciones de `lib/utils`; el enlace que devuelve abre la página con `#data=…`. Todo el detalle está en [la guía del MCP](mcp.es.md).

**404.** Una herramienta que no existe dentro de un idioma (`/es/no-existe`) cae en `notFound()` y se ve [`not-found.tsx`](../src/app/[locale]/not-found.tsx), con el marco y en ese idioma. Las rutas más profundas (`/es/a/b`) pasan por [`[...rest]/page.tsx`](../src/app/[locale]/[...rest]/page.tsx), que hace lo mismo. Las URLs sin idioma acaban en [`global-not-found.tsx`](../src/app/global-not-found.tsx), en inglés.

**Archivos para buscadores y asistentes.** [`sitemap.ts`](../src/app/sitemap.ts), [`robots.ts`](../src/app/robots.ts), [`manifest.ts`](../src/app/manifest.ts) y [`llms.txt/route.ts`](../src/app/llms.txt/route.ts), que resume la web para los asistentes de IA. Todos se generan a partir del registro.

## Paso a paso: añadir una herramienta

Ejemplo: un contador de palabras con id `word-count`. Estos pasos están comprobados en una copia del proyecto: compila, la página `/es/contador-de-palabras` cuenta lo que escribes y el MCP responde con `word_count`.

1. **Su lógica**, sin React, en `src/lib/utils/text/word-count.ts`:

   ```ts
   /** Words of a text: groups of characters between spaces or line breaks. */
   export const countWords = (text: string): number => (text.trim() ? text.trim().split(/\s+/).length : 0);
   ```

2. **Su componente**, en `src/components/tools/word-count/word-count.tsx`:

   ```tsx
   "use client";

   import { useTranslations } from "next-intl";
   import { CodeEditor } from "@/components/shared/code-editor";
   import { ToolShell } from "@/components/shared/tool-shell";
   import { useToolInput } from "@/hooks/use-tool-input";
   import { countWords } from "@/lib/utils/text/word-count";

   export default function WordCount() {
     const t = useTranslations("tools.word-count");
     const [text, setText] = useToolInput("word-count", "");
     return (
       <ToolShell
         toolId="word-count"
         inputLabel="input.txt"
         outputLabel={t("output")}
         onClear={() => setText("")}
         inputCopy={text}
         input={<CodeEditor value={text} onChange={setText} ariaLabel={t("input")} />}
         output={<p className="p-4 text-sm">{t("result", { words: countWords(text), chars: text.length })}</p>}
       />
     );
   }
   ```

3. **Sus textos**, en `src/i18n/tools/word-count.json`. `en` es obligatorio; los idiomas que falten toman el inglés clave a clave:

   ```json
   {
     "en": {
       "name": "Word Counter",
       "short": "Count the words and characters of a text.",
       "title": "Word and character counter online",
       "description": "Count the words and characters of any text as you type. 100% in your browser.",
       "h1": "Word Counter",
       "lead": "Enter a text and see how many words and characters it has.",
       "input": "Text",
       "output": "Count",
       "result": "{words} words · {chars} characters"
     },
     "es": {
       "name": "Contador de palabras",
       "short": "Cuenta las palabras y los caracteres de un texto.",
       "title": "Contador de palabras y caracteres online",
       "description": "Cuenta las palabras y los caracteres de cualquier texto mientras escribes. 100% en tu navegador.",
       "h1": "Contador de palabras",
       "lead": "Introduce un texto y comprueba cuántas palabras y caracteres tiene.",
       "input": "Texto",
       "output": "Recuento",
       "result": "{words} palabras · {chars} caracteres"
     }
   }
   ```

   Y en [`src/i18n/tools/index.ts`](../src/i18n/tools/index.ts): `import wordCount from "./word-count.json";` y la entrada `"word-count": wordCount,` en `toolMessageFiles`.

4. **El registro**, [`src/config/tools.ts`](../src/config/tools.ts): añade `"word-count"` al final de `toolIds` y su entrada al final de `tools` (el icono tiene que estar importado de `lucide-react` en ese archivo; `FileText` ya lo está):

   ```ts
   {
     id: "word-count",
     group: "other",
     icon: FileText,
     slugs: { en: "word-counter", es: "contador-de-palabras", fr: "compteur-de-mots", pt: "contador-de-palavras" },
     keywords: ["words", "characters", "count", "length"],
     sensitive: false,
     shareable: false,
     detects: [],
   },
   ```

5. **Su carga**, en [`src/config/tool-loaders.ts`](../src/config/tool-loaders.ts):

   ```ts
   "word-count": () => import("@/components/tools/word-count/word-count"),
   ```

6. **Su versión en el MCP**. En [`src/mcp/tools/text.ts`](../src/mcp/tools/text.ts), importa `countWords` y añade:

   ```ts
   export const wordCount = defineTool({
     description: "Count the words and characters of a text.",
     input: { text: text("The text.") },
     run({ text: main }, { page }) {
       return { lines: [page("result", { words: countWords(main), chars: main.length })], link: { main } };
     },
   });
   ```

   Y en [`src/mcp/tools/index.ts`](../src/mcp/tools/index.ts), la entrada `"word-count": text.wordCount,`.

7. **Su línea en [`docs/tools.md`](../docs/tools.md)**: ``- [x] `word-count` Word Counter (/en/word-counter)``, para que la skill `/add-doc` la reconozca.

8. **Comprueba**: `npm run typecheck` y `npm run dev`, y abre `http://localhost:3000/es/contador-de-palabras`. Opcionalmente, añade su texto largo en `src/content/word-count/<idioma>.mdx`.

**Por qué basta con eso.** Todo lo demás sale del registro: `generateStaticParams` crea la página en cada idioma, `ToolWorkspace` la carga desde `toolLoaders`, el explorador, la home, Ctrl+K, el sitemap, `llms.txt` y las imágenes para redes recorren `tools`, y el servidor MCP ofrece las herramientas publicadas. Si olvidas una entrada en `toolMessageFiles`, `toolLoaders` o `mcpTools`, el proyecto no compila: los tres exigen una entrada por cada id de `toolIds`.

## Qué tocar para cada cambio

| Quiero…                                                      | Fichero                                                                                                                                |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Cambiar el slug, el grupo o el icono de una herramienta      | [`tools.ts`](../src/config/tools.ts) (y una redirección si el slug ya estaba publicado)                                                |
| Publicar u ocultar herramientas                              | [`docs/tools.md`](../docs/tools.md) y la skill `/add-doc`                                                                              |
| Cambiar un texto de una herramienta                          | [`src/i18n/tools/`](../src/i18n/tools/), el archivo de su id                                                                           |
| Cambiar un texto general de la web                           | [`src/i18n/messages/`](../src/i18n/messages/), un archivo por idioma                                                                   |
| Cambiar el texto largo o las preguntas frecuentes            | [`src/content/`](../src/content/), carpeta de la herramienta                                                                           |
| Cambiar el esqueleto común de las herramientas               | [`tool-shell.tsx`](../src/components/shared/tool-shell.tsx)                                                                            |
| Cambiar el editor de código                                  | [`code-editor-impl.tsx`](../src/components/shared/code-editor-impl.tsx)                                                                |
| Cambiar el explorador, las pestañas o la barra de estado     | [`src/components/layout/`](../src/components/layout/)                                                                                  |
| Cambiar la home                                              | [`page.tsx`](../src/app/[locale]/page.tsx) y [`src/components/home/`](../src/components/home/)                                         |
| Cambiar el dominio, el repositorio o los enlaces de donación | [`site.ts`](../src/config/site.ts)                                                                                                     |
| Cambiar los colores, el tema o las fuentes                   | [`globals.css`](../src/app/globals.css) y [`layout.tsx`](../src/app/[locale]/layout.tsx)                                               |
| Cambiar el SEO común (Open Graph, `hreflang`)                | [`seo.ts`](../src/lib/seo.ts)                                                                                                          |
| Añadir un idioma                                             | [`routing.ts`](../src/i18n/routing.ts), un JSON en `messages/`, el `matcher` de [`proxy.ts`](../src/proxy.ts) y los slugs del registro |
| Cambiar lo que detecta la home                               | [`src/lib/utils/detect/`](../src/lib/utils/detect/) y el campo `detects` del registro                                                  |
| Cambiar lo que responde el MCP                               | [`src/mcp/tools/`](../src/mcp/tools/) y [`server.ts`](../src/mcp/server.ts)                                                            |

## Errores típicos

| Qué ves                                                                                                                                      | Por qué                                                                                                                      | Cómo se arregla                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `You're importing a component that needs useState. It only works in a Client Component but none of its parents are marked with "use client"` | Usas estado, efectos o eventos en un archivo sin `"use client"`: es un componente de servidor.                               | Añade `"use client"` en la primera línea, o mueve esa parte a un componente de cliente.                                  |
| `` `ssr: false` is not allowed with `next/dynamic` in Server Components. Please move it into a Client Component. ``                          | Has puesto un `dynamic(..., { ssr: false })` en una página o layout.                                                         | Hazlo dentro de un componente de cliente, como hace `ToolWorkspace`.                                                     |
| `Event handlers cannot be passed to Client Component props.`                                                                                 | Una página de servidor pasa una función (`onClick`) a un componente de cliente.                                              | Define la función dentro del componente de cliente.                                                                      |
| `Hydration failed because the server rendered HTML didn't match the client.`                                                                 | El HTML del servidor y el primer render del navegador no coinciden, por ejemplo al leer `localStorage` o la fecha al pintar. | Lee esos datos en un efecto o con `useSyncExternalStore` y un valor de servidor, como `useWorkspace`.                    |
| `MISSING_MESSAGE: Could not resolve ... in messages for locale ...`                                                                          | Falta la clave en el JSON, o el componente de cliente no la recibe porque `clientMessages` no envía ese grupo de textos.     | Añade la clave en `i18n/tools/<id>.json`; si es un grupo compartido, decláralo en `messages` de la entrada del registro. |
| `Cannot find name 'PageProps'` (o `LayoutProps`)                                                                                             | Next.js genera esos tipos; todavía no se han generado.                                                                       | `npm run typecheck` (ejecuta `next typegen`) o arranca `npm run dev`.                                                    |
| `Property '<id>' is missing in type`                                                                                                         | Has añadido un id a `toolIds` y falta en `toolMessageFiles`, `toolLoaders` o `mcpTools`.                                     | Añade la entrada que falte (pasos 3, 5 y 6 del paso a paso).                                                             |
| `Unknown tool: <id>`                                                                                                                         | `getTool` o `toolPath` reciben una herramienta que no está publicada en el registro.                                         | Publícala en `docs/tools.md` con `/add-doc`, o quita la referencia.                                                      |
| La página de una herramienta nueva da 404                                                                                                    | Falta su entrada en `tools`, o está comentada.                                                                               | Revisa el registro y `docs/tools.md`.                                                                                    |
| Todas las páginas se vuelven más pesadas                                                                                                     | Un archivo de servidor importa `tool-loaders.ts` o el componente de una herramienta, y Next.js lo suma a todas las páginas.  | Importa las herramientas solo desde `ToolWorkspace`.                                                                     |

## Librerías

Las versiones están en [`package.json`](../package.json).

### Del framework

Lo que trae `create-next-app` con sus opciones por defecto (TypeScript, ESLint, Tailwind CSS y App Router) y los módulos de Next.js que importa este código.

| Librería                                          | Qué hace                                                                     | Dónde verla                                                        |
| ------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `next`                                            | El framework: rutas, compilación, servidor y metadatos.                      | [`src/app/`](../src/app/)                                          |
| `next/link`                                       | Enlaces internos que navegan sin recargar la página.                         | [`page.tsx`](../src/app/[locale]/page.tsx)                         |
| `next/navigation`                                 | `notFound`, `usePathname` y `useRouter`.                                     | [`tab-bar.tsx`](../src/components/layout/tab-bar.tsx)              |
| `next/dynamic`                                    | Carga de componentes al usarse, solo en el navegador.                        | [`tool-workspace.tsx`](../src/components/tools/tool-workspace.tsx) |
| `next/font/google`                                | Descarga Geist y JetBrains Mono al compilar y las sirve desde la propia web. | [`layout.tsx`](../src/app/[locale]/layout.tsx)                     |
| `next/image`                                      | La foto optimizada de «Sobre el proyecto».                                   | [`about-section.tsx`](../src/components/home/about-section.tsx)    |
| `next/og`                                         | `ImageResponse`, que dibuja las imágenes para redes.                         | [`og.tsx`](../src/lib/og.tsx)                                      |
| `next/server`                                     | Respuestas y redirecciones del proxy.                                        | [`proxy.ts`](../src/proxy.ts)                                      |
| `react`, `react-dom`                              | Los componentes y su render.                                                 | [`src/components/`](../src/components/)                            |
| `tailwindcss`                                     | Los estilos, con clases en el propio JSX.                                    | [`globals.css`](../src/app/globals.css)                            |
| `eslint`, `eslint-config-next`                    | Revisión del código con las reglas de Next.js.                               | [`eslint.config.mjs`](../eslint.config.mjs)                        |
| `@types/node`, `@types/react`, `@types/react-dom` | Tipos de Node y de React para TypeScript.                                    | [`tsconfig.json`](../tsconfig.json)                                |

### Externas, en la web

| Librería                                                                                                                                                                                                                                                                                                                                                                                         | Qué hace                                                                                                  | Dónde verla                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `next-intl`                                                                                                                                                                                                                                                                                                                                                                                      | Los textos por idioma, en servidor y en cliente.                                                          | [`request.ts`](../src/i18n/request.ts)                                         |
| `@codemirror/autocomplete`, `@codemirror/commands`, `@codemirror/lang-css`, `@codemirror/lang-html`, `@codemirror/lang-javascript`, `@codemirror/lang-json`, `@codemirror/lang-markdown`, `@codemirror/lang-sql`, `@codemirror/lang-xml`, `@codemirror/lang-yaml`, `@codemirror/language`, `@codemirror/lint`, `@codemirror/search`, `@codemirror/state`, `@codemirror/view`, `@lezer/highlight` | El editor de código de todas las herramientas, con resaltado, búsqueda y marcas de error por lenguaje.    | [`code-editor-impl.tsx`](../src/components/shared/code-editor-impl.tsx)        |
| `codemirror`                                                                                                                                                                                                                                                                                                                                                                                     | Paquete que agrupa los módulos de CodeMirror. El código importa los módulos `@codemirror/*` directamente. | [`package.json`](../package.json)                                              |
| `@lezer/common`, `@lezer/javascript`                                                                                                                                                                                                                                                                                                                                                             | Leen código JavaScript como árbol para convertir valores y JSX.                                           | [`js-value.ts`](../src/lib/utils/text/js-value.ts)                             |
| `@mdx-js/loader`, `@mdx-js/react`, `@next/mdx`, `remark-gfm`                                                                                                                                                                                                                                                                                                                                     | Compilan el contenido `.mdx` de cada herramienta y el Markdown con tablas.                                | [`next.config.ts`](../next.config.ts)                                          |
| `@tailwindcss/turbopack`                                                                                                                                                                                                                                                                                                                                                                         | Procesa Tailwind dentro de Turbopack, el compilador de Next.js.                                           | [`next.config.ts`](../next.config.ts)                                          |
| `shadcn`, `tw-animate-css`                                                                                                                                                                                                                                                                                                                                                                       | Estilos base de los componentes de interfaz y sus animaciones.                                            | [`globals.css`](../src/app/globals.css)                                        |
| `radix-ui`, `class-variance-authority`, `cn`                                                                                                                                                                                                                                                                                                                                                     | Diálogos, menús y selects accesibles, variantes de botón y unión de clases de Tailwind.                   | [`button.tsx`](../src/components/ui/button.tsx)                                |
| `cmdk`                                                                                                                                                                                                                                                                                                                                                                                           | El buscador de la paleta Ctrl+K.                                                                          | [`command.tsx`](../src/components/ui/command.tsx)                              |
| `react-resizable-panels`                                                                                                                                                                                                                                                                                                                                                                         | Los dos paneles de cada herramienta, con el divisor que se arrastra.                                      | [`split-pane.tsx`](../src/components/shared/split-pane.tsx)                    |
| `lucide-react`                                                                                                                                                                                                                                                                                                                                                                                   | Los iconos.                                                                                               | [`tools.ts`](../src/config/tools.ts)                                           |
| `@fontsource/jetbrains-mono`                                                                                                                                                                                                                                                                                                                                                                     | La fuente que se incrusta en las imágenes para redes.                                                     | [`og-card.ts`](../src/lib/og-card.ts)                                          |
| `@modelcontextprotocol/sdk`, `zod`                                                                                                                                                                                                                                                                                                                                                               | El protocolo del servidor MCP y la validación de los argumentos de cada herramienta.                      | [`server.ts`](../src/mcp/server.ts)                                            |
| `dompurify`                                                                                                                                                                                                                                                                                                                                                                                      | Limpia el HTML que genera el Markdown en el servidor MCP.                                                 | [`media.ts`](../src/mcp/tools/media.ts)                                        |
| `jsonc-parser`                                                                                                                                                                                                                                                                                                                                                                                   | Analiza JSON y da cada error con su posición.                                                             | [`analyze.ts`](../src/lib/utils/json/analyze.ts)                               |
| `ajv`, `ajv-formats`                                                                                                                                                                                                                                                                                                                                                                             | Validan un JSON contra un JSON Schema.                                                                    | [`json-schema.ts`](../src/lib/utils/api/json-schema.ts)                        |
| `@faker-js/faker`                                                                                                                                                                                                                                                                                                                                                                                | Datos de ejemplo realistas para JSON Mock.                                                                | [`mock.ts`](../src/lib/utils/json/mock.ts)                                     |
| `quicktype-core`                                                                                                                                                                                                                                                                                                                                                                                 | Genera tipos de TypeScript a partir de un JSON, en un Web Worker.                                         | [`quicktype.ts`](../src/lib/utils/json/quicktype.ts)                           |
| `papaparse`                                                                                                                                                                                                                                                                                                                                                                                      | Lee y escribe CSV.                                                                                        | [`csv.ts`](../src/lib/utils/json/csv.ts)                                       |
| `yaml`                                                                                                                                                                                                                                                                                                                                                                                           | Convierte entre JSON y YAML.                                                                              | [`yaml.ts`](../src/lib/utils/json/yaml.ts)                                     |
| `fast-xml-parser`                                                                                                                                                                                                                                                                                                                                                                                | Lee, formatea y convierte XML.                                                                            | [`xml.ts`](../src/lib/utils/xml/xml.ts)                                        |
| `diff`                                                                                                                                                                                                                                                                                                                                                                                           | Compara textos línea a línea y genera el parche.                                                          | [`diff.ts`](../src/lib/utils/text/diff.ts)                                     |
| `jsondiffpatch`                                                                                                                                                                                                                                                                                                                                                                                  | Está instalada, pero ningún archivo la importa.                                                           | [`package.json`](../package.json)                                              |
| `jose`                                                                                                                                                                                                                                                                                                                                                                                           | Firma y verifica JWT, y convierte claves entre JWK y PEM.                                                 | [`keys.ts`](../src/lib/utils/crypto/keys.ts)                                   |
| `bcryptjs`                                                                                                                                                                                                                                                                                                                                                                                       | Calcula y comprueba hashes bcrypt.                                                                        | [`bcrypt.ts`](../src/lib/utils/crypto/bcrypt.ts)                               |
| `spark-md5`                                                                                                                                                                                                                                                                                                                                                                                      | El hash MD5, que Web Crypto no ofrece.                                                                    | [`hash.ts`](../src/lib/utils/crypto/hash.ts)                                   |
| `uuid`                                                                                                                                                                                                                                                                                                                                                                                           | Genera UUID v4 y v7.                                                                                      | [`uuid.ts`](../src/lib/utils/crypto/uuid.ts)                                   |
| `@peculiar/x509`, `reflect-metadata`                                                                                                                                                                                                                                                                                                                                                             | Leen certificados X.509 (la segunda la necesita la primera).                                              | [`x509.ts`](../src/lib/utils/crypto/x509.ts)                                   |
| `svgo`                                                                                                                                                                                                                                                                                                                                                                                           | Optimiza SVG, en un Web Worker.                                                                           | [`svg-optimize.ts`](../src/lib/utils/image/svg-optimize.ts)                    |
| `qrcode`                                                                                                                                                                                                                                                                                                                                                                                         | Genera los códigos QR.                                                                                    | [`qr.ts`](../src/lib/utils/image/qr.ts)                                        |
| `jszip`                                                                                                                                                                                                                                                                                                                                                                                          | Empaqueta los iconos del generador de favicon en un ZIP.                                                  | [`favicon.tsx`](../src/components/tools/favicon/favicon.tsx)                   |
| `mermaid`                                                                                                                                                                                                                                                                                                                                                                                        | Dibuja los diagramas del editor de Mermaid, del Markdown y del diagrama ER.                               | [`use-mermaid.ts`](../src/hooks/use-mermaid.ts)                                |
| `react-markdown`, `rehype-highlight`, `rehype-sanitize`                                                                                                                                                                                                                                                                                                                                          | La vista previa del editor de Markdown, con código resaltado y HTML saneado.                              | [`markdown.tsx`](../src/components/tools/markdown/markdown.tsx)                |
| `sql-formatter`                                                                                                                                                                                                                                                                                                                                                                                  | Formatea SQL por dialecto.                                                                                | [`sql-formatter.tsx`](../src/components/tools/sql-formatter/sql-formatter.tsx) |
| `regexp-tree`                                                                                                                                                                                                                                                                                                                                                                                    | Analiza expresiones regulares para explicarlas.                                                           | [`parse.ts`](../src/lib/utils/regex/parse.ts)                                  |
| `change-case`                                                                                                                                                                                                                                                                                                                                                                                    | Convierte entre camelCase, snake_case y el resto de estilos.                                              | [`case.ts`](../src/lib/utils/text/case.ts)                                     |
| `he`                                                                                                                                                                                                                                                                                                                                                                                             | Codifica y decodifica entidades HTML.                                                                     | [`entities.ts`](../src/lib/utils/encoding/entities.ts)                         |
| `punycode`                                                                                                                                                                                                                                                                                                                                                                                       | Convierte dominios internacionales a Punycode y de vuelta.                                                | [`punycode.ts`](../src/lib/utils/encoding/punycode.ts)                         |
| `lz-string`                                                                                                                                                                                                                                                                                                                                                                                      | Comprime el estado que guardan algunas herramientas en la URL.                                            | [`hash.ts`](../src/lib/utils/share/hash.ts)                                    |
| `htmlparser2`                                                                                                                                                                                                                                                                                                                                                                                    | Lee HTML y SVG para convertirlos a JSX.                                                                   | [`html-to-jsx.ts`](../src/lib/utils/text/html-to-jsx.ts)                       |
| `cron-parser`, `cronstrue`                                                                                                                                                                                                                                                                                                                                                                       | Calculan las próximas ejecuciones de una expresión cron y la describen en texto.                          | [`cron.ts`](../src/lib/utils/time/cron.ts)                                     |
| `date-fns`                                                                                                                                                                                                                                                                                                                                                                                       | Diferencias y sumas de fechas, también en días laborables.                                                | [`diff.ts`](../src/lib/utils/time/diff.ts)                                     |
| `culori`                                                                                                                                                                                                                                                                                                                                                                                         | Conversión entre formatos de color.                                                                       | [`color.ts`](../src/lib/utils/css/color.ts)                                    |
| `semver`                                                                                                                                                                                                                                                                                                                                                                                         | Compara versiones y comprueba rangos semver.                                                              | [`semver.ts`](../src/lib/utils/http/semver.ts)                                 |
| `ua-parser-js`                                                                                                                                                                                                                                                                                                                                                                                   | Identifica navegador, sistema y dispositivo en un User-Agent.                                             | [`user-agent.ts`](../src/lib/utils/http/user-agent.ts)                         |
| `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`                                                                                                                                                                                                                                                                                                                                       | Arrastrar y soltar bloques en el constructor de expresiones regulares.                                    | [`canvas.tsx`](../src/components/tools/regex-builder/canvas.tsx)               |

Algunas cosas que suelen resolver librerías son aquí del navegador o código propio: los hashes SHA y la generación de claves usan Web Crypto, la compresión gzip usa `CompressionStream`, Base64 y las URLs usan las APIs estándar, y el almacén del espacio de trabajo es un módulo propio con `useSyncExternalStore`, sin librería de estado.

### Externas, solo para desarrollar

| Librería                                                                                                                                                       | Qué hace                                                                                     | Dónde verla                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `vitest`, `@vitest/coverage-v8`, `jsdom`                                                                                                                       | Tests unitarios, con su cobertura y un DOM simulado.                                         | [`vitest.config.mts`](../vitest.config.mts)           |
| `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom`, `@testing-library/user-event`                                                   | Renderizan componentes en los tests y actúan como un usuario.                                | [`vitest.setup.ts`](../vitest.setup.ts)               |
| `@playwright/test`, `@axe-core/playwright`                                                                                                                     | Tests de extremo a extremo en un navegador real, con revisión de accesibilidad.              | [`playwright.config.ts`](../playwright.config.ts)     |
| `@lhci/cli`                                                                                                                                                    | Lighthouse en la integración continua.                                                       | [`lighthouserc.json`](../lighthouserc.json)           |
| `prettier`, `prettier-plugin-tailwindcss`, `eslint-config-prettier`                                                                                            | Formato del código, orden de las clases de Tailwind y reglas de ESLint que no chocan con él. | [`.prettierrc.json`](../.prettierrc.json)             |
| `sharp`                                                                                                                                                        | Genera los iconos PNG de la web a partir del SVG.                                            | [`generate-icons.mjs`](../scripts/generate-icons.mjs) |
| `@types/mdx`, `@types/culori`, `@types/he`, `@types/papaparse`, `@types/punycode`, `@types/qrcode`, `@types/semver`, `@types/spark-md5`, `@types/ua-parser-js` | Tipos de TypeScript para librerías que no los incluyen.                                      | [`tsconfig.json`](../tsconfig.json)                   |

## Glosario

- **App Router**: el sistema de rutas de Next.js basado en la carpeta `app/`.
- **Componente de servidor**: componente que se ejecuta solo en el servidor o al compilar; su código no llega al navegador.
- **Componente de cliente**: archivo con `"use client"`; se ejecuta también en el navegador y puede tener estado y eventos.
- **Hidratación**: el momento en que React toma el HTML del servidor en el navegador y le conecta los eventos y el estado.
- **Layout**: componente que envuelve todas las páginas de su carpeta.
- **Parámetro de ruta**: tramo variable de la URL, definido por una carpeta entre corchetes (`[slug]`).
- **Ruta comodín**: carpeta `[...rest]`, que recoge cualquier número de tramos.
- **Generación estática**: crear el HTML de las páginas al compilar, con `generateStaticParams`.
- **Proxy**: función que Next.js ejecuta antes de las peticiones que casan con su `matcher`; antes se llamaba middleware.
- **Metadatos**: título, descripción y etiquetas SEO que Next.js pone en `<head>` a partir de `generateMetadata`.
- **Slug**: la parte de la URL que identifica una herramienta, traducida en cada idioma (`formatear-json`).
- **MDX**: Markdown que puede contener componentes y exportaciones de JavaScript.
- **Turbopack**: el compilador que usa Next.js por defecto.
- **Web Worker**: código que el navegador ejecuta en otro hilo para no bloquear la página.
- **MCP (Model Context Protocol)**: protocolo con el que un asistente de IA llama a herramientas externas.
