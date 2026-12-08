---
"@alecsibilia/ui-kit": patch
---

The kit's minimum release age is now 5 days instead of 7: its install check fails only on a third-party pin published less than 5 days ago, and its consumer project installs under a 5-day `minimumReleaseAge`. An app whose `minimumReleaseAge` is longer than 5 days may need to exclude a kit pin until it ages.
