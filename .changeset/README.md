# Changesets

Este directorio contiene los *changesets* pendientes de la próxima release de Norma. La configuración está en [`config.json`](config.json) y el procedimiento completo en [06 — Empaquetado, firma y releases](../docs/06-empaquetado-firma-y-releases.md#44-versionado-con-changesets).

- **Crear uno:** `npm run changeset` (interactivo) o `npm run changeset -- --empty` si el cambio no requiere bump de versión. También se puede escribir a mano un `.md` con frontmatter (`"norma-mem": patch`, `minor` o `major`) y el resumen.
- **Resumen:** escribir el texto en inglés; se usa para generar `CHANGELOG.md`. Las notas oficiales bilingües siguen viviendo en `docs/release-notes/vX.Y.Z.es.md` y `.en-US.md`.
- **Versionar:** `npm run version` consume los changesets y actualiza `package.json`, `package-lock.json` y `CHANGELOG.md`.
- **Etiquetar:** tras commitear la versión y las notas bilingües, `npm run release:tag` crea la etiqueta local `vX.Y.Z` (paquete privado: no publica en npm ni hace push). El push de la etiqueta dispara `release.yml`.
- No editar a mano los changesets ya consumidos: se eliminan al versionar.
