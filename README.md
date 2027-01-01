<p align="center"><img src="assets/icon.png" width="112" alt="Cell icon"></p>

<h1 align="center">Cell Browser</h1>

<p align="center">A small, simple Chromium-based browser with no telemetry.</p>

<p align="center"><b>English</b> · <a href="README.id.md">Bahasa Indonesia</a></p>

Cell is a desktop browser built on Electron. Tabs and the address bar share a single toolbar row, and most extra features are optional: you turn on only the ones you want in Settings. The interface is available in English and Indonesian.

> **Status:** early version (0.1.0). It is developed and tested on macOS. Windows support is in the code but has not been tested on a real Windows machine, and Linux is untested. There is no installer yet, so you run it from source.

<p align="center"><img src="assets/screenshots/main-en.webp" width="840" alt="Browsing in Cell, with tabs and the address bar in one row"></p>

<table>
  <tr>
    <td width="50%"><img src="assets/screenshots/newtab-en.webp" alt="New tab page with a clock, tasks and a sticky note"></td>
    <td width="50%"><img src="assets/screenshots/settings-en.webp" alt="Ad blocker settings"></td>
  </tr>
  <tr>
    <td align="center"><b>New tab page</b> with optional widgets and background</td>
    <td align="center"><b>Settings:</b> ad blocker levels</td>
  </tr>
</table>

<p align="center"><sub>Page shown: <a href="https://en.wikipedia.org/wiki/Cell_(biology)">Cell (biology)</a> on Wikipedia, CC BY-SA 4.0.</sub></p>

## Getting started

