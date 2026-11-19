# Static CTF Platform

A plain HTML, CSS, and vanilla JavaScript CTF portal. It runs by opening `index.html` and needs no server, framework, package manager, or build step.

## Run locally

Open `index.html` directly in a modern browser, or serve the folder with any static server:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Add a challenge

Copy an object in `challenges.js` and fill in its public fields:

```javascript
{
  id: 'unique-id',
  title: 'Challenge title',
  category: 'Web',
  difficulty: 'Easy',
  points: 100,
  description: 'Public description.',
  hints: [
    { text: 'Public hint text.', cost: 10 }
  ],
  files: [
    { name: 'Attachment name', url: 'files/attachment.bin' }
  ],
  connection: 'nc host.example 31337',
  salt: 'BASE64_SALT',
  flagHash: 'LOWERCASE_HEX_HASH'
}
```

Valid categories are free-form, though the main UI includes Web, Crypto, Forensics, Reverse, Pwn, and Misc. Use `difficulty: 'Easy'`, `'Medium'`, or `'Hard'`.

## Generate a flag hash

1. Temporarily open `tools/hash.html` in a browser.
2. Enter the plaintext flag and generate or replace the random salt.
3. Copy the base64 `salt` and lowercase hexadecimal `flagHash` into the challenge object.
4. **Delete `tools/hash.html` before deployment.** Do not distribute the hash tool or plaintext examples publicly.

The platform hashes submitted text with PBKDF2-HMAC-SHA-256, 250,000 iterations, a 16-byte random salt, and a 256-bit output.

## Attachments

Place downloads in `files/` and reference each relative path from `challenges.js`, for example `files/report.pdf`.

## Deploy

### GitHub Pages

1. Remove `tools/hash.html` and example challenges.
2. Commit `index.html`, `style.css`, `app.js`, `challenges.js`, and required `files/` content.
3. Open the repository **Settings → Pages**.
4. Choose **Deploy from a branch**, select the deployment branch and project folder, then save.
5. Wait for GitHub Pages to publish the site.

### Vercel

1. Import the repository in Vercel.
2. Use the project root as the Root Directory.
3. Leave the Build Command empty.
4. Deploy the project.

For Netlify, drag the project folder into Netlify or connect the repository and use no build command with the project folder as the publish directory.

## Privacy and state

Player names, unlocked hints, and solved challenge IDs are saved in browser `localStorage`. Submissions are not sent to a server. Hashes and salts are public configuration data; strong, unpredictable flags are still required.
