# Bias, accuracy and next steps

## Bias
- Scoring code reads only duties, job dates, degree wording and Excel statements. It has no input for name, age, gender, photo or nationality. Names are used only for display and to order ties, as the rules require.
- Contact details are removed before the model sees the text. Names are not removed, so the model could in principle be influenced while extracting. It cannot set scores, and every claim it makes needs a quote.
- Batch questions about personal traits, or asking who is "best", are refused.

## Accuracy
- The model only extracts. Code applies the Scoring Rules and is unit tested against the examples in them.
- A claim is discarded if its quote is not in the resume, or if the quote does not use the language of the duty (for example, "invoicing" tagged on a budgeting line). Testing showed the smallest model doing this, so none of the 162 was extracted with it; the live app uses it for a new upload only when the other two are out of free quota, and shows which model read each file.
- Job titles and employer types prove nothing on their own.
- Doubt is shown, not resolved silently: Maybe with the missing fact, Unverified gates, unreadable files listed apart.
- Instructions hidden in a resume are flagged and have no route to the score.

## Limits of this version
- Scanned PDFs are reported as unreadable (no OCR).
- The word check can miss a duty described in unusual language.
- Two models share the extraction, so borderline judgements may differ slightly between them.
- Keyword questions match the exact term.
- Batch questions about negations or comparisons ("who has no…", "who has the most…") are declined.
- Not built: reviewer corrections (the one optional item left out).

## Next
OCR for scans; reviewer corrections with a change log; a hand-labelled sample to measure precision and recall per criterion; re-reading every Maybe and top-ranked resume with the stronger model.
