# MAQAM morphological annotations in Sakina

This add-on uses the original, manually annotated root and lemma fields (paper §5.3 and Appendix A), not the other automatically extended or QAC-derived fields, from the dataset **MAQAM: A Richly Annotated Corpus for Quranic Arabic Morphological Analysis and Disambiguation**, © 2026 New York University Abu Dhabi, distributed under **Creative Commons Attribution 4.0 International**. No endorsement is implied. MAQAM's dataset documentation says its source text is from the Tanzil Project (CC BY 3.0). This export does not redistribute any Quran token/surface-form fields from MAQAM. It uses the existing, unchanged Sakina Quran text for display and imports only verse and word positions, root labels, and lexical lemma annotations from MAQAM.

- Authors: Mostafa Saeed, Mohammad Amjad, Mahmoud Kassem, Rawan Bondok, Mayar Nassar, Adel Mahmoud Wizani, Salman Elgamal, Mahmoud Reda, and Nizar Habash (2026).
- Paper: https://aclanthology.org/2026.arabicnlp-main.11/
- Source and dataset rights: https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus
- Pinned source revision: https://github.com/CAMeL-Lab/MAQAM-Quranic-Corpus/commit/2e52c1354a901e998a311c94f43d14c99f467f6f
- Annotation license: https://creativecommons.org/licenses/by/4.0/
- Tanzil text license and source attribution: https://tanzil.net/docs/text_license and https://tanzil.net/

Sakina's changes: select four annotation fields; use existing numeric ayah IDs; align every complete verse after stripping combining marks, tatweel and a few standalone Uthmani marks and matching wasla to plain alef for comparison only. Omit any whole verse whose tokens do not match one-for-one, and skip source rows without a recognized root annotation (the upstream `NTWS` marker is not a root). Package the results in `morph-v1.json.gz`; do not replace the printed page, text or verse order. Listing a shared root reports the source's morphological analysis, not identical interpretation or a religious ruling. The data is provided without warranty.
