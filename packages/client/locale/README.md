---
description: "English UI dictionaries and typed translation functions for Orbit clients."
kind: "package-reference"
---

# @orbit/client-locale

## Summary

Orbit uses English for the web and desktop interfaces. Browser and operating-system preferences have no effect. The Host accepts existing `locale.preference` settings, so users can keep their settings files. The client ignores these values and offers no language picker. User messages, document contents and other literal strings retain their original language.

## Table of Contents

- [Registering a dictionary](#registering-a-dictionary)
- [Dictionary lookup](#dictionary-lookup)
- [Resolving package text](#resolving-package-text)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="registering-a-dictionary"></a>
## Registering a dictionary

Declare the namespace in `LocaleNamespaceMap` and register its complete English dictionary with `ctx.locale.register(namespace, { en })` inside `ctx.effect`. The returned disposer removes that registration. A second registration for an occupied namespace fails.

## Dictionary lookup

`ctx.locale.bind(namespace)` returns a stable translation function. Lookup checks the namespace, then the shared `common` dictionary, then returns the key itself. Named placeholders such as `{name}` retain their original spelling when the caller omits a value. Registering or removing a dictionary updates the renderer.

## Resolving package text

`ctx.locale.resolveText(text)` returns literal strings unchanged and selects the English entry from a package string map. The legacy `setLocale` and `addLanguage` methods leave the English catalog and saved settings unchanged.

<a id="model-experience"></a>
## Model Experience

None, as this plugin supplies English interface text and leaves user messages and source excerpts unchanged.

#### KV Cache effect

Dictionary lookups and renderer updates leave the model request unchanged.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- Custom plugins must supply English entries. The client ignores third-party language packs and keeps previously saved preferences for compatibility.

<a id="dev-note"></a>
### Dev Note

<details>
<summary>Working context for maintainers</summary>

None.

</details>
