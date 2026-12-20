# Errores encontrados en los MCP

Pruebas hechas el 19/12/2026 llamando a las herramientas desde Claude, sin revisar el código de los servidores. Antes de corregir cada punto, reproduce el fallo y añade un test que lo cubra.

Tipos:

- **Error**: la salida es incorrecta.
- **Carencia**: falta algo que la herramienta o sus instrucciones prometen.
- **Mejora**: opcional.

## 1. kitforweb

### KIT-1 · Error · `sql_er`: cardinalidad incorrecta

Entrada:

```sql
CREATE TABLE a (id INTEGER PRIMARY KEY);
CREATE TABLE b (
  id INTEGER PRIMARY KEY,
  a_id INTEGER NOT NULL REFERENCES a(id),
  a2_id INTEGER REFERENCES a(id),
  a3_id INTEGER NOT NULL UNIQUE REFERENCES a(id)
);
```

| Clave foránea                          | Salida actual    | Salida correcta |
| -------------------------------------- | ---------------- | --------------- |
| `NOT NULL`                             | `a \|\|--\|{ b`  | `a \|\|--o{ b`  |
| Admite nulos                           | `a \|\|--o{ b`   | `a \|o--o{ b`   |
| `NOT NULL UNIQUE`                      | `a \|\|--\|\| b` | `a \|\|--o\| b` |
| `UNIQUE` que admite nulos (no probado) | -                | `a \|o--o\| b`  |

Causa: la nulabilidad de la clave foránea se aplica al lado del hijo, y corresponde al lado del padre. `NOT NULL` significa que cada hijo tiene un padre, no que cada padre tenga hijos. El esquema SQL no puede garantizar un mínimo de un hijo, así que ese lado siempre empieza en cero.

Criterio de aceptación: los cuatro casos de la tabla dan la salida correcta, también con claves foráneas declaradas con `ALTER TABLE`.

### KIT-2 · Error · `svg_optimize`: elimina `role="img"`

Entrada:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" role="img" aria-label="X"><title>X</title><path d="M0 0h10v10z"/></svg>
```

El resultado conserva `aria-label` y `<title>`, pero pierde `role="img"`. Afecta a la accesibilidad de los SVG incrustados en el HTML.

Causa probable: el plugin `removeUnknownsAndDefaults` de SVGO borra `role` por defecto. Reproducido en local con SVGO 4, y esta configuración lo corrige:

```js
{
  name: 'preset-default',
  params: {
    overrides: {
      removeUnknownsAndDefaults: { keepRoleAttr: true },
    },
  },
}
```

Intégrala con los `overrides` que ya existan, sin sustituirlos. Aplícala también en la página web si no comparte la configuración.

Criterio de aceptación: `role` se conserva siempre que venga en la entrada.

### KIT-3 · Error menor · `sql_er`: `DECIMAL(4,2)` sale como `DECIMAL(4-2)`

Se lee como una resta. Si el guion se usa porque Mermaid no admite la coma en los tipos, compruébalo y usa `DECIMAL(4_2)` u otro separador válido menos ambiguo.

### KIT-4 · Mejora · `json_to_ts`: nombre raíz por defecto

`root_name` es `User` por defecto, lo que confunde con datos que no son usuarios. Propuesta: `Root`.

### KIT-5 · Mejora · `qr`: parámetro `logo_url`

Hoy el logo solo se puede añadir en la página. Propuesta:

- Parámetro opcional `logo_url`, solo `https`, que viaje en el enlace como URL y no en base64.
- Forzar corrección `H` cuando haya logo.
- Que la imagen la descargue el navegador, no el servidor MCP (riesgo de SSRF).
- Incrustarla como `data:` antes de exportar.
- Si falla la carga, mostrar el QR sin logo y un aviso.

### KIT-6 · Mejora · `webp`: parámetros `quality` y `max_width`

Para que el enlace abra la página ya configurada, como hacen `bcrypt` y `jwt_generator`. La imagen se seguiría abriendo en el navegador.

## 2. CSS Layout Lab

### CSS-1 · Carencia · `find_layout`: falta el layout de página completa con menú lateral

Dos peticiones reales que no devuelven lo que se pide:

1. «Layout de página con header, menú lateral, contenido que ocupa el 100% del alto disponible y footer»
   - Devuelve el holy grail, con un `aside` a la derecha que no se ha pedido.
   - Usa `min-height: 20rem`, así que no ocupa el alto de la pantalla.
2. «header, menú lateral a la izquierda del 20%, contenido y footer a pantalla completa, sin columna derecha»
   - Solo devuelve «Barra lateral y contenido», sin header ni footer.

Propuesta: añadir una receta con `grid-template-areas`, dos columnas (`20% minmax(0, 1fr)`), filas `auto 1fr auto` y `min-height: 100dvh` con `100vh` de respaldo.

Segunda variante, con scroll solo en el contenido: `height: 100dvh`, filas `auto minmax(0, 1fr) auto` y `overflow-y: auto` en `main`.

Criterio de aceptación: las dos peticiones devuelven esta receta en primer lugar.

### CSS-2 · Por confirmar · `GET /mcp` devuelve un error 4xx

Al abrir `https://css-layout-lab.com/mcp` con un GET normal se recibió un error de cliente, sin ver el código exacto. `https://playrxjs.com/mcp` muestra una página informativa en el mismo caso. No afecta a la conexión MCP, que funciona. Un 405 sería válido; si se quiere coherencia entre las webs, mostrar la misma página.

