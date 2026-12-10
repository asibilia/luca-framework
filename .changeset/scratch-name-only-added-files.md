---
"@luca/engine": patch
---

The leftover scan's scratch-name rule now judges only files a ticket adds (#964). A file the base branch already has, such as a tracked `temp-files.test.ts` the ticket edits, is no longer flagged as "a scratch file". A rename is still judged by its new name, and the tool-leftover rules (logs, `.orig`, `.DS_Store`, `coverage/`) still check edited tracked files.
