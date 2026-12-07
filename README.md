<p align="center">
  <img src="docs/banner.svg" alt="Antikit: the free project toolkit for After Effects" width="100%">
</p>

<p align="center">
  <a href="https://bxldia.github.io/antikit/"><b>Website &amp; live demo</b></a> ·
  <a href="#install">Install</a> ·
  <a href="#how-to-use">How to use</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/Bxldia/antikit/issues">Report a bug</a> ·
  <a href="#about-me">About me</a>
</p>

<p align="center">
  <img alt="Version" src="https://img.shields.io/badge/version-0.1.0-B6A6F0?style=flat-square&labelColor=18181B">
  <img alt="After Effects" src="https://img.shields.io/badge/After%20Effects-2024%2B-B6A6F0?style=flat-square&labelColor=18181B">
  <img alt="Windows" src="https://img.shields.io/badge/Windows-tested-B6A6F0?style=flat-square&labelColor=18181B">
  <img alt="macOS" src="https://img.shields.io/badge/macOS-untested-8E8A83?style=flat-square&labelColor=18181B">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-B6A6F0?style=flat-square&labelColor=18181B">
  <img alt="Made with AI" src="https://img.shields.io/badge/made%20with-AI-B6A6F0?style=flat-square&labelColor=18181B">
</p>

---

## What is Antikit?

**Antikit is a free toolkit panel for Adobe After Effects, made for editors.** It does the small jobs you repeat in every project: folders, cleaning up, precomps, new layers, aligning, label colours, splitting text. One click each, one <kbd>Ctrl</kbd>+<kbd>Z</kbd> to undo.

It's the sibling of [Antik](https://github.com/Bxldia/antik), the graph editor: same look, same lavender, same idea. A few tools done really well, in a panel that looks and feels good.

## Features

| | |
| --- | --- |
| **Project setup** | **Folders** builds Scenes › Visuals, Audio › Sound Design and Compositions (or reuses the ones you have). New comps land in Compositions by themselves; a comp you move out stays where you put it. |
| **Live project view** | A small tree of your real project. Items the active comp uses are marked *in timeline*, the rest *unused*. |
| **Clean up** | Deletes everything the active comp doesn't use, after telling you exactly what and how much. Your setup folders stay. One Undo brings it all back. |
| **Precomp · Decomp · Rename** | Precomp the selection, put a precomp's layers back into the comp (timing, parents and expressions included), rename layers as `Name 01, 02 …`. |
| **Create** | Text, Solid, Adjustment, Null, Shape, Camera, Light: as long as your selection and right above it. A new Null becomes the parent of the selection (<kbd>Alt</kbd> = without). |
| **Align** | Nine points: the centre of each selected layer lands on that point of the comp, even rotated, scaled or parented layers. Anchor mode moves the anchor point instead, without the layer jumping. |
| **Labels** | Colour the selected layers or project items in one click. Your own colours and names go straight into After Effects' label settings, so the timeline shows them right away. |
| **Split & Merge text** | Split a text layer into one layer per word or letter, pixel-exact: alignment, paragraph text, mixed styles, parents and text animators keep working. Merge puts them back into one layer. |
| **Make it yours** | Drag sections to reorder them or put two side by side, drag their edges to resize, hide what you don't use. Your accent colour, background photo, previews on or off. |
| **Responds to its panel** | Wide, narrow, compact: Antikit follows the panel size you give it in After Effects. |
| **Find anything** | <kbd>Ctrl</kbd>+<kbd>K</kbd> searches every tool, <kbd>Ctrl</kbd>+<kbd>1</kbd> / <kbd>2</kbd> switch pages. |

