---
name: add-doc
description: Publica en kitforweb exactamente las herramientas marcadas en docs/tools.md - descomenta las marcadas y comenta las desmarcadas en el registro, junto con sus tests unitarios y E2E - y comprueba que el SEO (sitemap, llms.txt, enlaces, imágenes Open Graph, datos estructurados) no apunte a nada que no exista en la web. Úsala cuando el usuario pida lanzar, publicar, activar, desactivar, comentar o descomentar herramientas o apartados de la web, o sincronizar la web con docs/tools.md.
---

# add-doc: publicar las herramientas marcadas en docs/tools.md

`docs/tools.md` es la fuente de verdad. Una línea `- [x] \`id\``significa que
la herramienta se publica, y`- [ ] \`id\`` que no. El usuario edita ese archivo y
esta skill deja el código, los tests y el SEO de acuerdo con él.

## Cómo funciona el proyecto

- `src/config/tools.ts` tiene dos listas. `toolIds` (todas las herramientas)
  **nunca se toca**: de ella sale el tipo `ToolId` y todos los componentes deben
  seguir compilando. El array `tools` es el registro: comentar la entrada de una
  herramienta la quita de rutas (404), sitemap, `llms.txt`, imágenes OG y
  Twitter, menú, Home, `Ctrl+K`, detector y mensajes enviados al navegador.
- `src/config/tool-loaders.ts` tiene el `import()` de **todas** las herramientas,
  publicadas o no, y tampoco se toca. Solo lo importa código de cliente: si lo
  alcanza un archivo de servidor, cada página descarga el código de todas.
- El código de una herramienta desactivada (componente, utilidades, MDX,
  traducciones) **se queda tal cual**: no se borra ni se comenta.
- El servidor MCP (`/mcp`) ofrece las herramientas del registro: activar o
  desactivar una la añade o la quita también ahí, sin tocar nada más. Su
  definición está en `src/mcp/tools/` y **no se comenta**. Una herramienta nueva
  necesita la suya en `src/mcp/tools/index.ts` (sin ella no compila) y que sus
  opciones usen `useToolOption`, para que el enlace del MCP pueda fijarlas.
- Todo lo que se comenta va entre marcadores, con `//` a la sangría del bloque:

  ```ts
  // add-doc:off <id> start
  // test("…", async ({ page }) => {
  //   await openTool(page, "/en/…");
  // });
  // add-doc:off <id> end
  ```

  Así, reactivar es mecánico: `apply` quita los marcadores de las herramientas
  marcadas. No escribas estos bloques a mano: usa el comando `comment`.

- Los enlaces del contenido MDX a una herramienta desactivada pasan a texto:
  `{/* add-doc:link <id> [texto](/en/slug) */}texto`. `apply` los comenta y los
  restaura solo.

Todo el trabajo mecánico lo hace el script
`.claude/skills/add-doc/scripts/add-doc.mjs` (desde la raíz del repositorio):

| Comando                                  | Qué hace                                                                                                                                                                                                                                     |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `status`                                 | Valida `docs/tools.md`, dice qué se activa y qué se desactiva, y lista las referencias pendientes a herramientas desactivadas (tests, enlaces en el código, textos, configuración)                                                           |
| `apply`                                  | Sincroniza el registro con `docs/tools.md`, descomenta las regiones de las herramientas activas, gestiona los enlaces MDX y los imports de iconos, y actualiza el contador del plan                                                          |
| `comment <archivo> <desde> <hasta> <id>` | Comenta las líneas indicadas (1-based, incluidas) entre marcadores de `<id>`                                                                                                                                                                 |
| `verify [--port N]`                      | Arranca `next start` sobre el build y comprueba el SEO: sitemap y `llms.txt` con exactamente las herramientas activas; 404 en página e imagen OG de cada desactivada; ninguna página publicada enlaza ni incluye mensajes de una desactivada |

## Pasos

### 1. Leer el plan

```powershell
node .claude/skills/add-doc/scripts/add-doc.mjs status
```

- Si dice que `docs/tools.md` no es válido (id desconocido, repetido o que
  falta), detente y explícale al usuario qué línea corregir.
- Si no hay nada que activar ni desactivar y no hay referencias pendientes,
  dilo y termina.
- Si hay cambios sin commitear ajenos a esta tarea, avísalo antes de seguir
  para que no se mezclen en el mismo commit.

### 2. Dependencias entre herramientas

Las referencias `[code link]` son llamadas `toolPath("<id>")`,
`getTool("<id>")` o `handoff.put("<id>")` desde una herramienta activa (o
código compartido) hacia una desactivada. **En ejecución lanzan un error**:
`getTool` no encuentra la herramienta. Hoy existen estas:

