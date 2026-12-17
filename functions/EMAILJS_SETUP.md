# Cloud Functions secrets setup (no billing upgrade)

This project requires two server-side secrets:

- `OTP_HASH_SECRET`: random secret used to hash registration OTPs.
- `EMAILJS_PRIVATE_KEY`: EmailJS private key used only by the server-side OTP sender.

The source code already declares and consumes both secrets. This guide configures them without placing secret values in Git.

## 1. Generate and set OTP_HASH_SECRET

From the repository root, use a terminal with Firebase CLI authenticated to the correct Google account:

```sh
openssl rand -hex 32
firebase functions:secrets:set OTP_HASH_SECRET --project gen-lang-client-0403862543
```

When prompted, paste the random output from the first command. Keep it private; do not commit it or paste it into chat.

## 2. Set EMAILJS_PRIVATE_KEY

The previously shared EmailJS Private Key was exposed in a chat. Rotate it in the EmailJS dashboard first, then set the newly generated key:

```sh
firebase functions:secrets:set EMAILJS_PRIVATE_KEY --project gen-lang-client-0403862543
```

Paste the rotated key only into the CLI prompt. Do not put it in `.env`, GitHub, source files, or chat.

## 3. Non-secret EmailJS settings

`functions/.env.example` contains the Service ID, Template ID, and Public Key. Copy it to `functions/.env` only for local Functions Emulator use. Do not add private keys or OTP secrets to this file.

## 4. Important billing boundary

Setting these secrets in Firebase Secret Manager requires an active Firebase project with the necessary billing/API setup and may require Blaze. Do not upgrade billing if you want to remain on Spark. In that case, keep the secrets local for emulator testing and defer the Firebase Secret Manager commands until you explicitly approve billing.

Cloud Functions deployment still requires Blaze. No deployment or live email test is performed by these instructions.
