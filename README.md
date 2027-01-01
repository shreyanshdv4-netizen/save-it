# Save It

**Save It** is a fast, offline-first Windows desktop library for storing your favorite **AI prompts**, **terminal commands**, and **reusable code blocks** — featuring dynamic `{{variable}}` fill-in, offline 15-language syntax highlighting, instant fuzzy + exact search, one-tap copy, and optional **Google Sign-In + Cloud Firestore sync** built with an Electron-safe system-browser loopback PKCE OAuth flow.

## Download for Windows

- **Universal 32-bit & 64-bit Windows Installer (`ia32` + `x64` NSIS `setup.exe`)**: [**Download `Save-It-Setup-1.0.5.exe`**](https://github.com/shreyanshdv4-netizen/save-it/releases/latest/download/Save-It-Setup-1.0.5.exe)
  - *Single installer containing both native **32-bit (`x86`)** and native **64-bit (`x64`)** builds — automatically detects your Windows edition and installs the matching native architecture.*
- **All Releases**: [https://github.com/shreyanshdv4-netizen/save-it/releases](https://github.com/shreyanshdv4-netizen/save-it/releases)

---

## Key Features

- **Windows 11 Inspired 3-Pane Desktop UI & Modern Setup Control Center**:
  - **Left Sidebar**: Categories (`All Items`, `AI Prompts`, `Terminal Commands`, `Code Snippets`, `Favorites`), clickable `#tags` with live item counts, JSON Backup Import/Export, Dark/Light theme toggle (defaults to Dark mode), Setup Control Center button, and Google Account / Cloud Sync status card.
  - **Middle List Pane**: Instant offline search (`Ctrl+K`), language filter, sort selector (`Recently Updated`, `Most Used`, `Alphabetical`), and compact cards with category badges, language pills, favorite stars, and a direct **one-tap Copy** button on every card.
  - **Right Detail & Editor Pane**: Clean Quick-Start Command Center when empty, syntax-highlighted preview with line numbers, line/word/character metrics, usage counter (`Copied X times`), prominent one-tap copy with toast confirmation, and an integrated Create/Edit mode (`Ctrl+N` / `Ctrl+S`).
- **Smart `{{variable}}` Fill-In**:
  - Automatically detects `{{placeholder}}` variables inside AI prompts and terminal commands.
  - Renders inline inputs above the preview so you can fill values and click **Copy Filled** or **Copy Raw** in one tap.
- **100% Offline Local Vault (Zero Native Build Dependencies, Zero Clutter)**:
  - Starts completely clean with zero pre-installed demo clutter.
  - Stores your library locally in `%APPDATA%\save-it\save-it-vault.json` (`app.getPath('userData')`) via serialized atomic temp-file + `fsync` + `rename` writes over context-isolated Electron IPC.
  - Zero native C++ / `node-gyp` modules — builds cleanly on every Windows machine and CI runner.
- **Offline 15-Language Syntax Highlighting**:
  - Bundles `highlight.js` offline with custom light and dark themes for **Markdown, Bash, PowerShell, CMD, JavaScript, TypeScript, Python, SQL, JSON, HTML, CSS, C#, Java, Go, and Plain Text**.
- **Electron-Safe Google Sign-In & Optional Cloud Sync**:
  - Works **100% offline in Local Vault mode** without requiring sign-in.
  - Uses system-browser loopback OAuth 2.0 (`http://127.0.0.1:<random-port>/oauth/callback`) with **PKCE (`S256`)** + Firebase `signInWithCredential` — completely avoiding Google's `403 disallowed_useragent` block on embedded webviews.
  - Bidirectional **Cloud Firestore** sync (`users/{uid}/snippets/{snippetId}`) with `updatedAt` last-write-wins conflict resolution and deletion tombstones.
- **Portable JSON Backups**:
  - One-click **Export Backup (`.json`)** and **Import Backup (`.json`)** (with **Merge** or **Replace** modes) via native Windows file dialogs.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Ctrl + K` | Focus instant search bar |
| `Ctrl + N` | Create new entry |
| `Ctrl + S` | Save current entry (when creating or editing) |
| `Ctrl + Shift + C` | Copy currently selected entry to clipboard |
| `Esc` | Close modal, exit Edit/Create mode, or clear active search |

---

## Firebase & Google Login Setup Guide (Optional Cloud Sync)

Save It works immediately after installation in **100% offline Local Vault mode**. If you want to sign in with Google and sync your library across devices via your own Firebase project, follow these steps:

### Step 1 — Enable Google Sign-In in Firebase Authentication
1. Open the [Firebase Console](https://console.firebase.google.com/) and create (or select) a Firebase project.
2. Go to **Project Settings → General → Your apps** and click **Add app → Web (`</>`)** to register a Web app and copy your `firebaseConfig` (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
3. Navigate to **Build → Authentication → Get started → Sign-in method**.
4. Select **Google**, toggle **Enable**, pick a support email, and click **Save**.

### Step 2 — Create a Google Cloud Desktop App OAuth 2.0 Client ID
Because desktop apps authenticate via the user's system browser using loopback redirect URIs (`http://127.0.0.1:<port>/oauth/callback`), you need a **Desktop app** OAuth client in the **same Google Cloud project** backing your Firebase project:
1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials) and select your Firebase project in the top project switcher.
2. Click **+ Create Credentials → OAuth client ID**.
3. Choose Application type: **Desktop app** and name it `Save It Desktop`.
4. Copy the generated **Client ID** (`*.apps.googleusercontent.com`) and **Client Secret**.

### Step 3 — Enable Cloud Firestore & Security Rules
1. In Firebase Console, go to **Build → Firestore Database → Create database**.
2. Open the **Rules** tab and paste the rules from [`firestore.rules`](./firestore.rules) (or the minimal rule below) so authenticated users can strictly read and write only their own `users/{uid}/snippets/{snippetId}` collection:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/snippets/{snippetId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```
*(For full field-level schema validation, deploy the complete [`firestore.rules`](./firestore.rules) included in this repository.)*

### Step 4 — Enter Your Credentials (3 Ways)

- **Option A: In-App Settings Panel (Recommended for `Save-It-Setup-1.0.0.exe` users)**
  1. Launch **Save It** and click the **Settings (gear icon)** in the top-left sidebar.
  2. Paste your `firebaseConfig` object into the **Quick Auto-Fill** box (or enter the fields individually) along with your **Desktop OAuth Client ID** and **Client Secret**.
  3. Click **Save Configuration**. Your credentials are saved locally on your computer at `%APPDATA%\save-it\firebase-config.json` and are never uploaded to GitHub.

- **Option B: Local `.env` File (When Building from Source)**
  1. Copy `.env.example` to `.env` (gitignored so secrets are never committed).
  2. Fill in `VITE_FIREBASE_*` and `VITE_GOOGLE_OAUTH_*`, then run `npm run dist:win`.

- **Option C: GitHub Actions Repository Secrets (Automated Releases)**
  Add `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_GOOGLE_OAUTH_CLIENT_ID`, and `VITE_GOOGLE_OAUTH_CLIENT_SECRET` under **GitHub Repo → Settings → Secrets and variables → Actions**.

---

## Development & Building from Source

### Prerequisites
- Node.js 20 LTS or newer
- npm 10+

### Commands

```bash
# Install dependencies
npm install

# Run TypeScript type-checking across renderer + Electron main/preload
npm run typecheck

# Build production renderer (dist/) and Electron bundles (dist-electron/)
npm run build

# Package Universal Windows (32-bit ia32 + 64-bit x64) NSIS installer (outputs release/Save-It-Setup-1.0.5.exe)
npm run dist:win

# Optional: Package standalone 32-bit or 64-bit NSIS installer
npm run dist:win:ia32
npm run dist:win:x64
```

## License

MIT
