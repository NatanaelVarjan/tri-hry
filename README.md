# Štyri hry na skúšku

Štyri prototypy mobilných hier, ktoré sa ovládajú jedným prstom: Semienko, Pukancová apokalypsa, Svetlonos a Wrongverse.
Statický web bez zostavovania, stačí GitHub Pages. Lokálne: `python -m http.server` a otvor `http://localhost:8000`.

| Súbor | Obsah |
| --- | --- |
| `core.js` | ukladanie, zvuk, vylepšenia, obchod, menu |
| `gfx.js` | spoločná 3D vrstva |
| `semienko.js`, `pukance.js`, `svetlonos.js`, `wrongverse.js` | jednotlivé hry |
| `m/` | 3D modely zabalené ako base64 |

## Použité voľné zdroje

- 3D modely KayKit, Kay Lousberg (kaylousberg.com), CC0
- Three.js r180, MIT
- Phosphor Icons, MIT
- Písma Baloo 2 a Nunito, SIL Open Font License 1.1
