# Sakina source record: KFGQPC Madinah Hafs

- Pinned release: https://github.com/quran-ws/quran-svg/releases/tag/v1.1.1
- Original filenames, byte lengths and SHA-256: https://cdn.quran.ws/svg/pages/v1.1.1/manifest.json, edition `hafs-kfqc`.
- All 604 original SVG streams are unchanged when decompressed. The overlay uses their embedded `ayahPolygon` geometry in each page's own `viewBox`.
- `ayah-metadata.json.gz` is keyed by original `001.json` through `604.json`. Each value is the original UTF-8 file verbatim. Extract a value without adding a newline; it matches the upstream manifest. Compression is for local storage only. Hit testing uses geometric paths in the SVG coordinate space, not JSON coordinates passed directly to the renderer.
- Artwork: King Fahd Glorious Qur'an Printing Complex. Digital terms: https://qurancomplex.gov.sa/mushaf-printing . These are the publisher's terms, not Creative Commons.
- Ayah polygons, per-page JSON and indexes: Quran.ws, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with product-use attribution waiver. The upstream [LICENSE](https://github.com/quran-ws/quran-svg/blob/v1.1.1/LICENSE) and [NOTICE](https://github.com/quran-ws/quran-svg/blob/v1.1.1/NOTICE.md) are included unchanged. MIT tools are not part of the runtime.
- Audio: original Hafs recordings by Mahmoud Khalil Al-Husary and Muhammad Siddiq Al-Minshawi, via Sakina's existing MP3 Quran source and user's saved files. No new audio is bundled. Existing Tanzil, study and font credits remain separate. The technical checks do not constitute scholarly certification.