**Try it without installing:** the [live demo](https://bxldia.github.io/antikit/#demo) runs the real panel in your browser (without After Effects, the buttons only show what they would do).

## Install

You need **After Effects 2024 or newer** (Split needs 24.3+, Merge 25.1+). No admin rights, no ZXP installer, no account. Paste one line, then restart After Effects and open **Window › Extensions › Antikit**.

**Windows:** open **PowerShell** (press <kbd>Win</kbd>, type `PowerShell`, press <kbd>Enter</kbd>) and paste:

```powershell
irm https://raw.githubusercontent.com/Bxldia/antikit/main/install.ps1 | iex
```

**macOS:** open **Terminal** and paste:

```bash
curl -fsSL https://raw.githubusercontent.com/Bxldia/antikit/main/install.sh | bash
```

> [!WARNING]
> **macOS is not tested yet.** If you try it, please [report how it went](https://github.com/Bxldia/antikit/issues/new?template=mac_test.md).

**Update:** paste the same line again. Your layout and settings are kept.

<details>
<summary><b>What the installer does</b></summary>

1. Copies the `extension` folder to
   - Windows: `%APPDATA%\Adobe\CEP\extensions\antikit`
   - macOS: `~/Library/Application Support/Adobe/CEP/extensions/antikit`
2. Sets `PlayerDebugMode = 1` for CEP 9 to 16 (Windows: `HKCU\Software\Adobe\CSXS.<n>`, macOS: `com.adobe.CSXS.<n>`), for your user only.

Step 2 is needed because Antikit isn't shipped as a signed ZXP yet; After Effects only loads unsigned panels with this setting. Antik uses the same setting.

</details>

### Uninstall

Close After Effects and paste one line:

```powershell
Remove-Item -Recurse -Force "$env:APPDATA\Adobe\CEP\extensions\antikit"
```

```bash
rm -rf ~/Library/Application\ Support/Adobe/CEP/extensions/antikit
```

## How to use

Antikit has two pages: **Layers** (Setup, Create, Align, Labels) and **Text** (Split & Merge). Every button works on what you have selected in After Effects, and every click is one undo step.

| Action | Windows | macOS |
| --- | --- | --- |
| Search all tools | <kbd>Ctrl</kbd>+<kbd>K</kbd> | <kbd>Cmd</kbd>+<kbd>K</kbd> |
| Switch page | <kbd>Ctrl</kbd>+<kbd>1</kbd> / <kbd>2</kbd> | <kbd>Cmd</kbd>+<kbd>1</kbd> / <kbd>2</kbd> |
| Undo the last Antikit action | **Undo** in the message, or <kbd>Ctrl</kbd>+<kbd>Z</kbd> in AE | **Undo** in the message, or <kbd>Cmd</kbd>+<kbd>Z</kbd> in AE |
| Null without parenting, Camera/Light without dialog | <kbd>Alt</kbd>+click | <kbd>Option</kbd>+click |
| Rearrange sections | drag a section by its title (above, below, beside another, or onto a tab) | same |
| Resize a section | drag its bottom edge or the line between two sections (double-click = reset) | same |

The **gear** opens the settings: layout, previews, which sections to show, accent and background colour, background photo, wordmark.

## Project structure

```
extension/            the panel that gets installed
  CSXS/manifest.xml   CEP manifest (AE 2024+)
  client/index.html   panel UI (HTML, CSS and JS in one file)
  client/js/bridge.js the only way from the panel to After Effects
  host/antikit.jsx    ExtendScript: every tool, one undo group per click
  icons/              panel icons
docs/                 website, live demo and the images of this README
tools/                build-demo.ps1 (live demo), build-icons.ps1 (share image, touch icon)
install.ps1 / .sh     installers for Windows and macOS
```

## Development

1. Clone the repo and run `powershell -ExecutionPolicy Bypass -File install.ps1` (it installs the files next to it).
2. After changing files: close and reopen the panel.
3. Rebuild the live demo: `powershell -ExecutionPolicy Bypass -File tools\build-demo.ps1`.
4. To debug, add a `.debug` file to `extension/` for the extension `com.exyzua.antikit.panel`. It's ignored by git, so it never ships.

`host/antikit.jsx` is ES3 (no `JSON`, no nested `?:`). Bug reports and pull requests are welcome.

## Roadmap

- [x] Layers page: Setup, Create, Align, Labels
- [x] Text page: Split into words or letters, Merge
- [x] Make it yours: layout, side by side, resize, colours, background photo
- [ ] Test on macOS (help wanted)
- [ ] Signed ZXP package

## About me

<img src="docs/bel.jpg" alt="Bel" width="96" align="left" style="border-radius:50%; margin-right:16px">

**Hey, I'm Bel** (exyzua), an AMV editor. I've been editing for many years, and with every edit I try to get a little better. Along the way, different extensions have helped me simplify my workflow.

I always wanted to build something of my own. With the help of AI, I made that possible: first [Antik](https://github.com/Bxldia/antik), the graph editor, and now Antikit. The idea, the references and every decision are mine; AI helped me turn them into code, design and docs. Everything is open to read here.

<br clear="left">

### Find me

<p>
  <a href="https://www.youtube.com/@exyzua"><img alt="YouTube @exyzua" src="https://img.shields.io/badge/YouTube-@exyzua-FF0033?style=for-the-badge&logo=youtube&logoColor=white&labelColor=18181B"></a>
  <a href="https://www.tiktok.com/@exyzua"><img alt="TikTok @exyzua" src="https://img.shields.io/badge/TikTok-@exyzua-FE2C55?style=for-the-badge&logo=tiktok&logoColor=white&labelColor=18181B"></a>
  <a href="https://www.instagram.com/exyzua/"><img alt="Instagram @exyzua" src="https://img.shields.io/badge/Instagram-@exyzua-DD2A7B?style=for-the-badge&logo=instagram&logoColor=white&labelColor=18181B"></a>
  <a href="https://payhip.com/exyzua"><img alt="Payhip exyzua" src="https://img.shields.io/badge/Payhip-exyzua-B6A6F0?style=for-the-badge&logo=shopify&logoColor=white&labelColor=18181B"></a>
  <a href="https://linktr.ee/exyzua"><img alt="Linktree exyzua" src="https://img.shields.io/badge/Linktree-exyzua-43E55E?style=for-the-badge&logo=linktree&logoColor=white&labelColor=18181B"></a>
  <img alt="Discord bxldia" src="https://img.shields.io/badge/Discord-bxldia-5865F2?style=for-the-badge&logo=discord&logoColor=white&labelColor=18181B">
</p>

**Gaming**, as **Beldia**:

<p>
  <a href="https://guns.lol/beldia"><img alt="guns.lol beldia" src="https://img.shields.io/badge/guns.lol-beldia-9B5CF6?style=for-the-badge&labelColor=18181B"></a>
  <a href="https://x.com/Bxldia"><img alt="X @Bxldia" src="https://img.shields.io/badge/X-@Bxldia-E7E9EA?style=for-the-badge&logo=x&logoColor=white&labelColor=18181B"></a>
</p>

## License

[MIT](LICENSE) © 2026 exyzua. Free to use, change and share.

<p align="center"><sub>© Created by exyzua</sub></p>