`analyze_css` se ha probado con un caso y no se han visto errores: detectó los problemas y no marcó un `float` aplicado a una imagen.

## 3. Play RxJS

### RX-1 · Carencia · `concatMap` no tiene enlace al playground

Ni `get_operator("concatMap")` ni `find_operators` devuelven un ejemplo para `concatMap`, y sí lo hay para `mergeMap`, `concatAll`, `scan` o `forkJoin`. Las instrucciones del servidor piden dar la página y el playground de cada operador.

Criterio de aceptación: `concatMap` tiene ejemplo, y un test comprueba que ningún operador no obsoleto se queda sin él.

### RX-2 · Carencia · `analyze_code`: dos problemas sin detectar

La descripción dice que detecta suscripciones que nunca se cancelan y `mergeMap` en búsquedas. En este código no avisó de ninguno de los dos:

```ts
const datos$ = interval(1000).pipe(mapTo("a"), shareReplay(1));
datos$.subscribe((a) => {
  of(a).subscribe((b) => console.log(b));
});

buscador$.pipe(mergeMap((q) => buscar(q))).subscribe(
  (r) => console.log(r),
  (e) => console.error(e),
);
```

- La suscripción a `datos$` (un `interval` infinito) nunca se cancela.
- `buscador$` con `mergeMap` es una búsqueda; debería sugerir `switchMap`.

Puede ser un límite intencionado para evitar falsos positivos. Revisa si las reglas solo reconocen ciertos patrones, como nombres en inglés, y amplíalas si es seguro.

Los otros cinco avisos sobre este código fueron correctos.

### RX-3 · Mejora · `find_operators`: peticiones con varios pasos

Petición: «ejecutar secuencias en orden (parrilla, semáforo, salida) y lanzar varios pilotos en paralelo, cada uno con su propio retardo, acumulando la clasificación».

Devuelve `concatMap`, `mergeMap` y `concatAll`. Faltan `scan` (acumular), `timer` o `delay` (retardo) y `concat` (secuencias en orden). Con una petición solo sobre acumular, `scan` sí sale primero.

Propuesta: cubrir cada parte de la petición en lugar de devolver tres operadores parecidos.

### RX-4 · Mejora, en la web · CORS en `/images`

El `vercel.json` de `play-rxjs` no define `Access-Control-Allow-Origin` para las imágenes. Hará falta si kitforweb implementa KIT-5 y carga logos con `fetch` o canvas. Añadir a la regla `/(images|vendor|fonts|brand)/(.*)`:

```json
{ "key": "Access-Control-Allow-Origin", "value": "*" }
```

## Orden recomendado

1. KIT-1 y KIT-2
2. CSS-1 y RX-1
3. KIT-3 y RX-2
4. El resto
