---
id: REG-FAC-001
title: Invoice issued at shipment
status: active
version: 1
owner: Finance
tags:
  - invoicing
  - billing
scope:
  - store
relations:
  - type: part_of
    target: REG-FAC-000
updated_at: "2027-01-01"
approved_by: Marcus Lee
---

An invoice is issued automatically when an order is marked as shipped. The invoice uses the billing data confirmed at checkout and is sent by email to the customer.
