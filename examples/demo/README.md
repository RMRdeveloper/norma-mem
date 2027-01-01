# Demo de Norma — workspace de ejemplo

[English version](README.en-US.md)

Este directorio es un **workspace Norma real** listo para probar la CLI, el servidor MCP y el flujo de gobernanza. Los datos, nombres y políticas son ficticios.

No es un directorio `norma/` del producto: es un workspace completo con su propio `norma/` interno, fuera de la memoria local del repositorio. Puedes copiarlo a una carpeta temporal y experimentar sin tocar el repositorio.

## Qué contiene

- `norma/config.json` con `locale: "es"`; el idioma de la interfaz se puede cambiar en cualquier invocación con `--lang en-US`.
- `AGENTS.md` con el bloque de protocolo para agentes de código.
- **7 reglas activas** en español e inglés; `REG-FAC-002` está en versión 2 tras una actualización aprobada.
- **5 tipos de relación** declarados en el canon: `exception_to`, `part_of`, `depends_on`, `related_to` y `refines`.
- **12 propuestas**: 7 `create` aprobadas, 1 `update` aprobada, 1 `update` rechazada y **3 pendientes** para probar decisiones.
- `norma/ledger.jsonl` con una cadena de 9 decisiones verificable por hash.

### Reglas

| ID | Idioma | Título | Versión | Relaciones |
|---|---|---|---:|---|
| `REG-DEV-001` | ES | Devoluciones dentro de 30 días | 1 | — |
| `REG-DEV-002` | ES | Plazo reducido en rebajas | 1 | `exception_to` → `REG-DEV-001` |
| `REG-FAC-000` | EN | Billing policy for online orders | 1 | — |
| `REG-FAC-001` | EN | Invoice issued at shipment | 1 | `part_of` → `REG-FAC-000` |
| `REG-FAC-002` | EN | Credit note for refunded orders | 2 | `depends_on` → `REG-FAC-001`; `related_to` → `REG-DEV-001` |
| `REG-PRE-001` | ES | Descuento máximo por pedido | 1 | — |
| `REG-PRE-002` | ES | Descuento extraordinario en campañas | 1 | `refines` → `REG-PRE-001` |

### Propuestas pendientes

| Propuesta | Tipo | Regla | Resumen |
|---|---|---|---|
| `P-0010` | `update` | `REG-PRE-001` | Cambia el límite general de descuento manual del 15 % al 20 %. |
| `P-0011` | `create` | `REG-FAC-003` | Nueva regla en inglés sobre notas de crédito por devoluciones parciales; se relaciona con `REG-FAC-001` y `REG-FAC-002`. |
| `P-0012` | `deprecate` | `REG-PRE-002` | Depreca la regla de descuento extraordinario en campañas sin borrar su contenido. |

## Probar sin modificar el repositorio

Copia la demo a una carpeta temporal y ejecuta los comandos desde allí:

```bash
cp -R examples/demo /tmp/norma-demo
cd /tmp/norma-demo

norma check
norma list --status all
norma search "devoluciones rebajas"
norma search "credit note refunds" --lang en-US
norma context "devoluciones de pedidos" --lang es
norma context "invoice refund credit note" --lang en-US
norma show REG-FAC-002
norma review
norma review P-0010
norma review P-0011
norma review P-0012
```

`norma check` debe responder `Sin errores ni avisos` (en `en-US`, `No errors or warnings`) con 7 reglas activas, 3 propuestas pendientes y 9 entradas del ledger.

Para practicar una decisión en la copia temporal:

```bash
norma approve P-0010 --by "Tu Nombre"
norma reject P-0011 --by "Tu Nombre" --reason "Falta revisar el alcance de las devoluciones parciales"
norma approve P-0012 --by "Tu Nombre"
norma check
```

Aprobar `P-0010` actualiza `REG-PRE-001` a v2; aprobar `P-0012` depreca `REG-PRE-002` y la conserva en el historial; rechazar `P-0011` no crea `REG-FAC-003`. Cada decisión añade una entrada al ledger. La propuesta rechazada `P-0009` de la historia ya ilustra un rechazo sobre `REG-PRE-001` sin modificar la regla.

También puedes abrir tu chat de gestión en `/tmp/norma-demo` con el servidor MCP `norma mcp --root /tmp/norma-demo` y pedir, por ejemplo: «Muéstrame las propuestas pendientes», «Revisa `P-0010` y muéstrame el diff» o «Verifica la memoria». Para un agente de código que solo consulta, revisa o verifica usa `norma mcp --read-only --root /tmp/norma-demo` (o `--no-approve` si además debe crear propuestas); el perfil completo se reserva al chat de gestión de la persona. El flujo por chat y la referencia de la CLI están en la [guía de usuario (ES)](../../docs/usuario/guia.es.md) y en la [user guide (en-US)](../../docs/usuario/guia.en-US.md).

## Reglas de convivencia

- No edites a mano `norma/rules/`, `norma/proposals/` ni `norma/ledger.jsonl` de un workspace real: los cambios se hacen con propuestas y decisiones registradas.
- Si pruebas en `examples/demo/` directamente, recuerda que aprobar o rechazar modifica archivos versionados del repositorio.
- La búsqueda es léxica y no traduce reglas: las consultas en español encuentran reglas escritas en español y las consultas en inglés encuentran reglas escritas en inglés salvo que compartan etiquetas o términos. Usa `--lang en-US` para cambiar el idioma de la interfaz, no el contenido de las reglas.

## Más información

- [README principal (ES)](../../README.md) · [README (en-US)](../../README.en-US.md)
- [Guía de usuario (ES)](../../docs/usuario/guia.es.md) · [User guide (en-US)](../../docs/usuario/guia.en-US.md)
- [06 — Empaquetado, firma y releases](../../docs/06-empaquetado-firma-y-releases.md)
- [03 — Modelo de datos y formatos](../../docs/03-modelo-de-datos-y-formatos.md)