You need [Node.js](https://nodejs.org) 22.12 or newer, npm and Git.

```bash
git clone https://github.com/iskaelcom/cell.git
cd cell
npm install
npm start
```

## Features

Features marked *(optional)* are off by default. Turn them on in Settings.

### Ad and tracker blocking
- **Blocking levels:** Soft, Medium, Hard, or Custom, with a different level per site if you need it
- **YouTube video ads:** blocked from the Medium level up
- **Block an element:** pick an ad or annoying box on a page and hide it
- **Your own filters:** write rules in the usual ad blocker syntax
- **Hide cookie banners** *(optional)*
- **Clean links:** tracking parameters such as `utm_source`, `fbclid` and `gclid` are removed before a page opens, and ⇧⌘C copies a clean link

### Privacy and security
- **Private windows or tabs:** history, cookies and cache are erased on close. Private data can be shared, separate per window, or separate per tab
- **Private lock** *(optional)*: a password locks private windows when you switch away, after a set time, or instantly with ⌘;
- **Automatic private lock** *(optional)*: also locks when your computer locks, sleeps or sits idle, and pauses private video and audio
- **Passwords** *(optional)*: saved encrypted on your device and filled only when you click. Includes a strong password generator, CSV import and export, and Touch ID on Mac to view or copy
- **HTTPS-only mode:** warns you before opening a site that does not support HTTPS
- **Insecure site warning:** the address bar marks sites that do not use HTTPS
- **Lookalike address warning:** marks addresses that imitate a well-known site, for example with letters from another alphabet
- **Pop-up blocker:** sites cannot open windows on their own, except well-known ones like Google. Allow any other site with one button in the address bar
- **Redirect guard:** a page that tries to send you to an ad is held first, and you decide whether to continue
- **Camera and microphone indicator:** a red icon on any tab using them, with a click to stop it
- **Link address:** point at a link to see where it leads
- **Certificate warning:** explains what is wrong, and lets you continue to your own router or local server
- **Third-party cookies** are not sent, so sites embedded in a page cannot follow you with them. You can allow them per site
- **Address bar suggestions** come from your own history and bookmarks. What you type is not sent to a search engine until you press Enter
- **DNS over HTTPS:** Cloudflare, Quad9, Google, AdGuard, OpenDNS, or your own server
- **Proxy** *(optional)*: use an HTTP or SOCKS5 proxy for Cell only
- **WebRTC IP protection** *(optional)*: sites cannot use video call features to see your local IP address or the real one behind a VPN
- **Per-site controls:** camera, microphone, location and notification permissions, plus a JavaScript switch
- **Clear data:** for one site, or automatically when Cell closes *(optional)*

### Tabs and windows
- **Tabs in the toolbar:** tabs and the address bar share one row
- **Command palette (⌘K):** search open tabs, commands, bookmarks and history in one box
- **Pinned tabs** that come back when Cell starts
- **Tab sound icon:** see which tab is playing audio and mute it with a click
- **Drag tabs** to reorder them, or drag one out to move it to another window
- **Select several tabs:** ⌘-click or ⇧-click, then close, pin, or move them to a workspace together
- **Rename and lock tabs:** give a tab your own name, or lock it so it cannot be closed by accident
- **Search all tabs (⌥⌘F):** find text inside every open tab
- **Back button history:** right-click or hold the button to jump to a specific page
- **⌃Tab to the most recently used tab** *(optional)*
- **Recently closed and duplicate:** reopen any recently closed tab from a list, or copy a tab together with its back history
- **Session restore,** including after a crash, plus window size and position
- **Unsaved changes warning** before closing a tab, a window or Cell
- **Split view** *(optional)*: two pages side by side in one tab
- **Workspaces** *(optional)*: separate sets of tabs, for example Work and Personal
- **Memory usage:** see how much memory each tab uses and put heavy ones to sleep
- **Tab sleep** *(optional)*: unused tabs are released from memory
- **Phone view** *(optional)*: open a tab at the size of an iPhone, Samsung, tablet, or your own custom size, with the mobile version of the site
- **Link to text:** select text, right-click, and copy a link that leads straight to it
- **Link peek** *(optional)*: ⇧-click a link to preview it in a floating window
- **Duplicate tab notice** *(optional)*

### Reading and media
- **Reader mode:** articles without clutter, with adjustable text size, font and theme
- **Picture-in-Picture:** keep a video floating while you do something else
- **Floating piece** *(optional)*: detach one part of a page, such as a score, chat, or chart, into a small window above all apps. It stays live and clickable
- **Autoplay blocking** *(optional)*: video and audio with sound wait until you click the page, with exceptions per site
- **Highlights** *(optional)*: mark text in four colors and see it again when you return to the page
- **Read aloud** *(optional)*: uses your system's built-in voices
- **Resume reading** *(optional)*: long articles reopen where you left off
- **Reading list** *(optional)*: save pages for later
- **Zoom** remembered for each site
- **Find in page (⌘F)** and **print or save as PDF (⌘P)**
- **Right-click and copy:** allow them again on sites that turn them off
- **Archived versions:** look for a copy of a missing page on the Wayback Machine
- **Dangerous file warning:** Cell asks before opening a download that can run programs, especially one with a misleading name like `invoice.pdf.exe`
- **Restore unsent text** *(optional)*: text you had not sent is offered again if the page reloads or closes. Stored encrypted on your device for up to 7 days
- **Readable JSON:** JSON data is shown in color and can be collapsed

### Tools
- **Screenshots:** the visible area, a selected area, or the full page, from the toolbar icon or a shortcut
- **Screenshot frames** *(optional)*: a colored background, shadow and window bar around the image
- **Screenshot markup:** add arrows, boxes and text, change the frame, or hide private parts before sharing
- **Record a tab as video** *(optional)*: the picture and sound of one tab, optionally with your microphone or with no sound, saved as MP4
- **Copy text from an area:** drag over part of a page to copy the text in it, even inside images. Read on your device (macOS only)
- **Read QR codes:** right-click a QR code on a page to see its address before opening it. Read on your device (macOS only)
- **Search with an image:** right-click an image to look for its source on Google Lens, or crop any part of a page to search it right away. Screenshots can be searched too. You can choose Yandex, or both, in Settings
- **Color picker:** click any point on a page to copy its color code
- **Save tables as CSV:** right-click a table on a page, then open it in Excel or Numbers
- **Save pages for offline:** a single HTML file with its images included, readable in any browser without internet
- **Download all images:** pick images on a page and save them to one folder at once
- **Downloads:** pause and resume, even after reopening Cell, with progress and history in one panel
- **Faster large downloads** *(optional)*: splits a file into 4 parts, with a download queue and a speed limit
- **Download videos from pages** *(optional)*: pick the quality and save as MP4; not for YouTube or DRM-protected videos
- **Folder per file type** *(optional)*: images, documents, videos, and audio go to their own folders
- **Search engines:** Brave Search, DuckDuckGo, Startpage, Google, or add your own. Right-click selected text to search for it
- **Paste and go:** right-click the address bar to open the address on your clipboard
- **Send to phone:** a QR code created on your device
- **Screen sharing and HTTP login:** share your screen in video calls, and sign in to routers, NAS devices and office sites
- **Site notes** *(optional)*: a small note for each site, saved as you type
- **Address bar calculator:** type `250000*12` and see the result
- **Search keywords** *(optional)*: `yt cats` searches YouTube directly, and you can add your own
- **Site limits** *(optional)*: a daily time budget or blocked hours for distracting sites
- **Macros** *(optional)*: record clicks and typing, replay them, repeat them for each row of a CSV file, and save text from pages to CSV

### Look and feel
- **Toolbar color** that follows the site or uses a color you choose, with light and dark appearance
- **Custom toolbar:** choose the buttons and their order
- **Custom shortcuts:** choose your own key combinations in Settings
- **Focus mode (⇧⌘F):** hides the toolbar until you move the pointer to the top
- **Polish** *(optional)*: change a site's colors and font, hide parts of it, or add your own CSS
- **New tab page** *(optional)*: clock, favorite sites, sticky notes, to-dos, prayer times for Indonesian cities, and a color, gradient or image background
- **Trackpad gestures** *(optional)*: swipe to go back or forward, pull down to reload

### Bookmarks and data
- **Bookmarks:** nested folders, drag and drop, a bookmarks bar, and undo after deleting
- **History:** search and remove past pages (⌘Y)
- **Trails** *(optional)*: see which page led you to each page, shown as a tree, and continue from any point. Name a trail, pin it, or reopen all of its pages
- **Reading Memory** *(optional)*: find pages you have read by what they said, for example "lasagna recipe last week". The text is stored only on your computer
- **Import** bookmarks and history from Chrome, Edge, Brave, Arc or Safari, or bookmarks from an HTML file
- **Export** bookmarks to a standard HTML file
- **Backup and restore** in a single file. Passwords are not included

## Keyboard shortcuts

On Windows and Linux, use Ctrl instead of ⌘ and Alt instead of ⌥.

Most of them can be changed in Settings → Shortcuts.

| Action | Shortcut |
|---|---|
| New tab / new window | ⌘T / ⌘N |
| Private window | ⇧⌘N |
| Reopen closed tab | ⇧⌘T |
| Address bar | ⌘L |
| Command palette | ⌘K |
| Find in page | ⌘F |
| Search all tabs | ⌥⌘F |
| Bookmark this page | ⌘D |
| Copy clean link | ⇧⌘C |
| Reader mode | ⌥⌘R |
| Focus mode | ⇧⌘F |
| Screenshot: visible area / selected area / full page | ⇧⌘S / ⌥⌘S / ⌥⇧⌘S |
| Settings | ⌘, |

## Your data

Cell has no account, no sync and no analytics. Settings, history, bookmarks and notes stay on your computer (on macOS, in `~/Library/Application Support/Cell`).

**Saved passwords** are encrypted on your computer. The encryption key is kept by your operating system (the macOS Keychain), and passwords are never sent anywhere except to the site when you choose to fill them. Site addresses are stored unencrypted. If you export passwords to CSV, that file is not encrypted, so delete it after use.

Besides the sites you open, Cell makes these connections:

- **Filter lists** for the ad blocker are downloaded from their maintainers, such as EasyList and uBlock Origin.
- **DNS over HTTPS** is set to Automatic with Cloudflare by default. You can change the provider or turn it off in Settings.
- **web.archive.org** receives a page's address only if you choose to view its archived version.
- **Google Lens or Yandex** receives an image's address only if you choose to search with that image. If you crop part of a page or search from a screenshot, that picture is sent to the engine you chose.

## Known limitations

- No Chrome extensions
- No passkeys
- No DRM playback, so services such as Netflix will not work
- Saved passwords cannot be filled in login forms inside iframes or popup windows
- No automatic updates

## Reporting bugs and suggesting ideas

Open an issue on [GitHub Issues](https://github.com/iskaelcom/cell/issues), in English or Indonesian. For a bug, please include:

- your operating system and its version
- the Cell version (Settings → About Cell)
- the steps that cause the problem, and the site address if it only happens on one site

Reports from Windows and Linux are especially useful, since Cell has not been tested there. Please leave out passwords and other private information.

## Project structure

| Folder | Contents |
|---|---|
| `src/main` | Main process: windows, tabs, blocker, storage |
| `src/preload` | Bridges between pages and the main process |
| `src/renderer` | Toolbar, panels, and Cell's own pages |
| `src/locales` | Translations |
| `docs` | Technical notes on how each feature works |

The source strings and code comments are in Indonesian. The technical notes ([docs](docs/README.md)), the plan ([TODO.md](TODO.md)) and the product document ([PRD.md](PRD.md)) are in Indonesian too.

## Built with

[Electron](https://www.electronjs.org) · [Ghostery Adblocker](https://github.com/ghostery/adblocker) · [Mozilla Readability](https://github.com/mozilla/readability) · [Mediabunny](https://mediabunny.dev) · [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) · [tldts](https://github.com/remusao/tldts)

## License

Copyright © 2026 Iskandar Dzulkarnain. Cell is free software under the [GNU General Public License v3.0](LICENSE). You may use, change and share it, but if you distribute a modified version, you must make its source code available under the same license. Cell comes with no warranty.
