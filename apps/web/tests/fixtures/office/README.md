# Binary Office fixtures

`preview.doc`, `preview.xls`, and `preview.ppt` contain `Office preview file`. They use the `one-page.doc`, `one-sheet.xls`, and `one-slide.ppt` fixtures from [LibreOffice Kit](https://github.com/hosted-ai/orbit-libreoffice-kit), exported from Harness-authored OOXML with LibreOffice 26.8.0.3 using the Word, Excel, and PowerPoint 97 filters. The source documents retain the Harness MIT license.

The browser regression reads these committed OLE files and verifies actual conversion and selectable PDF text. The four-character sample text was replaced in place with the English word "file" to preserve the Office record offsets. They contain no user documents and require no Office application or fixture generator during tests. They cover simple legacy imports, not complex-document fidelity.
