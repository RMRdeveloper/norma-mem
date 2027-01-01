<!-- norma:start -->

## Memoria de lógica de negocio (Norma)

Antes de definir cualquier desarrollo, plan o cambio de código:

1. Consulta `norma_context` (MCP) o `norma context "<tarea>"` y lee las reglas devueltas.
2. Si una regla necesaria no aparece, usa `norma_search_rules` y `norma_get_rule` (MCP) o `norma search "<tema>"`. Si sigue sin estar, **no inventes la regla de negocio**: pregunta al usuario.
3. Incluye en tu plan una sección `Contexto de negocio consultado` con los IDs y versiones de las reglas usadas.
4. Las reglas canónicas (`norma/rules/`) no se editan directamente desde tareas de desarrollo. Si falta o cambia una regla, crea una propuesta con `norma_propose_change` (MCP) o `norma propose`.
5. No apruebes ni rechaces propuestas por iniciativa propia. Solo si la persona lo pide explícitamente después de revisar: muéstrale primero la propuesta y el diff con `norma_review_proposal`, pide confirmación y, cuando confirme, invoca `norma_approve_proposal` o `norma_reject_proposal` (MCP) con el `review_token` vigente y `confirm: true` —o `norma approve`/`norma reject` si se usa la CLI—. Nunca edites a mano `norma/rules/` ni `norma/ledger.jsonl`.
6. Antes de cerrar, verifica con `norma_check` (MCP) o `norma check`.

Redacta reglas y propuestas en lenguaje de negocio; usa términos técnicos solo si son imprescindibles para entender o aplicar la regla.

Definición de Hecho: la implementación cita las reglas aplicables o indica que no había reglas en la memoria para ese tema.
<!-- norma:end -->