- `jwt-generator` → `jwt-decoder`
- `regex-library` → `regex-tester` y `regex-builder`
- `sql-er` → `mermaid`

Si aparece alguna, **detente y pregunta al usuario** si activa la herramienta de
destino o desactiva la de origen. No lo decidas tú.

### 3. Aplicar

```powershell
node .claude/skills/add-doc/scripts/add-doc.mjs apply
```

### 4. Tests de las herramientas desactivadas

Vuelve a ejecutar `status` y repasa cada referencia `[test]` y `[unit test]`:

- **E2E** (`src/tests/e2e/block-*.spec.ts`): comenta el bloque `test(...)`
  completo de la herramienta, desde la línea `test(` hasta su `});`.
- **Unitarios**: `status` lista los archivos de test que importan módulos de
  `src/lib/utils` usados **solo** por herramientas desactivadas. Comenta los
  bloques `describe`/`it` que prueban ese módulo. No comentes tests de código
  compartido con herramientas activas, ni los del detector
  (`src/lib/utils/detect/*`): el detector sigue funcionando.
- Si un import queda sin uso solo por los bloques comentados de **una** misma
  herramienta, coméntalo también con su id. Si lo usan varias herramientas
  desactivadas, déjalo (ESLint solo avisa).
- Tests generales (`navigation`, `brand`, `layout`, `tools`, `mobile`) que usen
  una herramienta desactivada: si es una entrada más de una lista de ejemplos,
  pasa la lista a una entrada por línea y comenta solo esa entrada; si el test
  entero es de esa herramienta, coméntalo completo. Menciónalo en el resumen.
- Si todos los tests de un archivo unitario quedan comentados, no hace falta
  nada más: `vitest.config.mts` excluye solo los archivos sin tests activos
  (Vitest fallaría con "No test suite found"). Playwright acepta archivos sin
  tests. Los imports compartidos que queden sin uso en esos archivos solo dan
  avisos de ESLint, no errores.
- Ningún test debe depender de cuántas herramientas hay publicadas (por
  ejemplo, un número mínimo de URLs en el sitemap).

Usa `comment` para cada bloque y, dentro de un mismo archivo, trabaja **de
abajo arriba**: así los números de línea de los bloques que quedan no cambian.
Comprueba los números de línea leyendo el archivo justo antes.

Las regiones de las herramientas que se activan ya las ha descomentado `apply`.

### 5. Textos y configuración

`status` marca como `[text]` y `[config]` los slugs de herramientas
desactivadas que aparecen en mensajes y en `lighthouserc.json`. Además, revisa
a mano que los textos generales no anuncien herramientas desactivadas:

- `src/i18n/messages/{en,es,fr,pt}.json`: `meta.description`, `home.lead`,
  `home.ogSubtitle`, `detector.placeholder` y `about.*`.
- `lighthouserc.json`: sus URLs deben ser de herramientas activas. Si alguna no
  lo es, cámbiala por otra activa del mismo tipo.

Si un texto general menciona una herramienta desactivada, **propón al usuario**
el texto nuevo en los cuatro idiomas y espera su confirmación antes de
cambiarlo. Si cambian `home.title` o `home.ogSubtitle`, regenera la vista previa
de GitHub con `npm run generate:icons`.

### 6. Verificar

Todo debe quedar en verde; si algo falla, corrígelo y repite:

```powershell
npx prettier --write src/config/tools.ts docs/tools.md <archivos de test y MDX tocados>
npm run lint
npm run typecheck
npm test
npm run build
node .claude/skills/add-doc/scripts/add-doc.mjs verify
npx playwright test --workers=2
```

- Si el build falla por un aviso de seguridad de Next.js
  (`SecurityFatalError`), díselo al usuario: hay que actualizar Next antes de
  publicar. No lo actualices sin preguntar.
- `verify` necesita el puerto 3310 libre (o `--port N`).

### 7. Resumen

Termina con:

- Herramientas activadas y desactivadas en esta ejecución, y el total publicado.
- Tests comentados y descomentados, por archivo.
- Enlaces MDX, textos o configuración que hayan cambiado, y lo que haya quedado
  pendiente de decidir.
- El resultado de cada comprobación del paso 6.

No hagas commit: sugiere `/git-up` cuando el usuario quiera subirlo.

## Reglas

- No borres código de herramientas desactivadas ni toques `toolIds`.
- No edites a mano el interior de una región `add-doc:off`: se restaura tal
  cual al reactivar.
- No renombres los ids de `docs/tools.md`: son los del registro.
- El sitio necesita al menos una herramienta activa.
