---
id: REG-FAC-002
title: Credit note for refunded orders
status: active
version: 2
owner: Finance
tags:
  - refunds
  - invoicing
scope:
  - store
relations:
  - type: depends_on
    target: REG-FAC-001
  - type: related_to
    target: REG-DEV-001
updated_at: "2027-01-01"
approved_by: Marcus Lee
---

When a refund is approved for a shipped order, a credit note is issued for the refunded amount and linked to the original invoice. The credit note is sent to the customer together with the refund confirmation. Refunds are returned to the original payment method within five business days; online orders are not refunded in cash.
