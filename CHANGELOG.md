# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [1.0.1] - 2026-09-06

### Fixed

- After deleting every line item, `ensureAtLeastOneRow()` re-added a blank placeholder row using `addItemRow()`'s own default (`qty: 1`), but `renderPreview()`'s "no real items yet" check specifically looked for `qty === 0`. As a result, editing any other field on the form (seller name, dates, notes, etc.) after clearing all line items caused a phantom "Untitled item" line (Qty 1, $0.00) to reappear in the invoice preview instead of the intended "No line items yet — add one on the left" message. Fixed by having the auto-inserted placeholder explicitly use `qty: 0`, matching the emptiness check it's meant to satisfy. The "Add item" button's own default (`qty: 1` for a manually added row) is unchanged.
